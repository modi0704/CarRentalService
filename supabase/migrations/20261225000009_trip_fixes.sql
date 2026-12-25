-- Fixes after a second round of testing on Phase 6.

-- Late cars --------------------------------------------------------------------

-- Same as before, but for one car, or for all of them. "Skip" is a booking to leave alone.
drop function private.keep_late_cars();
create function private.keep_late_cars(car uuid default null, skip uuid default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  late record;
begin
  for late in
    select b.id, b.vehicle_id, b.during
    from private.vehicle_busy b join public.bookings k on k.id = b.booking_id
    where k.status = 'active' and k.return_at <= now() and (car is null or b.vehicle_id = car) and (skip is null or k.id <> skip)
  loop
    begin
      update private.vehicle_busy set during = tstzrange(lower(late.during), greatest(upper(late.during), least(
        now() + interval '1 day',
        (select min(lower(o.during)) from private.vehicle_busy o
         where o.vehicle_id = late.vehicle_id and o.id <> late.id and lower(o.during) >= upper(late.during)))))
      where id = late.id;
    exception when exclusion_violation then
      null; -- someone took the time just now, so there is nothing to keep
    end;
  end loop;
end $$;

-- The job runs every 5 minutes. Without this, a renter could take a late car in between.
create function private.keep_late_car_first() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform private.keep_late_cars(new.vehicle_id, new.booking_id);
  return new;
end $$;
create trigger vehicle_busy_late_car_first before insert on private.vehicle_busy
for each row execute function private.keep_late_car_first();

-- Pickup and return --------------------------------------------------------------

-- The amount is the one the shop saw on its screen. If it changed in the meantime,
-- for example on another phone, nothing is recorded.
drop function private.receive_rest(public.bookings, public.payment_type, public.payment_method);
create function private.receive_rest(
  k public.bookings, kind public.payment_type, how public.payment_method, seen numeric
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  due numeric := case kind
    when 'balance' then k.grand_total - private.paid(k.id, 'reservation_fee') - private.paid(k.id, 'balance')
    when 'deposit' then case when k.deposit_returned_at is null then k.security_deposit - private.paid(k.id, 'deposit') else 0 end
  end;
begin
  if how is null then return; end if; -- not paid yet
  if due is distinct from seen then raise exception 'amount_changed'; end if;
  if due > 0 then perform public.record_payment(k.id, kind, how, due); end if;
end $$;

drop function public.start_trip(uuid, public.payment_method, public.payment_method);
create function public.start_trip(
  booking uuid,
  paid_how public.payment_method default null, paid numeric default null,
  deposit_how public.payment_method default null, deposit numeric default null
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  k public.bookings := private.team_booking(booking);
begin
  if k.status <> 'confirmed' then raise exception 'already_done'; end if;
  perform private.expire_holds(); -- unpaid bookings must not stand in the way of an early pickup
  begin
    update public.bookings set status = 'active', picked_up_at = now() where id = k.id;
  exception
    when unique_violation then raise exception 'car_is_out';
    when exclusion_violation then raise exception 'car_taken';
  end;
  perform private.receive_rest(k, 'balance', paid_how, paid);
  perform private.receive_rest(k, 'deposit', deposit_how, deposit);
end $$;

drop function public.end_trip(uuid, public.payment_method, public.payment_method, numeric, text);
create function public.end_trip(
  booking uuid,
  paid_how public.payment_method default null, paid numeric default null,
  deposit_how public.payment_method default null, deposit numeric default null, kept numeric default 0, why text default null
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  k       public.bookings := private.team_booking(booking);
  in_hand numeric := case when k.deposit_returned_at is null then private.paid(k.id, 'deposit') else 0 end;
begin
  if k.status <> 'active' then raise exception 'already_done'; end if;
  update public.bookings set status = 'completed', returned_at = now() where id = k.id;
  perform private.receive_rest(k, 'balance', paid_how, paid);
  if deposit_how is not null then
    if in_hand is distinct from deposit then raise exception 'amount_changed'; end if;
    if in_hand > 0 then perform public.return_deposit(k.id, deposit_how, kept, why); end if;
  end if;
end $$;

create or replace function public.undo_trip_step(booking uuid, was public.booking_status) returns void
language plpgsql security definer set search_path = '' as $$
declare
  k public.bookings := private.team_booking(booking);
begin
  if was is null or k.status <> was or was not in ('active', 'completed') then raise exception 'already_done'; end if;
  if was = 'active' then
    update public.bookings set status = 'confirmed', picked_up_at = null where id = k.id;
    return;
  end if;
  perform private.expire_holds();
  update public.bookings set status = 'active', returned_at = null where id = k.id;
  perform private.keep_late_cars(k.vehicle_id);
exception
  when unique_violation then raise exception 'car_is_out';
  when exclusion_violation then raise exception 'car_taken';
end $$;

-- Search -------------------------------------------------------------------------

-- Every typed word must be in one of these: the renter's name, mobile number, booking
-- number, car or plate. "+63 917..." is the same number as "0917...".
create or replace function public.find_bookings(shop uuid, show public.booking_status default null, typed text default '')
returns setof public.bookings
language sql stable security definer set search_path = '' as $$
  select k.*
  from public.bookings k
  join public.vehicles v on v.id = k.vehicle_id
  cross join lateral (select concat_ws(' ', private.plain(k.customer_name), private.plain(k.customer_phone),
    private.plain(k.code), private.plain(v.name_model), private.plain(v.plate_number))) as t (words)
  where k.business_id = shop and shop in (select private.my_business_ids())
    and (show is null or private.status_now(k) = show)
    and not exists (
      select 1 from regexp_split_to_table(regexp_replace(typed, '(\+63[\s-]*|\m63(?=9\d{9}\M))', '0', 'g'), '\s+') as word
      where strpos(t.words, private.plain(word)) = 0)
  order by case show when 'confirmed' then k.pickup_at when 'active' then k.return_at end, k.created_at desc, k.id
$$;

-- Same as before, but a deposit must also go back when the booking was cancelled.
create or replace function public.open_matters(shop uuid) returns setof public.bookings
language sql stable security definer set search_path = '' as $$
  select k.*
  from public.bookings k
  where k.business_id = shop and shop in (select private.my_business_ids()) and (
    (k.receipt_sent_at is not null and k.receipt_checked_at is null)
    or (k.status = 'cancelled' and k.refund_due > 0 and k.refund_due > private.paid(k.id, 'refund'))
    or (k.status in ('completed', 'cancelled')
        and k.deposit_returned_at is null and k.security_deposit > 0 and private.paid(k.id, 'deposit') > 0)
    or (k.status = 'completed'
        and k.grand_total > private.paid(k.id, 'reservation_fee') + private.paid(k.id, 'balance')))
$$;

grant execute on function
  public.start_trip(uuid, public.payment_method, numeric, public.payment_method, numeric),
  public.end_trip(uuid, public.payment_method, numeric, public.payment_method, numeric, numeric, text)
to authenticated;
