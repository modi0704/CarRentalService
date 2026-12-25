-- Phase 10: ready for real shops and renters.

-- Nobody can hold every car as a joke -------------------------------------------

-- Who reserved from where. "connection" is a scrambled internet address: the same
-- one gives the same text, but it can't be turned back into the address.
create table private.reservation_tries (
  booking_id  uuid primary key references public.bookings (id) on delete cascade,
  business_id uuid not null,
  connection  text,
  phone       text not null,
  at          timestamptz not null default now()
);
create index reservation_tries_connection on private.reservation_tries (business_id, connection, at);
create index reservation_tries_phone on private.reservation_tries (phone, at);
alter table private.reservation_tries enable row level security;

-- Only our own server may call it now: it knows the internet address, a visitor could make one up.
drop function public.reserve_car(text, uuid, timestamptz, timestamptz, public.drive_option, public.trip_scope, text, text, text, text);
create function public.reserve_car(
  shop_slug text, car uuid, pickup timestamptz, return_time timestamptz,
  drive public.drive_option, trip public.trip_scope, going_to text,
  renter_name text, renter_phone text, renter_contact text default null, connection text default null
) returns table (booking_code text, id_photo text, key uuid)
language plpgsql security definer set search_path = '' as $$
declare
  shop    public.businesses;
  v       public.vehicles;
  made    uuid;
  rate    numeric;
  days    int;
  rent    numeric;
  extra   numeric;
  fee     numeric;
  clashed text;
begin
  -- "for share": a shop can't be closed or locked while someone is reserving
  select b.* into shop
  from public.businesses b
  join public.subscriptions s on s.business_id = b.id and s.status not in ('locked', 'cancelled')
  where b.slug = shop_slug
  for share of s;
  if not found then raise exception 'shop_closed'; end if;

  if pickup is null or return_time is null or return_time <= pickup
     or return_time > pickup + interval '90 days' or pickup > now() + interval '1 year' then
    raise exception 'bad_dates';
  end if;
  if pickup < now() + interval '2 hours' then raise exception 'too_soon'; end if;

  -- One at a time per connection and per phone, so many at once are counted too.
  if connection is not null then
    perform pg_advisory_xact_lock(hashtextextended('reserve-from-' || connection, 0));
    if (select count(*) from private.reservation_tries t join public.bookings k on k.id = t.booking_id
        where t.business_id = shop.id and t.connection = reserve_car.connection
          and k.status = 'held' and not private.is_over(k)) >= 3 then
      raise exception 'too_many_unpaid';
    end if;
    if (select count(*) from private.reservation_tries t
        where t.business_id = shop.id and t.connection = reserve_car.connection and t.at > now() - interval '1 day') >= 8 then
      raise exception 'too_many_today';
    end if;
  end if;
  perform pg_advisory_xact_lock(hashtextextended('reserve-with-' || renter_phone, 0));
  if (select count(*) from private.reservation_tries t
      where t.phone = renter_phone and t.at > now() - interval '1 day') >= 5 then
    raise exception 'too_many_today';
  end if;

  -- The lock lets one person at a time reserve this car. The next one waits here
  -- and then sees that it's taken. Prices can't change in the meantime either.
  select * into v from public.vehicles
  where id = car and business_id = shop.id and status = 'available' and archived_at is null
  for no key update;
  if not found then raise exception 'car_gone'; end if;

  rate := case drive when 'self_drive' then v.self_drive_rate else v.with_driver_rate end;
  if rate is null then raise exception 'car_gone'; end if;
  days  := ceil(extract(epoch from return_time - pickup) / 86400);
  rent  := days * rate;
  extra := case trip when 'out_of_town' then days * v.out_of_town_surcharge else 0 end;
  fee   := case shop.reservation_fee_type
             when 'fixed' then shop.reservation_fee_value
             else round((rent + extra) * shop.reservation_fee_value / 100) end;

  -- Unpaid bookings whose time ran out must not stand in the way of this one.
  update public.bookings set status = 'expired' where id in (
    select b.id from public.bookings b
    where b.business_id = shop.id and private.is_over(b) and (b.vehicle_id = v.id or b.customer_phone = renter_phone)
    for update skip locked);

  id_photo := shop.id || '/' || gen_random_uuid() || '.jpg';
  key := gen_random_uuid();
  for attempt in 0..39 loop
    booking_code := private.new_booking_code(attempt);
    begin
      insert into public.bookings (
        code, renter_key, business_id, vehicle_id, customer_name, customer_phone, customer_social_or_email,
        drive_option, trip_scope, destination, pickup_at, return_at, total_days,
        base_rent_total, surcharge_total, grand_total, security_deposit, reservation_fee,
        status, hold_expires_at, refund_until, id_photo_path
      ) values (
        booking_code, key, shop.id, v.id, btrim(renter_name), renter_phone, renter_contact,
        drive, trip, btrim(going_to), pickup, return_time, days,
        rent, extra, rent + extra, private.deposit_for(v, shop.usual_deposit), least(fee, rent + extra),
        'held', least(now() + make_interval(hours => shop.hold_hours), pickup - interval '1 hour'),
        case shop.cancel_rule when 'refundable_before' then pickup - make_interval(hours => shop.cancel_hours) end,
        id_photo
      ) returning id into made;
      insert into private.reservation_tries (booking_id, business_id, connection, phone)
        values (made, shop.id, reserve_car.connection, renter_phone);
      return next;
      return;
    exception
      when exclusion_violation then
        raise exception 'car_taken';
      when unique_violation then
        get stacked diagnostics clashed = constraint_name;
        if clashed = 'bookings_one_hold_per_phone' then raise exception 'phone_has_booking'; end if;
        if clashed <> 'bookings_code_key' then raise; end if;
        -- the number is in use: try another one
    end;
  end loop;
  raise exception 'no_free_code';
