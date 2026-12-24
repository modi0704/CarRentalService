-- Phase 2: shop sign-up, settings and team.

-- Settings -----------------------------------------------------------------

alter table public.businesses add column maya_qr_url text;

comment on column public.businesses.logo_url    is 'File path in the shop-assets bucket, not a full address';
comment on column public.businesses.gcash_qr_url is 'File path in the shop-assets bucket, not a full address';
comment on column public.businesses.maya_qr_url  is 'File path in the shop-assets bucket, not a full address';

alter table public.businesses
  -- the first folder is always the shop's own id
  add constraint logo_is_own_file     check (logo_url     ~ ('^' || id || '/[a-z0-9-]+\.(jpg|png|webp)$')),
  add constraint gcash_qr_is_own_file check (gcash_qr_url ~ ('^' || id || '/[a-z0-9-]+\.(jpg|png|webp)$')),
  add constraint maya_qr_is_own_file  check (maya_qr_url  ~ ('^' || id || '/[a-z0-9-]+\.(jpg|png|webp)$')),
  -- renters tap this link, so it can only lead to Messenger
  add constraint messenger_link       check (messenger_url ~ '^https://m\.me/[A-Za-z0-9.-]{2,80}$'),
  add constraint gcash_mobile         check (gcash_number ~ '^09[0-9]{9}$'),
  add constraint maya_mobile          check (maya_number ~ '^09[0-9]{9}$'),
  add constraint gcash_complete       check ((gcash_name is null) = (gcash_number is null)),
  add constraint maya_complete        check ((maya_name is null) = (maya_number is null)),
  add constraint bank_complete        check (num_nulls(bank_name, bank_account_name, bank_account_number) in (0, 3)),
  add constraint bank_account_digits  check (bank_account_number ~ '^[0-9][0-9 -]{4,28}[0-9]$'),
  add constraint city_length          check (char_length(btrim(base_city)) between 2 and 80),
  add constraint sensible_lengths     check (
    char_length(gcash_name) between 2 and 80 and char_length(maya_name) between 2 and 80
    and char_length(bank_name) between 2 and 80 and char_length(bank_account_name) between 2 and 80),
  add constraint sensible_fee         check (reservation_fee_value <= 100000),
  add constraint sensible_cancel      check (cancel_hours <= 720);

-- Links that would clash with our own pages.
alter table public.businesses drop constraint businesses_slug_check1;
alter table public.businesses add constraint businesses_slug_check_own_pages check (slug <> all (array[
  'about','account','accounts','admin','api','app','auth','billing','blog','book','booking','bookings','cars',
  'confirm','contact','dashboard','faq','forgot-password','help','home','icons','images','index','invite','join',
  'legal','login','logout','new','null','payments','plans','pricing','privacy','rentako','reset-password',
  'security','settings','shop','shops','signup','static','status','super-admin','support','team','terms',
  'undefined','welcome','www']));

-- Shops this owner may change. Locked and cancelled shops are view only.
create function private.my_manageable_business_ids() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select m.business_id
  from public.memberships m
  join public.subscriptions s on s.business_id = m.business_id
  where m.user_id = (select auth.uid()) and m.role = 'owner' and s.status not in ('locked', 'cancelled')
$$;
grant execute on function private.my_manageable_business_ids() to authenticated;

-- Only these columns. Brand colors are for Premium and come later.
grant update (
  name, slug, logo_url, base_city, messenger_url,
  gcash_name, gcash_number, gcash_qr_url, maya_name, maya_number, maya_qr_url,
  bank_name, bank_account_name, bank_account_number,
  reservation_fee_type, reservation_fee_value, hold_hours, cancel_rule, cancel_hours
) on public.businesses to authenticated;

create policy "owners change their shop" on public.businesses
  for update to authenticated
  using (id in (select private.my_manageable_business_ids()))
  with check (id in (select private.my_manageable_business_ids()));

create policy "members list their shop pictures" on storage.objects
  for select to authenticated using (
    bucket_id = 'shop-assets'
    and (storage.foldername(name))[1] in (select id::text from private.my_business_ids() as id));
create policy "owners add shop pictures" on storage.objects
  for insert to authenticated with check (
    bucket_id = 'shop-assets'
    and (storage.foldername(name))[1] in (select id::text from private.my_manageable_business_ids() as id));
create policy "owners remove shop pictures" on storage.objects
  for delete to authenticated using (
    bucket_id = 'shop-assets'
    and (storage.foldername(name))[1] in (select id::text from private.my_manageable_business_ids() as id));

-- Shop sign-up ---------------------------------------------------------------

