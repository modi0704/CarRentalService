-- RentaKo base tables. Source of truth: RENTAKO_SPEC.md section 8.

create schema if not exists private;
revoke all on schema private from public;
create extension if not exists btree_gist with schema extensions;

-- Nothing is open to the public by accident: every table and function
-- must be granted on purpose.
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on functions from anon, authenticated;
alter default privileges revoke execute on functions from public;

create type public.member_role          as enum ('owner', 'admin');
create type public.subscription_status  as enum ('trial', 'active', 'past_due', 'locked', 'cancelled');
create type public.billing_cycle        as enum ('monthly', 'annual');
create type public.invoice_status       as enum ('unpaid', 'paid', 'void');
create type public.reservation_fee_type as enum ('fixed', 'percent');
create type public.cancel_rule          as enum ('non_refundable', 'refundable_before');
create type public.vehicle_status       as enum ('available', 'maintenance', 'hidden');
create type public.drive_option         as enum ('self_drive', 'with_driver');
create type public.trip_scope           as enum ('in_town', 'out_of_town');
create type public.booking_status       as enum ('held', 'payment_submitted', 'confirmed', 'active', 'completed', 'cancelled', 'expired');
create type public.payment_type         as enum ('reservation_fee', 'balance', 'deposit', 'deposit_refund', 'refund');
create type public.payment_method       as enum ('gcash', 'maya', 'bank', 'cash', 'gateway');

create table public.plans (
  id                          text primary key check (id ~ '^[a-z]+$'),
  name                        text not null,
  vehicle_limit               int check (vehicle_limit > 0),      -- null = unlimited
  price_monthly               numeric(10,2) not null check (price_monthly >= 0),
  price_annual                numeric(10,2) not null check (price_annual >= 0),
  extra_vehicle_price_monthly numeric(10,2) check (extra_vehicle_price_monthly >= 0),  -- null = not sold
  extra_vehicle_price_annual  numeric(10,2) check (extra_vehicle_price_annual >= 0),
  max_admin_users             int check (max_admin_users > 0),    -- null = unlimited
  features                    jsonb not null default '{}'
);

insert into public.plans values
  ('starter',  'Starter',  3,    499,  4990,  200,  2000, 1,    '{}'),
  ('growth',   'Growth',   8,    999,  9990,  200,  2000, 2,    '{}'),
  ('business', 'Business', 15,   1799, 17990, 200,  2000, 5,    '{"advanced_reports": true}'),
  ('premium',  'Premium',  null, 3499, 34990, null, null, null, '{"advanced_reports": true, "custom_branding": true, "multi_branch": true, "priority_support": true}');

create table public.businesses (
  id                    uuid primary key default gen_random_uuid(),
  name                  text not null check (char_length(btrim(name)) between 2 and 80),
  slug                  text not null unique
                        check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) between 3 and 40)
                        check (slug <> all (array[
                          'account','admin','api','app','auth','billing','booking','bookings','cars','confirm',
                          'dashboard','forgot-password','help','icons','login','logout','pricing','privacy',
                          'rentako','reset-password','settings','signup','static','status','support','terms','www'])),
  logo_url              text,
  brand_color           text check (brand_color ~ '^#[0-9a-fA-F]{6}$'),         -- Premium
  brand_button_color    text check (brand_button_color ~ '^#[0-9a-fA-F]{6}$'),  -- Premium
  base_city             text,
  messenger_url         text,
  gcash_qr_url          text,
  gcash_name            text,
  gcash_number          text,
  maya_name             text,
  maya_number           text,
  bank_name             text,
  bank_account_name     text,
  bank_account_number   text,
  reservation_fee_type  public.reservation_fee_type not null default 'fixed',
  reservation_fee_value numeric(10,2) not null default 500 check (reservation_fee_value >= 0),
  hold_hours            int not null default 12 check (hold_hours between 1 and 168),
  cancel_rule           public.cancel_rule not null default 'non_refundable',
  cancel_hours          int check (cancel_hours > 0),
  created_at            timestamptz not null default now(),
  check (reservation_fee_type <> 'percent' or reservation_fee_value <= 100),
  check (cancel_rule <> 'refundable_before' or cancel_hours is not null)
);

create table public.branches (
  id          uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  name        text not null,
  address     text,
  unique (business_id, id)
);

create table public.memberships (
  user_id     uuid not null references auth.users (id) on delete cascade,
  business_id uuid not null references public.businesses (id) on delete cascade,
  role        public.member_role not null default 'admin',
  primary key (user_id, business_id)
);
create index memberships_business on public.memberships (business_id);
create unique index memberships_one_owner on public.memberships (business_id) where role = 'owner';

create table public.subscriptions (
  id                   uuid primary key default gen_random_uuid(),
  business_id          uuid not null unique references public.businesses (id) on delete cascade,
  plan_id              text not null references public.plans (id),
  status               public.subscription_status not null default 'trial',
  billing_cycle        public.billing_cycle not null default 'monthly',
  extra_vehicles       int not null default 0 check (extra_vehicles >= 0),
  trial_ends_at        timestamptz,
  current_period_start timestamptz,
  current_period_end   timestamptz,
  grace_ends_at        timestamptz,
  pending_plan_id      text references public.plans (id),
  is_founding          boolean not null default false,
  locked_price_monthly numeric(10,2) check (locked_price_monthly >= 0),
  check (status <> 'trial' or trial_ends_at is not null)
);