end $$;
revoke execute on function public.reserve_car(text, uuid, timestamptz, timestamptz, public.drive_option, public.trip_scope, text, text, text, text, text) from public, anon, authenticated;
grant execute on function public.reserve_car(text, uuid, timestamptz, timestamptz, public.drive_option, public.trip_scope, text, text, text, text, text) to service_role;

create or replace function private.expire_holds() returns void
language sql security definer set search_path = '' as $$
  update public.bookings set status = 'expired' where id in (
    select id from public.bookings where status = 'held' and hold_expires_at <= now() for update skip locked);
  delete from private.wrong_lookups where tried_at < now() - interval '1 day';
  -- a car can be held for up to 7 days
  delete from private.reservation_tries where at < now() - interval '8 days';
$$;

-- The RentaKo admin needs a code from their phone too ----------------------------

-- "aal2": this login gave the password and the code. A stolen password alone does nothing.
create or replace function private.only_super_admin() returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_super_admin() then raise exception 'not_allowed'; end if;
  if coalesce(auth.jwt() ->> 'aal', '') <> 'aal2' then raise exception 'needs_code'; end if;
end $$;

-- ID photos are not kept forever ---------------------------------------------------

alter table public.bookings add column id_photo_deleted_at timestamptz;
comment on column public.bookings.id_photo_deleted_at is 'The photo was removed because it was old. See private.id_photo_until';

-- 90 days after the trip, or 7 days after a booking that never became a trip.
-- Never while the renter still has the car. The app and the Privacy Policy name the same days.
create function private.id_photo_until(k public.bookings) returns timestamptz
language sql stable set search_path = '' as $$
  select case k.status
    when 'active' then null
    when 'completed' then coalesce(k.returned_at, k.return_at) + interval '90 days'
    when 'cancelled' then coalesce(k.cancelled_at, k.return_at) + interval '7 days'
    when 'expired' then coalesce(k.hold_expires_at, k.return_at) + interval '7 days'
    else k.return_at + interval '90 days' -- nobody wrote down how it ended
  end
$$;

create function public.old_id_photos(amount int) returns table (booking uuid, path text)
language sql stable security definer set search_path = '' as $$
  select k.id, k.id_photo_path from public.bookings k
  where k.id_photo_path is not null and private.id_photo_until(k) <= now()
  order by k.return_at limit amount
$$;
create function public.id_photos_removed(bookings uuid[]) returns void
language sql security definer set search_path = '' as $$
  update public.bookings k set id_photo_path = null, id_photo_deleted_at = now()
  where k.id = any(bookings) and k.id_photo_path is not null and private.id_photo_until(k) <= now()