-- One person belongs to one shop. The lock stops a double tap from making two.
create function private.require_no_shop(person uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if person is null then raise exception 'not_logged_in'; end if;
  perform pg_advisory_xact_lock(hashtextextended('shop-of-' || person, 0));
  if exists (select 1 from public.memberships where user_id = person) then
    raise exception 'already_has_shop';
  end if;
end $$;

create function public.create_shop(shop_name text, shop_slug text, shop_city text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  me   constant uuid := auth.uid();
  shop uuid;
begin
  perform private.require_no_shop(me);
  insert into public.businesses (name, slug, base_city)
    values (btrim(shop_name), shop_slug, btrim(shop_city)) returning id into shop;
  insert into public.memberships (user_id, business_id, role) values (me, shop, 'owner');
  -- 14 days free with Business limits
  insert into public.subscriptions (business_id, plan_id, status, trial_ends_at)
    values (shop, 'business', 'trial', now() + interval '14 days');
  return shop;
end $$;

-- Team -----------------------------------------------------------------------

-- An invite is tied to an email address. Whoever proves they own that address
-- (by confirming their account) can accept it.
create table public.invites (
  id          uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  email       text not null check (email = lower(email) and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' and char_length(email) <= 254),
  created_at  timestamptz not null default now(),
  unique (business_id, email)
);
create index invites_email on public.invites (email);

alter table public.invites enable row level security;
revoke all on public.invites from anon, authenticated;
grant select, delete on public.invites to authenticated;
grant all on public.invites to service_role;

create policy "owners read their invites" on public.invites
  for select to authenticated using (business_id in (select private.my_owned_business_ids()));
create policy "owners cancel their invites" on public.invites
  for delete to authenticated using (business_id in (select private.my_manageable_business_ids()));

grant delete on public.memberships to authenticated;
create policy "owners remove admins" on public.memberships
  for delete to authenticated using (
    role = 'admin' and business_id in (select private.my_manageable_business_ids()));

-- The plan's limit counts everyone, the owner included. The row lock makes two
-- invites at the same moment wait for each other.
create function private.team_limit(shop uuid) returns int
language plpgsql security definer set search_path = '' as $$
declare
  plan text;
begin
  select plan_id into strict plan from public.subscriptions where business_id = shop for update;
  return (select coalesce(max_admin_users, 2147483647) from public.plans where id = plan);
end $$;

create function public.invite_admin(invite_email text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  shop    uuid;
  address constant text := lower(btrim(invite_email));
  allowed int;
begin
  select id into shop from private.my_manageable_business_ids() as id limit 1;
  if shop is null then raise exception 'not_allowed'; end if;
  allowed := private.team_limit(shop);

  if exists (select 1 from public.memberships m join auth.users u on u.id = m.user_id
             where m.business_id = shop and u.email = address) then
    raise exception 'already_in_team';
  end if;
  if exists (select 1 from public.invites where business_id = shop and email = address) then
    raise exception 'already_invited';
  end if;
  if (select count(*) from public.memberships where business_id = shop)
   + (select count(*) from public.invites where business_id = shop) >= allowed then
    raise exception 'team_full';
  end if;
  insert into public.invites (business_id, email) values (shop, address);
end $$;

create function private.my_confirmed_email() returns text
language sql stable security definer set search_path = '' as $$
  select email from auth.users where id = auth.uid() and email_confirmed_at is not null
$$;

create function public.my_invites() returns table (id uuid, shop_name text)
language sql stable security definer set search_path = '' as $$
  select i.id, b.name
  from public.invites i
  join public.businesses b on b.id = i.business_id
  where i.email = private.my_confirmed_email()
  order by i.created_at desc
$$;

create function public.accept_invite(invite uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me      constant uuid := auth.uid();
  shop    uuid;
  allowed int;
begin
  perform private.require_no_shop(me);
  select i.business_id into shop
  from public.invites i
  join public.subscriptions s on s.business_id = i.business_id and s.status not in ('locked', 'cancelled')
  where i.id = invite and i.email = private.my_confirmed_email();
  if shop is null then raise exception 'invite_gone'; end if;

  allowed := private.team_limit(shop);
  if (select count(*) from public.memberships where business_id = shop) >= allowed then
    raise exception 'team_full';
  end if;
  -- the owner may have cancelled it a moment ago
  delete from public.invites where id = invite;
  if not found then raise exception 'invite_gone'; end if;
  insert into public.memberships (user_id, business_id, role) values (me, shop, 'admin');
end $$;

-- Names and emails live with the logins, so the team list needs its own function.
create function public.my_team() returns table (user_id uuid, role public.member_role, name text, email text)
language sql stable security definer set search_path = '' as $$
  select m.user_id, m.role, coalesce(u.raw_user_meta_data ->> 'full_name', ''), u.email::text
  from public.memberships m
  join auth.users u on u.id = m.user_id
  where m.business_id in (select private.my_business_ids())
  order by m.role, 3, 4
$$;

grant execute on function
  public.create_shop(text, text, text), public.invite_admin(text), public.my_invites(),
  public.accept_invite(uuid), public.my_team()
to authenticated;