create table public.invoices (
  id              uuid primary key default gen_random_uuid(),
  business_id     uuid not null references public.businesses (id) on delete cascade,
  subscription_id uuid not null references public.subscriptions (id) on delete cascade,
  amount          numeric(10,2) not null check (amount >= 0),
  description     text not null,
  status          public.invoice_status not null default 'unpaid',
  payment_method  text,
  external_ref    text unique,   -- the same payment can't be recorded twice
  issued_at       timestamptz not null default now(),
  paid_at         timestamptz,
  check (status <> 'paid' or paid_at is not null)
);
create index invoices_business on public.invoices (business_id, issued_at desc);

create table public.vehicles (
  id                    uuid primary key default gen_random_uuid(),
  business_id           uuid not null references public.businesses (id) on delete cascade,
  branch_id             uuid,
  name_model            text not null check (char_length(btrim(name_model)) between 2 and 80),
  plate_number          text,
  category              text not null check (category in ('sedan', 'hatchback', 'suv', '7-seater', 'pickup', 'van')),
  transmission          text not null check (transmission in ('automatic', 'manual')),
  seats                 int not null check (seats between 1 and 60),
  fuel_type             text not null check (fuel_type in ('gasoline', 'diesel', 'hybrid', 'electric')),
  self_drive_rate       numeric(10,2) check (self_drive_rate >= 0),   -- null = not offered
  with_driver_rate      numeric(10,2) check (with_driver_rate >= 0),  -- null = not offered
  out_of_town_surcharge numeric(10,2) not null default 0 check (out_of_town_surcharge >= 0),
  security_deposit      numeric(10,2) not null default 0 check (security_deposit >= 0),
  status                public.vehicle_status not null default 'available',
  photo_paths           text[] not null default '{}',
  sample_picture        text check (sample_picture ~ '^[a-z0-9-]+$'),  -- shown only while photo_paths is empty
  features_notes        text,
  archived_at           timestamptz,
  created_at            timestamptz not null default now(),
  unique (business_id, id),
  foreign key (business_id, branch_id) references public.branches (business_id, id) on delete set null (branch_id),
  check (self_drive_rate is not null or with_driver_rate is not null)
);

create table public.bookings (
  id                       uuid primary key default gen_random_uuid(),
  code                     text not null unique,
  business_id              uuid not null references public.businesses (id) on delete cascade,
  vehicle_id               uuid not null,
  customer_name            text not null,
  customer_phone           text not null,
  customer_social_or_email text,
  drive_option             public.drive_option not null,
  trip_scope               public.trip_scope not null,
  destination              text,
  pickup_at                timestamptz not null,
  return_at                timestamptz not null,
  total_days               int not null check (total_days >= 1),
  base_rent_total          numeric(10,2) not null check (base_rent_total >= 0),
  surcharge_total          numeric(10,2) not null default 0 check (surcharge_total >= 0),
  grand_total              numeric(10,2) not null check (grand_total >= 0),
  security_deposit         numeric(10,2) not null default 0 check (security_deposit >= 0),
  reservation_fee          numeric(10,2) not null default 0 check (reservation_fee >= 0),
  status                   public.booking_status not null default 'held',
  hold_expires_at          timestamptz,
  id_photo_path            text,
  receipt_photo_path       text,
  payment_ref              text,
  admin_notes              text,
  cancelled_reason         text,
  created_at               timestamptz not null default now(),
  -- a booking can only use a car of the same shop
  foreign key (business_id, vehicle_id) references public.vehicles (business_id, id),
  check (return_at > pickup_at),
  check (grand_total = base_rent_total + surcharge_total),
  check (status <> 'held' or hold_expires_at is not null)
);
create index bookings_business on public.bookings (business_id, pickup_at);
create index bookings_vehicle on public.bookings (vehicle_id);
create index bookings_expiring on public.bookings (hold_expires_at) where status = 'held';
-- one unpaid hold per phone number per shop
create unique index bookings_one_hold_per_phone on public.bookings (business_id, customer_phone) where status = 'held';

create table public.payments (
  id          uuid primary key default gen_random_uuid(),
  booking_id  uuid not null references public.bookings (id) on delete cascade,
  type        public.payment_type not null,
  method      public.payment_method not null,
  amount      numeric(10,2) not null check (amount > 0),
  reference   text,
  recorded_by uuid references auth.users (id) on delete set null,
  created_at  timestamptz not null default now()
);
create index payments_booking on public.payments (booking_id);

create table public.date_blocks (
  id          uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  vehicle_id  uuid not null,
  start_at    timestamptz not null,
  end_at      timestamptz not null,
  reason      text not null check (reason in ('walk_in', 'maintenance', 'owner_use')),
  notes       text,
  created_at  timestamptz not null default now(),
  foreign key (business_id, vehicle_id) references public.vehicles (business_id, id),
  check (end_at > start_at)
);
create index date_blocks_business on public.date_blocks (business_id, start_at);
create index date_blocks_vehicle on public.date_blocks (vehicle_id);
