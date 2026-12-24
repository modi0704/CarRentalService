-- Phase 3: cars and the plan's car limit.

comment on column public.vehicles.photo_paths    is 'File paths in the vehicle-photos bucket. The first one is the main photo';
comment on column public.vehicles.sample_picture is 'Name of a picture in public/cars. Shown only while there are no photos';

create function private.plate_key(plate text) returns text
language sql immutable strict set search_path = '' as $$ select replace(plate, ' ', '') $$;

alter table public.vehicles
  add constraint car_plate       check (plate_number ~ '^[A-Z0-9]+( [A-Z0-9]+)*$' and char_length(plate_number) between 2 and 12),
  add constraint car_notes       check (char_length(features_notes) <= 500),
  add constraint sensible_prices check (
    self_drive_rate between 1 and 100000 and with_driver_rate between 1 and 100000
    and out_of_town_surcharge <= 100000 and security_deposit <= 1000000),
  add constraint car_photo_count check (cardinality(photo_paths) <= 6),
  -- the first folder is always the shop's own id
  add constraint car_photos_are_own_files check (
    array_position(photo_paths, null) is null
    and array_to_string(photo_paths, ' ') ~
      ('^(' || business_id || '/[a-z0-9-]+\.(jpg|png|webp)( ' || business_id || '/[a-z0-9-]+\.(jpg|png|webp))*)?$'));

-- One plate is one car. This also stops a double tap from adding a car twice.
create unique index vehicles_plate on public.vehicles (business_id, private.plate_key(plate_number))
  where archived_at is null;
create index vehicles_business on public.vehicles (business_id);

-- Who may change cars: everyone in the team, unless the shop is locked or cancelled. ----

create function private.my_working_business_ids() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select m.business_id
  from public.memberships m
  join public.subscriptions s on s.business_id = m.business_id
  where m.user_id = (select auth.uid()) and s.status not in ('locked', 'cancelled')
$$;
grant execute on function private.my_working_business_ids(), private.plate_key(text) to authenticated;

-- Cars are never deleted, only archived, so old bookings keep their car.
-- branch_id is for Premium and comes later.
grant insert (
  business_id, name_model, plate_number, category, transmission, seats, fuel_type,
  self_drive_rate, with_driver_rate, out_of_town_surcharge, security_deposit,
  status, sample_picture, features_notes
) on public.vehicles to authenticated;
grant update (
  name_model, plate_number, category, transmission, seats, fuel_type,
  self_drive_rate, with_driver_rate, out_of_town_surcharge, security_deposit,
  status, sample_picture, features_notes, photo_paths, archived_at
) on public.vehicles to authenticated;

create policy "the team adds cars" on public.vehicles
  for insert to authenticated with check (business_id in (select private.my_working_business_ids()));
create policy "the team changes cars" on public.vehicles
  for update to authenticated
  using (business_id in (select private.my_working_business_ids()))
  with check (business_id in (select private.my_working_business_ids()));

-- The car limit ----------------------------------------------------------------

-- Every car that isn't archived counts, also Maintenance and Hidden. Bringing a
-- car back from the archive is checked like adding one. The row lock makes two
-- people adding a car at the same moment wait for each other.
-- It runs after the row is written, so after the access rules above.
create function private.check_car_limit() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  extra   int;
  plan    text;
  allowed int;
begin
  select plan_id, extra_vehicles into strict plan, extra
    from public.subscriptions where business_id = new.business_id for update;
  select vehicle_limit + extra into allowed from public.plans where id = plan;  -- null = unlimited
  if (select count(*) from public.vehicles where business_id = new.business_id and archived_at is null) > allowed then
    raise exception 'car_limit';
  end if;
  return null;
end $$;

create trigger vehicles_limit_on_add
after insert on public.vehicles
for each row when (new.archived_at is null) execute function private.check_car_limit();
create trigger vehicles_limit_on_bring_back
after update of archived_at on public.vehicles
for each row when (old.archived_at is not null and new.archived_at is null) execute function private.check_car_limit();

-- Archived cars can't be booked or blocked, and a car with a booking that isn't
-- finished can't be archived. ---------------------------------------------------

create function private.check_car_can_be_archived() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.bookings
             where vehicle_id = new.id and status in ('held', 'payment_submitted', 'confirmed', 'active')) then
    raise exception 'car_has_bookings';
  end if;
  return null;
end $$;

create trigger vehicles_no_archive_while_booked
after update of archived_at on public.vehicles
for each row when (old.archived_at is null and new.archived_at is not null)
execute function private.check_car_can_be_archived();

-- "for share" waits for someone who is archiving the car right now.
create function private.check_car_is_in_use() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.vehicles where id = new.vehicle_id and archived_at is null for share;
  if not found then raise exception 'car_archived'; end if;
  return new;
end $$;

create trigger vehicle_busy_not_archived
before insert or update of vehicle_id on private.vehicle_busy
for each row execute function private.check_car_is_in_use();

-- Photos -----------------------------------------------------------------------

-- Each change is one step in the database, so two uploads can't undo each other.
create function public.add_car_photo(car uuid, photo text) returns setof text[]
language sql set search_path = '' as $$
  update public.vehicles set photo_paths = photo_paths || photo where id = car returning photo_paths
$$;
create function public.remove_car_photo(car uuid, photo text) returns setof text[]
language sql set search_path = '' as $$
  update public.vehicles set photo_paths = array_remove(photo_paths, photo)
  where id = car and photo = any(photo_paths) returning photo_paths
$$;
create function public.make_main_car_photo(car uuid, photo text) returns setof text[]
language sql set search_path = '' as $$
  update public.vehicles set photo_paths = photo || array_remove(photo_paths, photo)
  where id = car and photo = any(photo_paths) returning photo_paths
$$;
grant execute on function
  public.add_car_photo(uuid, text), public.remove_car_photo(uuid, text), public.make_main_car_photo(uuid, text)
to authenticated;

create policy "members list their car photos" on storage.objects
  for select to authenticated using (
    bucket_id = 'vehicle-photos'
    and (storage.foldername(name))[1] in (select id::text from private.my_business_ids() as id));
create policy "the team adds car photos" on storage.objects
  for insert to authenticated with check (
    bucket_id = 'vehicle-photos'
    and (storage.foldername(name))[1] in (select id::text from private.my_working_business_ids() as id));
create policy "the team removes car photos" on storage.objects
  for delete to authenticated using (
    bucket_id = 'vehicle-photos'
    and (storage.foldername(name))[1] in (select id::text from private.my_working_business_ids() as id));
