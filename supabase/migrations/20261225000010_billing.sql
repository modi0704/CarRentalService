-- Phase 7: what a shop pays RentaKo for its plan.
-- Every period is paid by hand (GCash, Maya or card), so nothing is ever charged by
-- itself. The database works out all amounts. Only the website's server, after asking
-- PayMongo, can say that something was paid.

-- "Pending" is what changes at the next payment. Empty means that part stays the same.
alter table public.subscriptions
  add column pending_billing_cycle  public.billing_cycle,
  add column pending_extra_vehicles int check (pending_extra_vehicles >= 0),
  add column next_period_paid       boolean not null default false,
  add constraint paid_shops_have_a_period check (status <> 'active' or current_period_end > current_period_start);
comment on column public.subscriptions.next_period_paid is 'Paid before the current period ended. The next one then starts by itself';

-- What was bought, so that paying it can be carried out.
alter table public.invoices
  add column kind           text not null check (kind in ('period', 'change')),
  add column plan_id        text not null references public.plans (id),
  add column billing_cycle  public.billing_cycle not null,
  add column extra_vehicles int not null check (extra_vehicles >= 0),
  add column checkout_id    text unique;   -- the payment page at PayMongo
comment on column public.invoices.kind is 'period: a month or year. change: more room or a higher plan for the rest of it';
create unique index invoices_one_unpaid on public.invoices (business_id) where status = 'unpaid';

-- Prices and limits --------------------------------------------------------------

-- A founding shop keeps its own monthly price for its plan. A year costs 10 months.
create function private.plan_price(p public.plans, cycle public.billing_cycle, extra int, own_price numeric) returns numeric
language sql immutable set search_path = '' as $$
  select case cycle
    when 'annual' then coalesce(own_price * 10, p.price_annual) + extra * coalesce(p.extra_vehicle_price_annual, 0)
    else coalesce(own_price, p.price_monthly) + extra * coalesce(p.extra_vehicle_price_monthly, 0) end
$$;

create function private.period_after(start timestamptz, cycle public.billing_cycle) returns timestamptz
language sql immutable set search_path = '' as $$
  select (start at time zone 'Asia/Manila' + case cycle when 'annual' then interval '1 year' else interval '1 month' end)
    at time zone 'Asia/Manila'
$$;

-- The lowest of: the plan now, the plan already paid for the next period, and the plan of
-- a payment that isn't finished. So a shop can't grow out of a plan while paying for it.
-- Null = no limit.
create function private.limits(shop uuid) returns table (cars int, people int)
language sql stable security definer set search_path = '' as $$
  select min(p.vehicle_limit + o.extra)::int, min(p.max_admin_users)::int
  from (
    select plan_id, extra_vehicles from public.subscriptions where business_id = shop
    union all
    select coalesce(pending_plan_id, plan_id), coalesce(pending_extra_vehicles, extra_vehicles)
      from public.subscriptions where business_id = shop and next_period_paid
    union all
    select plan_id, extra_vehicles from public.invoices where business_id = shop and status = 'unpaid'
  ) o (plan, extra)
  join public.plans p on p.id = o.plan
$$;

create function public.my_limits() returns table (cars int, people int)
language sql stable security definer set search_path = '' as $$
  select l.cars, l.people from private.my_business_ids() as id cross join lateral private.limits(id) l limit 1
$$;

create or replace function private.team_limit(shop uuid) returns int
language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.subscriptions where business_id = shop for update;
  if not found then raise exception 'no_subscription'; end if;
  return (select coalesce(people, 2147483647) from private.limits(shop));
end $$;

create or replace function private.check_car_limit() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.subscriptions where business_id = new.business_id for update;
  if not found then raise exception 'no_subscription'; end if;
  if (select count(*) from public.vehicles where business_id = new.business_id and archived_at is null)
     > (select cars from private.limits(new.business_id)) then
    raise exception 'car_limit';
  end if;
  return null;
end $$;

-- A locked shop can only look, but its owner may still make it smaller. Otherwise it
-- couldn't go back to a smaller plan.
create function public.archive_car(car uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.vehicles set archived_at = now()
  where id = car and archived_at is null
    and (business_id in (select private.my_working_business_ids()) or business_id in (select private.my_owned_business_ids()));
  if not found then raise exception 'not_allowed'; end if;
end $$;
alter policy "owners remove admins" on public.memberships
  using (role = 'admin' and business_id in (select private.my_owned_business_ids()));
alter policy "owners cancel their invites" on public.invites
  using (business_id in (select private.my_owned_business_ids()));

-- What time does --------------------------------------------------------------------

-- The end of a trial or a paid period gives 7 more days to pay. After that the shop is
-- locked. The 7 days count from when this job sees it, so a shop always gets all of them.
create function private.move_subscriptions(shop uuid default null) returns void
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
        locked_price_monthly = case when s.pending_plan_id is null then s.locked_price_monthly end,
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
select cron.schedule('move-subscriptions', '*/5 * * * *', 'select private.move_subscriptions()');

-- What does it cost? ------------------------------------------------------------------

-- kind "period": pay a whole month or year.  "change": pay the difference for the days
-- that are left.  "later": nothing to pay now, it changes at the next payment.
create type private.quote as (
  kind text, pay_now numeric, starts timestamptz, until timestamptz, from_then numeric, problem text
);

create function private.quote_for(s public.subscriptions, want_plan text, want_cycle public.billing_cycle, want_extra int)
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
  own := case when p.id = s.plan_id then s.locked_price_monthly end;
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
      - private.plan_price(now_plan, s.billing_cycle, s.extra_vehicles, s.locked_price_monthly));
    if s.next_period_paid then
      q.pay_now := q.pay_now + private.plan_price(p, next_cycle, want_extra, own)
        - private.plan_price(next_plan, next_cycle, next_extra, case when next_plan.id = now_plan.id then s.locked_price_monthly end);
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

