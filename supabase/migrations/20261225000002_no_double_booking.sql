-- No car can be taken twice for the same time.
-- Every live booking and every date block puts one row here. The exclusion
-- constraint makes the database refuse a second row that overlaps, even when
-- two people book at the same moment.

create table private.vehicle_busy (
  id            bigint generated always as identity primary key,
  vehicle_id    uuid not null references public.vehicles (id) on delete cascade,
  booking_id    uuid unique references public.bookings (id) on delete cascade,
  date_block_id uuid unique references public.date_blocks (id) on delete cascade,
  during        tstzrange not null check (not isempty(during)),
  check (num_nonnulls(booking_id, date_block_id) = 1),
  constraint vehicle_already_taken exclude using gist (vehicle_id with =, during with &&)
);
alter table private.vehicle_busy enable row level security;

create function private.sync_booking_busy() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.status in ('held', 'payment_submitted', 'confirmed', 'active') then
    insert into private.vehicle_busy (vehicle_id, booking_id, during)
    values (new.vehicle_id, new.id, tstzrange(new.pickup_at, new.return_at, '[)'))
    on conflict (booking_id) do update set vehicle_id = excluded.vehicle_id, during = excluded.during;
  else
    delete from private.vehicle_busy where booking_id = new.id;
  end if;
  return null;
end $$;

create trigger bookings_sync_busy
after insert or update of status, vehicle_id, pickup_at, return_at on public.bookings
for each row execute function private.sync_booking_busy();

create function private.sync_block_busy() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into private.vehicle_busy (vehicle_id, date_block_id, during)
  values (new.vehicle_id, new.id, tstzrange(new.start_at, new.end_at, '[)'))
  on conflict (date_block_id) do update set vehicle_id = excluded.vehicle_id, during = excluded.during;
  return null;
end $$;

create trigger date_blocks_sync_busy
after insert or update of vehicle_id, start_at, end_at on public.date_blocks
for each row execute function private.sync_block_busy();