$$;

-- Closing a shop ---------------------------------------------------------------------

alter table public.subscriptions
  add column closed_at timestamptz,
  add constraint closed_shops_have_a_date check ((status = 'cancelled') = (closed_at is not null)),
  drop constraint only_locked_has_a_reason,
  add constraint only_locked_has_a_reason check (lock_reason is null or status in ('locked', 'cancelled'));
comment on column public.subscriptions.closed_at is 'The owner closed the shop. 90 days later everything is deleted';

create or replace function private.my_subscription() returns public.subscriptions
language plpgsql security definer set search_path = '' as $$
declare
  s    public.subscriptions;
  shop uuid := (select id from private.my_owned_business_ids() as id limit 1);
begin
  if shop is null then raise exception 'not_allowed'; end if;
  perform private.move_subscriptions(shop);
  select * into strict s from public.subscriptions where business_id = shop for update;
  if s.status = 'cancelled' then raise exception 'shop_closed'; end if;
  if s.lock_reason is not null then raise exception 'locked_by_rentako'; end if;
  return s;
end $$;

create or replace function private.any_subscription(shop uuid) returns public.subscriptions
language plpgsql security definer set search_path = '' as $$
declare
  s public.subscriptions;
begin
  perform private.only_super_admin();
  if shop is null then raise exception 'not_found'; end if;
  perform private.move_subscriptions(shop);
  select * into s from public.subscriptions where business_id = shop for update;
  if not found then raise exception 'not_found'; end if;
  if s.status = 'cancelled' then raise exception 'shop_closed'; end if;
  return s;
end $$;

create function private.own_subscription() returns public.subscriptions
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

-- The booking page goes off at once. Not while renters still count on the shop, or have money coming.
create function public.close_shop() returns void
language plpgsql security definer set search_path = '' as $$
declare
  s public.subscriptions := private.own_subscription();
begin
  if s.status = 'cancelled' then return; end if;
  if exists (select 1 from public.bookings k where k.business_id = s.business_id
             and private.status_now(k) in ('held', 'payment_submitted', 'confirmed', 'active')) then
    raise exception 'has_bookings';
  end if;
  if exists (select 1 from public.bookings k where k.business_id = s.business_id and (
      (k.receipt_sent_at is not null and k.receipt_checked_at is null)
      or (k.status = 'cancelled' and k.refund_due > private.paid(k.id, 'refund'))
      or (k.deposit_returned_at is null and k.security_deposit > 0 and private.paid(k.id, 'deposit') > 0))) then
    raise exception 'owes_renters';
  end if;
  if exists (select 1 from public.invoices where business_id = s.business_id and status = 'unpaid') then
    raise exception 'payment_open';
  end if;
  update public.subscriptions set status = 'cancelled', closed_at = now() where id = s.id;
  delete from public.invites where business_id = s.business_id;
end $$;

-- Goes on where it stopped. When the paid time is over, it opens as locked, and paying opens it.
create function public.reopen_shop() returns void
language plpgsql security definer set search_path = '' as $$
declare
  s public.subscriptions := private.own_subscription();
begin
  if s.status <> 'cancelled' then return; end if;
  update public.subscriptions set closed_at = null, status = (case
    when s.lock_reason is not null then 'locked'
    when s.current_period_end is null and s.trial_ends_at > now() then 'trial'
    when s.current_period_end > now() or s.next_period_paid then 'active'
    else 'locked' end)::public.subscription_status
  where id = s.id;
  perform private.move_subscriptions(s.business_id); -- a month that was paid ahead starts now
end $$;

-- What RentaKo itself earned has to stay for the tax office, also when the shop is gone.
create table private.old_payments (
  shop_name      text not null,
  description    text,
  amount         numeric(12, 2) not null,
  paid_at        timestamptz not null,
  payment_method text,
  external_ref   text,
  deleted_at     timestamptz not null default now()
);
alter table private.old_payments enable row level security;

create function public.shops_to_delete() returns table (shop uuid)
language sql stable security definer set search_path = '' as $$
  select business_id from public.subscriptions where status = 'cancelled' and closed_at <= now() - interval '90 days'
