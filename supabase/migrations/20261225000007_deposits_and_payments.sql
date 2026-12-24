-- Phase 5: the security deposit option, payments, cancelling and expiry.

-- Security deposit option ------------------------------------------------------

alter table public.businesses
  add column usual_deposit numeric(10,2) check (usual_deposit between 1 and 1000000);
comment on column public.businesses.usual_deposit is
  'Asked for every car that has no amount of its own. Empty: this shop asks for no deposit';
grant update (usual_deposit) on public.businesses to authenticated;

alter table public.vehicles
  alter column security_deposit drop not null,
  alter column security_deposit drop default;
comment on column public.vehicles.security_deposit is
  'Empty: the shop''s usual deposit. 0: none for this car. Not used while the shop asks for no deposit';

-- Shops that already had deposits keep exactly what they had.
update public.businesses b set usual_deposit = (
  select max(v.security_deposit) from public.vehicles v where v.business_id = b.id and v.security_deposit > 0);
update public.vehicles v set security_deposit = null
  from public.businesses b where b.id = v.business_id and b.usual_deposit is null;

create function private.deposit_for(car public.vehicles, usual numeric) returns numeric
language sql immutable set search_path = '' as $$
  select case when usual is null then 0 else coalesce(car.security_deposit, usual) end
$$;

-- What a booking remembers -----------------------------------------------------

alter table public.bookings
  add column renter_key          uuid not null default gen_random_uuid() unique,
  add column refund_until        timestamptz,
  add column paid_with           public.payment_method,
  add column receipt_sent_at     timestamptz,
  add column receipt_checked_at  timestamptz,
  add column cancelled_at        timestamptz,
  add column cancelled_by        text check (cancelled_by in ('renter', 'shop')),
  add column refund_due          numeric(10,2) not null default 0 check (refund_due >= 0),
  add column deposit_kept        numeric(10,2) not null default 0 check (deposit_kept >= 0),
  add column deposit_kept_reason text,
  add column deposit_returned_at timestamptz,
  add constraint receipt_is_own_file check (receipt_photo_path ~ ('^' || business_id || '/[a-z0-9-]+\.jpg$')),
  add constraint booking_reasons     check (
    char_length(cancelled_reason) between 3 and 200 and char_length(deposit_kept_reason) between 3 and 200),
  add constraint kept_needs_reason   check (deposit_kept = 0 or deposit_kept_reason is not null);

comment on column public.bookings.renter_key          is 'Opens the booking on the renter''s phone. Never shown';
comment on column public.bookings.refund_until        is 'Cancelled by then, the fee goes back. Set when reserving, so a new shop rule doesn''t change old bookings. Empty: no refund';
comment on column public.bookings.receipt_photo_path  is 'File path in the private receipts bucket. Only counts once receipt_sent_at is set';
comment on column public.bookings.refund_due          is 'What the shop has to send back after cancelling';
comment on column public.bookings.deposit_returned_at is 'When the deposit was returned, in full or minus deposit_kept';

update public.bookings k set refund_until = k.pickup_at - make_interval(hours => b.cancel_hours)
  from public.businesses b where b.id = k.business_id and b.cancel_rule = 'refundable_before';

create index bookings_receipt on public.bookings (receipt_photo_path);
create index bookings_to_check on public.bookings (business_id, receipt_sent_at)
  where receipt_sent_at is not null and receipt_checked_at is null;

create function private.paid(booking uuid, kind public.payment_type) returns numeric
language sql stable security definer set search_path = '' as $$
  select coalesce(sum(p.amount), 0) from public.payments p where p.booking_id = booking and p.type = kind
$$;

-- Unpaid bookings run out by themselves ----------------------------------------

-- Wrong tries at opening a booking, so nobody can guess booking numbers.
create table private.wrong_lookups (
  phone    text not null,
  tried_at timestamptz not null default now()
);
create index wrong_lookups_phone on private.wrong_lookups (phone, tried_at);
alter table private.wrong_lookups enable row level security;

