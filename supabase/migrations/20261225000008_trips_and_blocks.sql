-- Phase 6: pickup, return, blocked dates, and what the Home screen and lists show.

alter table public.bookings
  add column picked_up_at timestamptz,
  add column returned_at  timestamptz,
  add constraint booking_notes check (char_length(admin_notes) between 1 and 1000);
comment on column public.bookings.admin_notes is 'Only for the shop''s team. The renter never sees it';

alter table public.date_blocks
  add constraint block_notes check (char_length(notes) between 1 and 200);

-- A car can only be on one trip at a time.
create unique index bookings_one_trip_per_car on public.bookings (vehicle_id) where status = 'active';

-- Same as before, but a car that is picked up early is busy from that moment.
create or replace function private.sync_booking_busy() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.status in ('held', 'payment_submitted', 'confirmed', 'active') then
    insert into private.vehicle_busy (vehicle_id, booking_id, during)
    values (new.vehicle_id, new.id, tstzrange(least(new.pickup_at, new.picked_up_at), new.return_at, '[)'))
    on conflict (booking_id) do update set vehicle_id = excluded.vehicle_id, during = excluded.during;
  else
    delete from private.vehicle_busy where booking_id = new.id;
  end if;
  return null;
end $$;

-- Pickup and return ------------------------------------------------------------

-- Records everything that is still open of one kind. Without a method it isn't
-- paid yet, and the shop can record it later.
create function private.receive_rest(k public.bookings, kind public.payment_type, how public.payment_method) returns void
language plpgsql security definer set search_path = '' as $$
declare
  due numeric := case kind
    when 'balance' then k.grand_total - private.paid(k.id, 'reservation_fee') - private.paid(k.id, 'balance')
    when 'deposit' then k.security_deposit - private.paid(k.id, 'deposit') end;
begin
  if how is not null and due > 0 then perform public.record_payment(k.id, kind, how, due); end if;
end $$;

