-- Phase 8: the RentaKo owner looks after all shops.
-- A super-admin sees shops, plans and payments, never renters, bookings, IDs or receipts.
-- Everything a super-admin changes is written down.

-- Who they are. Nobody can add themselves: only tools/make-admin.mjs, with the secret key.
create table public.super_admins (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.super_admins enable row level security; -- no rules: the website can't read or change it
grant select, insert, delete on public.super_admins to service_role;

create table public.admin_log (
  id          bigint generated always as identity primary key,
  business_id uuid not null references public.businesses (id) on delete cascade,
  admin_id    uuid references auth.users (id) on delete set null,
  what        text not null,
  at          timestamptz not null default now()
);
create index admin_log_business on public.admin_log (business_id, at desc);
alter table public.admin_log enable row level security;

create function public.is_super_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.super_admins where user_id = (select auth.uid()))
$$;

create function private.only_super_admin() returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_super_admin() then raise exception 'not_allowed'; end if;
end $$;

-- A founding price belongs to one plan, also when the shop isn't on that plan (yet).
-- It stays for life, so changing plans doesn't remove it anymore.
-- "lock_reason": RentaKo locked the shop itself. Paying doesn't open it, only RentaKo does.
alter table public.subscriptions
  add column locked_plan_id text references public.plans (id),
  add column lock_reason    text check (char_length(btrim(lock_reason)) between 3 and 200);
update public.subscriptions set locked_plan_id = plan_id where locked_price_monthly is not null;
alter table public.subscriptions
  add constraint own_price_has_a_plan check ((locked_plan_id is null) = (locked_price_monthly is null)),
  add constraint only_locked_has_a_reason check (lock_reason is null or status = 'locked');

create function private.own_price(s public.subscriptions, plan text) returns numeric
language sql immutable set search_path = '' as $$
  select case when s.locked_plan_id = plan then s.locked_price_monthly end
$$;

-- The same as before, with the two changes above --------------------------------------

