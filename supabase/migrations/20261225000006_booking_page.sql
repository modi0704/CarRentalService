-- Phase 4: the public booking page.
-- Renters have no account. They never touch a table: everything goes through the
-- functions below, which show only what a renter may see and work out the price
-- themselves.

alter table public.bookings
  add constraint booking_name        check (char_length(btrim(customer_name)) between 2 and 80),
  add constraint booking_mobile      check (customer_phone ~ '^09[0-9]{9}$'),
  add constraint booking_contact     check (char_length(customer_social_or_email) between 3 and 120),
  add constraint booking_destination check (char_length(btrim(destination)) between 2 and 120),
  -- the first folder is always the shop's own id
  add constraint id_photo_is_own_file check (id_photo_path ~ ('^' || business_id || '/[a-z0-9-]+\.jpg$'));

comment on column public.bookings.id_photo_path is 'File path in the private renter-ids bucket';

-- What renters see -------------------------------------------------------------

-- Payment details stay out of here. Only someone with a booking needs them.
create function public.shop_page(shop_slug text) returns table (
  name text, logo_url text, base_city text, messenger_url text,
  reservation_fee_type public.reservation_fee_type, reservation_fee_value numeric, hold_hours int,
  cancel_rule public.cancel_rule, cancel_hours int, takes_bookings boolean
)
language sql stable security definer set search_path = '' as $$
  select b.name, b.logo_url, b.base_city, b.messenger_url,
         b.reservation_fee_type, b.reservation_fee_value, b.hold_hours,
         b.cancel_rule, b.cancel_hours, s.status <> 'locked'
  from public.businesses b
  join public.subscriptions s on s.business_id = b.id
  where b.slug = shop_slug and s.status <> 'cancelled'
$$;

-- An unpaid booking whose time ran out no longer keeps the car, even when the
-- clean-up job hasn't marked it yet.
create function private.is_over(b public.bookings) returns boolean
language sql stable set search_path = '' as $$
  select coalesce(b.status = 'held' and b.hold_expires_at <= now(), false)
$$;

-- Busy times that touch each other are joined into one, and nothing says why a
-- car is busy, so nobody can read other renters' bookings from it.
create function public.shop_cars(shop_slug text) returns table (
  id uuid, name_model text, plate_ending text, category text, transmission text, seats int, fuel_type text,
  self_drive_rate numeric, with_driver_rate numeric, out_of_town_surcharge numeric, security_deposit numeric,
  in_maintenance boolean, photo_paths text[], sample_picture text, features_notes text,
  busy_from timestamptz[], busy_until timestamptz[]
)
language sql stable security definer set search_path = '' as $$
  select v.id, v.name_model,
         -- only when the shop has two of the same car
         case when count(*) over (partition by lower(btrim(v.name_model))) > 1
              then right(private.plate_key(v.plate_number), 3) end,
         v.category, v.transmission, v.seats, v.fuel_type,
         v.self_drive_rate, v.with_driver_rate, v.out_of_town_surcharge, v.security_deposit,
         v.status = 'maintenance', v.photo_paths, v.sample_picture, v.features_notes,
         busy.starts, busy.ends
  from public.businesses b
  join public.subscriptions s on s.business_id = b.id and s.status not in ('locked', 'cancelled')
  join public.vehicles v on v.business_id = b.id and v.archived_at is null and v.status <> 'hidden'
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

-- Reserving --------------------------------------------------------------------

-- "RK-2026-4821". Gets longer by itself when the short numbers run out.
create function private.new_booking_code(attempt int) returns text
language sql volatile set search_path = '' as $$
  select 'RK-' || to_char(now() at time zone 'Asia/Manila', 'YYYY') || '-'
    || floor(power(10, 3 + attempt / 4) * (1 + 9 * random()))::bigint
$$;

-- Reserves a car and returns the booking number, and where to put the ID photo.
-- The price comes from the car, never from the renter's phone.
create function public.reserve_car(
  shop_slug text, car uuid, pickup timestamptz, return_time timestamptz,
  drive public.drive_option, trip public.trip_scope, going_to text,
  renter_name text, renter_phone text, renter_contact text default null
) returns table (booking_code text, id_photo text)
language plpgsql security definer set search_path = '' as $$
declare
  shop    public.businesses;
  v       public.vehicles;
  rate    numeric;
  days    int;
  rent    numeric;
  extra   numeric;
  fee     numeric;
  clashed text;