create function public.start_trip(
  booking uuid, paid_how public.payment_method default null, deposit_how public.payment_method default null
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
  perform private.receive_rest(k, 'balance', paid_how);
  if k.deposit_returned_at is null then perform private.receive_rest(k, 'deposit', deposit_how); end if;
end $$;

-- The deposit can also go back later, for example after checking the car.
create function public.end_trip(
  booking uuid, paid_how public.payment_method default null,
  deposit_how public.payment_method default null, kept numeric default 0, why text default null
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  k public.bookings := private.team_booking(booking);
begin
  if k.status <> 'active' then raise exception 'already_done'; end if;
  update public.bookings set status = 'completed', returned_at = now() where id = k.id;
  perform private.receive_rest(k, 'balance', paid_how);
  if deposit_how is not null and k.deposit_returned_at is null and private.paid(k.id, 'deposit') > 0 then
    perform public.return_deposit(k.id, deposit_how, kept, why);
  end if;
end $$;

-- For a tap by mistake. Payments that were recorded stay. They have their own undo.
create function public.undo_trip_step(booking uuid, was public.booking_status) returns void
language plpgsql security definer set search_path = '' as $$
declare
  k public.bookings := private.team_booking(booking);
begin
  if k.status <> was or was not in ('active', 'completed') then raise exception 'already_done'; end if;
  if was = 'active' then
    update public.bookings set status = 'confirmed', picked_up_at = null where id = k.id;
    return;
  end if;
  perform private.expire_holds();
  update public.bookings set status = 'active', returned_at = null where id = k.id;
exception
  when unique_violation then raise exception 'car_is_out';
  when exclusion_violation then raise exception 'car_taken';
end $$;

create function public.save_booking_note(booking uuid, note text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  k public.bookings := private.team_booking(booking);
begin
  update public.bookings set admin_notes = nullif(btrim(note), '') where id = k.id;
end $$;

-- A car that isn't back on time can't be booked for the next 24 hours, up to its
-- next booking. Goes on until the shop says that the car returned.
create function private.keep_late_cars() returns void
language plpgsql security definer set search_path = '' as $$
declare
  late record;
begin
  for late in
    select b.id, b.vehicle_id, b.during
    from private.vehicle_busy b join public.bookings k on k.id = b.booking_id
    where k.status = 'active' and k.return_at <= now()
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
select cron.schedule('keep-late-cars', '*/5 * * * *', 'select private.keep_late_cars()');

-- Blocked dates ----------------------------------------------------------------

create function public.block_dates(
  car uuid, block_from timestamptz, block_until timestamptz, why text, note text default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v    public.vehicles;
  made uuid;
begin
  -- the same lock as in reserve_car, so a renter and the shop can't cross
  select * into v from public.vehicles
  where id = car and business_id in (select private.my_business_ids()) for no key update;
  if not found then raise exception 'not_found'; end if;
  if v.business_id not in (select private.my_working_business_ids()) then raise exception 'shop_locked'; end if;
  if v.archived_at is not null then raise exception 'car_archived'; end if;
  if block_from is null or block_until is null or block_until <= greatest(block_from, now())
     or block_until > block_from + interval '90 days' or block_from > now() + interval '1 year' then
    raise exception 'bad_dates';
  end if;
  perform private.expire_holds();
  begin
    insert into public.date_blocks (business_id, vehicle_id, start_at, end_at, reason, notes)
    values (v.business_id, v.id, block_from, block_until, why, nullif(btrim(note), '')) returning id into made;
  exception when exclusion_violation then
    raise exception 'car_taken';
  end;
  return made;
end $$;

create function public.unblock_dates(block uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  b public.date_blocks;
begin
  select * into b from public.date_blocks
  where id = block and business_id in (select private.my_business_ids()) for update;
  if not found then raise exception 'already_done'; end if;
  if b.business_id not in (select private.my_working_business_ids()) then raise exception 'shop_locked'; end if;
  delete from public.date_blocks where id = b.id;
end $$;

-- Lists ------------------------------------------------------------------------

-- An unpaid booking whose time ran out counts as expired, also when the job that
-- marks it is a little behind.
create function private.status_now(k public.bookings) returns public.booking_status
language sql stable set search_path = '' as $$
  select case when private.is_over(k) then 'expired' else k.status end
$$;

-- "Peña, 0917-123" becomes "pena0917123", so spaces, dashes and accents don't matter.
create function private.plain(words text) returns text
language sql immutable set search_path = '' as $$
  select regexp_replace(translate(lower(words), 'ñáàâéèêíìóòôúùü', 'naaaeeeiiooouuu'), '[^a-z0-9]', '', 'g')
$$;

-- Every typed word must be in the renter's name, mobile number, booking number, car or plate.
-- What happens next comes first for pickups and returns. The rest is newest first.
create function public.find_bookings(shop uuid, show public.booking_status default null, typed text default '')
returns setof public.bookings
language sql stable security definer set search_path = '' as $$
  select k.*
  from public.bookings k
  join public.vehicles v on v.id = k.vehicle_id
  cross join lateral (select private.plain(concat(k.customer_name, k.customer_phone, k.code, v.name_model, v.plate_number))) as t (words)
  where k.business_id = shop and shop in (select private.my_business_ids())
    and (show is null or private.status_now(k) = show)
    and not exists (select 1 from regexp_split_to_table(typed, '\s+') as word where strpos(t.words, private.plain(word)) = 0)
  order by case show when 'confirmed' then k.pickup_at when 'active' then k.return_at end, k.created_at desc, k.id
$$;

create function public.count_bookings(shop uuid) returns table (status public.booking_status, bookings int)
language sql stable security definer set search_path = '' as $$
  select private.status_now(k), count(*)::int
  from public.bookings k
  where k.business_id = shop and shop in (select private.my_business_ids())
  group by 1
$$;

-- Bookings with something still open: a receipt to check, a refund to send, or
-- after the trip a deposit to give back or money to collect.
create function public.open_matters(shop uuid) returns setof public.bookings
language sql stable security definer set search_path = '' as $$
  select k.*
  from public.bookings k
  where k.business_id = shop and shop in (select private.my_business_ids()) and (
    (k.receipt_sent_at is not null and k.receipt_checked_at is null)
    or (k.status = 'cancelled' and k.refund_due > 0 and k.refund_due > private.paid(k.id, 'refund'))
    or (k.status = 'completed' and (
      (k.deposit_returned_at is null and k.security_deposit > 0 and private.paid(k.id, 'deposit') > 0)
      or k.grand_total > private.paid(k.id, 'reservation_fee') + private.paid(k.id, 'balance'))))
$$;

-- Rent and fees received minus refunds, per month in Manila time. Deposits aren't income.
create function public.monthly_income(shop uuid, months int default 2) returns table (month date, amount numeric)
language sql stable security definer set search_path = '' as $$
  select m.month::date, coalesce(sum(case p.type when 'refund' then -p.amount else p.amount end), 0)
  from generate_series(0, least(months, 24) - 1) as back
  cross join lateral (select date_trunc('month', now() at time zone 'Asia/Manila') - make_interval(months => back)) as m (month)
  left join (public.payments p join public.bookings k on k.id = p.booking_id and k.business_id = shop)
    on p.type in ('reservation_fee', 'balance', 'refund')
    and p.created_at >= m.month at time zone 'Asia/Manila'
    and p.created_at < (m.month + interval '1 month') at time zone 'Asia/Manila'
  where shop in (select private.my_business_ids())
  group by m.month
  order by m.month desc
$$;

grant execute on function
  public.start_trip(uuid, public.payment_method, public.payment_method),
  public.end_trip(uuid, public.payment_method, public.payment_method, numeric, text),
  public.undo_trip_step(uuid, public.booking_status), public.save_booking_note(uuid, text),
  public.block_dates(uuid, timestamptz, timestamptz, text, text), public.unblock_dates(uuid),
  public.find_bookings(uuid, public.booking_status, text), public.count_bookings(uuid),
  public.open_matters(uuid), public.monthly_income(uuid, int)
to authenticated;
