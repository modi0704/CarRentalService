-- Who can see what. Every table has Row Level Security.
-- For now the website can only READ. Each later phase adds the writes it
-- needs together with their checks (for example, the vehicle limit).

create function private.my_business_ids() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select business_id from public.memberships where user_id = (select auth.uid())
$$;

create function private.my_owned_business_ids() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select business_id from public.memberships where user_id = (select auth.uid()) and role = 'owner'
$$;

grant usage on schema private to authenticated;
grant execute on function private.my_business_ids(), private.my_owned_business_ids() to authenticated;

alter table public.plans         enable row level security;
alter table public.businesses    enable row level security;
alter table public.branches      enable row level security;
alter table public.memberships   enable row level security;
alter table public.subscriptions enable row level security;
alter table public.invoices      enable row level security;
alter table public.vehicles      enable row level security;
alter table public.bookings      enable row level security;
alter table public.payments      enable row level security;
alter table public.date_blocks   enable row level security;

revoke all on all tables in schema public from anon, authenticated;
grant select on all tables in schema public to authenticated;
grant select on public.plans to anon;
grant all on all tables in schema public to service_role;

create policy "anyone can read plans" on public.plans
  for select to anon, authenticated using (true);
create policy "members read their shop" on public.businesses
  for select to authenticated using (id in (select private.my_business_ids()));
create policy "members read their branches" on public.branches
  for select to authenticated using (business_id in (select private.my_business_ids()));
create policy "members read their team" on public.memberships
  for select to authenticated using (business_id in (select private.my_business_ids()));
create policy "members read their subscription" on public.subscriptions
  for select to authenticated using (business_id in (select private.my_business_ids()));
create policy "owners read their invoices" on public.invoices
  for select to authenticated using (business_id in (select private.my_owned_business_ids()));
create policy "members read their vehicles" on public.vehicles
  for select to authenticated using (business_id in (select private.my_business_ids()));
create policy "members read their bookings" on public.bookings
  for select to authenticated using (business_id in (select private.my_business_ids()));
create policy "members read their payments" on public.payments
  for select to authenticated using (booking_id in (
    select id from public.bookings where business_id in (select private.my_business_ids())));
create policy "members read their date blocks" on public.date_blocks
  for select to authenticated using (business_id in (select private.my_business_ids()));

-- Files. The first folder of every path is the shop's id.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('vehicle-photos', 'vehicle-photos', true,  5242880,  array['image/jpeg', 'image/png', 'image/webp']),
  ('shop-assets',    'shop-assets',    true,  5242880,  array['image/jpeg', 'image/png', 'image/webp']),
  ('renter-ids',     'renter-ids',     false, 10485760, array['image/jpeg', 'image/png', 'image/webp']),
  ('receipts',       'receipts',       false, 10485760, array['image/jpeg', 'image/png', 'image/webp']);

create policy "members open their renters' files" on storage.objects
  for select to authenticated using (
    bucket_id in ('renter-ids', 'receipts')
    and (storage.foldername(name))[1] in (select id::text from private.my_business_ids() as id));