$$;
-- For good. Its files are removed first, by the app.
create function public.delete_shop(shop uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.subscriptions where business_id = shop for update; -- the owner may open it again right now
  if not exists (select 1 from public.shops_to_delete() d where d.shop = delete_shop.shop) then raise exception 'not_allowed'; end if;
  insert into private.old_payments (shop_name, description, amount, paid_at, payment_method, external_ref)
    select b.name, i.description, i.amount, i.paid_at, i.payment_method, i.external_ref
    from public.invoices i join public.businesses b on b.id = i.business_id
    where i.business_id = delete_shop.shop and i.status = 'paid';
  delete from public.date_blocks where business_id = delete_shop.shop;
  delete from public.bookings where business_id = delete_shop.shop;
  delete from public.businesses where id = delete_shop.shop;
end $$;

-- Logins that belong to no shop anymore, or never did, and weren't used for 90 days.
create function public.old_accounts() returns table (account uuid)
language sql stable security definer set search_path = '' as $$
  select u.id from auth.users u
  where not exists (select 1 from public.memberships m where m.user_id = u.id)
    and not exists (select 1 from public.super_admins a where a.user_id = u.id)
    and greatest(u.created_at, u.last_sign_in_at,
                 (select max(s.updated_at) from auth.sessions s where s.user_id = u.id)) <= now() - interval '90 days'
$$;

-- How to reach RentaKo -------------------------------------------------------------

create table private.contact (
  only_one      boolean primary key default true check (only_one),
  messenger_url text check (messenger_url ~ '^https://m\.me/[A-Za-z0-9.-]{2,80}$'),
  email         text check (email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' and char_length(email) <= 254),
  company       text check (char_length(btrim(company)) between 2 and 120),
  address       text check (char_length(btrim(address)) between 5 and 200)
);
comment on table private.contact is 'One row. The RentaKo admin fills it in. Everyone may read it';
alter table private.contact enable row level security;
insert into private.contact default values;

create function public.rentako_contact() returns table (messenger_url text, email text, company text, address text)
language sql stable security definer set search_path = '' as $$
  select messenger_url, email, company, address from private.contact
$$;
create function public.admin_save_contact(new_messenger text, new_email text, new_company text, new_address text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.only_super_admin();
  update private.contact set messenger_url = new_messenger, email = new_email, company = new_company, address = new_address
  where only_one;
end $$;

-- The admin's list: the same as before, and now also when a shop was closed ----------

drop function public.admin_shops(uuid, public.subscription_status, text);
create function public.admin_shops(shop uuid default null, show public.subscription_status default null, typed text default '')
returns table (
  id uuid, name text, slug text, city text, messenger_url text, created_at timestamptz,
  owner_name text, owner_email text, people int, last_used timestamptz, new_bookings int,
  cars int, car_limit int, status public.subscription_status, lock_reason text,
  plan_id text, billing_cycle public.billing_cycle, extra_vehicles int,
  pending_plan_id text, pending_billing_cycle public.billing_cycle, pending_extra_vehicles int, next_period_paid boolean,
  trial_ends_at timestamptz, current_period_end timestamptz, grace_ends_at timestamptz, closed_at timestamptz,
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
    s.trial_ends_at, s.current_period_end, s.grace_ends_at, s.closed_at,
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

-- Who may do what ----------------------------------------------------------------------

revoke execute on function
  public.old_id_photos(int), public.id_photos_removed(uuid[]), public.shops_to_delete(), public.delete_shop(uuid),
  public.old_accounts(), public.close_shop(), public.reopen_shop(), public.rentako_contact(),
  public.admin_save_contact(text, text, text, text), public.admin_shops(uuid, public.subscription_status, text)
from public, anon, authenticated;
grant execute on function
  public.old_id_photos(int), public.id_photos_removed(uuid[]), public.shops_to_delete(), public.delete_shop(uuid),
  public.old_accounts()
to service_role;
grant execute on function public.rentako_contact() to anon, authenticated;
grant execute on function
  public.close_shop(), public.reopen_shop(),
  public.admin_save_contact(text, text, text, text), public.admin_shops(uuid, public.subscription_status, text)
to authenticated;