-- Only the owner. A locked shop can too: paying is how it gets open again.
create function private.my_subscription() returns public.subscriptions
language plpgsql security definer set search_path = '' as $$
declare
  s    public.subscriptions;
  shop uuid := (select id from private.my_owned_business_ids() as id limit 1);
begin
  if shop is null then raise exception 'not_allowed'; end if;
  perform private.move_subscriptions(shop);
  select * into strict s from public.subscriptions where business_id = shop for update;
  return s;
end $$;

create function public.plan_quote(want_plan text, want_cycle public.billing_cycle, want_extra int)
returns table (kind text, pay_now numeric, starts timestamptz, until timestamptz, from_then numeric, problem text)
language plpgsql security definer set search_path = '' as $$
begin
  return query select * from private.quote_for(private.my_subscription(), want_plan, want_cycle, want_extra);
end $$;

-- Changing the plan ---------------------------------------------------------------------

create function private.carry_out(i public.invoices) returns void
language plpgsql security definer set search_path = '' as $$
declare
  s public.subscriptions;
  q private.quote;
begin
  select * into strict s from public.subscriptions where id = i.subscription_id for update;
  if i.kind = 'change' then
    update public.subscriptions set
      plan_id = i.plan_id, extra_vehicles = i.extra_vehicles,
      locked_price_monthly = case when i.plan_id = s.plan_id then s.locked_price_monthly end,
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
      status = 'active', plan_id = i.plan_id, billing_cycle = i.billing_cycle, extra_vehicles = i.extra_vehicles,
      locked_price_monthly = case when i.plan_id = s.plan_id then s.locked_price_monthly end,
      current_period_start = q.starts, current_period_end = q.until, grace_ends_at = null,
      pending_plan_id = null, pending_billing_cycle = null, pending_extra_vehicles = null, next_period_paid = false
    where id = s.id;
  end if;
end $$;

-- Makes the invoice to pay. "Seen" is the amount on the owner's screen: it can only get
-- lower while days pass, never higher.
create function public.start_payment(want_plan text, want_cycle public.billing_cycle, want_extra int, seen numeric)
returns table (invoice uuid, amount numeric, description text)
language plpgsql security definer set search_path = '' as $$
declare
  s     public.subscriptions := private.my_subscription();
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
  return query select made.id, made.amount, made.description;
end $$;

-- A smaller plan, fewer extra cars, or month and year. Choosing the current plan again
-- takes a planned change back.
create function public.change_plan_later(want_plan text, want_cycle public.billing_cycle, want_extra int) returns void
language plpgsql security definer set search_path = '' as $$
declare
  s public.subscriptions := private.my_subscription();
  q private.quote := private.quote_for(s, want_plan, want_cycle, want_extra);
begin
  if q.problem is not null then raise exception using message = q.problem; end if;
  -- "period": it's what is planned already, and it can be paid now
  if q.kind = 'period' and s.status = 'active' then return; end if;
  if q.kind <> 'later' then raise exception 'pay_first'; end if;
  update public.subscriptions set
    pending_plan_id = nullif(want_plan, plan_id),
    pending_billing_cycle = nullif(want_cycle, billing_cycle),
    pending_extra_vehicles = nullif(want_extra, extra_vehicles)
  where id = s.id;
end $$;

-- The rest is only for the website's server.

create function public.attach_checkout(invoice uuid, checkout text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.invoices set checkout_id = checkout where id = invoice and status = 'unpaid' and checkout_id is null;
  if not found then raise exception 'invoice_gone'; end if;
end $$;

-- Only after its payment page was closed at PayMongo, so nobody can pay it anymore.
create function public.void_invoice(invoice uuid, checkout text default null) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.invoices set status = 'void' where id = invoice and status = 'unpaid' and checkout_id is not distinct from checkout;
end $$;

-- After asking PayMongo. Hearing about the same payment twice changes nothing.
create function public.settle_invoice(checkout text, payment text, how text, paid numeric) returns void
language plpgsql security definer set search_path = '' as $$
declare
  i    public.invoices;
  shop uuid := (select business_id from public.invoices where checkout_id = checkout);
begin
  if shop is null then raise exception 'not_found'; end if;
  perform 1 from public.subscriptions where business_id = shop for update; -- same order as in start_payment
  perform private.move_subscriptions(shop);
  select * into strict i from public.invoices where checkout_id = checkout for update;
  if i.status = 'paid' then return; end if;
  if i.status <> 'unpaid' then raise exception 'invoice_void'; end if;
  if paid is distinct from i.amount then raise exception 'wrong_amount'; end if;
  update public.invoices set status = 'paid', paid_at = now(), payment_method = how, external_ref = payment where id = i.id;
  perform private.carry_out(i);
end $$;

grant execute on function
  public.my_limits(),
  public.archive_car(uuid),
  public.plan_quote(text, public.billing_cycle, int),
  public.start_payment(text, public.billing_cycle, int, numeric),
  public.change_plan_later(text, public.billing_cycle, int)
to authenticated;
revoke execute on function public.attach_checkout(uuid, text), public.void_invoice(uuid, text),
  public.settle_invoice(text, text, text, numeric) from public, anon, authenticated;
grant execute on function public.attach_checkout(uuid, text), public.void_invoice(uuid, text),
  public.settle_invoice(text, text, text, numeric) to service_role;