create function private.expire_holds() returns void
language sql security definer set search_path = '' as $$
  update public.bookings set status = 'expired' where id in (
    select id from public.bookings where status = 'held' and hold_expires_at <= now() for update skip locked);
  delete from private.wrong_lookups where tried_at < now() - interval '1 day';
$$;

create extension if not exists pg_cron with schema pg_catalog;
select cron.schedule('expire-unpaid-bookings', '*/5 * * * *', 'select private.expire_holds()');
select cron.schedule('clear-job-history', '0 19 * * *',
  $$delete from cron.job_run_details where end_time < now() - interval '7 days'$$);

-- The booking page: same as before, with the shop's deposit option -------------

create or replace function public.shop_cars(shop_slug text) returns table (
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
         v.self_drive_rate, v.with_driver_rate, v.out_of_town_surcharge, private.deposit_for(v, b.usual_deposit),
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

drop function public.reserve_car(text, uuid, timestamptz, timestamptz, public.drive_option, public.trip_scope, text, text, text, text);

-- Reserves a car. Returns the booking number, where to put the ID photo, and the
-- key that opens the booking later. The price comes from the car, never from the
-- renter's phone.
create function public.reserve_car(
  shop_slug text, car uuid, pickup timestamptz, return_time timestamptz,
  drive public.drive_option, trip public.trip_scope, going_to text,
  renter_name text, renter_phone text, renter_contact text default null
) returns table (booking_code text, id_photo text, key uuid)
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

-- The renter's own booking -----------------------------------------------------

drop function public.find_booking(text, text, text);

-- The booking number and the mobile number together give the key. After 10 wrong
-- tries in an hour this phone number has to wait. Returns empty instead of an
-- error when it's wrong, because an error would also undo the counting.
create function public.open_booking(shop_slug text, booking_code text, renter_phone text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  key uuid;
begin
  if renter_phone !~ '^09[0-9]{9}$' then return null; end if;
  perform pg_advisory_xact_lock(hashtextextended(renter_phone, 5));
  if (select count(*) from private.wrong_lookups
      where phone = renter_phone and tried_at > now() - interval '1 hour') >= 10 then
    raise exception 'too_many_tries';
  end if;
  select k.renter_key into key
  from public.bookings k join public.businesses b on b.id = k.business_id
  where b.slug = shop_slug and k.code = booking_code and k.customer_phone = renter_phone;
  if key is null then insert into private.wrong_lookups (phone) values (renter_phone); end if;
  return key;
end $$;

-- Where to pay only shows while there is something to pay.
create function public.my_booking(shop_slug text, key uuid) returns table (
  code text, status public.booking_status, hold_expires_at timestamptz,
  name_model text, category text, photo_paths text[], sample_picture text,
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
         v.name_model, v.category, v.photo_paths, v.sample_picture,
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
  where k.renter_key = key
$$;

-- Sending a receipt takes two steps, so a failed upload changes nothing: first ask
-- where to put the file, then say that it's there. Starting in time is in time,
-- also when the upload is slow, but that only adds a few minutes once.
create function public.start_receipt(key uuid, how public.payment_method) returns text
language plpgsql security definer set search_path = '' as $$
declare
  k    public.bookings;
  file text;
begin
  select * into k from public.bookings where renter_key = key for update;
  if not found then raise exception 'not_found'; end if;
  if k.status = 'expired' or private.is_over(k) then raise exception 'time_ran_out'; end if;
  if k.status <> 'held' then raise exception 'already_done'; end if;
  if how not in ('gcash', 'maya', 'bank') then raise exception 'bad_method'; end if;
  file := k.business_id || '/' || gen_random_uuid() || '.jpg';
  update public.bookings set
    receipt_photo_path = file,
    paid_with = how,
    hold_expires_at = case when k.receipt_photo_path is null
                           then greatest(k.hold_expires_at, now() + interval '3 minutes') else k.hold_expires_at end
  where id = k.id;
  return file;
end $$;

create function private.waits_for_receipt(file text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.bookings k
                 where k.receipt_photo_path = file and k.status = 'held' and not private.is_over(k))
$$;
grant execute on function private.waits_for_receipt(text) to anon, authenticated;

create policy "renters add the receipt of their unpaid booking" on storage.objects
  for insert to anon, authenticated with check (
    bucket_id = 'receipts' and private.waits_for_receipt(name));

-- From here on the time to pay doesn't count anymore. The shop looks at the receipt.
create function public.finish_receipt(key uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  k public.bookings;
begin
  select * into k from public.bookings where renter_key = key for update;
  if not found then raise exception 'not_found'; end if;
  if k.status = 'payment_submitted' then return; end if;
  if k.status = 'expired' or private.is_over(k) then raise exception 'time_ran_out'; end if;
  if k.status <> 'held' then raise exception 'already_done'; end if;
  if not exists (select 1 from storage.objects o where o.bucket_id = 'receipts' and o.name = k.receipt_photo_path) then
    raise exception 'no_receipt';
  end if;
  update public.bookings set status = 'payment_submitted', receipt_sent_at = now() where id = k.id;
end $$;

-- Cancelling -------------------------------------------------------------------

-- What was already paid for the rent itself always goes back.
create function private.cancel(k public.bookings, by_whom text, why text, give_back_fee boolean) returns void
language sql security definer set search_path = '' as $$
  update public.bookings set
    status = 'cancelled', cancelled_at = now(), cancelled_by = by_whom, cancelled_reason = why,
    refund_due = private.paid(k.id, 'balance')
      + case when give_back_fee and k.status in ('payment_submitted', 'confirmed') then k.reservation_fee else 0 end
  where id = k.id
$$;

create function public.cancel_my_booking(key uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  k public.bookings;
begin
  select * into k from public.bookings where renter_key = key for update;
  if not found then raise exception 'not_found'; end if;
  if k.status = 'cancelled' then return; end if;
  if k.status not in ('held', 'payment_submitted', 'confirmed') or private.is_over(k) then
    raise exception 'already_done';
  end if;
  if k.pickup_at <= now() then raise exception 'too_late'; end if;
  perform private.cancel(k, 'renter', null, coalesce(k.refund_until >= now(), false));
end $$;

-- What the shop's team does ----------------------------------------------------

-- Finds and locks a booking of the person's own shop, so two people can't do the
-- same thing twice. A locked shop can look but not change anything.
create function private.team_booking(booking uuid) returns public.bookings
language plpgsql security definer set search_path = '' as $$
declare
  k public.bookings;
begin
  select * into k from public.bookings
  where id = booking and business_id in (select private.my_business_ids()) for update;
  if not found then raise exception 'not_found'; end if;
  if k.business_id not in (select private.my_working_business_ids()) then raise exception 'shop_locked'; end if;
  return k;
end $$;

-- "Did the reservation fee arrive?" Works for a receipt, and also without one, when
-- the renter showed the payment another way or was a little late.
create function public.check_fee(
  booking uuid, arrived boolean, how public.payment_method default null, why text default null
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  k          public.bookings := private.team_booking(booking);
  to_check   boolean := k.receipt_sent_at is not null and k.receipt_checked_at is null;
  method     public.payment_method := coalesce(how, k.paid_with);
begin
  if not arrived then
    if not to_check then raise exception 'already_done'; end if;
    update public.bookings set receipt_checked_at = now(), refund_due = 0 where id = k.id;
    if k.status = 'payment_submitted' then perform private.cancel(k, 'shop', btrim(why), false); end if;
    return;
  end if;

  if k.status in ('held', 'expired', 'payment_submitted') then
    if k.return_at <= now() then raise exception 'too_late'; end if;
    perform private.expire_holds(); -- other unpaid bookings must not stand in the way
    begin
      update public.bookings set status = 'confirmed' where id = k.id;
    exception when exclusion_violation then
      raise exception 'car_taken';
    end;
  elsif not (k.status = 'cancelled' and to_check) then
    raise exception 'already_done';
  end if;

  if method is null or method = 'gateway' then raise exception 'bad_method'; end if;
  update public.bookings set receipt_checked_at = now(), paid_with = method where id = k.id;
  if k.reservation_fee > 0 then
    insert into public.payments (booking_id, type, method, amount, recorded_by)
    values (k.id, 'reservation_fee', method, k.reservation_fee, (select auth.uid()));
  end if;
end $$;

create function public.cancel_booking(booking uuid, why text, give_back_fee boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  k public.bookings := private.team_booking(booking);
begin
  if k.status not in ('held', 'confirmed') then raise exception 'already_done'; end if;
  perform private.cancel(k, 'shop', btrim(why), coalesce(give_back_fee, false));
end $$;

-- The amount can't be more than what is still open, so a double tap can't record
-- the same money twice.
create function public.record_payment(
  booking uuid, kind public.payment_type, how public.payment_method, amount numeric
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  k         public.bookings := private.team_booking(booking);
  still_due numeric := 0;
begin
  if how is null or how = 'gateway' then raise exception 'bad_method'; end if;
  if kind = 'balance' and k.status in ('confirmed', 'active', 'completed') then
    still_due := k.grand_total - private.paid(k.id, 'reservation_fee') - private.paid(k.id, 'balance');
  elsif kind = 'deposit' and k.status in ('confirmed', 'active') and k.deposit_returned_at is null then
    still_due := k.security_deposit - private.paid(k.id, 'deposit');
  elsif kind = 'refund' and k.status = 'cancelled' and (k.receipt_sent_at is null or k.receipt_checked_at is not null) then
    still_due := k.refund_due - private.paid(k.id, 'refund');
  end if;
  if still_due <= 0 then raise exception 'already_done'; end if;
  if amount is null or amount <= 0 or amount > still_due then raise exception 'too_much'; end if;
  insert into public.payments (booking_id, type, method, amount, recorded_by)
  values (k.id, kind, how, amount, (select auth.uid()));
end $$;

create function public.return_deposit(booking uuid, how public.payment_method, kept numeric default 0, why text default null)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  k       public.bookings := private.team_booking(booking);
  in_hand numeric := private.paid(k.id, 'deposit');
begin
  if in_hand = 0 or k.deposit_returned_at is not null then raise exception 'already_done'; end if;
  if how is null or how = 'gateway' then raise exception 'bad_method'; end if;
  if kept is null or kept < 0 or kept > in_hand then raise exception 'too_much'; end if;
  update public.bookings set
    deposit_kept = kept, deposit_returned_at = now(),
    deposit_kept_reason = case when kept > 0 then btrim(why) end
  where id = k.id;
  if kept < in_hand then
    insert into public.payments (booking_id, type, method, amount, recorded_by)
    values (k.id, 'deposit_refund', how, in_hand - kept, (select auth.uid()));
  end if;
end $$;

-- For mistakes. The reservation fee stays: it is what confirmed the booking.
create function public.undo_payment(payment uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  p public.payments;
  k public.bookings;
begin
  select * into p from public.payments where id = payment;
  if not found then raise exception 'not_found'; end if;
  k := private.team_booking(p.booking_id);
  if not (p.type = 'refund'
          or p.type = 'balance' and k.status <> 'cancelled'
          or p.type = 'deposit' and k.deposit_returned_at is null) then
    raise exception 'already_done';
  end if;
  delete from public.payments where id = p.id;
end $$;

create function public.undo_deposit_return(booking uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  k public.bookings := private.team_booking(booking);
begin
  delete from public.payments where booking_id = k.id and type = 'deposit_refund';
  update public.bookings set deposit_kept = 0, deposit_kept_reason = null, deposit_returned_at = null where id = k.id;
end $$;

grant execute on function
  public.reserve_car(text, uuid, timestamptz, timestamptz, public.drive_option, public.trip_scope, text, text, text, text),
  public.open_booking(text, text, text), public.my_booking(text, uuid),
  public.start_receipt(uuid, public.payment_method), public.finish_receipt(uuid), public.cancel_my_booking(uuid)
to anon, authenticated;

grant execute on function
  public.check_fee(uuid, boolean, public.payment_method, text), public.cancel_booking(uuid, text, boolean),
  public.record_payment(uuid, public.payment_type, public.payment_method, numeric),
  public.return_deposit(uuid, public.payment_method, numeric, text),
  public.undo_payment(uuid), public.undo_deposit_return(uuid)
to authenticated;