begin
  select b.* into shop
  from public.businesses b
  join public.subscriptions s on s.business_id = b.id and s.status not in ('locked', 'cancelled')
  where b.slug = shop_slug;
  if not found then raise exception 'shop_closed'; end if;

  if pickup is null or return_time is null or return_time <= pickup
     or return_time > pickup + interval '90 days' or pickup > now() + interval '1 year' then
    raise exception 'bad_dates';
  end if;
  if pickup < now() + interval '2 hours' then raise exception 'too_soon'; end if;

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
  for attempt in 0..39 loop
    booking_code := private.new_booking_code(attempt);
    begin
      insert into public.bookings (
        code, business_id, vehicle_id, customer_name, customer_phone, customer_social_or_email,
        drive_option, trip_scope, destination, pickup_at, return_at, total_days,
        base_rent_total, surcharge_total, grand_total, security_deposit, reservation_fee,
        status, hold_expires_at, id_photo_path
      ) values (
        booking_code, shop.id, v.id, btrim(renter_name), renter_phone, renter_contact,
        drive, trip, btrim(going_to), pickup, return_time, days,
        rent, extra, rent + extra, v.security_deposit, least(fee, rent + extra),
        'held', least(now() + make_interval(hours => shop.hold_hours), pickup - interval '1 hour'), id_photo
      );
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

-- The ID photo -----------------------------------------------------------------

-- A renter may add exactly one file: the ID photo of the booking they just made.
-- Its name is random and only the website that made the booking knows it.
create function private.waits_for_id_photo(file text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.bookings
    where id_photo_path = file and status = 'held' and created_at > now() - interval '10 minutes')
$$;
grant usage on schema private to anon;
grant execute on function private.waits_for_id_photo(text) to anon, authenticated;
create index bookings_id_photo on public.bookings (id_photo_path);

create policy "renters add the ID photo of their new booking" on storage.objects
  for insert to anon, authenticated with check (
    bucket_id = 'renter-ids' and private.waits_for_id_photo(name));

-- When the photo didn't arrive, the booking goes away again and the car is free.
create function public.undo_reservation(id_photo text) returns void
language sql security definer set search_path = '' as $$
  delete from public.bookings b
  where b.id_photo_path = id_photo and private.waits_for_id_photo(id_photo)
    and not exists (select 1 from storage.objects o where o.bucket_id = 'renter-ids' and o.name = id_photo)
$$;

-- After reserving --------------------------------------------------------------

-- Needs the booking number and the mobile number together.
create function public.find_booking(shop_slug text, booking_code text, renter_phone text) returns table (
  code text, status public.booking_status, hold_expires_at timestamptz,
  name_model text, category text, photo_paths text[], sample_picture text,
  drive_option public.drive_option, trip_scope public.trip_scope, destination text,
  pickup_at timestamptz, return_at timestamptz, total_days int,
  base_rent_total numeric, surcharge_total numeric, grand_total numeric,
  security_deposit numeric, reservation_fee numeric
)
language sql stable security definer set search_path = '' as $$
  select k.code, case when private.is_over(k) then 'expired' else k.status end, k.hold_expires_at,
         v.name_model, v.category, v.photo_paths, v.sample_picture,
         k.drive_option, k.trip_scope, k.destination, k.pickup_at, k.return_at, k.total_days,
         k.base_rent_total, k.surcharge_total, k.grand_total, k.security_deposit, k.reservation_fee
  from public.bookings k
  join public.businesses b on b.id = k.business_id and b.slug = shop_slug
  join public.vehicles v on v.id = k.vehicle_id
  where k.code = booking_code and k.customer_phone = renter_phone
$$;

grant execute on function
  public.shop_page(text), public.shop_cars(text),
  public.reserve_car(text, uuid, timestamptz, timestamptz, public.drive_option, public.trip_scope, text, text, text, text),
  public.undo_reservation(text), public.find_booking(text, text, text)
to anon, authenticated;