create or replace function private.move_subscriptions(shop uuid default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  s public.subscriptions;
begin
  for s in
    select * from public.subscriptions
    where (shop is null or business_id = shop) and (
      (status = 'trial' and trial_ends_at <= now())
      or (status = 'active' and current_period_end <= now())
      or (status = 'past_due' and grace_ends_at <= now()))
    for update
  loop
    if s.status = 'active' and s.next_period_paid then
      update public.subscriptions set
        plan_id = coalesce(s.pending_plan_id, s.plan_id),
        billing_cycle = coalesce(s.pending_billing_cycle, s.billing_cycle),
        extra_vehicles = coalesce(s.pending_extra_vehicles, s.extra_vehicles),
        current_period_start = s.current_period_end,
        current_period_end = private.period_after(s.current_period_end, coalesce(s.pending_billing_cycle, s.billing_cycle)),
        pending_plan_id = null, pending_billing_cycle = null, pending_extra_vehicles = null, next_period_paid = false
      where id = s.id;
    elsif s.status = 'past_due' then
      update public.subscriptions set status = 'locked' where id = s.id;
    else
      update public.subscriptions set status = 'past_due', grace_ends_at = now() + interval '7 days' where id = s.id;
    end if;
  end loop;
end $$;

create or replace function private.quote_for(s public.subscriptions, want_plan text, want_cycle public.billing_cycle, want_extra int)
returns private.quote
language plpgsql stable security definer set search_path = '' as $$
declare
  q          private.quote;
  now_plan   public.plans;
  next_plan  public.plans;
  next_cycle public.billing_cycle := coalesce(s.pending_billing_cycle, s.billing_cycle);
  next_extra int := coalesce(s.pending_extra_vehicles, s.extra_vehicles);
  p          public.plans;
  own        numeric;
  days_left  numeric;
begin
  select * into p from public.plans where id = want_plan;
  if not found or want_cycle is null or want_extra is null or want_extra not between 0 and 200
     or (want_extra > 0 and (p.vehicle_limit is null or p.extra_vehicle_price_monthly is null)) then
    raise exception 'bad_plan';
  end if;
  select * into now_plan from public.plans where id = s.plan_id;
  select * into next_plan from public.plans where id = coalesce(s.pending_plan_id, s.plan_id);
  own := private.own_price(s, p.id);
  q.from_then := private.plan_price(p, want_cycle, want_extra, own);

  if (select count(*) from public.vehicles where business_id = s.business_id and archived_at is null) > p.vehicle_limit + want_extra then
    q.problem := 'too_many_cars';
  elsif (select count(*) from public.memberships where business_id = s.business_id) > p.max_admin_users then
    q.problem := 'too_many_people';
  end if;

  -- Not on a paid plan now: it starts as soon as it's paid.
  if s.status <> 'active' then
    q.kind := 'period';
    q.pay_now := q.from_then;
    if s.status = 'trial' then
      q.starts := now();   -- the free days that are left are added
      q.until := private.period_after(greatest(s.trial_ends_at, now()), want_cycle);
    else
      -- the days after the end of the last paid period that the shop still used
      q.starts := now() - case when s.current_period_end is null then interval '0'
        else greatest(interval '0', least(least(now(), s.grace_ends_at) - s.current_period_end, interval '7 days')) end;
      q.until := private.period_after(q.starts, want_cycle);
    end if;
    return q;
  end if;

  -- The next month or year, from 7 days before the end.
  if (p.id, want_cycle, want_extra) = (next_plan.id, next_cycle, next_extra)
     and not s.next_period_paid and s.current_period_end <= now() + interval '7 days' then
    q.kind := 'period';
    q.pay_now := q.from_then;
    q.starts := s.current_period_end;
    q.until := private.period_after(s.current_period_end, want_cycle);
    return q;
  end if;

  q.until := s.current_period_end;
  if p.price_monthly > now_plan.price_monthly or (p.id = now_plan.id and want_extra > s.extra_vehicles)
     -- keeping this plan after all, when a smaller one is already paid
     or (s.next_period_paid and (p.id, want_extra) = (now_plan.id, s.extra_vehicles)
         and (next_plan.id, next_extra) <> (now_plan.id, s.extra_vehicles)) then
    if s.next_period_paid and want_cycle <> next_cycle then raise exception 'next_paid'; end if;
    days_left := greatest(0, extract(epoch from s.current_period_end - now()))
      / extract(epoch from s.current_period_end - s.current_period_start);
    q.kind := 'change';
    q.starts := now();
    q.pay_now := days_left * (private.plan_price(p, s.billing_cycle, want_extra, own)
      - private.plan_price(now_plan, s.billing_cycle, s.extra_vehicles, private.own_price(s, now_plan.id)));
    if s.next_period_paid then
      q.pay_now := q.pay_now + private.plan_price(p, next_cycle, want_extra, own)
        - private.plan_price(next_plan, next_cycle, next_extra, private.own_price(s, next_plan.id));
    end if;
    -- whole pesos, and PayMongo doesn't take less than 20
    q.pay_now := case when q.pay_now < 1 then 0 else greatest(20, round(q.pay_now)) end;
    return q;
  end if;

  if s.next_period_paid then raise exception 'next_paid'; end if;
  q.kind := 'later';
  q.pay_now := 0;
  q.starts := s.current_period_end;
  return q;
end $$;

create or replace function private.my_subscription() returns public.subscriptions
language plpgsql security definer set search_path = '' as $$
declare
  s    public.subscriptions;
  shop uuid := (select id from private.my_owned_business_ids() as id limit 1);
begin
  if shop is null then raise exception 'not_allowed'; end if;
  perform private.move_subscriptions(shop);
  select * into strict s from public.subscriptions where business_id = shop for update;
  if s.lock_reason is not null then raise exception 'locked_by_rentako'; end if;
  return s;
end $$;

create or replace function private.carry_out(i public.invoices) returns void
language plpgsql security definer set search_path = '' as $$
declare
  s public.subscriptions;
  q private.quote;
begin
  select * into strict s from public.subscriptions where id = i.subscription_id for update;
  if i.kind = 'change' then
    update public.subscriptions set
      plan_id = i.plan_id, extra_vehicles = i.extra_vehicles,
      pending_plan_id = null, pending_extra_vehicles = null,
      pending_billing_cycle = nullif(i.billing_cycle, s.billing_cycle)
    where id = s.id;
  elsif s.status = 'active' and s.current_period_end > now() then
    update public.subscriptions set
      pending_plan_id = nullif(i.plan_id, s.plan_id),
      pending_billing_cycle = nullif(i.billing_cycle, s.billing_cycle),
      pending_extra_vehicles = nullif(i.extra_vehicles, s.extra_vehicles),
      next_period_paid = true
    where id = s.id;
  else
    q := private.quote_for(s, i.plan_id, i.billing_cycle, i.extra_vehicles);
    update public.subscriptions set
      status = case when s.lock_reason is null then 'active' else 'locked' end::public.subscription_status, plan_id = i.plan_id, billing_cycle = i.billing_cycle, extra_vehicles = i.extra_vehicles,
      current_period_start = q.starts, current_period_end = q.until, grace_ends_at = null,
      pending_plan_id = null, pending_billing_cycle = null, pending_extra_vehicles = null, next_period_paid = false
    where id = s.id;
  end if;
end $$;

-- Makes the invoice to pay. "Seen" is the amount on the screen: it can only get lower
-- while days pass, never higher.
create function private.make_invoice(s public.subscriptions, want_plan text, want_cycle public.billing_cycle, want_extra int, seen numeric)
returns public.invoices
language plpgsql security definer set search_path = '' as $$
declare
  q     private.quote := private.quote_for(s, want_plan, want_cycle, want_extra);
  made  public.invoices;
  title text;
  extra text := case when want_extra > 0 then format(' with %s extra %s', want_extra, case want_extra when 1 then 'car' else 'cars' end) else '' end;
begin
  if q.problem is not null then raise exception using message = q.problem; end if;
  if q.kind = 'later' then raise exception 'nothing_to_pay'; end if;
  if seen is null or q.pay_now > seen then raise exception 'amount_changed'; end if;
  if exists (select 1 from public.invoices i where i.business_id = s.business_id and i.status = 'unpaid' and i.checkout_id is not null) then
    raise exception 'payment_open';
  end if;
  -- one that never got a payment page
  update public.invoices i set status = 'void' where i.business_id = s.business_id and i.status = 'unpaid';

  title := (select name from public.plans where id = want_plan) || ' plan' || extra;
  title := case
    when q.kind = 'period' then title || case want_cycle when 'annual' then ', 1 year' else ', 1 month' end
    when want_plan <> s.plan_id then 'Change to ' || title
    when want_extra = s.extra_vehicles then 'Keep ' || title
    else format('%s more extra %s', want_extra - s.extra_vehicles, case want_extra - s.extra_vehicles when 1 then 'car' else 'cars' end) end;
  insert into public.invoices (business_id, subscription_id, amount, description, kind, plan_id, billing_cycle, extra_vehicles, status, paid_at)
  values (s.business_id, s.id, q.pay_now, title, q.kind, want_plan, want_cycle, want_extra,
          case when q.pay_now = 0 then 'paid' else 'unpaid' end::public.invoice_status, case when q.pay_now = 0 then now() end)
  returning * into made;
  if q.pay_now = 0 then perform private.carry_out(made); end if;
  return made;
end $$;

create or replace function public.start_payment(want_plan text, want_cycle public.billing_cycle, want_extra int, seen numeric)
returns table (invoice uuid, amount numeric, description text)
language plpgsql security definer set search_path = '' as $$
declare
  made public.invoices := private.make_invoice(private.my_subscription(), want_plan, want_cycle, want_extra, seen);
begin
  return query select made.id, made.amount, made.description;
end $$;

create or replace function public.settle_invoice(checkout text, payment text, how text, paid numeric) returns void
language plpgsql security definer set search_path = '' as $$
declare
  i    public.invoices;
  shop uuid := (select business_id from public.invoices where checkout_id = checkout);
begin
  if shop is null then raise exception 'not_found'; end if;
  perform 1 from public.subscriptions where business_id = shop for update; -- same order as in start_payment
  perform private.move_subscriptions(shop);
  select * into strict i from public.invoices where checkout_id = checkout for update;
  if i.status = 'paid' then
    -- marked as paid by hand, and then paid at PayMongo too
    if i.external_ref is distinct from payment then raise exception 'paid_twice'; end if;
    return;
  end if;
  if i.status <> 'unpaid' then raise exception 'invoice_void'; end if;
  if paid is distinct from i.amount then raise exception 'wrong_amount'; end if;
  update public.invoices set status = 'paid', paid_at = now(), payment_method = how, external_ref = payment where id = i.id;
  perform private.carry_out(i);
end $$;

-- What a super-admin sees ---------------------------------------------------------------

-- Only a paid shop brings in money. A year counts as 12 months.
create function private.monthly_value(s public.subscriptions) returns numeric
language sql stable security definer set search_path = '' as $$
  select case when s.status = 'active' then
    private.plan_price(p, s.billing_cycle, s.extra_vehicles, private.own_price(s, p.id)) / case s.billing_cycle when 'annual' then 12 else 1 end
  else 0 end
  from public.plans p where p.id = s.plan_id
$$;

create function public.admin_totals() returns table (status public.subscription_status, shops int, monthly numeric)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.only_super_admin();
  return query select s.status, count(*)::int, round(sum(private.monthly_value(s)), 2) from public.subscriptions s group by 1;
end $$;

-- One shop, or all of them, the newest first. Nothing about its renters: only how many
-- bookings came in. "Last used" is when someone of its team was last logged in.
create function public.admin_shops(shop uuid default null, show public.subscription_status default null, typed text default '')
returns table (
  id uuid, name text, slug text, city text, messenger_url text, created_at timestamptz,
  owner_name text, owner_email text, people int, last_used timestamptz, new_bookings int,
  cars int, car_limit int, status public.subscription_status, lock_reason text,
  plan_id text, billing_cycle public.billing_cycle, extra_vehicles int,
  pending_plan_id text, pending_billing_cycle public.billing_cycle, pending_extra_vehicles int, next_period_paid boolean,
  trial_ends_at timestamptz, current_period_end timestamptz, grace_ends_at timestamptz,
  locked_plan_id text, locked_price_monthly numeric
)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.only_super_admin();
  return query
  select b.id, b.name, b.slug, b.base_city, b.messenger_url, b.created_at,
    o.name, o.email, t.people, t.last_used,
    (select count(*)::int from public.bookings k where k.business_id = b.id and k.created_at > now() - interval '30 days'),
    (select count(*)::int from public.vehicles v where v.business_id = b.id and v.archived_at is null),
    (select l.cars from private.limits(b.id) l), s.status, s.lock_reason,
    s.plan_id, s.billing_cycle, s.extra_vehicles,
    s.pending_plan_id, s.pending_billing_cycle, s.pending_extra_vehicles, s.next_period_paid,
    s.trial_ends_at, s.current_period_end, s.grace_ends_at,
    s.locked_plan_id, s.locked_price_monthly
  from public.businesses b
  join public.subscriptions s on s.business_id = b.id
  left join lateral (
    select u.raw_user_meta_data ->> 'full_name' as name, u.email::text as email
    from public.memberships m join auth.users u on u.id = m.user_id
    where m.business_id = b.id and m.role = 'owner'
  ) o on true
  left join lateral (
    select count(distinct m.user_id)::int as people, greatest(max(u.last_sign_in_at), max(e.updated_at)) as last_used
    from public.memberships m join auth.users u on u.id = m.user_id left join auth.sessions e on e.user_id = u.id
    where m.business_id = b.id
  ) t on true
  cross join lateral (
    select concat_ws(' ', private.plain(b.name), private.plain(b.slug), private.plain(b.base_city), private.plain(o.name), private.plain(o.email))
  ) as w (words)
  where (shop is null or b.id = shop) and (show is null or s.status = show)
    and not exists (select 1 from regexp_split_to_table(typed, '\s+') as word where strpos(w.words, private.plain(word)) = 0)
  order by b.created_at desc, b.id;
end $$;

create function public.admin_invoices(shop uuid)
returns table (
  id uuid, description text, amount numeric, status public.invoice_status, issued_at timestamptz, paid_at timestamptz,
  payment_method text, external_ref text, checkout_id text
)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.only_super_admin();
  return query
  select i.id, i.description, i.amount, i.status, i.issued_at, i.paid_at, i.payment_method, i.external_ref, i.checkout_id
  from public.invoices i
  where i.business_id = shop and i.status <> 'void' and i.amount > 0
  order by coalesce(i.paid_at, i.issued_at) desc, i.id;
end $$;

create function public.admin_history(shop uuid) returns table (id bigint, what text, at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.only_super_admin();
  return query select l.id, l.what, l.at from public.admin_log l where l.business_id = shop order by l.at desc, l.id desc;
end $$;

-- What a super-admin can do -------------------------------------------------------------

create function private.pesos(amount numeric) returns text
language sql immutable set search_path = '' as $$ select '₱' || rtrim(to_char(amount, 'FM999,999,990.##'), '.') $$;
create function private.day(moment timestamptz) returns text
language sql stable set search_path = '' as $$ select to_char(moment at time zone 'Asia/Manila', 'Mon FMDD, YYYY') $$;

-- The newest state of a shop, for a super-admin who is going to change it.
create function private.any_subscription(shop uuid) returns public.subscriptions
language plpgsql security definer set search_path = '' as $$
declare
  s public.subscriptions;
begin
  perform private.only_super_admin();
  if shop is null then raise exception 'not_found'; end if;
  perform private.move_subscriptions(shop);
  select * into s from public.subscriptions where business_id = shop for update;
  if not found then raise exception 'not_found'; end if;
  return s;
end $$;

create function private.write_down(shop uuid, what text) returns void
language sql security definer set search_path = '' as $$
  insert into public.admin_log (business_id, admin_id, what) values (shop, (select auth.uid()), what)
$$;

-- Only for shops that never paid, also when the trial ended or the shop got locked for it.
create function public.admin_extend_trial(shop uuid, days int) returns void
language plpgsql security definer set search_path = '' as $$
declare
  s     public.subscriptions := private.any_subscription(shop);
  until timestamptz;
begin
  if days is null or days not between 1 and 60 then raise exception 'bad_days'; end if;
  if s.lock_reason is not null then raise exception 'locked_by_rentako'; end if;
  if s.status not in ('trial', 'past_due', 'locked') or s.current_period_end is not null then raise exception 'no_trial'; end if;
  until := greatest(s.trial_ends_at, now()) + make_interval(days => days);
  update public.subscriptions set status = 'trial', trial_ends_at = until, grace_ends_at = null where id = s.id;
  perform private.write_down(shop, format('Free trial: %s more days, until %s', days, private.day(until)));
end $$;

-- A founding shop pays its own price for this plan, for life. Without a plan it ends.
create function public.admin_founding_price(shop uuid, plan text default null, price numeric default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  s public.subscriptions := private.any_subscription(shop);
  p public.plans;
begin
  -- it would still have the old price
  if exists (select 1 from public.invoices where business_id = shop and status = 'unpaid' and checkout_id is not null) then
    raise exception 'payment_open';
  end if;
  update public.invoices set status = 'void' where business_id = shop and status = 'unpaid';
  if plan is null then
    if s.locked_plan_id is null then return; end if;
    select * into p from public.plans where id = s.locked_plan_id;
    update public.subscriptions set is_founding = false, locked_plan_id = null, locked_price_monthly = null where id = s.id;
    perform private.write_down(shop, format('Founding price of %s a month for %s ended', private.pesos(s.locked_price_monthly), p.name));
    return;
  end if;
  select * into p from public.plans where id = plan;
  if not found then raise exception 'bad_plan'; end if;
  if price is null or price <> trunc(price) or price < 20 or price >= p.price_monthly then raise exception 'bad_price'; end if;
  update public.subscriptions set is_founding = true, locked_plan_id = p.id, locked_price_monthly = price where id = s.id;
  perform private.write_down(shop, format('Founding price: %s a month for %s', private.pesos(price), p.name));
end $$;

create function public.admin_lock(shop uuid, reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  s public.subscriptions := private.any_subscription(shop);
begin
  if s.status = 'cancelled' then raise exception 'not_found'; end if;
  if reason is null or char_length(btrim(reason)) not between 3 and 200 then raise exception 'bad_reason'; end if;
  if exists (select 1 from public.invoices where business_id = shop and status = 'unpaid' and checkout_id is not null) then
    raise exception 'payment_open';
  end if;
  update public.invoices set status = 'void' where business_id = shop and status = 'unpaid';
  update public.subscriptions set status = 'locked', lock_reason = btrim(reason) where id = s.id;
  perform private.write_down(shop, 'Locked: ' || btrim(reason));
end $$;

-- Back to what the shop had. If that is over by now, it gets 7 days to pay.
create function public.admin_unlock(shop uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  s public.subscriptions := private.any_subscription(shop);
begin
  if s.status <> 'locked' then return; end if;
  update public.subscriptions set
    status = case when s.current_period_end is null then 'trial' else 'active' end::public.subscription_status,
    lock_reason = null, grace_ends_at = null
  where id = s.id;
  perform private.move_subscriptions(shop);
  perform private.move_subscriptions(shop); -- a month that was paid ahead can be over too
  perform private.write_down(shop, 'Unlocked' || (
    select case when status = 'past_due' then ', with time to pay until ' || private.day(grace_ends_at) else '' end
    from public.subscriptions where id = s.id));
end $$;

-- Money that didn't come through PayMongo, such as GCash sent straight to RentaKo.
create function private.paid_by_hand(i public.invoices, how text, reference text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  ref text := nullif(regexp_replace(reference, '\s', '', 'g'), '');
begin
  if how is null or how not in ('gcash', 'maya', 'bank', 'cash') then raise exception 'bad_way'; end if;
  if char_length(ref) > 60 then raise exception 'bad_reference'; end if;
  begin
    update public.invoices set status = 'paid', paid_at = now(), payment_method = how, external_ref = how || ':' || upper(ref) where id = i.id;
  exception when unique_violation then
    raise exception 'reference_used';
  end;
  perform private.carry_out(i);
  perform private.write_down(i.business_id, format('Payment recorded: %s, %s', i.description, private.pesos(i.amount)));
end $$;

-- Only after its payment page was closed at PayMongo, so it can't be paid twice.
create function public.admin_mark_paid(invoice uuid, how text, reference text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  s public.subscriptions := private.any_subscription((select business_id from public.invoices where id = invoice));
  i public.invoices;
begin
  select * into strict i from public.invoices where id = invoice for update;
  if i.status <> 'unpaid' then raise exception 'invoice_gone'; end if;
  perform private.paid_by_hand(i, how, reference);
end $$;

create function public.admin_quote(shop uuid, want_plan text, want_cycle public.billing_cycle, want_extra int)
returns table (kind text, pay_now numeric, starts timestamptz, until timestamptz, from_then numeric, problem text)
language plpgsql security definer set search_path = '' as $$
declare
  s public.subscriptions := private.any_subscription(shop);
begin
  if s.lock_reason is not null then raise exception 'locked_by_rentako'; end if;
  return query select * from private.quote_for(s, want_plan, want_cycle, want_extra);
end $$;

-- For a shop that paid without starting a payment in RentaKo first.
create function public.admin_record_payment(shop uuid, want_plan text, want_cycle public.billing_cycle, want_extra int, seen numeric, how text, reference text default null)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  s public.subscriptions := private.any_subscription(shop);
  i public.invoices;
begin
  if s.lock_reason is not null then raise exception 'locked_by_rentako'; end if;
  i := private.make_invoice(s, want_plan, want_cycle, want_extra, seen);
  if i.status <> 'unpaid' then raise exception 'nothing_to_pay'; end if;
  if i.amount <> seen then raise exception 'amount_changed'; end if;
  perform private.paid_by_hand(i, how, reference);
end $$;

grant execute on function
  public.is_super_admin(),
  public.admin_totals(),
  public.admin_shops(uuid, public.subscription_status, text),
  public.admin_invoices(uuid),
  public.admin_history(uuid),
  public.admin_extend_trial(uuid, int),
  public.admin_founding_price(uuid, text, numeric),
  public.admin_lock(uuid, text),
  public.admin_unlock(uuid),
  public.admin_mark_paid(uuid, text, text),
  public.admin_quote(uuid, text, public.billing_cycle, int),
  public.admin_record_payment(uuid, text, public.billing_cycle, int, numeric, text, text)
to authenticated;
