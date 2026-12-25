-- Phase 9: reports, a shop's own colors, and branches.

-- plans.features says which plan has what. A free trial is on Business, so it has
-- what Business has. On a smaller plan a feature is hidden, but nothing is deleted.

create function private.has(shop uuid, feature text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((
    select (p.features ->> feature)::boolean
    from public.subscriptions s join public.plans p on p.id = s.plan_id
    where s.business_id = shop), false)
$$;

create function private.my_business_ids_with(feature text) returns setof uuid
language sql stable security definer set search_path = '' as $$
  select id from private.my_business_ids() as id where private.has(id, feature)
$$;
grant execute on function private.my_business_ids_with(text) to authenticated;

-- Own colors (Premium) ---------------------------------------------------------

comment on column public.businesses.brand_color        is 'Main color of the booking page. Empty: RentaKo''s';
comment on column public.businesses.brand_button_color is 'Empty: the same as brand_color';

grant update (brand_color, brand_button_color) on public.businesses to authenticated;

create function private.check_own_colors() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not private.has(new.id, 'custom_branding') then raise exception 'not_in_plan'; end if;
  return new;
end $$;

create trigger businesses_own_colors
before update of brand_color, brand_button_color on public.businesses
for each row when ((old.brand_color, old.brand_button_color) is distinct from (new.brand_color, new.brand_button_color))
execute function private.check_own_colors();

drop function public.shop_page(text);
create function public.shop_page(shop_slug text) returns table (
  name text, logo_url text, base_city text, messenger_url text,
  reservation_fee_type public.reservation_fee_type, reservation_fee_value numeric, hold_hours int,
  cancel_rule public.cancel_rule, cancel_hours int, takes_bookings boolean,
  own_look boolean, brand_color text, brand_button_color text
)
language sql stable security definer set search_path = '' as $$
  select b.name, b.logo_url, b.base_city, b.messenger_url,
         b.reservation_fee_type, b.reservation_fee_value, b.hold_hours,
         b.cancel_rule, b.cancel_hours, s.status <> 'locked',
         own.look, case when own.look then b.brand_color end, case when own.look then b.brand_button_color end
  from public.businesses b
  join public.subscriptions s on s.business_id = b.id
  cross join lateral (select private.has(b.id, 'custom_branding') as look) own
  where b.slug = shop_slug and s.status <> 'cancelled'
$$;

-- Branches (Premium) -----------------------------------------------------------

alter table public.branches
  add column created_at timestamptz not null default now(),
  add constraint branch_name    check (char_length(btrim(name)) between 2 and 60),
  add constraint branch_address check (char_length(btrim(address)) between 3 and 200);
create unique index branches_name on public.branches (business_id, lower(btrim(name)));
create index vehicles_branch on public.vehicles (branch_id);

-- Without the plan nobody sees them, so they also disappear from cars and bookings.
drop policy "members read their branches" on public.branches;
create policy "members read their branches" on public.branches
  for select to authenticated using (business_id in (select private.my_business_ids_with('multi_branch')));

grant delete on public.branches to authenticated;
create policy "owners remove branches" on public.branches
  for delete to authenticated using (
    business_id in (select private.my_manageable_business_ids())
    and business_id in (select private.my_business_ids_with('multi_branch')));

grant insert (branch_id), update (branch_id) on public.vehicles to authenticated;

-- Adds a branch, or changes one. Only the cars that were ticked or unticked are sent,
-- so a car that a teammate moves at the same moment stays where they put it.
create function public.save_branch(
  branch_name text, branch_address text default null,
  cars_in uuid[] default '{}', cars_out uuid[] default '{}', branch uuid default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  shop  uuid;
  saved uuid := branch;
begin
  select id into shop from private.my_manageable_business_ids() as id limit 1;
  if shop is null then raise exception 'not_allowed'; end if;
  if not private.has(shop, 'multi_branch') then raise exception 'not_in_plan'; end if;

  if branch is null then
    perform pg_advisory_xact_lock(hashtextextended('branches-of-' || shop, 0));
    if (select count(*) from public.branches where business_id = shop) >= 50 then raise exception 'too_many_branches'; end if;
    insert into public.branches (business_id, name, address)
      values (shop, btrim(branch_name), btrim(branch_address)) returning id into saved;
  else
    update public.branches set name = btrim(branch_name), address = btrim(branch_address)
      where id = branch and business_id = shop;
    if not found then raise exception 'not_found'; end if;
  end if;

  update public.vehicles set branch_id = saved where business_id = shop and id = any(cars_in);
  update public.vehicles set branch_id = null  where business_id = shop and id = any(cars_out) and branch_id = saved;
  return saved;
end $$;

-- Renters see where to pick up the car.
drop function public.shop_cars(text);
create function public.shop_cars(shop_slug text) returns table (
  id uuid, name_model text, plate_ending text, category text, transmission text, seats int, fuel_type text,
  self_drive_rate numeric, with_driver_rate numeric, out_of_town_surcharge numeric, security_deposit numeric,
  in_maintenance boolean, photo_paths text[], sample_picture text, features_notes text,
  branch_name text, branch_address text, busy_from timestamptz[], busy_until timestamptz[]
)
language sql stable security definer set search_path = '' as $$
  select v.id, v.name_model,
         -- only when the shop has two of the same car
         case when count(*) over (partition by lower(btrim(v.name_model))) > 1
              then right(private.plate_key(v.plate_number), 3) end,
         v.category, v.transmission, v.seats, v.fuel_type,
         v.self_drive_rate, v.with_driver_rate, v.out_of_town_surcharge, private.deposit_for(v, b.usual_deposit),
         v.status = 'maintenance', v.photo_paths, v.sample_picture, v.features_notes,
         r.name, r.address, busy.starts, busy.ends
  from public.businesses b
  join public.subscriptions s on s.business_id = b.id and s.status not in ('locked', 'cancelled')
  join public.vehicles v on v.business_id = b.id and v.archived_at is null and v.status <> 'hidden'
  left join public.branches r on r.id = v.branch_id and private.has(b.id, 'multi_branch')
  cross join lateral (
    select coalesce(array_agg(lower(part) order by part), '{}') as starts,
           coalesce(array_agg(upper(part) order by part), '{}') as ends
    from (
      select unnest(range_agg(t.during)) as part
      from private.vehicle_busy t
      left join public.bookings k on k.id = t.booking_id
      where t.vehicle_id = v.id and upper(t.during) > now() and (k.id is null or not private.is_over(k))
    ) joined
  ) busy
  where b.slug = shop_slug
  order by v.name_model, v.created_at
$$;

drop function public.my_booking(text, uuid);
create function public.my_booking(shop_slug text, key uuid) returns table (
  code text, status public.booking_status, hold_expires_at timestamptz,
  name_model text, category text, photo_paths text[], sample_picture text,
  branch_name text, branch_address text,
  drive_option public.drive_option, trip_scope public.trip_scope, destination text,
  pickup_at timestamptz, return_at timestamptz, total_days int,
  base_rent_total numeric, surcharge_total numeric, grand_total numeric,
  security_deposit numeric, reservation_fee numeric, refund_until timestamptz,
  receipt_sent_at timestamptz, receipt_checked_at timestamptz,
  cancelled_by text, cancelled_reason text, refund_due numeric,
  deposit_kept numeric, deposit_kept_reason text, deposit_returned_at timestamptz,
  pay_to jsonb, payments jsonb
)
language sql stable security definer set search_path = '' as $$
  select k.code, case when private.is_over(k) then 'expired' else k.status end, k.hold_expires_at,
         v.name_model, v.category, v.photo_paths, v.sample_picture, r.name, r.address,
         k.drive_option, k.trip_scope, k.destination, k.pickup_at, k.return_at, k.total_days,
         k.base_rent_total, k.surcharge_total, k.grand_total, k.security_deposit, k.reservation_fee, k.refund_until,
         k.receipt_sent_at, k.receipt_checked_at, k.cancelled_by, k.cancelled_reason, k.refund_due,
         k.deposit_kept, k.deposit_kept_reason, k.deposit_returned_at,
         -- a locked shop can't confirm a payment, so nobody is asked to send one
         case when k.status = 'held' and not private.is_over(k) and u.status not in ('locked', 'cancelled') then (
           select coalesce(jsonb_agg(jsonb_build_object(
                    'method', way.method, 'bank', way.bank, 'name', way.name, 'number', way.number, 'qr', way.qr)), '[]')
           from (values
             ('gcash', null, b.gcash_name, b.gcash_number, b.gcash_qr_url),
             ('maya',  null, b.maya_name,  b.maya_number,  b.maya_qr_url),
             ('bank',  b.bank_name, b.bank_account_name, b.bank_account_number, null)
           ) as way (method, bank, name, number, qr)
           where way.number is not null or way.qr is not null
         ) else '[]' end,
         (select coalesce(jsonb_agg(jsonb_build_object(
                   'type', p.type, 'method', p.method, 'amount', p.amount, 'created_at', p.created_at)
                 order by p.created_at), '[]')
          from public.payments p where p.booking_id = k.id)
  from public.bookings k
  join public.businesses b on b.id = k.business_id and b.slug = shop_slug
  join public.subscriptions u on u.business_id = b.id
  join public.vehicles v on v.id = k.vehicle_id
  left join public.branches r on r.id = v.branch_id and private.has(b.id, 'multi_branch')
  where k.renter_key = key
$$;

-- The same search as before, and now also by branch.
create or replace function public.find_bookings(
  shop uuid, show public.booking_status default null, typed text default ''
) returns setof public.bookings
language sql stable security definer set search_path = '' as $$
  select k.*
  from public.bookings k
  join public.vehicles v on v.id = k.vehicle_id
  left join public.branches r on r.id = v.branch_id and private.has(shop, 'multi_branch')
  cross join lateral (select concat_ws(' ', private.plain(k.customer_name), private.plain(k.customer_phone),
    private.plain(k.code), private.plain(v.name_model), private.plain(v.plate_number), private.plain(r.name))) as t (words)
  where k.business_id = shop and shop in (select private.my_business_ids())
    and (show is null or private.status_now(k) = show)
    and not exists (
      select 1 from regexp_split_to_table(regexp_replace(typed, '(\+63[\s-]*|\m63(?=9\d{9}\M))', '0', 'g'), '\s+') as word
      where strpos(t.words, private.plain(word)) = 0)
  order by case show when 'confirmed' then k.pickup_at when 'active' then k.return_at end, k.created_at desc, k.id
$$;

-- Reports ----------------------------------------------------------------------

-- Every plan. Money counts on the day it was recorded. Deposits are not income.
create function public.report_months(shop uuid, year int) returns table (month date, received numeric, refunded numeric)
language sql stable security definer set search_path = '' as $$
  select m.month::date,
         coalesce(sum(p.amount) filter (where p.type <> 'refund'), 0),
         coalesce(sum(p.amount) filter (where p.type = 'refund'), 0)
  from generate_series(0, 11) as i
  cross join lateral (select make_date(year, 1, 1)::timestamp + make_interval(months => i)) as m (month)
  left join (public.payments p join public.bookings k on k.id = p.booking_id and k.business_id = shop)
    on p.type in ('reservation_fee', 'balance', 'refund')
    and p.created_at >= m.month at time zone 'Asia/Manila'
    and p.created_at < (m.month + interval '1 month') at time zone 'Asia/Manila'
  where shop in (select private.my_business_ids())
  group by m.month
  order by m.month
$$;

-- Every plan. The bookings that renters made in this time, by how they stand now.
create function public.report_bookings(shop uuid, starts timestamptz, ends timestamptz)
returns table (status public.booking_status, bookings int)
language sql stable security definer set search_path = '' as $$
  select private.status_now(k), count(*)::int
  from public.bookings k
  where k.business_id = shop and shop in (select private.my_business_ids())
    and k.created_at >= starts and k.created_at < ends
  group by 1
$$;

-- Business and Premium. What each car brought in, and how long it was out. The time a
-- car could be rented starts when it was added and stops now or when it was archived.
create function public.report_cars(shop uuid, starts timestamptz, ends timestamptz)
returns table (car uuid, earned numeric, trips int, days_out numeric, days numeric)
language sql stable security definer set search_path = '' as $$
  select v.id, money.earned, trip.started, round(trip.seconds / 86400, 2),
         round(greatest(extract(epoch from here.until - here.since), 0) / 86400, 2)
  from public.vehicles v
  cross join lateral (
    select greatest(starts, v.created_at) as since, least(ends, now(), v.archived_at) as until
  ) here
  cross join lateral (
    select coalesce(sum(case p.type when 'refund' then -p.amount else p.amount end), 0) as earned
    from public.payments p join public.bookings k on k.id = p.booking_id
    where k.vehicle_id = v.id and p.type in ('reservation_fee', 'balance', 'refund')
      and p.created_at >= starts and p.created_at < ends
  ) money
  cross join lateral (
    select count(*) filter (where k.picked_up_at >= starts)::int as started,
           coalesce(sum(extract(epoch from
             least(coalesce(k.returned_at, now()), here.until) - greatest(k.picked_up_at, here.since))), 0) as seconds
    from public.bookings k
    where k.vehicle_id = v.id and k.status in ('active', 'completed')
      and k.picked_up_at < here.until and coalesce(k.returned_at, now()) > here.since
  ) trip
  where v.business_id = shop and shop in (select private.my_business_ids_with('advanced_reports'))
    and (here.until > here.since or money.earned <> 0)
$$;

-- Business and Premium. "held" is what the shop has right now, from every time.
create function public.report_deposits(shop uuid, starts timestamptz, ends timestamptz)
returns table (received numeric, returned numeric, kept numeric, held numeric, renters int)
language sql stable security definer set search_path = '' as $$
  with mine as (
    select k.id, k.deposit_kept, k.deposit_returned_at from public.bookings k where k.business_id = shop
  ), moved as (
    select m.id, m.deposit_returned_at, p.type, p.amount, p.created_at >= starts and p.created_at < ends as inside
    from mine m join public.payments p on p.booking_id = m.id and p.type in ('deposit', 'deposit_refund')
  )
  select coalesce(sum(amount) filter (where inside and type = 'deposit'), 0),
         coalesce(sum(amount) filter (where inside and type = 'deposit_refund'), 0),
         (select coalesce(sum(deposit_kept), 0) from mine where deposit_returned_at >= starts and deposit_returned_at < ends),
         coalesce(sum(amount) filter (where type = 'deposit' and deposit_returned_at is null), 0),
         (count(distinct id) filter (where type = 'deposit' and deposit_returned_at is null))::int
  from moved
  having shop in (select private.my_business_ids_with('advanced_reports'))
$$;

grant execute on function public.shop_page(text), public.shop_cars(text), public.my_booking(text, uuid) to anon, authenticated;
grant execute on function
  public.save_branch(text, text, uuid[], uuid[], uuid),
  public.report_months(uuid, int), public.report_bookings(uuid, timestamptz, timestamptz),
  public.report_cars(uuid, timestamptz, timestamptz), public.report_deposits(uuid, timestamptz, timestamptz)
to authenticated;
