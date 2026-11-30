-- Consolidated Supabase database setup for Riddhi Tour & Travels`r`n-- Generated from supabase/migrations in numeric order.`r`n`r`n-- ===== 0001_extensions_and_helpers.sql =====
-- ===========================================================================
-- 0001_extensions_and_helpers.sql
-- Riddhi Tour & Travels — base extensions, enums and security helpers.
-- Run order: supabase migrations run in filename order.
-- ===========================================================================

create extension if not exists pgcrypto with schema extensions; -- gen_random_uuid()
create extension if not exists citext with schema extensions;    -- case-insensitive email

-- ---------------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------------
do $$
begin
  if not exists (select 1 from pg_type where typname = 'app_user_role') then
    create type app_user_role as enum ('customer', 'support', 'admin', 'super_admin');
  end if;
  if not exists (select 1 from pg_type where typname = 'booking_status') then
    create type booking_status as enum (
      'awaiting_payment', 'payment_failed', 'paid', 'confirmed',
      'cancelled', 'completed', 'refunded'
    );
  end if;
  if not exists (select 1 from pg_type where typname = 'payment_status') then
    create type payment_status as enum (
      'created', 'authorized', 'captured', 'failed',
      'refunded', 'partially_refunded'
    );
  end if;
  if not exists (select 1 from pg_type where typname = 'notification_channel') then
    create type notification_channel as enum ('sms', 'email');
  end if;
  if not exists (select 1 from pg_type where typname = 'notification_type') then
    create type notification_type as enum (
      'booking_received', 'payment_successful', 'booking_confirmed',
      'booking_cancelled', 'payment_receipt', 'refund_update', 'booking_update'
    );
  end if;
  if not exists (select 1 from pg_type where typname = 'notification_status') then
    create type notification_status as enum ('pending', 'sent', 'failed', 'skipped');
  end if;
  if not exists (select 1 from pg_type where typname = 'package_category') then
    create type package_category as enum ('domestic', 'international');
  end if;
  if not exists (select 1 from pg_type where typname = 'webhook_status') then
    create type webhook_status as enum ('received', 'processed', 'failed', 'duplicate');
  end if;
end
$$;

-- ---------------------------------------------------------------------------
-- updated_at helper
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Authorization helpers (SECURITY DEFINER so RLS policies can call them
-- without recursing into user_roles RLS). Never exposed to clients.
--
-- plpgsql is intentional: public.user_roles is created in the next migration,
-- and LANGUAGE sql bodies are validated at creation time.
-- ---------------------------------------------------------------------------
create or replace function public.is_admin()
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
stable
as $$
begin
  return exists (
    select 1
    from public.user_roles
    where user_id = auth.uid()
      and role in ('admin', 'super_admin')
  );
end;
$$;

create or replace function public.is_admin_or_staff()
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
stable
as $$
begin
  return exists (
    select 1
    from public.user_roles
    where user_id = auth.uid()
      and role in ('support', 'admin', 'super_admin')
  );
end;
$$;

create or replace function public.current_role_name()
returns text
language plpgsql
security definer
set search_path = public, pg_temp
stable
as $$
declare
  v_role text;
begin
  select role::text into v_role
  from public.user_roles
  where user_id = auth.uid()
  limit 1;
  return coalesce(v_role, 'customer');
end;
$$;

revoke execute on function public.is_admin() from public, anon;
revoke execute on function public.is_admin_or_staff() from public, anon;
revoke execute on function public.current_role_name() from public, anon;
grant execute on function public.is_admin() to authenticated, service_role;
grant execute on function public.is_admin_or_staff() to authenticated, service_role;
grant execute on function public.current_role_name() to authenticated, service_role;


-- ===== 0002_tables.sql =====
-- ===========================================================================
-- 0002_tables.sql
-- All application tables: profiles, user_roles, destinations, packages,
-- bookings, payments, booking_status_history, notification_logs,
-- webhook_events, audit_logs.
-- ===========================================================================

-- ---------------------------------------------------------------------------
-- 1. profiles — one row per auth.users record
-- ---------------------------------------------------------------------------
create table if not exists public.profiles (
  id                  uuid primary key references auth.users (id) on delete cascade,
  full_name           text not null default ''
                      check (char_length(full_name) <= 120),
  phone               text
                      check (phone is null or phone ~ '^\+91[6-9]\d{9}$'),
  email               text
                      check (email is null or email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  avatar_url          text check (avatar_url is null or avatar_url ~ '^https://'),
  phone_verified      boolean not null default false,
  email_verified      boolean not null default false,
  notification_pref   text not null default 'both'
                      check (notification_pref in ('sms', 'email', 'both')),
  marketing_opt_in    boolean not null default false,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);

-- PII uniqueness: only one profile may claim a given verified contact point.
create unique index if not exists profiles_phone_key
  on public.profiles (phone) where phone is not null;
create unique index if not exists profiles_email_key
  on public.profiles (email) where email is not null;

-- ---------------------------------------------------------------------------
-- 2. user_roles — database-assigned roles (never trusted from the client)
-- ---------------------------------------------------------------------------
create table if not exists public.user_roles (
  user_id     uuid not null references auth.users (id) on delete cascade,
  role        app_user_role not null default 'customer',
  granted_by  uuid references auth.users (id) on delete set null,
  granted_at  timestamptz not null default now(),
  primary key (user_id, role)
);

-- ---------------------------------------------------------------------------
-- 3. destinations
-- ---------------------------------------------------------------------------
create table if not exists public.destinations (
  id            uuid primary key default gen_random_uuid(),
  slug          text not null unique
                check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  name          text not null check (char_length(name) between 2 and 120),
  region        text not null default '' check (char_length(region) <= 120),
  country       text not null default 'India' check (char_length(country) <= 80),
  category      package_category not null default 'domestic',
  summary       text not null default '' check (char_length(summary) <= 500),
  description   text not null default '',
  image_url     text check (image_url is null or image_url ~ '^https://'),
  attractions   text[] not null default '{}',
  featured      boolean not null default false,
  active        boolean not null default true,
  sort_order    integer not null default 0,
  meta_title    text check (meta_title is null or char_length(meta_title) <= 70),
  meta_description text check (meta_description is null or char_length(meta_description) <= 160),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- 4. packages
-- ---------------------------------------------------------------------------
create table if not exists public.packages (
  id                uuid primary key default gen_random_uuid(),
  slug              text not null unique
                    check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  title             text not null check (char_length(title) between 3 and 160),
  subtitle          text not null default '' check (char_length(subtitle) <= 200),
  description       text not null default '',
  category          package_category not null default 'domestic',
  destination_id    uuid references public.destinations (id) on delete set null,
  price_inr         numeric(12, 2) not null check (price_inr >= 0),
  discounted_price  numeric(12, 2)
                    check (discounted_price is null or discounted_price >= 0),
  duration_days     integer not null check (duration_days between 1 and 60),
  duration_nights   integer not null default 0
                    check (duration_nights >= 0),
  min_travellers    integer not null default 1 check (min_travellers >= 1),
  max_travellers    integer not null default 30
                    check (max_travellers >= 1 and max_travellers <= 200),
  departure_cities  text[] not null default '{}',
  inclusions        text[] not null default '{}',
  exclusions        text[] not null default '{}',
  itinerary         jsonb not null default '[]'::jsonb,
  image_url         text check (image_url is null or image_url ~ '^https://'),
  gallery           text[] not null default '{}',
  rating            numeric(2, 1) not null default 4.5
                    check (rating >= 0 and rating <= 5),
  review_count      integer not null default 0 check (review_count >= 0),
  featured          boolean not null default false,
  active            boolean not null default true,
  sort_order        integer not null default 0,
  meta_title        text check (meta_title is null or char_length(meta_title) <= 70),
  meta_description  text check (meta_description is null or char_length(meta_description) <= 160),
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  constraint price_sane
    check (discounted_price is null or discounted_price <= price_inr),
  constraint travellers_sane
    check (min_travellers <= max_travellers),
  constraint nights_sane
    check (duration_nights >= 0 and duration_nights < duration_days)
);

-- ---------------------------------------------------------------------------
-- 5. bookings
-- ---------------------------------------------------------------------------
create sequence if not exists public.booking_ref_seq start 1;

create table if not exists public.bookings (
  id                  uuid primary key default gen_random_uuid(),
  booking_ref         text not null unique
                      check (booking_ref ~ '^RT-\d{4}-\d{5,6}$'),
  user_id             uuid not null references auth.users (id) on delete restrict,
  package_id          uuid not null references public.packages (id) on delete restrict,
  destination_id      uuid references public.destinations (id) on delete set null,

  customer_name       text not null check (char_length(customer_name) between 2 and 120),
  phone               text not null check (phone ~ '^\+91[6-9]\d{9}$'),
  email               text not null check (email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),

  travel_date         date not null,
  return_date         date not null,
  travellers          integer not null check (travellers between 1 and 50),
  pickup_location     text not null check (char_length(pickup_location) between 2 and 200),
  special_requirements text not null default '' check (char_length(special_requirements) <= 1000),
  notes               text not null default '' check (char_length(notes) <= 2000),

  amount              numeric(12, 2) not null check (amount >= 0),
  currency            text not null default 'INR' check (currency = 'INR'),

  status              booking_status not null default 'awaiting_payment',
  status_reason       text not null default '' check (char_length(status_reason) <= 500),
  cancel_policy_tier  text not null default 'standard'
                      check (cancel_policy_tier in ('standard', 'flexible', 'non_refundable')),

  cancelled_at        timestamptz,
  confirmed_at        timestamptz,
  completed_at        timestamptz,

  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),

  constraint return_after_travel check (return_date >= travel_date),
  constraint travel_not_past check (travel_date >= (now() at time zone 'utc')::date - 1),
  constraint cancelled_timestamp_consistent
    check ((status = 'cancelled' and cancelled_at is not null)
        or (status <> 'cancelled' and cancelled_at is null))
);

-- ---------------------------------------------------------------------------
-- 6. payments — written only by service_role / edge functions
-- ---------------------------------------------------------------------------
create table if not exists public.payments (
  id                  uuid primary key default gen_random_uuid(),
  booking_id          uuid not null references public.bookings (id) on delete cascade,
  razorpay_order_id   text not null unique
                      check (razorpay_order_id ~ '^order_[A-Za-z0-9]+$'),
  razorpay_payment_id text unique
                      check (razorpay_payment_id is null or razorpay_payment_id ~ '^pay_[A-Za-z0-9]+$'),
  amount              numeric(12, 2) not null check (amount > 0),
  currency            text not null default 'INR' check (currency = 'INR'),
  status              payment_status not null default 'created',
  method              text check (method is null or method in ('upi', 'card', 'netbanking', 'wallet', 'emi', 'other')),
  failure_reason       text check (failure_reason is null or char_length(failure_reason) <= 300),
  refunded_amount     numeric(12, 2) not null default 0
                      check (refunded_amount >= 0),
  captured_at         timestamptz,
  refunded_at         timestamptz,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  constraint refund_not_over_payment check (refunded_amount <= amount)
);

-- ---------------------------------------------------------------------------
-- 7. booking_status_history
-- ---------------------------------------------------------------------------
create table if not exists public.booking_status_history (
  id           uuid primary key default gen_random_uuid(),
  booking_id   uuid not null references public.bookings (id) on delete cascade,
  old_status   booking_status,
  new_status   booking_status not null,
  changed_by   uuid references auth.users (id) on delete set null,
  changed_by_role text not null default 'system'
                  check (changed_by_role in ('customer', 'support', 'admin', 'super_admin', 'system')),
  reason       text not null default '' check (char_length(reason) <= 500),
  created_at   timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- 8. notification_logs — OTP values must NEVER be stored here
-- ---------------------------------------------------------------------------
create table if not exists public.notification_logs (
  id                  uuid primary key default gen_random_uuid(),
  user_id             uuid references auth.users (id) on delete set null,
  booking_id          uuid references public.bookings (id) on delete cascade,
  channel             notification_channel not null,
  type                notification_type not null,
  recipient           text not null check (char_length(recipient) between 3 and 254),
  status              notification_status not null default 'pending',
  provider            text not null default 'fast2sms'
                      check (provider in ('fast2sms', 'resend', 'smtp')),
  provider_message_id text check (provider_message_id is null or char_length(provider_message_id) <= 200),
  error_message       text check (error_message is null or char_length(error_message) <= 500),
  attempts            integer not null default 0 check (attempts >= 0 and attempts <= 10),
  last_attempt_at     timestamptz,
  sent_at             timestamptz,
  payload             jsonb not null default '{}'::jsonb,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  -- Defense-in-depth: an OTP must never be persisted in a notification log.
  constraint no_otp_in_payload check (payload is null or not (payload ? 'otp'))
);

-- ---------------------------------------------------------------------------
-- 9. webhook_events — idempotency ledger for provider callbacks
-- ---------------------------------------------------------------------------
create table if not exists public.webhook_events (
  id            uuid primary key default gen_random_uuid(),
  provider      text not null check (provider in ('razorpay')),
  event_id      text not null check (char_length(event_id) between 1 and 200),
  event_type    text not null default '' check (char_length(event_type) <= 120),
  status        webhook_status not null default 'received',
  payload       jsonb not null default '{}'::jsonb,
  signature     text check (signature is null or char_length(signature) <= 500),
  error_message text check (error_message is null or char_length(error_message) <= 500),
  processed_at  timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  unique (provider, event_id)
);

-- ---------------------------------------------------------------------------
-- 10. audit_logs — security-relevant actions (admin/service writes only)
-- ---------------------------------------------------------------------------
create table if not exists public.audit_logs (
  id           uuid primary key default gen_random_uuid(),
  actor_id     uuid references auth.users (id) on delete set null,
  actor_role   text not null default 'system'
               check (actor_role in ('customer', 'support', 'admin', 'super_admin', 'system', 'service_role')),
  action       text not null check (char_length(action) between 3 and 120),
  entity_type  text not null default '' check (char_length(entity_type) <= 60),
  entity_id    text not null default '' check (char_length(entity_id) <= 120),
  ip_address   inet,
  user_agent   text check (user_agent is null or char_length(user_agent) <= 400),
  metadata     jsonb not null default '{}'::jsonb,
  created_at   timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- updated_at triggers
-- ---------------------------------------------------------------------------
create trigger set_profiles_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();
create trigger set_destinations_updated_at before update on public.destinations
  for each row execute function public.set_updated_at();
create trigger set_packages_updated_at before update on public.packages
  for each row execute function public.set_updated_at();
create trigger set_bookings_updated_at before update on public.bookings
  for each row execute function public.set_updated_at();
create trigger set_payments_updated_at before update on public.payments
  for each row execute function public.set_updated_at();
create trigger set_notification_logs_updated_at before update on public.notification_logs
  for each row execute function public.set_updated_at();
create trigger set_webhook_events_updated_at before update on public.webhook_events
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Indexes
-- ---------------------------------------------------------------------------
create index if not exists idx_profiles_email on public.profiles (email);
create index if not exists idx_user_roles_role on public.user_roles (role);

create index if not exists idx_destinations_category_active
  on public.destinations (category, active);
create index if not exists idx_destinations_featured
  on public.destinations (featured) where featured = true;
create index if not exists idx_destinations_sort on public.destinations (sort_order);

create index if not exists idx_packages_active_category
  on public.packages (active, category);
create index if not exists idx_packages_destination on public.packages (destination_id);
create index if not exists idx_packages_featured on public.packages (featured) where featured = true;
create index if not exists idx_packages_price on public.packages (price_inr);
create index if not exists idx_packages_sort on public.packages (sort_order);

create index if not exists idx_bookings_user on public.bookings (user_id, created_at desc);
create index if not exists idx_bookings_status on public.bookings (status);
create index if not exists idx_bookings_created_at on public.bookings (created_at desc);
create index if not exists idx_bookings_travel_date on public.bookings (travel_date);
create index if not exists idx_bookings_package on public.bookings (package_id);
create index if not exists idx_bookings_email on public.bookings (email);
create index if not exists idx_bookings_phone on public.bookings (phone);

create index if not exists idx_payments_booking on public.payments (booking_id);
create index if not exists idx_payments_status on public.payments (status);
create index if not exists idx_payments_created_at on public.payments (created_at desc);

create index if not exists idx_history_booking on public.booking_status_history (booking_id, created_at desc);

create index if not exists idx_notification_logs_status
  on public.notification_logs (status) where status in ('pending', 'failed');
create index if not exists idx_notification_logs_booking on public.notification_logs (booking_id);
create index if not exists idx_notification_logs_user on public.notification_logs (user_id, created_at desc);
create index if not exists idx_notification_logs_created on public.notification_logs (created_at desc);

create index if not exists idx_webhook_events_status on public.webhook_events (status);
create index if not exists idx_webhook_events_created on public.webhook_events (created_at desc);

create index if not exists idx_audit_logs_actor on public.audit_logs (actor_id, created_at desc);
create index if not exists idx_audit_logs_action on public.audit_logs (action, created_at desc);
create index if not exists idx_audit_logs_entity on public.audit_logs (entity_type, entity_id);


-- ===== 0003_functions_and_triggers.sql =====
-- ===========================================================================
-- 0003_functions_and_triggers.sql
-- Business logic enforced in the database:
--   * profile lifecycle on signup
--   * booking reference generation (RT-2026-00001)
--   * server-side amount calculation (never trust the client)
--   * status-transition guards + history
--   * secure customer-facing RPCs
-- ===========================================================================

-- ---------------------------------------------------------------------------
-- 1. New user -> profile + customer role
-- ---------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_phone text;
  v_email text;
begin
  v_phone := new.phone;
  v_email := coalesce(new.email, null);

  if v_phone is not null and v_phone !~ '^\+91[6-9]\d{9}$' then
    v_phone := null;
  end if;

  insert into public.profiles (id, full_name, phone, email, phone_verified, email_verified)
  values (
    new.id,
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''), ''),
    v_phone,
    v_email,
    coalesce(new.phone_confirmed_at is not null, false),
    coalesce(new.email_confirmed_at is not null, false)
  )
  on conflict (id) do nothing;

  insert into public.user_roles (user_id, role)
  values (new.id, 'customer')
  on conflict (user_id, role) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- 2. Keep profile verification flags in sync with auth.users
-- ---------------------------------------------------------------------------
create or replace function public.sync_profile_verification()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  update public.profiles
  set phone_verified = new.phone_confirmed_at is not null,
      email_verified = new.email_confirmed_at is not null
  where id = new.id
    and (phone_verified is distinct from (new.phone_confirmed_at is not null)
      or email_verified is distinct from (new.email_confirmed_at is not null));
  return new;
end;
$$;

drop trigger if exists on_auth_user_updated on auth.users;
create trigger on_auth_user_updated
  after update on auth.users
  for each row execute function public.sync_profile_verification();

-- ---------------------------------------------------------------------------
-- 3. Profile write guards — clients may never change identity/verification
-- ---------------------------------------------------------------------------
create or replace function public.protect_profile_fields()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if current_user = 'service_role' then
    return new;
  end if;

  -- Identity fields are managed exclusively through Supabase Auth.
  if new.phone is distinct from old.phone
     or new.email is distinct from old.email
     or new.phone_verified is distinct from old.phone_verified
     or new.email_verified is distinct from old.email_verified
     or new.created_at is distinct from old.created_at
     or new.id is distinct from old.id then
    raise exception 'profile identity fields are immutable';
  end if;

  -- Never allow privilege-ish fields to be flipped by the client.
  if new.notification_pref not in ('sms', 'email', 'both') then
    raise exception 'invalid notification preference';
  end if;

  return new;
end;
$$;

drop trigger if exists protect_profile_fields on public.profiles;
create trigger protect_profile_fields
  before update on public.profiles
  for each row execute function public.protect_profile_fields();

-- ---------------------------------------------------------------------------
-- 4. Booking reference generation: RT-<year>-<00001>
-- ---------------------------------------------------------------------------
create or replace function public.generate_booking_ref()
returns text
language plpgsql
set search_path = public, pg_temp
as $$
declare
  v_seq bigint;
begin
  v_seq := nextval('public.booking_ref_seq');
  return 'RT-' || to_char(now(), 'YYYY') || '-' || lpad(v_seq::text, 5, '0');
end;
$$;

-- ---------------------------------------------------------------------------
-- 5. Booking insert guards:
--    * auto booking reference
--    * amount computed from the package price IN THE DATABASE
--    * customers cannot choose an initial status other than awaiting_payment
-- ---------------------------------------------------------------------------
create or replace function public.prepare_booking()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_price numeric(12, 2);
begin
  if new.booking_ref is null or new.booking_ref = '' then
    new.booking_ref := public.generate_booking_ref();
  end if;

  select coalesce(p.discounted_price, p.price_inr)
  into v_price
  from public.packages p
  where p.id = new.package_id and p.active = true;

  if v_price is null then
    raise exception 'package is not available for booking';
  end if;

  new.amount := round(v_price * new.travellers, 2);
  new.currency := 'INR';

  if new.destination_id is null then
    select destination_id into new.destination_id from public.packages where id = new.package_id;
  end if;

  -- Non-service roles can only ever create an awaiting-payment booking.
  if current_user <> 'service_role' and new.status <> 'awaiting_payment' then
    new.status := 'awaiting_payment';
  end if;

  new.cancelled_at := null;
  new.confirmed_at := null;
  new.completed_at := null;

  return new;
end;
$$;

drop trigger if exists prepare_booking_insert on public.bookings;
create trigger prepare_booking_insert
  before insert on public.bookings
  for each row execute function public.prepare_booking();

-- ---------------------------------------------------------------------------
-- 6. Booking status transitions are service-role/definer only.
--    Regular clients get UPDATE blocked entirely by RLS; this is the
--    second line of defense (mass assignment / compromised key).
-- ---------------------------------------------------------------------------
create or replace function public.guard_booking_update()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
declare
  v_service boolean := (current_user = 'service_role');
begin
  if not v_service then
    -- Immutable commercial + identity fields for non-service writers.
    if new.id is distinct from old.id
       or new.booking_ref is distinct from old.booking_ref
       or new.user_id is distinct from old.user_id
       or new.package_id is distinct from old.package_id
       or new.amount is distinct from old.amount
       or new.currency is distinct from old.currency
       or new.created_at is distinct from old.created_at then
      raise exception 'booking commercial fields are immutable';
    end if;

    if new.status is distinct from old.status then
      raise exception 'booking status may only be changed by the server';
    end if;
  end if;

  -- State sanity regardless of writer.
  if new.status = 'cancelled' and new.cancelled_at is null then
    new.cancelled_at := now();
  end if;
  if new.status = 'confirmed' and new.confirmed_at is null then
    new.confirmed_at := now();
  end if;
  if new.status = 'completed' and new.completed_at is null then
    new.completed_at := now();
  end if;
  if new.status <> 'cancelled' then
    new.cancelled_at := null;
  end if;

  if new.return_date < new.travel_date then
    raise exception 'return date must be on or after travel date';
  end if;

  return new;
end;
$$;

drop trigger if exists guard_booking_update on public.bookings;
create trigger guard_booking_update
  before update on public.bookings
  for each row execute function public.guard_booking_update();

-- ---------------------------------------------------------------------------
-- 7. Status history + audit trail
-- ---------------------------------------------------------------------------
create or replace function public.record_booking_status_history()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if new.status is distinct from old.status then
    insert into public.booking_status_history
      (booking_id, old_status, new_status, changed_by, changed_by_role, reason)
    values (
      new.id,
      old.status,
      new.status,
      auth.uid(),
      case when auth.uid() is null then 'system' else public.current_role_name() end,
      left(new.status_reason, 500)
    );
  end if;
  return new;
end;
$$;

drop trigger if exists record_booking_status on public.bookings;
create trigger record_booking_status
  after update on public.bookings
  for each row execute function public.record_booking_status_history();

-- ---------------------------------------------------------------------------
-- 8. Payment record guards (service-role only writer, defense in depth)
-- ---------------------------------------------------------------------------
create or replace function public.guard_payment_write()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if current_user <> 'service_role' then
    raise exception 'payments may only be written by the server';
  end if;
  if new.refunded_amount > new.amount then
    raise exception 'refund exceeds payment amount';
  end if;
  return new;
end;
$$;

drop trigger if exists guard_payment_insert on public.payments;
create trigger guard_payment_insert
  before insert or update on public.payments
  for each row execute function public.guard_payment_write();

-- ---------------------------------------------------------------------------
-- 9. Customer RPCs (security definer, explicit grants)
-- ---------------------------------------------------------------------------

-- 9a. Whitelisted profile update — prevents mass assignment.
create or replace function public.update_own_profile(
  p_full_name text default null,
  p_notification_pref text default null,
  p_avatar_url text default null,
  p_marketing_opt_in boolean default null
)
returns public.profiles
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_profile public.profiles;
begin
  if v_uid is null then
    raise exception 'not authenticated';
  end if;

  if p_full_name is not null then
    if char_length(trim(p_full_name)) < 2 or char_length(trim(p_full_name)) > 120 then
      raise exception 'invalid full name';
    end if;
  end if;

  if p_notification_pref is not null and p_notification_pref not in ('sms', 'email', 'both') then
    raise exception 'invalid notification preference';
  end if;

  if p_avatar_url is not null and p_avatar_url !~ '^https://' then
    raise exception 'invalid avatar url';
  end if;

  update public.profiles
  set full_name = coalesce(nullif(trim(p_full_name), ''), full_name),
      notification_pref = coalesce(p_notification_pref, notification_pref),
      avatar_url = coalesce(p_avatar_url, avatar_url),
      marketing_opt_in = coalesce(p_marketing_opt_in, marketing_opt_in)
  where id = v_uid
  returning * into v_profile;

  return v_profile;
end;
$$;

-- 9b. Customer cancellation with policy enforcement.
--     Refunds themselves are executed server-side by admin/edge functions.
create or replace function public.cancel_own_booking(
  p_booking_id uuid,
  p_reason text default ''
)
returns table (booking_ref text, status booking_status, refund_expected boolean)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_booking public.bookings;
  v_refund boolean;
begin
  if v_uid is null then
    raise exception 'not authenticated';
  end if;

  select * into v_booking
  from public.bookings
  where id = p_booking_id and user_id = v_uid
  for update;

  if not found then
    -- Do not reveal whether the booking exists (IDOR protection).
    raise exception 'booking not found';
  end if;

  if v_booking.status not in ('awaiting_payment', 'payment_failed', 'paid') then
    raise exception 'booking cannot be cancelled in its current status';
  end if;

  if (v_booking.travel_date - (now() at time zone 'utc')::date) >= 15 then
    v_refund := true; -- >15 days out: full refund eligible
  elsif (v_booking.travel_date - (now() at time zone 'utc')::date) >= 7 then
    v_refund := false; -- 7-15 days: cancellation allowed, 50% handled by admin
  else
    raise exception 'cancellation window has closed; contact support';
  end if;

  update public.bookings
  set status = 'cancelled',
      status_reason = left(coalesce(nullif(trim(p_reason), ''), 'Cancelled by customer'), 500),
      cancelled_at = now()
  where id = p_booking_id;

  return query
    select b.booking_ref, b.status, v_refund
    from public.bookings b
    where b.id = p_booking_id;
end;
$$;

-- 9c. Customer booking detail read (single row, IDOR-safe).
create or replace function public.get_own_booking(p_booking_id uuid)
returns setof public.bookings
language sql
security definer
set search_path = public, pg_temp
stable
as $$
  select b.*
  from public.bookings b
  where b.id = p_booking_id and b.user_id = auth.uid();
$$;

-- ---------------------------------------------------------------------------
-- 10. Grants — least privilege for RPCs
-- ---------------------------------------------------------------------------
revoke all on function public.update_own_profile(text, text, text, boolean) from public, anon;
revoke all on function public.cancel_own_booking(uuid, text) from public, anon;
revoke all on function public.get_own_booking(uuid) from public, anon;

grant execute on function public.update_own_profile(text, text, text, boolean) to authenticated;
grant execute on function public.cancel_own_booking(uuid, text) to authenticated;
grant execute on function public.get_own_booking(uuid) to authenticated;


-- ===== 0004_rls_policies.sql =====
-- ===========================================================================
-- 0004_rls_policies.sql
-- Row Level Security for every table.
-- Principle: start from zero access, then grant explicitly.
-- Privileged booking / payment / notification / webhook / audit operations
-- are NEVER available to the public database roles.
-- ===========================================================================

-- ---------------------------------------------------------------------------
-- Baseline: strip all privileges from API roles, enable RLS everywhere.
-- ---------------------------------------------------------------------------
revoke all on all tables in schema public from anon, authenticated;
revoke all on all functions in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;

alter table public.profiles              enable row level security;
alter table public.user_roles            enable row level security;
alter table public.destinations          enable row level security;
alter table public.packages              enable row level security;
alter table public.bookings              enable row level security;
alter table public.payments              enable row level security;
alter table public.booking_status_history enable row level security;
alter table public.notification_logs     enable row level security;
alter table public.webhook_events        enable row level security;
alter table public.audit_logs            enable row level security;

-- FORCE RLS: even table owners are subject to policies (except service_role,
-- which bypasses RLS by role configuration).
alter table public.profiles              force row level security;
alter table public.user_roles            force row level security;
alter table public.destinations          force row level security;
alter table public.packages              force row level security;
alter table public.bookings              force row level security;
alter table public.payments              force row level security;
alter table public.booking_status_history force row level security;
alter table public.notification_logs     force row level security;
alter table public.webhook_events        force row level security;
alter table public.audit_logs            force row level security;

-- ---------------------------------------------------------------------------
-- profiles
-- ---------------------------------------------------------------------------
create policy "profiles_select_own_or_admin"
  on public.profiles for select
  to authenticated
  using (id = auth.uid() or public.is_admin());

create policy "profiles_insert_own"
  on public.profiles for insert
  to authenticated
  with check (id = auth.uid());

-- Customers may update non-identity columns of their own row only.
-- Identity/verification changes are blocked by trigger 0003 (protect_profile_fields).
create policy "profiles_update_own"
  on public.profiles for update
  to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

-- No DELETE policy: profiles are deleted with the auth user by the service.

-- ---------------------------------------------------------------------------
-- user_roles — read-only for the owning user (UI hints only).
-- Roles are NEVER written through the API. Granting/revoking happens through
-- the service role (SQL or an admin edge function) so that a compromised
-- client can never escalate privileges.
-- ---------------------------------------------------------------------------
create policy "user_roles_select_own"
  on public.user_roles for select
  to authenticated
  using (user_id = auth.uid() or public.is_admin());

-- No insert/update/delete policies for anon or authenticated, by design.

-- ---------------------------------------------------------------------------
-- destinations — public read of active rows; admin writes only
-- ---------------------------------------------------------------------------
create policy "destinations_public_read"
  on public.destinations for select
  to anon, authenticated
  using (active = true or public.is_admin());

create policy "destinations_admin_insert"
  on public.destinations for insert
  to authenticated
  with check (public.is_admin());

create policy "destinations_admin_update"
  on public.destinations for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create policy "destinations_admin_delete"
  on public.destinations for delete
  to authenticated
  using (public.is_admin());

-- ---------------------------------------------------------------------------
-- packages — public read of active rows; admin writes only
-- ---------------------------------------------------------------------------
create policy "packages_public_read"
  on public.packages for select
  to anon, authenticated
  using (active = true or public.is_admin());

create policy "packages_admin_insert"
  on public.packages for insert
  to authenticated
  with check (public.is_admin());

create policy "packages_admin_update"
  on public.packages for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create policy "packages_admin_delete"
  on public.packages for delete
  to authenticated
  using (public.is_admin());

-- ---------------------------------------------------------------------------
-- bookings
--   * customers can READ only their own bookings
--   * customers can INSERT only for themselves (status forced by trigger)
--   * customers can NEVER UPDATE (status/commercial fields) — cancellation
--     goes through the cancel_own_booking() RPC; admin changes go through
--     the admin-update-booking edge function (service role)
-- ---------------------------------------------------------------------------
create policy "bookings_select_own_or_admin"
  on public.bookings for select
  to authenticated
  using (user_id = auth.uid() or public.is_admin());

create policy "bookings_insert_own"
  on public.bookings for insert
  to authenticated
  with check (
    user_id = auth.uid()
    and status = 'awaiting_payment'
    and currency = 'INR'
  );

create policy "bookings_admin_update"
  on public.bookings for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create policy "bookings_admin_delete"
  on public.bookings for delete
  to authenticated
  using (public.is_admin());

-- ---------------------------------------------------------------------------
-- payments — read for the booking owner or admin. Writes: service role only.
-- ---------------------------------------------------------------------------
create policy "payments_select_owner_or_admin"
  on public.payments for select
  to authenticated
  using (
    public.is_admin()
    or exists (
      select 1 from public.bookings b
      where b.id = payments.booking_id and b.user_id = auth.uid()
    )
  );

-- ---------------------------------------------------------------------------
-- booking_status_history — read for the booking owner or admin.
-- ---------------------------------------------------------------------------
create policy "history_select_owner_or_admin"
  on public.booking_status_history for select
  to authenticated
  using (
    public.is_admin()
    or exists (
      select 1 from public.bookings b
      where b.id = booking_status_history.booking_id and b.user_id = auth.uid()
    )
  );

-- ---------------------------------------------------------------------------
-- notification_logs — owner of the booking/user or admin. No client writes.
-- ---------------------------------------------------------------------------
create policy "notifications_select_owner_or_admin"
  on public.notification_logs for select
  to authenticated
  using (
    public.is_admin()
    or user_id = auth.uid()
    or exists (
      select 1 from public.bookings b
      where b.id = notification_logs.booking_id and b.user_id = auth.uid()
    )
  );

-- ---------------------------------------------------------------------------
-- webhook_events — service role only (no policies for API roles at all)
-- ---------------------------------------------------------------------------
-- Intentionally no policies: anon and authenticated have zero access.

-- ---------------------------------------------------------------------------
-- audit_logs — admin read; service-role write
-- ---------------------------------------------------------------------------
create policy "audit_select_admin"
  on public.audit_logs for select
  to authenticated
  using (public.is_admin());

-- ---------------------------------------------------------------------------
-- Table grants (RLS still gates row access; these allow statement execution)
-- ---------------------------------------------------------------------------
grant usage on schema public to anon, authenticated;

grant select on public.profiles              to authenticated;
grant select, insert                        on public.user_roles      to authenticated;
grant select                                on public.destinations    to anon, authenticated;
grant select                                on public.packages        to anon, authenticated;
grant select, insert                        on public.bookings        to authenticated;
grant select                                on public.payments        to authenticated;
grant select                                on public.booking_status_history to authenticated;
grant select                                on public.notification_logs to authenticated;
grant select                                on public.audit_logs      to authenticated;

grant select on public.profiles              to service_role;
grant select, insert, update, delete        on public.user_roles      to service_role;
grant select, insert, update, delete        on public.destinations    to service_role;
grant select, insert, update, delete        on public.packages        to service_role;
grant select, insert, update, delete        on public.bookings        to service_role;
grant select, insert, update, delete        on public.payments        to service_role;
grant select, insert, update, delete        on public.booking_status_history to service_role;
grant select, insert, update, delete        on public.notification_logs to service_role;
grant select, insert, update, delete        on public.webhook_events  to service_role;
grant select, insert, update, delete        on public.audit_logs      to service_role;

-- Sequences
grant usage, select on sequence public.booking_ref_seq to public, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Default privileges for future objects
-- ---------------------------------------------------------------------------
alter default privileges in schema public
  revoke all on tables from anon, authenticated;
alter default privileges in schema public
  grant select on tables to authenticated;
alter default privileges in schema public
  grant usage on sequences to authenticated;


-- ===== 0005_auth_sms_hook.sql =====
-- ===========================================================================
-- 0005_auth_sms_hook.sql
-- Fast2SMS delivery of the EXACT OTP generated by Supabase Auth.
--
-- Flow (no separate OTP is ever generated or stored by the app):
--   Supabase Auth generates OTP
--     -> send-sms-otp hook (this file) forwards the payload over pg_net
--     -> Edge Function `send-auth-sms` validates the signed request
--     -> Fast2SMS API delivers the message
--     -> customer verifies against Supabase Auth
--
-- NOTE: Supabase HTTP hooks can alternatively be configured in
-- Dashboard -> Authentication -> Hooks. Either way, the Edge Function
-- validates an HMAC signature derived from SUPABASE_AUTH_HOOK_SECRET,
-- so only Supabase itself can invoke it.
-- ===========================================================================

create extension if not exists pg_net with schema extensions;
create extension if not exists http with schema extensions;

-- Shared secret for hook request signing.
-- NEVER ship a default value. Create the vault secret `send_sms_hook_secret`
-- from a cryptographically random value and set the SAME value in the Edge
-- Function secret `SUPABASE_AUTH_HOOK_SECRET` before running this migration.
do $$
begin
  if not exists (select 1 from vault.secrets where name = 'send_sms_hook_secret') then
    raise exception 'Missing vault secret send_sms_hook_secret. Create it with a cryptographically random value and set SUPABASE_AUTH_HOOK_SECRET to the same value before applying this migration.';
  end if;
end
$$;

-- ---------------------------------------------------------------------------
-- Hook function: forwards the raw OTP payload to the send-auth-sms edge
-- function with an HMAC-SHA256 signature over the exact request body.
-- ---------------------------------------------------------------------------
create or replace function auth.forward_send_sms_otp(payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions, vault, pg_temp
as $$
declare
  v_secret text;
  v_body text;
  v_signature text;
  v_url text := 'https://' || current_setting('app.settings.supabase_ref', true) || '.supabase.co/functions/v1/send-auth-sms';
  v_status int;
begin
  v_body := payload::text;
  v_secret := vault.decrypted_secret('send_sms_hook_secret');
  -- Must match hmacSha256Hex(secret, rawBody) in _shared/crypto.ts.
  v_signature := encode(hmac(v_body, convert_to(v_secret, 'UTF8'), 'sha256'), 'hex');

  -- Log metadata ONLY. Never log the OTP or the full message body.
  insert into public.audit_logs (actor_role, action, entity_type, metadata)
  values ('system', 'auth.sms_hook_invoked', 'supabase_auth',
          jsonb_build_object('phone_hash', encode(digest(coalesce(payload->>'phone',''), 'sha256'), 'hex')));

  perform extensions.http_post(
    url := v_url,
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-supabase-hook-signature', v_signature,
      'x-supabase-hook-event', 'send-sms-otp'
    ),
    content_type := 'application/json',
    body := v_body
  );

  return payload;
exception
  when others then
    insert into public.audit_logs (actor_role, action, entity_type, metadata)
    values ('system', 'auth.sms_hook_failed', 'supabase_auth',
            jsonb_build_object('error', left(sqlerrm, 200)));
    -- Returning null aborts OTP delivery -> the customer receives an error
    -- instead of silently thinking an SMS was sent.
    return null;
end;
$$;

-- ---------------------------------------------------------------------------
-- Register the hook for the send-sms-otp event (position 1000).
-- The `inputs` expression is evaluated by Supabase Auth before calling us.
-- ---------------------------------------------------------------------------
do $$
declare
  v_fn_id oid;
begin
  select oid into v_fn_id from pg_proc where proname = 'forward_send_sms_otp';
  if v_fn_id is null then
    raise exception 'forward_send_sms_otp function not found';
  end if;

  delete from auth.hooks where hook = 'send-sms-otp';

  insert into auth.hooks (id, hook, function_id, inputs, position)
  values (
    gen_random_uuid(),
    'send-sms-otp',
    v_fn_id,
    '["raw_sms" := new.raw_sms, "phone" := new.phone, "user_id" := new.user_id, "event" := new.event_name]'::json,
    1000
  );
end;
$$;

revoke execute on function auth.forward_send_sms_otp(jsonb) from public, anon, authenticated;
grant execute on function auth.forward_send_sms_otp(jsonb) to supabase_auth_admin, service_role;


-- ===== 0006_seed_data.sql =====
-- ===========================================================================
-- 0006_seed_data.sql
-- Reference destinations and packages for Riddhi Tour & Travels.
-- Idempotent: safe to run more than once.
-- ===========================================================================

insert into public.destinations
  (slug, name, region, country, category, summary, description, image_url, attractions, featured, active, sort_order)
values
  ('goa', 'Goa', 'West India', 'India', 'domestic',
   'Golden beaches, Portuguese heritage and vibrant nightlife.',
   'Goa stretches along the Arabian Sea with a unique blend of Indian and Portuguese culture. From the calm north to the secluded south, it offers beach shacks, spice plantations, ancient churches and water sports.',
   'https://images.unsplash.com/photo-1512343879784-a960bf40e7f2?w=1200&q=80',
   array['Baga Beach','Basilica of Bom Jesus','Dudhsagar Falls','Anjuna Flea Market'], true, true, 1),

  ('kashmir-paradise', 'Kashmir', 'North India', 'India', 'domestic',
   'Snow-clad peaks, shikara rides and Mughal gardens.',
   'Kashmir, often called paradise on earth, captivates with Dal Lake houseboats, tulip gardens, and the snow-covered valleys of Gulmarg and Pahalgam.',
   'https://images.unsplash.com/photo-1566837945700-30057527ade0?w=1200&q=80',
   array['Dal Lake','Gulmarg Gondola','Shalimar Bagh','Pahalgam Valley'], true, true, 2),

  ('kerala-backwaters', 'Kerala Backwaters', 'South India', 'India', 'domestic',
   'Houseboat cruises through emerald backwater canals.',
   'Kerala''s backwaters are a network of lagoons, lakes and canals fringed by coconut palms. A houseboat stay in Alleppey is one of India''s most iconic experiences.',
   'https://images.unsplash.com/photo-1602216056096-3b40cc0c9944?w=1200&q=80',
   array['Alleppey Houseboats','Kumarakom Bird Sanctuary','Fort Kochi','Munnar Tea Gardens'], true, true, 3),

  ('rajasthan-heritage', 'Rajasthan Heritage', 'North India', 'India', 'domestic',
   'Forts, palaces and desert sunsets across the desert state.',
   'Rajasthan offers a royal trail through Jaipur, Udaipur, Jaisalmer and Jodhpur — grand forts, lake palaces, folk performances and Thar Desert camps.',
   'https://images.unsplash.com/photo-1477587458883-47145ed94245?w=1200&q=80',
   array['Amber Fort','Udaipur Lake Palace','Jaisalmer Sand Dunes','Mehrangarh Fort'], true, true, 4),

  ('andaman-islands', 'Andaman Islands', 'Bay of Bengal', 'India', 'domestic',
   'Coral reefs, pristine islands and scuba diving.',
   'The Andamans are India''s premier island destination — Radhanagar Beach, Havelock Island dives, and the historic Cellular Jail in Port Blair.',
   'https://images.unsplash.com/photo-1589176654273-6d9f9e5c7e2c?w=1200&q=80',
   array['Radhanagar Beach','Elephant Beach','Cellular Jail','Neil Island'], false, true, 5),

  ('manali-himalayas', 'Manali & Solang', 'Himachal Pradesh', 'India', 'domestic',
   'Mountain escapes, apple orchards and adventure sports.',
   'Manali is the gateway to the Himalayas — Rohtang Pass, Solang Valley paragliding, Hadimba temple and cosy cafés in Old Manali.',
   'https://images.unsplash.com/photo-1626621341517-bbf3d9990a23?w=1200&q=80',
   array['Rohtang Pass','Solang Valley','Old Manali','Hidimba Temple'], false, true, 6),

  ('dubai-luxury', 'Dubai', 'Middle East', 'UAE', 'international',
   'Futuristic skyline, desert safaris and world-class shopping.',
   'Dubai blends ultra-modern architecture with Arabian tradition — Burj Khalifa, Palm Jumeirah, desert safaris and gold souks.',
   'https://images.unsplash.com/photo-1512453979798-5ea266f8880c?w=1200&q=80',
   array['Burj Khalifa','Desert Safari','Dubai Mall','Palm Jumeirah'], true, true, 7),

  ('bali-indonesia', 'Bali', 'Southeast Asia', 'Indonesia', 'international',
   'Rice terraces, temples and tropical beaches.',
   'Bali is Indonesia''s island of the gods — Ubud rice terraces, Uluwatu clifftop temples, Nusa Penida day trips and vibrant Seminyak beaches.',
   'https://images.unsplash.com/photo-1537996194471-e657df975ab4?w=1200&q=80',
   array['Tegallalang Rice Terraces','Uluwatu Temple','Nusa Penida','Seminyak Beach'], true, true, 8),

  ('thailand-bangkok', 'Bangkok & Pattaya', 'Southeast Asia', 'Thailand', 'international',
   'Temples, street food and island beaches.',
   'Thailand pairs Bangkok''s Grand Palace and floating markets with Pattaya''s beaches and Phi Phi islands — value and variety for every traveller.',
   'https://images.unsplash.com/photo-1508009603885-50cf7c579365?w=1200&q=80',
   array['Grand Palace','Floating Market','Phi Phi Islands','Walking Street'], true, true, 9),

  ('singapore-malaysia', 'Singapore & Malaysia', 'Southeast Asia', 'Singapore', 'international',
   'City highlights of Singapore plus Malaysian highlands.',
   'A twin-country tour covering Singapore''s Gardens by the Bay and Universal Studios, plus Kuala Lumpur and Genting Highlands.',
   'https://images.unsplash.com/photo-1525625293386-3f8f99389edd?w=1200&q=80',
   array['Gardens by the Bay','Universal Studios','Petronas Towers','Genting Highlands'], false, true, 10),

  ('nepal-everest', 'Nepal', 'South Asia', 'Nepal', 'international',
   'Kathmandu heritage and Himalayan mountain views.',
   'Nepal offers Kathmandu Durbar Square, Pokhara lakeside serenity and optional Everest scenic flights or short treks.',
   'https://images.unsplash.com/photo-1544735716-392fe2489ffa?w=1200&q=80',
   array['Pashupatinath Temple','Phewa Lake','Swayambhunath','Everest Flight'], false, true, 11),

  ('europe-classic', 'Europe Classic', 'Europe', 'France', 'international',
   'Paris, Switzerland and Amsterdam on one itinerary.',
   'A sweeping European tour through Paris, the Swiss Alps, Amsterdam and the Rhine — the classic first-time Europe experience.',
   'https://images.unsplash.com/photo-1499856871958-5b9627545d1a?w=1200&q=80',
   array['Eiffel Tower','Jungfraujoch','Anne Frank House','Rhine Cruise'], true, true, 12)
on conflict (slug) do nothing;

-- ---------------------------------------------------------------------------
-- Packages
-- ---------------------------------------------------------------------------
insert into public.packages
  (slug, title, subtitle, description, category, destination_id,
   price_inr, discounted_price, duration_days, duration_nights,
   min_travellers, max_travellers, departure_cities, inclusions, exclusions,
   itinerary, image_url, featured, active, sort_order, rating, review_count,
   meta_title, meta_description)
select
  p.slug, p.title, p.subtitle, p.description, p.category::package_category, d.id,
  p.price_inr, p.discounted_price, p.duration_days, p.duration_nights,
  1, 25, p.departure_cities, p.inclusions, p.exclusions,
  p.itinerary::jsonb, p.image_url, p.featured, true, p.sort_order, p.rating, p.review_count,
  p.meta_title, p.meta_description
from (values
  ('goa-beach-bliss-4d',
   'Goa Beach Bliss — 4 Days',
   'North & South Goa with beach stay',
   'A four-day escape covering Baga and Calangute beaches, South Goa''s quiet shores, Fort Aguada sunset point and a spice plantation tour. Includes airport transfers and daily breakfast.',
   'domestic', 'goa', 18999::numeric, 15999::numeric, 4, 3,
   array['Mumbai','Delhi','Bengaluru'], array['3-star beach resort','Daily breakfast','Airport transfers','Sightseeing in AC vehicle','All taxes'], array['Airfare','Lunch & dinner','Water sports','Personal expenses'],
   '[{"day":1,"title":"Arrival & North Goa","details":"Airport pickup, check-in, Baga beach evening."},{"day":2,"title":"North Goa Sightseeing","details":"Fort Aguada, Anjuna, Vagator, Calangute."},{"day":3,"title":"South Goa","details":"Colva beach, Basilica of Bom Jesus, Old Goa."},{"day":4,"title":"Departure","details":"Breakfast and drop to airport."}]'::text,
   'https://images.unsplash.com/photo-1512343879784-a960bf40e7f2?w=1200&q=80', true, 1, 4.7, 212,
   'Goa Beach Bliss 4 Days Tour Package | Riddhi Tour & Travels',
   'Book the Goa Beach Bliss 4-day package with beach resort stay, breakfast and sightseeing. Best price guaranteed.'),

  ('kashmir-paradise-6d',
   'Kashmir Paradise — 6 Days',
   'Srinagar, Gulmarg & Pahalgam',
   'Six days across the valley: shikara ride on Dal Lake, Gulmarg gondola, Pahalgam valley and Mughal gardens, with houseboat and hotel stay.',
   'domestic', 'kashmir-paradise', 42999::numeric, 38999::numeric, 6, 5,
   array['Delhi','Mumbai'], array['Houseboat night','Daily breakfast & dinner','All transfers','Gondola ticket (Phase 1)','Local sightseeing'], array['Airfare','Gondola Phase 2','Pony rides','Personal expenses'],
   '[{"day":1,"title":"Arrival Srinagar","details":"Shikara ride on Dal Lake."},{"day":2,"title":"Gulmarg","details":"Gondola ride, meadow walk."},{"day":3,"title":"Pahalgam","details":"Valley of shepherds, Aru Valley."},{"day":4,"title":"Srinagar","details":"Mughal gardens and Shankaracharya temple."},{"day":5,"title":"Sonmarg (optional)","details":"Thajiwas glacier."},{"day":6,"title":"Departure","details":"Transfer to airport."}]'::text,
   'https://images.unsplash.com/photo-1566837945700-30057527ade0?w=1200&q=80', true, 2, 4.9, 341,
   'Kashmir Paradise 6 Day Tour Package | Riddhi Tour & Travels',
   'Kashmir 6-day package with houseboat stay, Gulmarg gondola and Pahalgam sightseeing.'),

  ('kerala-backwaters-5d',
   'Kerala Backwaters — 5 Days',
   'Alleppey houseboat + Munnar',
   'Five days through God''s Own Country: Munnar tea hills, Alleppey houseboat cruise and Kochi''s heritage streets.',
   'domestic', 'kerala-backwaters', 31999::numeric, 28999::numeric, 5, 4,
   array['Chennai','Bengaluru','Mumbai'], array['1 night houseboat','Daily breakfast','All transfers','Sightseeing'], array['Airfare','Lunch & dinner (except houseboat)','Spice plantation entry'],
   '[{"day":1,"title":"Arrival Kochi","details":"Fort Kochi walk."},{"day":2,"title":"Munnar","details":"Tea museum, Top Station."},{"day":3,"title":"Munnar to Alleppey","details":"Board houseboat."},{"day":4,"title":"Alleppey to Kochi","details":"Backwater cruise."},{"day":5,"title":"Departure","details":"Shopping and transfer."}]'::text,
   'https://images.unsplash.com/photo-1602216056096-3b40cc0c9944?w=1200&q=80', true, 3, 4.8, 178,
   'Kerala Backwaters 5 Day Tour Package | Riddhi Tour & Travels',
   'Kerala 5-day package with Alleppey houseboat stay, Munnar hills and Kochi heritage walk.'),

  ('rajasthan-royal-7d',
   'Rajasthan Royal Trail — 7 Days',
   'Jaipur, Jodhpur, Jaisalmer & Udaipur',
   'The classic royal circuit: pink city forts, blue city ramparts, desert camp under the stars and Udaipur''s lake palaces.',
   'domestic', 'rajasthan-heritage', 37999::numeric, 34999::numeric, 7, 6,
   array['Delhi','Ahmedabad'], array['Heritage hotel stays','Daily breakfast','AC vehicle with driver','Desert camp with dinner'], array['Airfare','Entry tickets','Camel ride','Lunch & dinner (except desert camp)'],
   '[{"day":1,"title":"Jaipur","details":"Hawa Mahal, City Palace."},{"day":2,"title":"Jaipur","details":"Amber Fort, Jal Mahal."},{"day":3,"title":"Jodhpur","details":"Mehrangarh Fort."},{"day":4,"title":"Jaisalmer","details":"Sonar Qila, Gadisar Lake."},{"day":5,"title":"Desert Camp","details":"Sam sand dunes."},{"day":6,"title":"Udaipur","details":"Lake Pichola boat ride."},{"day":7,"title":"Departure","details":"City Palace and airport drop."}]'::text,
   'https://images.unsplash.com/photo-1477587458883-47145ed94245?w=1200&q=80', false, 4, 4.8, 264,
   'Rajasthan Royal Trail 7 Day Tour | Riddhi Tour & Travels',
   'Rajasthan 7-day heritage circuit covering Jaipur, Jodhpur, Jaisalmer and Udaipur.'),

  ('andaman-havelock-6d',
   'Andaman Havelock Escape — 6 Days',
   'Port Blair, Havelock & Neil Island',
   'Island hopping with Radhanagar Beach, Elephant Beach scuba option and coral snorkelling at Neil Island.',
   'domestic', 'andaman-islands', 54999::numeric, 49999::numeric, 6, 5,
   array['Chennai','Kolkata','Bengaluru'], array['Ferry tickets','Daily breakfast','All transfers','Snorkelling session'], array['Airfare','Scuba diving','Water sports','Personal expenses'],
   '[{"day":1,"title":"Port Blair","details":"Cellular Jail light & sound show."},{"day":2,"title":"Havelock","details":"Ferry to Radhanagar Beach."},{"day":3,"title":"Elephant Beach","details":"Snorkelling and water sports."},{"day":4,"title":"Neil Island","details":"Natural bridge and Bharatpur Beach."},{"day":5,"title":"Return Port Blair","details":"Shopping."},{"day":6,"title":"Departure","details":"Airport drop."}]'::text,
   'https://images.unsplash.com/photo-1589176654273-6d9f9e5c7e2c?w=1200&q=80', false, 5, 4.9, 143,
   'Andaman Havelock 6 Day Tour Package | Riddhi Tour & Travels',
   'Andaman 6-day island package with Havelock, Neil Island and Radhanagar Beach.'),

  ('manali-solang-5d',
   'Manali & Solang Adventure — 5 Days',
   'Rohtang, Solang Valley and Old Manali',
   'A mountain break with Rohtang Pass permit, Solang adventure sports, Hadimba temple and Old Manali café hopping.',
   'domestic', 'manali-himalayas', 24999::numeric, 22499::numeric, 5, 4,
   array['Delhi','Chandigarh'], array['Hotel with breakfast','All transfers','Rohtang permit','Sightseeing'], array['Airfare','Solang adventure activities','Lunch & dinner','Personal expenses'],
   '[{"day":1,"title":"Arrival Manali","details":"Check-in, Mall Road."},{"day":2,"title":"Rohtang Pass","details":"Day trip with permit."},{"day":3,"title":"Solang Valley","details":"Adventure sports."},{"day":4,"title":"Old Manali","details":"Hadimba temple, cafés."},{"day":5,"title":"Departure","details":"Transfer to airport."}]'::text,
   'https://images.unsplash.com/photo-1626621341517-bbf3d9990a23?w=1200&q=80', false, 6, 4.6, 198,
   'Manali & Solang 5 Day Tour Package | Riddhi Tour & Travels',
   'Manali 5-day package with Rohtang Pass and Solang Valley adventure.'),

  ('dubai-luxe-6d',
   'Dubai Luxe — 6 Days',
   'Burj Khalifa, desert safari & Marina cruise',
   'Six days of Dubai highlights: Burj Khalifa At The Top, desert safari with BBQ dinner, Dhow cruise and a day at Dubai Parks.',
   'international', 'dubai-luxury', 89999::numeric, 84999::numeric, 6, 5,
   array['Mumbai','Delhi','Bengaluru'], array['4-star hotel','Daily breakfast','All transfers','Desert safari with dinner','Burj Khalifa 124th floor'], array['Airfare','Visa charges','Lunch & dinner (except safari)','City tax'],
   '[{"day":1,"title":"Arrival Dubai","details":"Marina walk."},{"day":2,"title":"City Tour","details":"Burj Khalifa, Dubai Mall fountain show."},{"day":3,"title":"Desert Safari","details":"Dune bashing and BBQ dinner."},{"day":4,"title":"Dhow Cruise","details":"Creek dinner cruise."},{"day":5,"title":"Free day / Parks","details":"Optional theme park."},{"day":6,"title":"Departure","details":"Airport transfer."}]'::text,
   'https://images.unsplash.com/photo-1512453979798-5ea266f8880c?w=1200&q=80', true, 7, 4.8, 302,
   'Dubai Luxe 6 Day Tour Package | Riddhi Tour & Travels',
   'Dubai 6-day package with Burj Khalifa, desert safari and Dhow cruise.'),

  ('bali-honeymoon-7d',
   'Bali Honeymoon — 7 Days',
   'Ubud, Seminyak & Nusa Penida',
   'A romantic week: Ubud jungle swings, private pool villa, Nusa Penida island tour and Seminyak sunset dinners.',
   'international', 'bali-indonesia', 94999::numeric, 89999::numeric, 7, 6,
   array['Mumbai','Delhi'], array['Private pool villa','Daily breakfast','Airport transfers','Nusa Penida tour','Couples massage'], array['Airfare','Visa on arrival','Lunch & dinner','Personal expenses'],
   '[{"day":1,"title":"Arrival Ubud","details":"Villa check-in."},{"day":2,"title":"Ubud","details":"Tegallalang, monkey forest."},{"day":3,"title":"Nusa Penida","details":"Day tour by fast boat."},{"day":4,"title":"Transfer Seminyak","details":"Beach day."},{"day":5,"title":"Free day","details":"Sunset dinner."},{"day":6,"title":"Couples spa","details":"Optional water sports."},{"day":7,"title":"Departure","details":"Airport drop."}]'::text,
   'https://images.unsplash.com/photo-1537996194471-e657df975ab4?w=1200&q=80', true, 8, 4.9, 221,
   'Bali Honeymoon 7 Day Tour Package | Riddhi Tour & Travels',
   'Bali 7-day honeymoon package with private villa, Ubud and Nusa Penida tour.'),

  ('thailand-explorer-6d',
   'Thailand Explorer — 6 Days',
   'Bangkok & Pattaya with coral island',
   'Temples, floating markets and Pattaya''s coral island — the perfect first international trip from India.',
   'international', 'thailand-bangkok', 59999::numeric, 54999::numeric, 6, 5,
   array['Mumbai','Delhi','Kolkata'], array['4-star hotel','Daily breakfast','All transfers','Coral Island tour','City tour'], array['Airfare','Visa','Lunch & dinner','Personal expenses'],
   '[{"day":1,"title":"Arrival Bangkok","details":"Check-in."},{"day":2,"title":"Bangkok","details":"Grand Palace, Wat Pho."},{"day":3,"title":"Floating market","details":"Damnoen Saduak."},{"day":4,"title":"Pattaya","details":"Coral Island tour."},{"day":5,"title":"Pattaya","details":"Free day, Walking Street."},{"day":6,"title":"Departure","details":"Airport transfer."}]'::text,
   'https://images.unsplash.com/photo-1508009603885-50cf7c579365?w=1200&q=80', false, 9, 4.6, 187,
   'Thailand Explorer 6 Day Tour Package | Riddhi Tour & Travels',
   'Thailand 6-day package covering Bangkok and Pattaya with coral island tour.'),

  ('singapore-malaysia-7d',
   'Singapore & Malaysia — 7 Days',
   'Gardens by the Bay to Genting Highlands',
   'A twin-country tour with Universal Studios, Gardens by the Bay, KL city tour and Genting Highlands.',
   'international', 'singapore-malaysia', 109999::numeric, 104999::numeric, 7, 6,
   array['Mumbai','Delhi','Chennai'], array['4-star hotel','Daily breakfast','All transfers','Universal Studios ticket','Genting cable car'], array['Airfare','Visa','Lunch & dinner','Personal expenses'],
   '[{"day":1,"title":"Arrival Singapore","details":"Marina Bay Sands light show."},{"day":2,"title":"Universal Studios","details":"Full day."},{"day":3,"title":"Gardens by the Bay","details":"Cloud Forest, Flower Dome."},{"day":4,"title":"Johor / KL","details":"Cross to Malaysia."},{"day":5,"title":"Kuala Lumpur","details":"Petronas Towers, Batu Caves."},{"day":6,"title":"Genting Highlands","details":"Cable car, theme park."},{"day":7,"title":"Departure","details":"Airport transfer."}]'::text,
   'https://images.unsplash.com/photo-1525625293386-3f8f99389edd?w=1200&q=80', false, 10, 4.7, 156,
   'Singapore & Malaysia 7 Day Tour Package | Riddhi Tour & Travels',
   'Singapore and Malaysia 7-day package with Universal Studios and Genting Highlands.'),

  ('nepal-serenity-5d',
   'Nepal Serenity — 5 Days',
   'Kathmandu & Pokhara',
   'Heritage temples in Kathmandu, lakeside Pokhara and an optional Himalayan scenic flight.',
   'international', 'nepal-everest', 44999::numeric, 41999::numeric, 5, 4,
   array['Delhi','Kolkata'], array['3-star hotels','Daily breakfast','All transfers','Scenic flight (optional add-on)'], array['Airfare','Entry tickets','Lunch & dinner'],
   '[{"day":1,"title":"Arrival Kathmandu","details":"Durbar Square."},{"day":2,"title":"Kathmandu","details":"Pashupatinath, Boudhanath."},{"day":3,"title":"Pokhara","details":"Drive/fly to lakeside."},{"day":4,"title":"Pokhara","details":"Sarangkot sunrise, Davis Falls."},{"day":5,"title":"Departure","details":"Return to Kathmandu."}]'::text,
   'https://images.unsplash.com/photo-1544735716-392fe2489ffa?w=1200&q=80', false, 11, 4.5, 94,
   'Nepal Serenity 5 Day Tour Package | Riddhi Tour & Travels',
   'Nepal 5-day package covering Kathmandu heritage and Pokhara lakeside.'),

  ('europe-grand-10d',
   'Europe Grand Tour — 10 Days',
   'Paris, Switzerland & Amsterdam',
   'The flagship Europe itinerary: Eiffel Tower, Swiss Alps rail, Rhine cruise and Amsterdam canals.',
   'international', 'europe-classic', 249999::numeric, 234999::numeric, 10, 9,
   array['Delhi','Mumbai'], array['4-star hotels','Daily breakfast','All transfers','Swiss travel pass (3-day)','Rhine cruise'], array['Airfare','Schengen visa','Lunch & dinner','Travel insurance'],
   '[{"day":1,"title":"Arrival Paris","details":"Seine cruise."},{"day":2,"title":"Paris","details":"Eiffel Tower, Louvre."},{"day":3,"title":"Interlaken","details":"Train to Switzerland."},{"day":4,"title":"Jungfraujoch","details":"Top of Europe."},{"day":5,"title":"Lucerne","details":"Lion monument."},{"day":6,"title":"Rhine","details":"Cruise and falls."},{"day":7,"title":"Amsterdam","details":"Canal cruise."},{"day":8,"title":"Amsterdam","details":"Museums."},{"day":9,"title":"Brussels","details":"Day trip."},{"day":10,"title":"Departure","details":"Airport transfer."}]'::text,
   'https://images.unsplash.com/photo-1499856871958-5b9627545d1a?w=1200&q=80', false, 12, 4.9, 87,
   'Europe Grand 10 Day Tour Package | Riddhi Tour & Travels',
   'Europe 10-day package covering Paris, Switzerland and Amsterdam with rail passes.')
) as p(slug, title, subtitle, description, category, dest_slug, price_inr, discounted_price,
       duration_days, duration_nights, departure_cities, inclusions, exclusions, itinerary,
       image_url, featured, sort_order, rating, review_count, meta_title, meta_description)
join public.destinations d on d.slug = p.dest_slug
where not exists (select 1 from public.packages x where x.slug = p.slug);


-- ===== 0007_admin_bootstrap.sql =====
-- ===========================================================================
-- 0007_admin_bootstrap.sql
-- How to create the FIRST administrator. Admin roles are database-assigned
-- only; there is no code path that grants admin from the client, and public
-- signup can never assign a role other than `customer`.
--
-- RUN THIS MANUALLY IN THE SUPABASE SQL EDITOR (service role context).
-- ===========================================================================

-- ---------------------------------------------------------------------------
-- Step 1 — create the admin's auth user (choose ONE method)
-- ---------------------------------------------------------------------------
-- Method A: create the user in Dashboard -> Authentication -> Users -> Add user
--           (email + password, "Auto Confirm User" checked), then note the UUID.
--
-- Method B: create from SQL (password hash is a bcrypt placeholder you replace):
--
-- insert into auth.users (
--   instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
--   raw_app_meta_data, raw_user_meta_data, created_at, updated_at
-- ) values (
--   '00000000-0000-0000-0000-000000000000',
--   gen_random_uuid(), 'authenticated', 'authenticated',
--   'admin@riddhitravels.in',
--   crypt('STRONG-UNIQUE-PASSWORD', gen_salt('bf')),
--   now(),
--   '{"provider":"email","providers":["email"]}'::jsonb,
--   '{"full_name":"Riddhi Admin"}'::jsonb,
--   now(), now()
-- );

-- ---------------------------------------------------------------------------
-- Step 2 — grant the admin role (runs as superuser / service role)
-- ---------------------------------------------------------------------------
-- Replace the email with the real admin address.
create or replace function public.grant_admin_role(p_email text)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid;
begin
  -- This function is intentionally not executable by anon/authenticated.
  select id into v_user_id from auth.users where lower(email) = lower(p_email);

  if v_user_id is null then
    raise exception 'no auth user found for %', p_email;
  end if;

  insert into public.user_roles (user_id, role, granted_by, granted_at)
  values (v_user_id, 'admin', null, now())
  on conflict (user_id, role) do nothing;

  insert into public.profiles (id, full_name, email, email_verified, phone_verified)
  values (v_user_id, coalesce((select raw_user_meta_data ->> 'full_name' from auth.users where id = v_user_id), 'Riddhi Admin'),
          p_email, true, false)
  on conflict (id) do update set email = excluded.email;
end;
$$;

-- Lock the function down: service role / SQL editor only.
revoke execute on function public.grant_admin_role(text) from public, anon, authenticated;
grant execute on function public.grant_admin_role(text) to service_role;

-- Usage:
--   select public.grant_admin_role('admin@riddhitravels.in');

-- ---------------------------------------------------------------------------
-- Step 3 — verification queries (run these after bootstrapping)
-- ---------------------------------------------------------------------------
-- select u.email, ur.role
-- from auth.users u
-- join public.user_roles ur on ur.user_id = u.id
-- order by ur.granted_at desc;

-- ---------------------------------------------------------------------------
-- Notes
-- ---------------------------------------------------------------------------
-- * Never insert into public.user_roles from application code.
-- * Admin actions are performed by edge functions holding the service-role
--   key, and every one of them writes to public.audit_logs.
-- * To demote an admin: delete the row from public.user_roles as service role.
-- * super_admin may grant/revoke roles through the admin-manage-package or a
--   dedicated service endpoint; support/admin cannot modify roles.


-- ===== 0008_enquiries_and_storage.sql =====
-- ===========================================================================
-- 0008_enquiries_and_storage.sql
-- Public travel-enquiry form table + private storage buckets for
-- profile images and booking documents (receipts, ID proofs).
-- ===========================================================================

create table if not exists public.enquiries (
  id           uuid primary key default gen_random_uuid(),
  name         text not null check (char_length(name) between 2 and 120),
  phone        text not null check (phone ~ '^\+91[6-9]\d{9}$'),
  destination  text check (destination is null or char_length(destination) <= 120),
  message      text not null check (char_length(message) between 10 and 2000),
  handled      boolean not null default false,
  handled_by   uuid references auth.users (id) on delete set null,
  created_at   timestamptz not null default now()
);

create index if not exists idx_enquiries_created on public.enquiries (created_at desc);
create index if not exists idx_enquiries_handled on public.enquiries (handled) where handled = false;

alter table public.enquiries enable row level security;
alter table public.enquiries force row level security;

-- Anyone (incl. anonymous) may SUBMIT an enquiry; only admins may read them.
-- Insert rate limiting is handled client-side + Supabase API rate limits;
-- privileged reads are admin-only.
create policy "enquiries_insert_public"
  on public.enquiries for insert
  to anon, authenticated
  with check (char_length(name) between 2 and 120);

create policy "enquiries_admin_read"
  on public.enquiries for select
  to authenticated
  using (public.is_admin());

create policy "enquiries_admin_update"
  on public.enquiries for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

grant insert on public.enquiries to anon;
grant select, insert on public.enquiries to authenticated;
grant select, insert, update on public.enquiries to service_role;

-- ---------------------------------------------------------------------------
-- Storage buckets
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('avatars', 'avatars', true, 2097152, array['image/png', 'image/jpeg', 'image/webp']),
  ('package-media', 'package-media', true, 10485760, array['image/png', 'image/jpeg', 'image/webp', 'image/avif']),
  ('booking-documents', 'booking-documents', false, 5242880, array['image/png', 'image/jpeg', 'image/webp', 'application/pdf'])
on conflict (id) do nothing;

-- avatars: owner may read/write own folder; public read.
drop policy if exists avatars_public_read on storage.objects;
create policy "avatars_public_read"
  on storage.objects for select
  to public
  using (bucket_id = 'avatars');

drop policy if exists avatars_owner_insert on storage.objects;
create policy "avatars_owner_insert"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists avatars_owner_update on storage.objects;
create policy "avatars_owner_update"
  on storage.objects for update
  to authenticated
  using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists avatars_owner_delete on storage.objects;
create policy "avatars_owner_delete"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- booking-documents: PRIVATE bucket, owner + admin only.
drop policy if exists booking_docs_owner_read on storage.objects;
create policy "booking_docs_owner_read"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'booking-documents'
    and (
      (storage.foldername(name))[1] = auth.uid()::text
      or public.is_admin()
    )
  );

drop policy if exists booking_docs_owner_insert on storage.objects;
create policy "booking_docs_owner_insert"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'booking-documents'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists booking_docs_owner_delete on storage.objects;
create policy "booking_docs_owner_delete"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'booking-documents'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- package-media: public read, admin write (service role for writes).
drop policy if exists package_media_public_read on storage.objects;
create policy "package_media_public_read"
  on storage.objects for select
  to public
  using (bucket_id = 'package-media');


-- ===== 0009_ground_transport.sql =====
-- ===========================================================================
-- 0009_ground_transport.sql
-- Ground-transport domain: fleet, drivers, trip bookings, corporate clients,
-- pricing, gallery, reviews and editable website content.
--
-- This is a NEW domain alongside the existing tour-package bookings table.
-- It does not alter, rename or duplicate package/payment tables, so the
-- existing Razorpay package flow remains fully backward compatible.
-- ===========================================================================

-- ---------------------------------------------------------------------------
-- 0. Enums
-- ---------------------------------------------------------------------------
do $$
begin
  if not exists (select 1 from pg_type where typname = 'trip_booking_type') then
    create type public.trip_booking_type as enum (
      'one_way', 'round_trip', 'airport_pickup', 'airport_drop',
      'local_rental', 'tour_package', 'corporate'
    );
  end if;
  if not exists (select 1 from pg_type where typname = 'trip_booking_status') then
    create type public.trip_booking_status as enum (
      'new_enquiry', 'pending', 'pending_quotation', 'quoted', 'confirmed',
      'driver_assigned', 'vehicle_assigned', 'in_progress', 'completed', 'cancelled'
    );
  end if;
  if not exists (select 1 from pg_type where typname = 'vehicle_status') then
    create type public.vehicle_status as enum (
      'available', 'booked', 'on_trip', 'maintenance', 'inactive'
    );
  end if;
  if not exists (select 1 from pg_type where typname = 'driver_status') then
    create type public.driver_status as enum ('available', 'assigned', 'on_trip', 'inactive');
  end if;
end
$$;

-- ---------------------------------------------------------------------------
-- 1. Vehicle categories
-- ---------------------------------------------------------------------------
create table if not exists public.vehicle_categories (
  id            uuid primary key default gen_random_uuid(),
  slug          text not null unique check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  name          text not null check (char_length(name) between 2 and 80),
  description   text not null default '' check (char_length(description) <= 1000),
  image_url     text check (image_url is null or image_url ~ '^https://'),
  capacity_min  integer not null default 1 check (capacity_min >= 1),
  capacity_max  integer not null default 7 check (capacity_max >= capacity_min),
  featured      boolean not null default false,
  active        boolean not null default true,
  sort_order    integer not null default 0,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- 2. Vehicles
-- ---------------------------------------------------------------------------
create table if not exists public.vehicles (
  id                    uuid primary key default gen_random_uuid(),
  slug                  text unique check (slug is null or slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  name                  text not null check (char_length(name) between 2 and 120),
  brand                 text not null default '' check (char_length(brand) <= 80),
  model                 text not null default '' check (char_length(model) <= 80),
  category_id           uuid references public.vehicle_categories (id) on delete set null,
  registration_number   text unique check (registration_number is null or char_length(registration_number) <= 20),
  seating_capacity      integer not null check (seating_capacity between 1 and 60),
  ac                    boolean not null default true,
  fuel_type             text not null default 'petrol'
                        check (fuel_type in ('petrol', 'diesel', 'cng', 'electric', 'hybrid')),
  transmission          text not null default 'automatic'
                        check (transmission in ('automatic', 'manual')),
  images                text[] not null default '{}',
  features              text[] not null default '{}',
  description           text not null default '' check (char_length(description) <= 4000),
  rate_per_km           numeric(10, 2) not null default 0 check (rate_per_km >= 0),
  local_rental_price    numeric(10, 2) not null default 0 check (local_rental_price >= 0),
  airport_price         numeric(10, 2) not null default 0 check (airport_price >= 0),
  extra_km_rate         numeric(10, 2) not null default 0 check (extra_km_rate >= 0),
  extra_hour_rate       numeric(10, 2) not null default 0 check (extra_hour_rate >= 0),
  min_km_per_day        integer not null default 0 check (min_km_per_day >= 0),
  driver_allowance      numeric(10, 2) not null default 0 check (driver_allowance >= 0),
  night_charge          numeric(10, 2) not null default 0 check (night_charge >= 0),
  status                vehicle_status not null default 'available',
  maintenance_notes     text not null default '' check (char_length(maintenance_notes) <= 1000),
  featured              boolean not null default false,
  active                boolean not null default true,
  sort_order            integer not null default 0,
  meta_title            text check (meta_title is null or char_length(meta_title) <= 70),
  meta_description      text check (meta_description is null or char_length(meta_description) <= 160),
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now()
);

-- Only https image URLs may be stored (defeats javascript:/data: injection).
-- Shared by vehicles (text[] `images`), categories and gallery (text `image_url`),
-- so it inspects the row generically instead of assuming a single column name.
create or replace function public.guard_image_urls()
returns trigger language plpgsql set search_path = public, pg_temp as $$
declare
  rec jsonb := to_jsonb(new);
begin
  if jsonb_typeof(rec -> 'images') = 'array' then
    if exists (
      select 1 from jsonb_array_elements_text(rec -> 'images') as u(image_url)
      where u.image_url !~ '^https://'
    ) then
      raise exception 'image urls must be absolute https urls';
    end if;
  end if;
  if jsonb_typeof(rec -> 'image_url') = 'string' and (rec ->> 'image_url') !~ '^https://' then
    raise exception 'image url must be an absolute https url';
  end if;
  return new;
end;
$$;
drop trigger if exists vehicles_guard_image_urls on public.vehicles;
create trigger vehicles_guard_image_urls before insert or update on public.vehicles
  for each row execute function public.guard_image_urls();
drop trigger if exists categories_guard_image_urls on public.vehicle_categories;
create trigger categories_guard_image_urls before insert or update on public.vehicle_categories
  for each row execute function public.guard_image_urls();

-- ---------------------------------------------------------------------------
-- 3. Drivers
-- ---------------------------------------------------------------------------
create table if not exists public.drivers (
  id                  uuid primary key default gen_random_uuid(),
  name                text not null check (char_length(name) between 2 and 120),
  phone               text not null unique check (phone ~ '^\+91[6-9]\d{9}$'),
  email               text check (email is null or email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  address             text not null default '' check (char_length(address) <= 300),
  license_number      text not null check (char_length(license_number) between 5 and 40),
  license_expiry      date not null,
  profile_image       text check (profile_image is null or profile_image ~ '^https://'),
  documents           jsonb not null default '[]'::jsonb,
  status              driver_status not null default 'available',
  assigned_vehicle_id uuid references public.vehicles (id) on delete set null,
  notes               text not null default '' check (char_length(notes) <= 1000),
  active              boolean not null default true,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- 4. Trip bookings (all seven booking types)
-- ---------------------------------------------------------------------------
create sequence if not exists public.trip_booking_ref_seq start 1;

create table if not exists public.trip_bookings (
  id                    uuid primary key default gen_random_uuid(),
  booking_ref           text not null unique check (booking_ref ~ '^RTTR-\d{4}-\d{5}$'),
  booking_type          public.trip_booking_type not null,
  status                public.trip_booking_status not null default 'new_enquiry',

  user_id               uuid references auth.users (id) on delete set null,
  customer_name         text not null check (char_length(customer_name) between 2 and 120),
  phone                 text not null check (phone ~ '^\+91[6-9]\d{9}$'),
  email                 text check (email is null or email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  company_name          text check (company_name is null or char_length(company_name) <= 160),
  gstin                 text check (gstin is null or char_length(gstin) <= 20),

  pickup_location       text not null default '' check (char_length(pickup_location) <= 200),
  drop_location         text not null default '' check (char_length(drop_location) <= 200),
  airport               text not null default '' check (char_length(airport) <= 160),
  flight_number         text not null default '' check (char_length(flight_number) <= 30),
  airline               text not null default '' check (char_length(airline) <= 80),
  travel_date           date not null,
  travel_time           text not null default '' check (char_length(travel_time) <= 8),
  return_date           date,
  return_time           text not null default '' check (char_length(return_time) <= 8),
  duration_hours        integer check (duration_hours is null or (duration_hours >= 1 and duration_hours <= 720)),
  passengers            integer not null default 1 check (passengers between 1 and 60),
  luggage               text not null default '' check (char_length(luggage) <= 120),
  additional_stops      text not null default '' check (char_length(additional_stops) <= 500),

  vehicle_category_id   uuid references public.vehicle_categories (id) on delete set null,
  preferred_vehicle_id  uuid references public.vehicles (id) on delete set null,
  assigned_vehicle_id   uuid references public.vehicles (id) on delete set null,
  assigned_driver_id    uuid references public.drivers (id) on delete set null,
  package_id            uuid references public.packages (id) on delete set null,

  distance_km           numeric(10, 2) check (distance_km is null or distance_km >= 0),
  estimated_amount      numeric(12, 2) check (estimated_amount is null or estimated_amount >= 0),
  final_quotation       numeric(12, 2) check (final_quotation is null or final_quotation >= 0),
  advance_amount        numeric(12, 2) not null default 0 check (advance_amount >= 0),
  balance_amount        numeric(12, 2) not null default 0 check (balance_amount >= 0),
  payment_status        text not null default 'unpaid'
                        check (payment_status in ('unpaid', 'partial', 'paid', 'failed', 'refunded')),

  customer_notes        text not null default '' check (char_length(customer_notes) <= 1000),
  admin_notes           text not null default '' check (char_length(admin_notes) <= 2000),
  corporate_requirements text not null default '' check (char_length(corporate_requirements) <= 2000),
  booking_source        text not null default 'website' check (char_length(booking_source) <= 40),

  quoted_at             timestamptz,
  confirmed_at          timestamptz,
  completed_at          timestamptz,
  cancelled_at          timestamptz,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),

  constraint trip_return_after_travel check (return_date is null or return_date >= travel_date),
  constraint trip_travel_not_past check (travel_date >= (now() at time zone 'utc')::date - 1),
  constraint trip_cancel_timestamp check (
    (status = 'cancelled' and cancelled_at is not null)
    or (status <> 'cancelled' and cancelled_at is null)
  )
);

create index if not exists idx_trip_bookings_created on public.trip_bookings (created_at desc);
create index if not exists idx_trip_bookings_status on public.trip_bookings (status);
create index if not exists idx_trip_bookings_type on public.trip_bookings (booking_type);
create index if not exists idx_trip_bookings_phone on public.trip_bookings (phone);
create index if not exists idx_trip_bookings_user on public.trip_bookings (user_id, created_at desc);
create index if not exists idx_trip_bookings_travel_date on public.trip_bookings (travel_date);
create index if not exists idx_trip_bookings_vehicle on public.trip_bookings (assigned_vehicle_id);
create index if not exists idx_trip_bookings_driver on public.trip_bookings (assigned_driver_id);

-- Booking reference + server-controlled initial state.
create or replace function public.prepare_trip_booking()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  -- Every new booking starts as an unverified enquiry. References are always
  -- server-generated, and callers can never self-confirm, self-price or assign
  -- vehicles/drivers. This also applies to the create_trip_booking RPC.
  new.booking_ref := 'RTTR-' || to_char(now(), 'YYYY') || '-' ||
    lpad(nextval('public.trip_booking_ref_seq')::text, 5, '0');
  new.status := 'new_enquiry';
  new.payment_status := 'unpaid';
  new.final_quotation := null;
  new.advance_amount := 0;
  new.balance_amount := 0;
  new.assigned_vehicle_id := null;
  new.assigned_driver_id := null;
  new.admin_notes := '';
  new.user_id := auth.uid();

  new.quoted_at := null;
  new.confirmed_at := null;
  new.completed_at := null;
  new.cancelled_at := null;
  return new;
end;
$$;
drop trigger if exists prepare_trip_booking_insert on public.trip_bookings;
create trigger prepare_trip_booking_insert before insert on public.trip_bookings
  for each row execute function public.prepare_trip_booking();

-- Status timestamps + history.
create or replace function public.guard_trip_booking_update()
returns trigger language plpgsql set search_path = public, pg_temp as $$
begin
  if new.status = 'quoted' and new.quoted_at is null then new.quoted_at := now(); end if;
  if new.status in ('confirmed', 'driver_assigned', 'vehicle_assigned', 'in_progress') and new.confirmed_at is null then new.confirmed_at := now(); end if;
  if new.status = 'completed' and new.completed_at is null then new.completed_at := now(); end if;
  if new.status = 'cancelled' and new.cancelled_at is null then new.cancelled_at := now(); end if;
  if new.status <> 'cancelled' then new.cancelled_at := null; end if;
  return new;
end;
$$;
drop trigger if exists guard_trip_booking_update on public.trip_bookings;
create trigger guard_trip_booking_update before update on public.trip_bookings
  for each row execute function public.guard_trip_booking_update();

create table if not exists public.trip_booking_status_history (
  id            uuid primary key default gen_random_uuid(),
  booking_id    uuid not null references public.trip_bookings (id) on delete cascade,
  old_status    public.trip_booking_status,
  new_status    public.trip_booking_status not null,
  changed_by    uuid references auth.users (id) on delete set null,
  reason        text not null default '' check (char_length(reason) <= 500),
  created_at    timestamptz not null default now()
);
create index if not exists idx_trip_history_booking on public.trip_booking_status_history (booking_id, created_at desc);

create or replace function public.record_trip_status_history()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.status is distinct from old.status then
    insert into public.trip_booking_status_history (booking_id, old_status, new_status, changed_by, reason)
    values (new.id, old.status, new.status, auth.uid(), left(coalesce(new.admin_notes, ''), 500));
  end if;
  return new;
end;
$$;
drop trigger if exists record_trip_status on public.trip_bookings;
create trigger record_trip_status after update on public.trip_bookings
  for each row execute function public.record_trip_status_history();

create table if not exists public.trip_booking_notes (
  id          uuid primary key default gen_random_uuid(),
  booking_id  uuid not null references public.trip_bookings (id) on delete cascade,
  author_role text not null default 'system'
              check (author_role in ('customer', 'support', 'admin', 'super_admin', 'system')),
  note        text not null check (char_length(note) between 1 and 2000),
  created_at  timestamptz not null default now()
);
create index if not exists idx_trip_notes_booking on public.trip_booking_notes (booking_id, created_at desc);

-- ---------------------------------------------------------------------------
-- 5. Corporate clients + enquiries
-- ---------------------------------------------------------------------------
create table if not exists public.corporate_clients (
  id             uuid primary key default gen_random_uuid(),
  company_name   text not null check (char_length(company_name) between 2 and 160),
  contact_person text not null default '' check (char_length(contact_person) <= 120),
  phone          text not null check (phone ~ '^\+91[6-9]\d{9}$'),
  email          text check (email is null or email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  gstin          text check (gstin is null or char_length(gstin) <= 20),
  service_type   text not null default '' check (char_length(service_type) <= 120),
  contract_start date,
  contract_end   date,
  contract_value numeric(12, 2) not null default 0 check (contract_value >= 0),
  notes          text not null default '' check (char_length(notes) <= 2000),
  active         boolean not null default true,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create index if not exists idx_corporate_clients_created on public.corporate_clients (created_at desc);

create table if not exists public.corporate_enquiries (
  id            uuid primary key default gen_random_uuid(),
  company_name  text not null check (char_length(company_name) between 2 and 160),
  contact_person text not null check (char_length(contact_person) between 2 and 120),
  phone         text not null check (phone ~ '^\+91[6-9]\d{9}$'),
  email         text check (email is null or email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  gstin         text check (gstin is null or char_length(gstin) <= 20),
  employees     integer check (employees is null or (employees >= 1 and employees <= 100000)),
  vehicles_needed integer check (vehicles_needed is null or (vehicles_needed >= 1 and vehicles_needed <= 500)),
  service_type  text not null default '' check (char_length(service_type) <= 160),
  contract_duration text not null default '' check (char_length(contract_duration) <= 120),
  requirements  text not null default '' check (char_length(requirements) <= 2000),
  handled       boolean not null default false,
  created_at    timestamptz not null default now()
);
create index if not exists idx_corporate_enquiries_created on public.corporate_enquiries (created_at desc);

-- ---------------------------------------------------------------------------
-- 6. Package enquiries (with traveller details)
-- ---------------------------------------------------------------------------
create table if not exists public.package_enquiries (
  id             uuid primary key default gen_random_uuid(),
  package_id     uuid not null references public.packages (id) on delete restrict,
  customer_name  text not null check (char_length(customer_name) between 2 and 120),
  phone          text not null check (phone ~ '^\+91[6-9]\d{9}$'),
  email          text check (email is null or email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  travellers     integer not null default 1 check (travellers between 1 and 60),
  travel_date    date,
  message        text not null default '' check (char_length(message) <= 2000),
  handled        boolean not null default false,
  created_at     timestamptz not null default now()
);
create index if not exists idx_package_enquiries_created on public.package_enquiries (created_at desc);

-- ---------------------------------------------------------------------------
-- 7. Pricing, rental packages and coupons
-- ---------------------------------------------------------------------------
create table if not exists public.pricing_rules (
  id            uuid primary key default gen_random_uuid(),
  name          text not null check (char_length(name) between 2 and 120),
  booking_type  public.trip_booking_type not null,
  vehicle_category_id uuid references public.vehicle_categories (id) on delete set null,
  rate_per_km   numeric(10, 2) not null default 0 check (rate_per_km >= 0),
  min_km        integer not null default 0 check (min_km >= 0),
  driver_allowance numeric(10, 2) not null default 0 check (driver_allowance >= 0),
  night_charge  numeric(10, 2) not null default 0 check (night_charge >= 0),
  extra_hour_rate numeric(10, 2) not null default 0 check (extra_hour_rate >= 0),
  toll_included boolean not null default false,
  parking_included boolean not null default false,
  tax_percent   numeric(5, 2) not null default 0 check (tax_percent >= 0 and tax_percent <= 100),
  active        boolean not null default true,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create table if not exists public.rental_packages (
  id            uuid primary key default gen_random_uuid(),
  name          text not null check (char_length(name) between 2 and 120),
  duration_hours integer not null check (duration_hours between 1 and 720),
  km_limit      integer not null check (km_limit >= 0),
  price         numeric(12, 2) not null check (price >= 0),
  extra_km_rate numeric(10, 2) not null default 0 check (extra_km_rate >= 0),
  extra_hour_rate numeric(10, 2) not null default 0 check (extra_hour_rate >= 0),
  description   text not null default '' check (char_length(description) <= 1000),
  active        boolean not null default true,
  sort_order    integer not null default 0,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create table if not exists public.coupons (
  id            uuid primary key default gen_random_uuid(),
  code          text not null unique check (code ~ '^[A-Z0-9]{3,20}$'),
  discount_type text not null check (discount_type in ('flat', 'percent')),
  discount_value numeric(10, 2) not null check (discount_value > 0),
  max_discount  numeric(10, 2),
  min_amount    numeric(10, 2) not null default 0 check (min_amount >= 0),
  usage_limit   integer check (usage_limit is null or usage_limit > 0),
  used_count    integer not null default 0 check (used_count >= 0),
  valid_from    timestamptz not null default now(),
  valid_until   timestamptz not null,
  active        boolean not null default true,
  created_at    timestamptz not null default now(),
  check (valid_until > valid_from)
);

-- ---------------------------------------------------------------------------
-- 8. Gallery, reviews, invoices, notifications
-- ---------------------------------------------------------------------------
create table if not exists public.gallery (
  id          uuid primary key default gen_random_uuid(),
  title       text not null default '' check (char_length(title) <= 120),
  image_url   text not null check (image_url ~ '^https://'),
  category    text not null default 'general' check (char_length(category) <= 60),
  sort_order  integer not null default 0,
  active      boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists idx_gallery_active on public.gallery (active, sort_order);

drop trigger if exists gallery_guard_image_urls on public.gallery;
create trigger gallery_guard_image_urls before insert or update on public.gallery
  for each row execute function public.guard_image_urls();

create table if not exists public.reviews (
  id            uuid primary key default gen_random_uuid(),
  customer_name text not null check (char_length(customer_name) between 2 and 120),
  rating        numeric(2, 1) not null check (rating between 1 and 5),
  title         text not null default '' check (char_length(title) <= 120),
  text          text not null check (char_length(text) between 10 and 2000),
  trip_type     text not null default '' check (char_length(trip_type) <= 80),
  status        text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index if not exists idx_reviews_approved on public.reviews (status, created_at desc);

create table if not exists public.invoices (
  id            uuid primary key default gen_random_uuid(),
  booking_id    uuid not null references public.trip_bookings (id) on delete cascade,
  invoice_no    text not null unique,
  amount        numeric(12, 2) not null check (amount >= 0),
  tax_amount    numeric(12, 2) not null default 0 check (tax_amount >= 0),
  issued_at     timestamptz not null default now(),
  notes         text not null default '' check (char_length(notes) <= 1000),
  created_at    timestamptz not null default now()
);

create table if not exists public.trip_notifications (
  id            uuid primary key default gen_random_uuid(),
  booking_id    uuid references public.trip_bookings (id) on delete cascade,
  channel       text not null check (channel in ('whatsapp', 'email', 'sms')),
  template      text not null check (char_length(template) <= 80),
  recipient     text not null check (char_length(recipient) <= 254),
  message       text not null default '' check (char_length(message) <= 4000),
  status        text not null default 'prepared' check (status in ('prepared', 'sent', 'failed')),
  created_by    uuid references auth.users (id) on delete set null,
  created_at    timestamptz not null default now()
);
create index if not exists idx_trip_notifications_booking on public.trip_notifications (booking_id, created_at desc);

-- ---------------------------------------------------------------------------
-- 9. Editable website/business settings + section content
-- ---------------------------------------------------------------------------
create table if not exists public.business_settings (
  key         text primary key check (char_length(key) between 2 and 80),
  value       text not null default '' check (char_length(value) <= 2000),
  is_public   boolean not null default true,
  updated_at  timestamptz not null default now()
);

create table if not exists public.site_content (
  id          uuid primary key default gen_random_uuid(),
  section_key text not null unique check (section_key ~ '^[a-z0-9-]+$'),
  data        jsonb not null default '{}'::jsonb,
  active      boolean not null default true,
  updated_at  timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- 10. Updated-at triggers
-- ---------------------------------------------------------------------------
do $$
declare
  t text;
begin
  foreach t in array array[
    'vehicle_categories', 'vehicles', 'drivers', 'trip_bookings',
    'corporate_clients', 'pricing_rules', 'rental_packages', 'gallery', 'reviews'
  ] loop
    execute format('drop trigger if exists set_%1$s_updated_at on public.%1$s', t);
    execute format(
      'create trigger set_%1$s_updated_at before update on public.%1$s ' ||
      'for each row execute function public.set_updated_at()', t
    );
  end loop;
end
$$;

-- ---------------------------------------------------------------------------
-- 11. Public enquiry submission RPC
--
-- Anonymous callers have no SELECT policy on trip_bookings (by design), so a
-- direct PostgREST `insert().select()` cannot return the generated reference.
-- This SECURITY DEFINER function inserts an explicit allow-list of fields and
-- returns only the server-generated booking ID. The BEFORE INSERT trigger
-- still forces the safe initial state, so the caller cannot escalate status,
-- price, assignments or the reference itself.
-- ---------------------------------------------------------------------------
create or replace function public.create_trip_booking(p_payload jsonb)
returns text
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_ref text;
begin
  if p_payload is null or jsonb_typeof(p_payload) <> 'object' then
    raise exception 'invalid payload';
  end if;

  insert into public.trip_bookings (
    booking_type, customer_name, phone, email, company_name, gstin,
    pickup_location, drop_location, airport, flight_number, airline,
    travel_date, travel_time, return_date, return_time, duration_hours,
    passengers, luggage, vehicle_category_id, preferred_vehicle_id, package_id,
    corporate_requirements, customer_notes, booking_source
  ) values (
    (p_payload ->> 'booking_type')::public.trip_booking_type,
    p_payload ->> 'customer_name',
    p_payload ->> 'phone',
    nullif(p_payload ->> 'email', ''),
    nullif(p_payload ->> 'company_name', ''),
    nullif(p_payload ->> 'gstin', ''),
    coalesce(p_payload ->> 'pickup_location', ''),
    coalesce(p_payload ->> 'drop_location', ''),
    coalesce(p_payload ->> 'airport', ''),
    coalesce(p_payload ->> 'flight_number', ''),
    coalesce(p_payload ->> 'airline', ''),
    (p_payload ->> 'travel_date')::date,
    coalesce(p_payload ->> 'travel_time', '00:00'),
    nullif(p_payload ->> 'return_date', '')::date,
    coalesce(p_payload ->> 'return_time', ''),
    nullif(p_payload ->> 'duration_hours', '')::integer,
    coalesce((p_payload ->> 'passengers')::integer, 1),
    coalesce(p_payload ->> 'luggage', ''),
    nullif(p_payload ->> 'vehicle_category_id', '')::uuid,
    nullif(p_payload ->> 'preferred_vehicle_id', '')::uuid,
    nullif(p_payload ->> 'package_id', '')::uuid,
    coalesce(p_payload ->> 'corporate_requirements', ''),
    coalesce(p_payload ->> 'customer_notes', ''),
    coalesce(p_payload ->> 'booking_source', 'website')
  )
  returning booking_ref into v_ref;

  return v_ref;
end;
$$;
revoke all on function public.create_trip_booking(jsonb) from public;
grant execute on function public.create_trip_booking(jsonb) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- 12. Public booking tracking RPC (booking ref + registered phone only)
-- ---------------------------------------------------------------------------
create or replace function public.track_trip_booking(p_ref text, p_phone text)
returns table (
  booking_ref text,
  booking_type text,
  status text,
  customer_name text,
  pickup_location text,
  drop_location text,
  travel_date date,
  travel_time text,
  return_date date,
  passengers integer,
  vehicle text,
  final_quotation numeric,
  payment_status text,
  created_at timestamptz
)
language plpgsql security definer set search_path = public, pg_temp stable as $$
declare
  v_digits text;
  v_phone text;
begin
  v_digits := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
  if length(v_digits) = 12 and left(v_digits, 2) = '91' then
    v_digits := substring(v_digits from 3);
  elsif length(v_digits) = 11 and left(v_digits, 1) = '0' then
    v_digits := substring(v_digits from 2);
  end if;
  v_phone := '+91' || v_digits;
  if v_phone !~ '^\+91[6-9]\d{9}$' then
    raise exception 'invalid phone number';
  end if;

  return query
  select
    b.booking_ref, b.booking_type::text, b.status::text, b.customer_name,
    b.pickup_location, b.drop_location, b.travel_date, b.travel_time,
    b.return_date, b.passengers,
    coalesce(v.name, vc.name, ''),
    b.final_quotation, b.payment_status, b.created_at
  from public.trip_bookings b
  left join public.vehicles v on v.id = b.assigned_vehicle_id
  left join public.vehicle_categories vc on vc.id = b.vehicle_category_id
  where upper(trim(b.booking_ref)) = upper(trim(p_ref))
    and b.phone = v_phone
  limit 1;
end;
$$;
revoke all on function public.track_trip_booking(text, text) from public;
grant execute on function public.track_trip_booking(text, text) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- 13. RLS + grants (default privileges in 0004 grant SELECT to authenticated;
--     we explicitly revoke here and grant only what each role needs).
-- ---------------------------------------------------------------------------
alter table public.vehicle_categories        enable row level security;
alter table public.vehicles                  enable row level security;
alter table public.drivers                   enable row level security;
alter table public.trip_bookings             enable row level security;
alter table public.trip_booking_status_history enable row level security;
alter table public.trip_booking_notes        enable row level security;
alter table public.corporate_clients         enable row level security;
alter table public.corporate_enquiries       enable row level security;
alter table public.package_enquiries         enable row level security;
alter table public.pricing_rules             enable row level security;
alter table public.rental_packages           enable row level security;
alter table public.coupons                   enable row level security;
alter table public.gallery                   enable row level security;
alter table public.reviews                   enable row level security;
alter table public.invoices                  enable row level security;
alter table public.trip_notifications        enable row level security;
alter table public.business_settings         enable row level security;
alter table public.site_content              enable row level security;

-- Revoke only the inherited default SELECT grant on the NEW tables. Grants on
-- pre-existing tables (packages, destinations, profiles, ...) stay untouched.
revoke all on public.vehicle_categories, public.vehicles, public.drivers,
  public.trip_bookings, public.trip_booking_status_history, public.trip_booking_notes,
  public.corporate_clients, public.corporate_enquiries, public.package_enquiries,
  public.pricing_rules, public.rental_packages, public.coupons, public.gallery,
  public.reviews, public.invoices, public.trip_notifications,
  public.business_settings, public.site_content from anon, authenticated;

-- Re-running this migration must not create duplicate policies.
do $$
declare
  r record;
begin
  for r in
    select schemaname, tablename, policyname
    from pg_policies
    where schemaname = 'public'
      and tablename = any(array[
        'vehicle_categories', 'vehicles', 'drivers', 'trip_bookings',
        'trip_booking_status_history', 'trip_booking_notes', 'corporate_clients',
        'corporate_enquiries', 'package_enquiries', 'pricing_rules', 'rental_packages',
        'coupons', 'gallery', 'reviews', 'invoices', 'trip_notifications',
        'business_settings', 'site_content'
      ])
  loop
    execute format('drop policy %I on %I.%I', r.policyname, r.schemaname, r.tablename);
  end loop;
end
$$;

-- is_admin() is evaluated inside policies that also apply to anon readers.
grant execute on function public.is_admin() to anon;

-- Public catalogue reads.
create policy "vehicle_categories_public_read" on public.vehicle_categories for select to anon, authenticated using (active = true or public.is_admin());
create policy "vehicles_public_read" on public.vehicles for select to anon, authenticated using (active = true or public.is_admin());
create policy "gallery_public_read" on public.gallery for select to anon, authenticated using (active = true or public.is_admin());
create policy "reviews_public_read" on public.reviews for select to anon, authenticated using (status = 'approved' or public.is_admin());
create policy "rental_packages_public_read" on public.rental_packages for select to anon, authenticated using (active = true or public.is_admin());
create policy "pricing_rules_public_read" on public.pricing_rules for select to anon, authenticated using (active = true or public.is_admin());
create policy "business_settings_public_read" on public.business_settings for select to anon, authenticated using (is_public or public.is_admin());
create policy "site_content_public_read" on public.site_content for select to anon, authenticated using (active or public.is_admin());

-- Admin writes for catalogue/content tables.
do $$
declare
  t text;
begin
  foreach t in array array[
    'vehicle_categories', 'vehicles', 'drivers', 'trip_bookings',
    'trip_booking_status_history', 'trip_booking_notes', 'corporate_clients',
    'corporate_enquiries', 'package_enquiries', 'pricing_rules', 'rental_packages',
    'coupons', 'gallery', 'reviews', 'invoices', 'trip_notifications',
    'business_settings', 'site_content'
  ] loop
    execute format('create policy "%1$s_admin_insert" on public.%1$s for insert to authenticated with check (public.is_admin())', t);
    execute format('create policy "%1$s_admin_update" on public.%1$s for update to authenticated using (public.is_admin()) with check (public.is_admin())', t);
    execute format('create policy "%1$s_admin_delete" on public.%1$s for delete to authenticated using (public.is_admin())', t);
    execute format('create policy "%1$s_admin_read" on public.%1$s for select to authenticated using (public.is_admin())', t);
  end loop;
end $$;

-- Public submissions.
create policy "trip_bookings_public_insert" on public.trip_bookings for insert to anon, authenticated
  with check (status = 'new_enquiry' and payment_status = 'unpaid');
create policy "trip_bookings_owner_read" on public.trip_bookings for select to authenticated
  using (user_id = auth.uid() or public.is_admin());
create policy "corporate_enquiries_public_insert" on public.corporate_enquiries for insert to anon, authenticated
  with check (handled = false);
create policy "package_enquiries_public_insert" on public.package_enquiries for insert to anon, authenticated
  with check (handled = false);
create policy "reviews_public_insert" on public.reviews for insert to anon, authenticated
  with check (status = 'pending');
create policy "trip_notes_customer_insert" on public.trip_booking_notes for insert to authenticated
  with check (author_role = 'customer');

-- Table grants (scoped to the new tables only — never touch 0004 grants).
grant select on public.vehicle_categories, public.vehicles, public.gallery,
  public.reviews, public.rental_packages, public.pricing_rules,
  public.business_settings, public.site_content to anon;
-- trip_bookings intentionally has NO anon SELECT grant: the public submit RPC
-- is the only way to create an enquiry, and tracking uses a separate RPC.
grant insert on public.trip_bookings to anon;
grant insert on public.corporate_enquiries, public.package_enquiries to anon;
grant select on public.reviews to anon;
grant select, insert, update, delete on public.vehicle_categories, public.vehicles,
  public.drivers, public.trip_bookings, public.trip_booking_status_history,
  public.trip_booking_notes, public.corporate_clients, public.corporate_enquiries,
  public.package_enquiries, public.pricing_rules, public.rental_packages, public.coupons,
  public.gallery, public.reviews, public.invoices, public.trip_notifications,
  public.business_settings, public.site_content to authenticated;
grant select, insert, update, delete on public.vehicle_categories, public.vehicles,
  public.drivers, public.trip_bookings, public.trip_booking_status_history,
  public.trip_booking_notes, public.corporate_clients, public.corporate_enquiries,
  public.package_enquiries, public.pricing_rules, public.rental_packages, public.coupons,
  public.gallery, public.reviews, public.invoices, public.trip_notifications,
  public.business_settings, public.site_content to service_role;
-- The security-definer trigger owns reference generation; clients never need
-- direct sequence access.
revoke all on sequence public.trip_booking_ref_seq from anon, authenticated;
grant usage, select on sequence public.trip_booking_ref_seq to service_role;

-- ---------------------------------------------------------------------------
-- 14. Storage bucket for fleet/gallery media (admin-only writes)
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('fleet-media', 'fleet-media', true, 10485760,
        array['image/png', 'image/jpeg', 'image/webp', 'image/avif'])
on conflict (id) do nothing;

drop policy if exists fleet_media_public_read on storage.objects;
create policy "fleet_media_public_read" on storage.objects for select to public
  using (bucket_id = 'fleet-media');

drop policy if exists fleet_media_admin_insert on storage.objects;
create policy "fleet_media_admin_insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'fleet-media' and public.is_admin());

drop policy if exists fleet_media_admin_delete on storage.objects;
create policy "fleet_media_admin_delete" on storage.objects for delete to authenticated
  using (bucket_id = 'fleet-media' and public.is_admin());

-- ---------------------------------------------------------------------------
-- 15. Starter categories only. No fabricated vehicles, reviews or statistics.
-- ---------------------------------------------------------------------------
insert into public.vehicle_categories (slug, name, description, capacity_min, capacity_max, featured, active, sort_order)
values
  ('sedan', 'Sedan', 'Comfortable AC sedans for city and outstation travel.', 1, 4, true, true, 1),
  ('suv', 'SUV', 'Spacious SUVs for families and luggage-heavy journeys.', 1, 7, true, true, 2),
  ('hatchback', 'Hatchback', 'Economical city rides for everyday travel.', 1, 4, false, true, 3),
  ('luxury', 'Luxury & Premium', 'Premium vehicles for events and executive travel.', 1, 4, true, true, 4),
  ('tempo-traveller', 'Tempo Traveller', 'Group travel for families, teams and events.', 8, 20, false, true, 5),
  ('bus', 'Bus & Coach', 'Large-group and corporate transportation.', 20, 60, false, true, 6)
on conflict (slug) do nothing;

insert into public.business_settings (key, value, is_public) values
  ('business_name', 'Riddhi Tour & Travels', true),
  ('address', 'New Ranip, Ahmedabad, Gujarat, India', true),
  ('hours', 'Mon - Sat, 9:00 AM - 8:00 PM IST', true)
on conflict (key) do nothing;


-- ===== 0010_fleet_display_fields_and_categories.sql =====
-- ---------------------------------------------------------------------------
-- Fleet display fields + missing category rows
--
-- Safe, additive migration:
--   * adds two optional display fields without touching existing data
--   * seeds only category rows that are currently missing
--   * never deletes, rewrites or renames a vehicle/category
-- ---------------------------------------------------------------------------

alter table public.vehicles
  add column if not exists luggage_capacity text not null default '';

alter table public.vehicles
  add column if not exists suitable_usage text not null default '';

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'vehicles_luggage_capacity_length'
      and conrelid = 'public.vehicles'::regclass
  ) then
    alter table public.vehicles
      add constraint vehicles_luggage_capacity_length
      check (char_length(luggage_capacity) <= 80);
  end if;

  if not exists (
    select 1 from pg_constraint where conname = 'vehicles_suitable_usage_length'
      and conrelid = 'public.vehicles'::regclass
  ) then
    alter table public.vehicles
      add constraint vehicles_suitable_usage_length
      check (char_length(suitable_usage) <= 240);
  end if;
end $$;

comment on column public.vehicles.luggage_capacity is
  'Optional luggage capacity shown on public fleet cards, e.g. "2 large bags".';
comment on column public.vehicles.suitable_usage is
  'Optional suitable-usage note shown on public fleet cards, e.g. "Family outstation trips".';

-- Catches up the requested categories that were not part of the original seed.
-- Existing rows are left exactly as they are.
insert into public.vehicle_categories (slug, name, description, capacity_min, capacity_max, featured, active, sort_order)
values
  ('urbania', 'Urbania', 'Force Urbania vehicles for family and group travel.', 8, 20, false, true, 7),
  ('mini-bus', 'Mini Bus', 'Mini buses for medium-group travel and transfers.', 15, 30, false, true, 8),
  ('luxury-bus', 'Luxury Bus', 'Premium coaches for group, event and corporate travel.', 20, 60, false, true, 9),
  ('sleeper-bus', 'Sleeper Bus', 'Sleeper coaches for longer journeys.', 20, 60, false, true, 10)
on conflict (slug) do nothing;


-- ===== 0011_admin_cms_and_fleet_images.sql =====
-- Safe, additive migration: review metadata, booking services, vehicle image
-- management and public content. No existing columns are renamed or dropped.

-- Restore required function privileges lost by the blanket revoke in 0004.
grant execute on function public.is_admin() to anon, authenticated;
grant execute on function public.is_admin_or_staff() to authenticated;
grant execute on function public.current_role_name() to authenticated;
grant execute on function public.cancel_own_booking(uuid, text) to authenticated;
grant execute on function public.update_own_profile(text, text, text, boolean) to authenticated;
grant execute on function public.get_own_booking(uuid) to authenticated;
grant execute on function public.create_trip_booking(jsonb) to anon, authenticated;
grant execute on function public.track_trip_booking(text, text) to anon, authenticated;

-- Align table statement privileges with existing admin policies.
grant update on public.profiles to authenticated;
grant insert, update, delete on public.destinations to authenticated;
grant insert, update, delete on public.packages to authenticated;
-- Bookings remain on the audited admin-update-booking service-role path.
grant update on public.enquiries to authenticated;

-- Reviews: keep existing columns; add structured service/source/verification data.
alter table public.reviews
  add column if not exists customer_location text not null default '' check (char_length(customer_location) <= 120),
  add column if not exists service_category text not null default '' check (char_length(service_category) <= 40),
  add column if not exists vehicle_category text not null default '' check (char_length(vehicle_category) <= 80),
  add column if not exists destination text not null default '' check (char_length(destination) <= 120),
  add column if not exists review_date date,
  add column if not exists avatar_url text check (avatar_url is null or avatar_url ~ '^https://'),
  add column if not exists source text not null default 'real' check (source in ('real', 'demo')),
  add column if not exists verified boolean not null default false,
  add column if not exists featured boolean not null default false,
  add column if not exists display_order integer not null default 0;

-- Review ratings support decimals (1.0–5.0). Databases created by older 0009
-- runs still have an integer column, so convert it in place without dropping
-- existing review rows.
do $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public'
      and table_name = 'reviews'
      and column_name = 'rating'
      and data_type = 'integer'
  ) then
    alter table public.reviews
      alter column rating type numeric(2, 1) using rating::numeric(2, 1);
  end if;
end $$;

alter table public.reviews drop constraint if exists reviews_rating_check;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'reviews_rating_decimal_check'
      and conrelid = 'public.reviews'::regclass
  ) then
    alter table public.reviews
      add constraint reviews_rating_decimal_check check (rating >= 1 and rating <= 5);
  end if;
end $$;

-- Pricing configuration additions (existing columns are preserved).
alter table public.pricing_rules
  add column if not exists rate_per_hour numeric(10,2) not null default 0 check (rate_per_hour >= 0),
  add column if not exists rate_per_day numeric(10,2) not null default 0 check (rate_per_day >= 0),
  add column if not exists extra_km_rate numeric(10,2) not null default 0 check (extra_km_rate >= 0),
  add column if not exists route_from text not null default '' check (char_length(route_from) <= 120),
  add column if not exists route_to text not null default '' check (char_length(route_to) <= 120),
  add column if not exists package_name text not null default '' check (char_length(package_name) <= 120),
  add column if not exists toll_charge numeric(10,2) not null default 0 check (toll_charge >= 0),
  add column if not exists parking_charge numeric(10,2) not null default 0 check (parking_charge >= 0);

create index if not exists idx_reviews_public_order on public.reviews (status, featured desc, display_order, created_at desc);
create index if not exists idx_reviews_service on public.reviews (service_category, status);

-- A review may be marked verified only when it is a real customer review.
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'reviews_verified_real_check'
      and conrelid = 'public.reviews'::regclass
  ) then
    alter table public.reviews
      add constraint reviews_verified_real_check check (not verified or source = 'real');
  end if;
end $$;

-- Public submissions cannot set trust/ordering flags. The admin insert policy
-- remains the only way to create curated, featured or verified reviews.
drop policy if exists reviews_public_insert on public.reviews;
create policy reviews_public_insert on public.reviews for insert to anon, authenticated
with check (
  status = 'pending' and source = 'real'
  and verified = false and featured = false and display_order = 0
);

-- Per-vehicle ordered image records (main/gallery/exterior/interior).
create table if not exists public.vehicle_images (
  id uuid primary key default gen_random_uuid(),
  vehicle_id uuid not null references public.vehicles(id) on delete cascade,
  url text not null check (url ~ '^https://'),
  kind text not null default 'gallery' check (kind in ('main', 'gallery', 'exterior', 'interior')),
  alt_text text not null default '' check (char_length(alt_text) <= 160),
  is_featured boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_vehicle_images_vehicle on public.vehicle_images (vehicle_id, is_featured desc, sort_order);
drop trigger if exists set_vehicle_images_updated_at on public.vehicle_images;
create trigger set_vehicle_images_updated_at before update on public.vehicle_images
  for each row execute function public.set_updated_at();
alter table public.vehicle_images enable row level security;
alter table public.vehicle_images force row level security;
grant select, insert, update, delete on public.vehicle_images to authenticated, service_role;
grant select on public.vehicle_images to anon;
drop policy if exists vehicle_images_public_read on public.vehicle_images;
create policy vehicle_images_public_read on public.vehicle_images for select to anon, authenticated
  using (exists (select 1 from public.vehicles v where v.id = vehicle_id and v.active) or public.is_admin());
drop policy if exists vehicle_images_admin_insert on public.vehicle_images;
create policy vehicle_images_admin_insert on public.vehicle_images for insert to authenticated
  with check (public.is_admin());
drop policy if exists vehicle_images_admin_update on public.vehicle_images;
create policy vehicle_images_admin_update on public.vehicle_images for update to authenticated
  using (public.is_admin()) with check (public.is_admin());
drop policy if exists vehicle_images_admin_delete on public.vehicle_images;
create policy vehicle_images_admin_delete on public.vehicle_images for delete to authenticated
  using (public.is_admin());

-- Admin-managed booking service catalogue. The enum-backed trip_bookings table
-- remains the source of truth; this table controls public presentation only.
create table if not exists public.booking_services (
  code public.trip_booking_type primary key,
  title text not null check (char_length(title) between 2 and 80),
  description text not null default '' check (char_length(description) <= 500),
  short_description text not null default '' check (char_length(short_description) <= 160),
  icon text not null default '' check (char_length(icon) <= 80),
  enabled boolean not null default true,
  sort_order integer not null default 0,
  show_on_home boolean not null default true,
  fields jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.booking_services enable row level security;
alter table public.booking_services force row level security;
grant select, insert, update, delete on public.booking_services to authenticated, service_role;
grant select on public.booking_services to anon;
drop trigger if exists set_booking_services_updated_at on public.booking_services;
create trigger set_booking_services_updated_at before update on public.booking_services
  for each row execute function public.set_updated_at();
drop policy if exists booking_services_public_read on public.booking_services;
create policy booking_services_public_read on public.booking_services for select to anon, authenticated
  using (enabled or public.is_admin());
drop policy if exists booking_services_admin_insert on public.booking_services;
create policy booking_services_admin_insert on public.booking_services for insert to authenticated with check (public.is_admin());
drop policy if exists booking_services_admin_update on public.booking_services;
create policy booking_services_admin_update on public.booking_services for update to authenticated
  using (public.is_admin()) with check (public.is_admin());
drop policy if exists booking_services_admin_delete on public.booking_services;
create policy booking_services_admin_delete on public.booking_services for delete to authenticated using (public.is_admin());

insert into public.booking_services (code, title, description, short_description, icon, sort_order)
values
  ('one_way', 'One Way', 'Single-direction travel with a clear pickup and drop plan.', 'Single-direction travel', 'ArrowRight', 1),
  ('round_trip', 'Round Trip', 'Plan your onward and return journey together for a relaxed trip.', 'Out and return journey', 'Repeat2', 2),
  ('airport_pickup', 'Airport Pickup', 'A coordinated arrival pickup with flight details and driver contact.', 'Arrival transfer', 'Plane', 3),
  ('airport_drop', 'Airport Drop', 'Scheduled airport drops with timely pickup and a comfortable ride.', 'Departure transfer', 'Plane', 4),
  ('local_rental', 'Local Rental', 'Keep a vehicle and driver available for your local schedule.', 'Local hourly rental', 'MapPin', 5),
  ('tour_package', 'Tour Package', 'Multi-day travel planning with suitable vehicles and routes.', 'Multi-day travel', 'MapPin', 6),
  ('corporate', 'Corporate', 'Staff transport, team outings and business travel coordination.', 'Business travel', 'BriefcaseBusiness', 7)
on conflict (code) do nothing;

-- Confirm contact keys expected by SettingsContext (values intentionally blank).
insert into public.business_settings (key, value, is_public) values
  ('phone', '', true), ('email', '', true), ('whatsapp', '', true)
on conflict (key) do nothing;

-- Revised customer-note policy: users may only comment on their own bookings.
drop policy if exists trip_notes_customer_insert on public.trip_booking_notes;
create policy trip_notes_customer_insert on public.trip_booking_notes for insert to authenticated
  with check (
    author_role = 'customer'
    and exists (
      select 1 from public.trip_bookings b
      where b.id = booking_id and b.user_id = auth.uid()
    )
  );

-- Allow storage replacement when an admin uploads a corrected image.
drop policy if exists fleet_media_admin_update on storage.objects;
create policy fleet_media_admin_update on storage.objects for update to authenticated
  using (bucket_id = 'fleet-media' and public.is_admin())
  with check (bucket_id = 'fleet-media' and public.is_admin());


-- ===== 0012_home_fares.sql =====
-- Admin-managed vehicle fare cards for the Home page.
-- Additive only: no existing table or column is renamed or dropped.

create table if not exists public.home_fare_vehicles (
  id                uuid primary key default gen_random_uuid(),
  slug              text not null unique check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  booking_slug      text not null default '' check (char_length(booking_slug) <= 120),
  name              text not null check (char_length(name) between 2 and 120),
  category_slug     text not null check (category_slug in ('suv', 'urbania', 'tempo-traveller', 'minibus', 'luxury-bus', 'sleeper-bus')),
  category_label    text not null default '' check (char_length(category_label) <= 80),
  seats             integer not null check (seats between 1 and 60),
  ac                boolean not null default true,
  luggage           text not null default '' check (char_length(luggage) <= 120),
  features          text[] not null default '{}',
  description       text not null default '' check (char_length(description) <= 500),
  image_url         text not null default '' check (char_length(image_url) <= 2000),
  pricing_type      text not null default 'custom_quote'
                    check (pricing_type in ('per_km', 'per_hour', 'per_day', 'local_package', 'airport_transfer', 'outstation', 'custom_quote')),
  starting_fare     numeric(10, 2) check (starting_fare is null or starting_fare >= 0),
  pricing_unit      text not null default '' check (char_length(pricing_unit) <= 20),
  custom_price_label text not null default 'Get Custom Quote' check (char_length(custom_price_label) <= 80),
  sort_order        integer not null default 0,
  featured          boolean not null default false,
  published         boolean not null default false,
  source            text not null default 'admin' check (source in ('admin', 'demo')),
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);

create index if not exists idx_home_fare_vehicles_public_order
  on public.home_fare_vehicles (published, featured desc, sort_order);

drop trigger if exists set_home_fare_vehicles_updated_at on public.home_fare_vehicles;
create trigger set_home_fare_vehicles_updated_at
  before update on public.home_fare_vehicles
  for each row execute function public.set_updated_at();

alter table public.home_fare_vehicles enable row level security;
alter table public.home_fare_vehicles force row level security;

grant select on public.home_fare_vehicles to anon, authenticated, service_role;
grant insert, update, delete on public.home_fare_vehicles to authenticated, service_role;

drop policy if exists home_fare_vehicles_public_read on public.home_fare_vehicles;
create policy home_fare_vehicles_public_read on public.home_fare_vehicles for select to anon, authenticated
  using (published or public.is_admin());

drop policy if exists home_fare_vehicles_admin_insert on public.home_fare_vehicles;
create policy home_fare_vehicles_admin_insert on public.home_fare_vehicles for insert to authenticated
  with check (public.is_admin());

drop policy if exists home_fare_vehicles_admin_update on public.home_fare_vehicles;
create policy home_fare_vehicles_admin_update on public.home_fare_vehicles for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists home_fare_vehicles_admin_delete on public.home_fare_vehicles;
create policy home_fare_vehicles_admin_delete on public.home_fare_vehicles for delete to authenticated
  using (public.is_admin());

-- Editable section copy. `showDemoFares` keeps an unconfigured site useful;
-- switch it off in Admin after publishing real vehicles.
insert into public.site_content (section_key, data, active)
values (
  'home-fares',
  jsonb_build_object(
    'eyebrow', 'OUR FARES',
    'title', 'Tempo Traveller & Cab Rental Prices in Ahmedabad',
    'description', 'Explore our comfortable vehicles for local travel, airport transfers, family trips, group journeys and outstation tours from Ahmedabad.',
    'supportingText', 'Starting fares are approximate. We confirm the final fare for your route, dates, number of days and passengers on WhatsApp.',
    'quoteLabel', 'Get Quote',
    'whatsappLabel', 'WhatsApp Enquiry',
    'loadMoreLabel', 'Explore More Vehicles',
    'showDemoFares', true
  ),
  true
)
on conflict (section_key) do nothing;


-- ===== 0013_requested_fleet_pricing_services.sql =====
-- Requested fleet, pricing and services content.
-- Additive/upsert-only: no vehicle records are seeded and no existing data is
-- deleted. Local defaults keep the site useful before this migration runs.

-- Home fare cards may now use the Sedan category already present in
-- vehicle_categories. Admin still controls every published fare row.
alter table public.home_fare_vehicles
  drop constraint if exists home_fare_vehicles_category_slug_check;
alter table public.home_fare_vehicles
  add constraint home_fare_vehicles_category_slug_check
  check (category_slug in ('sedan', 'suv', 'urbania', 'tempo-traveller', 'minibus', 'luxury-bus', 'sleeper-bus'));

-- Public services presentation. Booking type codes and enum-backed bookings
-- are unchanged; only the four requested cards are highlighted on Home.
update public.booking_services
set title = 'Corporate Travel',
    short_description = 'Transportation for corporate meetings, employees, events and business travel.',
    description = 'Transportation for corporate meetings, employees, events and business travel.',
    icon = 'BriefcaseBusiness',
    sort_order = 1,
    show_on_home = true
where code = 'corporate';

update public.booking_services
set title = 'Outstation Travel',
    short_description = 'Long-distance journeys, holidays, family trips and group travel.',
    description = 'Long-distance journeys, holidays, family trips and group travel.',
    icon = 'Repeat2',
    sort_order = 2,
    show_on_home = true
where code = 'round_trip';

update public.booking_services
set title = 'Airport Pickup & Drop',
    short_description = 'Airport transfers, pickups and drop-offs.',
    description = 'Airport transfers, pickups and drop-offs.',
    icon = 'Plane',
    sort_order = 3,
    show_on_home = true
where code = 'airport_pickup';

update public.booking_services
set title = 'City Tours',
    short_description = 'Local sightseeing, city exploration and customized local trips.',
    description = 'Local sightseeing, city exploration and customized local trips.',
    icon = 'Compass',
    sort_order = 4,
    show_on_home = true
where code = 'local_rental';

update public.booking_services
set show_on_home = false
where code in ('one_way', 'airport_drop', 'tour_package');

-- CMS copy. Existing custom keys are preserved; the requested keys are
-- refreshed so older rows cannot keep stale CTA labels.
insert into public.site_content (section_key, data, active)
values (
  'home-fares',
  jsonb_build_object(
    'eyebrow', 'OUR FARES',
    'title', 'Tempo Traveller & Cab Rental Prices in Ahmedabad',
    'description', 'Explore our comfortable vehicles for local travel, airport transfers, family trips, group journeys and outstation tours from Ahmedabad.',
    'supportingText', 'The per-km rates shown below are confirmed for the listed vehicles. Your final fare is confirmed for your route and dates before booking.',
    'bookLabel', 'Book This Vehicle',
    'quoteLabel', 'Get a Quote',
    'whatsappLabel', 'WhatsApp Enquiry',
    'loadMoreLabel', 'Explore More Vehicles',
    'showDemoFares', true
  ),
  true
)
on conflict (section_key) do update
set data = coalesce(public.site_content.data, '{}'::jsonb) || excluded.data,
    active = true,
    updated_at = now();

insert into public.site_content (section_key, data, active)
values (
  'fleet-section',
  jsonb_build_object(
    'eyebrow', 'OUR FLEET',
    'title', 'Choose your ride',
    'description', 'Sedans, SUVs, Urbania vans, Tempo Travellers, Mini Buses, Luxury Buses and Sleeper Buses — all with AC, a trained driver and maintained for comfortable journeys.',
    'seoDescription', 'Explore sedans, SUVs, Urbania vans, Tempo Travellers, mini buses, luxury coaches and sleeper buses. Demo listings are marked; live fleet records and rates are confirmed on enquiry.'
  ),
  true
)
on conflict (section_key) do update
set data = coalesce(public.site_content.data, '{}'::jsonb) || excluded.data,
    active = true,
    updated_at = now();

insert into public.site_content (section_key, data, active)
values (
  'services-section',
  jsonb_build_object(
    'eyebrow', 'OUR SERVICES',
    'title', 'Travel services for every journey',
    'description', 'From business travel to family holidays, choose the service that fits your plans.'
  ),
  true
)
on conflict (section_key) do update
set data = coalesce(public.site_content.data, '{}'::jsonb) || excluded.data,
    active = true,
    updated_at = now();


-- ===== 0014_whatsapp_settings.sql =====
-- Central WhatsApp enquiry settings.
-- A single WhatsApp Business destination is used by every public enquiry CTA.
-- It is seeded blank: admins add the real business number in Admin → Content →
-- Business settings (or via VITE_WHATSAPP_BUSINESS_NUMBER) and the buttons
-- switch from "coming soon" to live wa.me links without a code change.
-- The published personal numbers are tel: links only on Contact and in the
-- footer; their old WhatsApp settings rows are removed here.

delete from public.business_settings
where key in (
  'whatsapp_primary',
  'whatsapp_secondary',
  'whatsapp_primary_name',
  'whatsapp_secondary_name',
  'whatsapp_default',
  'whatsapp_contact_choice'
);

insert into public.business_settings (key, value, is_public)
values
  ('whatsapp_business_number', '', true),
  ('whatsapp_floating_enabled', 'true', true)
on conflict (key) do nothing;


-- ===== 0015_deterministic_admin_role.sql =====
-- ===========================================================================
-- 0015_deterministic_admin_role.sql
-- Resolve the HIGHEST assigned role instead of whichever role row PostgreSQL
-- happens to return first.
--
-- A user can legitimately have multiple role rows, e.g. the signup trigger in
-- 0003 inserts `customer` and the secure bootstrap in 0007 inserts `admin`.
-- Role readers must prefer privileged roles so a multi-role admin is not
-- mistaken for a customer. This changes no RLS policy and grants no new
-- privileges to anon/authenticated clients.
-- ===========================================================================

create or replace function public.current_role_name()
returns text
language sql
security definer
set search_path = public, pg_temp
stable
as $$
  select coalesce(
    (
      select role::text
      from public.user_roles
      where user_id = auth.uid()
      order by case role
        when 'super_admin' then 4
        when 'admin' then 3
        when 'support' then 2
        else 1
      end desc
      limit 1
    ),
    'customer'
  );
$$;

revoke all on function public.current_role_name() from public, anon;
grant execute on function public.current_role_name() to authenticated, service_role;


-- ===== 0016_customer_account.sql =====
-- ===========================================================================
-- 0016_customer_account.sql
-- Customer account completion (additive, replay-safe).
--
-- 1. Seed profile details from Supabase Auth metadata so registration can
--    collect name + email + phone without writing directly to public.profiles.
-- 2. Expose a boolean-only identity check so the login page can distinguish a
--    missing account from a wrong password and never silently sign up users.
--
-- No tables are dropped. Existing RLS policies are not weakened.
-- ===========================================================================

-- ---------------------------------------------------------------------------
-- 1. New auth user -> profile (name, email and unverified phone from metadata)
-- ---------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_phone text;
  v_email text;
  v_digits text;
begin
  v_email := coalesce(new.email, null);
  v_phone := coalesce(new.phone, nullif(trim(new.raw_user_meta_data ->> 'phone'), ''));

  -- Accept the E.164 value from Supabase or a plain/formatted Indian number
  -- supplied as registration metadata. Anything else is discarded rather than
  -- being allowed to violate the profiles.phone check constraint.
  if v_phone is not null then
    v_digits := regexp_replace(v_phone, '\D', '', 'g');
    if length(v_digits) = 12 and left(v_digits, 2) = '91' then
      v_phone := '+' || v_digits;
    elsif length(v_digits) = 10 and v_digits ~ '^[6-9][0-9]{9}$' then
      v_phone := '+91' || v_digits;
    else
      v_phone := null;
    end if;
  end if;

  insert into public.profiles (id, full_name, phone, email, phone_verified, email_verified)
  values (
    new.id,
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''), ''),
    v_phone,
    v_email,
    coalesce(new.phone_confirmed_at is not null, false),
    coalesce(new.email_confirmed_at is not null, false)
  )
  on conflict (id) do nothing;

  insert into public.user_roles (user_id, role)
  values (new.id, 'customer')
  on conflict (user_id, role) do nothing;

  return new;
end;
$$;

-- The trigger already exists in 0003; keep the definition explicit so this
-- migration is safe to run on a project where only part of the baseline exists.
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- 2. Boolean-only account existence lookup (email and/or phone)
-- ---------------------------------------------------------------------------
-- Deliberately returns only TRUE/FALSE: no user id, role, metadata or email is
-- exposed. Required so the login page can show "no account found" without
-- attempting to create a user, while password errors stay generic.
create or replace function public.auth_identity_exists(
  p_email text default null,
  p_phone text default null
)
returns boolean
language plpgsql
security definer
stable
set search_path = public, auth, pg_temp
as $$
declare
  v_email text := lower(trim(coalesce(p_email, '')));
  v_digits text := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
  v_phone text;
  v_email_exists boolean := false;
  v_phone_exists boolean := false;
begin
  if v_email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    v_email_exists := exists (
      select 1 from auth.users u
      where lower(coalesce(u.email, '')) = v_email
    );
  end if;

  if length(v_digits) = 12 and left(v_digits, 2) = '91' then
    v_phone := '+' || v_digits;
  elsif length(v_digits) = 10 and v_digits ~ '^[6-9][0-9]{9}$' then
    v_phone := '+91' || v_digits;
  else
    v_phone := null;
  end if;

  if v_phone is not null then
    v_phone_exists := exists (
      select 1 from auth.users u
      where u.phone = v_phone
    );
  end if;

  return v_email_exists or v_phone_exists;
end;
$$;

revoke all on function public.auth_identity_exists(text, text) from public;
grant execute on function public.auth_identity_exists(text, text) to anon, authenticated, service_role;


-- ===== 0017_fix_auth_otp_verification.sql =====
-- ===========================================================================
-- 0017_fix_auth_otp_verification.sql
-- Fix email OTP verification failing with:
--   "profile identity fields are immutable"
--
-- Root cause: Supabase Auth updates auth.users.email_confirmed_at during OTP
-- verification. The on_auth_user_updated trigger calls the SECURITY DEFINER
-- function sync_profile_verification(), which updates public.profiles.
-- protect_profile_fields() sees that email_verified/phone_verified changed and
-- rejects the update because current_user is the function owner, not
-- service_role. The auth update then rolls back, so the OTP cannot establish a
-- session for a newly registered user.
--
-- Fix: mark the trusted verification sync with a transaction-local flag and
-- let protect_profile_fields() bypass only that flag. Client profile updates
-- remain blocked exactly as before.
--
-- Additive only; no tables or policies are dropped.
-- ===========================================================================

create or replace function public.sync_profile_verification()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  -- Transaction-local marker read by protect_profile_fields(). It cannot be
  -- set by a normal PostgREST client and is reset when the transaction ends.
  perform set_config('app.auth_profile_sync', 'on', true);

  update public.profiles
  set phone_verified = new.phone_confirmed_at is not null,
      email_verified = new.email_confirmed_at is not null
  where id = new.id
    and (phone_verified is distinct from (new.phone_confirmed_at is not null)
      or email_verified is distinct from (new.email_confirmed_at is not null));

  perform set_config('app.auth_profile_sync', '', true);
  return new;
end;
$$;

create or replace function public.protect_profile_fields()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if current_user = 'service_role'
     or coalesce(current_setting('app.auth_profile_sync', true), '') = 'on' then
    return new;
  end if;

  -- Identity fields are managed exclusively through Supabase Auth.
  if new.phone is distinct from old.phone
     or new.email is distinct from old.email
     or new.phone_verified is distinct from old.phone_verified
     or new.email_verified is distinct from old.email_verified
     or new.created_at is distinct from old.created_at
     or new.id is distinct from old.id then
    raise exception 'profile identity fields are immutable';
  end if;

  -- Never allow privilege-ish fields to be flipped by the client.
  if new.notification_pref not in ('sms', 'email', 'both') then
    raise exception 'invalid notification preference';
  end if;

  return new;
end;
$$;

drop trigger if exists on_auth_user_updated on auth.users;
create trigger on_auth_user_updated
  after update on auth.users
  for each row execute function public.sync_profile_verification();

drop trigger if exists protect_profile_fields on public.profiles;
create trigger protect_profile_fields
  before update on public.profiles
  for each row execute function public.protect_profile_fields();


-- ===== 0018_email_activity_system.sql =====
-- ===========================================================================
-- 0018_email_activity_system.sql
-- Email delivery logs, user activity timeline, enquiry reply history, and
-- trusted database triggers/RPCs for Riddhi Tour & Travels.
--
-- Additive and replay-safe. No existing table is dropped and no existing RLS
-- policy is weakened. Sensitive values (OTP/password/token/secret/payment
-- secret) are rejected by CHECK constraints and are never written by the RPC.
-- ===========================================================================

-- ---------------------------------------------------------------------------
-- 1. Enums
-- ---------------------------------------------------------------------------
do $$
begin
  if not exists (select 1 from pg_type where typname = 'email_delivery_status') then
    create type public.email_delivery_status as enum ('queued', 'sent', 'failed');
  end if;
  if not exists (select 1 from pg_type where typname = 'user_activity_event') then
    create type public.user_activity_event as enum (
      'signup_started',
      'otp_sent',
      'email_verified',
      'account_activated',
      'login',
      'logout',
      'profile_updated',
      'booking_created',
      'booking_updated',
      'booking_confirmed',
      'booking_cancelled',
      'enquiry_submitted',
      'query_reply_received',
      'invoice_generated',
      'email_sent',
      'email_failed'
    );
  end if;
end
$$;

-- ---------------------------------------------------------------------------
-- 2. Email delivery log
-- ---------------------------------------------------------------------------
create table if not exists public.email_delivery_logs (
  id                      uuid primary key default gen_random_uuid(),
  recipient_email         text not null
                          check (char_length(recipient_email) between 3 and 254
                                 and recipient_email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  recipient_user_id       uuid references auth.users (id) on delete set null,
  email_type              text not null
                          check (email_type in (
                            'signup_otp', 'welcome', 'password_reset',
                            'security_alert', 'booking_request_received',
                            'booking_received', 'booking_confirmed',
                            'booking_updated', 'booking_cancelled',
                            'enquiry_received', 'enquiry_reply', 'invoice',
                            'trip_reminder', 'admin_new_user',
                            'admin_new_booking', 'admin_new_enquiry'
                          )),
  subject                 text not null check (char_length(subject) between 1 and 300),
  related_booking_id      uuid references public.bookings (id) on delete set null,
  related_trip_booking_id uuid references public.trip_bookings (id) on delete set null,
  related_enquiry_id      uuid references public.enquiries (id) on delete set null,
  provider_message_id     text check (char_length(provider_message_id) <= 200),
  status                  public.email_delivery_status not null default 'queued',
  error_message           text check (error_message is null or char_length(error_message) <= 1000),
  dedupe_key              text check (dedupe_key is null or char_length(dedupe_key) <= 200),
  metadata                jsonb not null default '{}'::jsonb,
  created_at              timestamptz not null default now(),
  sent_at                 timestamptz,
  constraint email_log_no_sensitive_metadata check (
    not (metadata ?| array[
      'otp', 'code', 'password', 'token', 'access_token', 'refresh_token',
      'api_key', 'secret', 'authorization', 'payment_secret', 'razorpay_signature'
    ])
  )
);

create index if not exists idx_email_logs_recipient
  on public.email_delivery_logs (recipient_email, created_at desc);
create index if not exists idx_email_logs_user
  on public.email_delivery_logs (recipient_user_id, created_at desc);
create index if not exists idx_email_logs_type_status
  on public.email_delivery_logs (email_type, status, created_at desc);
create index if not exists idx_email_logs_booking
  on public.email_delivery_logs (related_booking_id, created_at desc);
create index if not exists idx_email_logs_trip_booking
  on public.email_delivery_logs (related_trip_booking_id, created_at desc);
create index if not exists idx_email_logs_enquiry
  on public.email_delivery_logs (related_enquiry_id, created_at desc);
create index if not exists idx_email_logs_provider_message
  on public.email_delivery_logs (provider_message_id)
  where provider_message_id is not null;
create unique index if not exists email_delivery_logs_dedupe_key_active
  on public.email_delivery_logs (dedupe_key)
  where dedupe_key is not null and status in ('queued', 'sent');

alter table public.email_delivery_logs enable row level security;
alter table public.email_delivery_logs force row level security;
revoke all on public.email_delivery_logs from anon, authenticated;
grant select on public.email_delivery_logs to authenticated;
grant all on public.email_delivery_logs to service_role;

drop policy if exists email_logs_select_own_or_admin on public.email_delivery_logs;
create policy email_logs_select_own_or_admin
  on public.email_delivery_logs for select to authenticated
  using (
    recipient_user_id = auth.uid()
    or public.is_admin()
  );

-- ---------------------------------------------------------------------------
-- 3. User activity timeline
-- ---------------------------------------------------------------------------
create table if not exists public.user_activity (
  id                      uuid primary key default gen_random_uuid(),
  user_id                 uuid not null references auth.users (id) on delete cascade,
  event_type              public.user_activity_event not null,
  title                   text not null check (char_length(title) between 3 and 160),
  description             text check (description is null or char_length(description) <= 1000),
  related_booking_id      uuid references public.bookings (id) on delete set null,
  related_trip_booking_id uuid references public.trip_bookings (id) on delete set null,
  related_enquiry_id      uuid references public.enquiries (id) on delete set null,
  metadata                jsonb not null default '{}'::jsonb,
  created_at              timestamptz not null default now(),
  constraint user_activity_no_sensitive_metadata check (
    not (metadata ?| array[
      'otp', 'code', 'password', 'token', 'access_token', 'refresh_token',
      'api_key', 'secret', 'authorization', 'payment_secret', 'razorpay_signature'
    ])
  )
);

create index if not exists idx_user_activity_user_created
  on public.user_activity (user_id, created_at desc);
create index if not exists idx_user_activity_event
  on public.user_activity (event_type, created_at desc);
create index if not exists idx_user_activity_booking
  on public.user_activity (related_booking_id, created_at desc);
create index if not exists idx_user_activity_trip_booking
  on public.user_activity (related_trip_booking_id, created_at desc);
create index if not exists idx_user_activity_enquiry
  on public.user_activity (related_enquiry_id, created_at desc);

alter table public.user_activity enable row level security;
alter table public.user_activity force row level security;
revoke all on public.user_activity from anon, authenticated;
grant select on public.user_activity to authenticated;
grant all on public.user_activity to service_role;

drop policy if exists user_activity_select_own_or_admin on public.user_activity;
create policy user_activity_select_own_or_admin
  on public.user_activity for select to authenticated
  using (
    user_id = auth.uid()
    or public.is_admin()
  );

-- Inserts are performed only through the RPC below (service or self), never
-- through arbitrary PostgREST writes.
drop policy if exists user_activity_insert_own on public.user_activity;
create policy user_activity_insert_own
  on public.user_activity for insert to authenticated
  with check (user_id = auth.uid());

-- ---------------------------------------------------------------------------
-- 4. Enquiry email + reply history
-- ---------------------------------------------------------------------------
alter table public.enquiries add column if not exists email text;
alter table public.enquiries add column if not exists user_id uuid;
alter table public.enquiries add column if not exists reply_text text;
alter table public.enquiries add column if not exists replied_at timestamptz;
alter table public.enquiries add column if not exists replied_by uuid;
alter table public.enquiries add column if not exists status text not null default 'new';

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'enquiries_email_valid' and conrelid = 'public.enquiries'::regclass
  ) then
    alter table public.enquiries add constraint enquiries_email_valid
      check (email is null or (char_length(email) between 3 and 254 and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'));
  end if;
  if not exists (
    select 1 from pg_constraint
    where conname = 'enquiries_reply_length' and conrelid = 'public.enquiries'::regclass
  ) then
    alter table public.enquiries add constraint enquiries_reply_length
      check (reply_text is null or char_length(reply_text) between 1 and 2000);
  end if;
  if not exists (
    select 1 from pg_constraint
    where conname = 'enquiries_status_valid' and conrelid = 'public.enquiries'::regclass
  ) then
    alter table public.enquiries add constraint enquiries_status_valid
      check (status in ('new', 'replied', 'handled', 'closed'));
  end if;
  if not exists (
    select 1 from pg_constraint
    where conname = 'enquiries_reply_timestamp' and conrelid = 'public.enquiries'::regclass
  ) then
    alter table public.enquiries add constraint enquiries_reply_timestamp
      check ((reply_text is null and replied_at is null) or (reply_text is not null and replied_at is not null));
  end if;
  if not exists (
    select 1 from pg_constraint
    where conname = 'enquiries_user_fk' and conrelid = 'public.enquiries'::regclass
  ) then
    alter table public.enquiries add constraint enquiries_user_fk
      foreign key (user_id) references auth.users (id) on delete set null;
  end if;
  if not exists (
    select 1 from pg_constraint
    where conname = 'enquiries_replied_by_fk' and conrelid = 'public.enquiries'::regclass
  ) then
    alter table public.enquiries add constraint enquiries_replied_by_fk
      foreign key (replied_by) references auth.users (id) on delete set null;
  end if;
end
$$;

create index if not exists idx_enquiries_email on public.enquiries (email);
create index if not exists idx_enquiries_user on public.enquiries (user_id, created_at desc);
create index if not exists idx_enquiries_status_created on public.enquiries (status, created_at desc);

-- ---------------------------------------------------------------------------
-- 5. Secure activity write RPC
-- ---------------------------------------------------------------------------
create or replace function public.log_user_activity(
  p_user_id uuid,
  p_event_type public.user_activity_event,
  p_title text,
  p_description text default null,
  p_related_booking_id uuid default null,
  p_related_trip_booking_id uuid default null,
  p_related_enquiry_id uuid default null,
  p_metadata jsonb default '{}'::jsonb
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_caller uuid;
  v_role text;
  v_service boolean;
  v_id uuid;
begin
  if p_user_id is null then
    raise exception 'user_id is required';
  end if;
  if p_title is null or char_length(trim(p_title)) not between 3 and 160 then
    raise exception 'invalid activity title';
  end if;
  if coalesce(p_metadata, '{}'::jsonb) ?| array[
    'otp', 'code', 'password', 'token', 'access_token', 'refresh_token',
    'api_key', 'secret', 'authorization', 'payment_secret', 'razorpay_signature'
  ] then
    raise exception 'sensitive metadata is not allowed';
  end if;

  v_caller := auth.uid();
  v_role := nullif(current_setting('request.jwt.claim.role', true), '');
  v_service := v_role = 'service_role';

  if not v_service and (v_caller is null or v_caller <> p_user_id) then
    raise exception 'not authorized';
  end if;

  if not v_service then
    if p_related_booking_id is not null
       and not exists (
         select 1 from public.bookings b
         where b.id = p_related_booking_id and b.user_id = p_user_id
       ) then
      raise exception 'related booking is not owned by the user';
    end if;
    if p_related_trip_booking_id is not null
       and not exists (
         select 1 from public.trip_bookings tb
         where tb.id = p_related_trip_booking_id and tb.user_id = p_user_id
       ) then
      raise exception 'related trip booking is not owned by the user';
    end if;
    if p_related_enquiry_id is not null
       and not exists (
         select 1 from public.enquiries e
         where e.id = p_related_enquiry_id and e.user_id = p_user_id
       ) then
      raise exception 'related enquiry is not owned by the user';
    end if;
  end if;

  insert into public.user_activity (
    user_id,
    event_type,
    title,
    description,
    related_booking_id,
    related_trip_booking_id,
    related_enquiry_id,
    metadata
  )
  values (
    p_user_id,
    p_event_type,
    trim(p_title),
    left(nullif(trim(coalesce(p_description, '')), ''), 1000),
    p_related_booking_id,
    p_related_trip_booking_id,
    p_related_enquiry_id,
    coalesce(p_metadata, '{}'::jsonb)
  )
  returning id into v_id;

  return v_id;
end;
$$;

revoke all on function public.log_user_activity(uuid, public.user_activity_event, text, text, uuid, uuid, uuid, jsonb) from public, anon;
grant execute on function public.log_user_activity(uuid, public.user_activity_event, text, text, uuid, uuid, uuid, jsonb) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 6. Trusted auth lifecycle activity
-- ---------------------------------------------------------------------------
create or replace function public.log_auth_signup_activity()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  insert into public.user_activity (
    user_id,
    event_type,
    title,
    description,
    metadata
  )
  values (
    new.id,
    'signup_started',
    'Signup started',
    'Account created and awaiting email verification.',
    jsonb_build_object('provider', coalesce(new.app_metadata ->> 'provider', 'email'))
  );
  return new;
end;
$$;

create or replace function public.log_auth_verification_activity()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if old.email_confirmed_at is null and new.email_confirmed_at is not null then
    insert into public.user_activity (
      user_id,
      event_type,
      title,
      description,
      metadata
    )
    values (
      new.id,
      'email_verified',
      'Email verified',
      'Email address verified with a one-time code.',
      '{}'::jsonb
    );

    insert into public.user_activity (
      user_id,
      event_type,
      title,
      description,
      metadata
    )
    values (
      new.id,
      'account_activated',
      'Account activated',
      'Account is active and ready to use.',
      '{}'::jsonb
    );
  end if;
  return new;
end;
$$;

drop trigger if exists log_auth_signup_activity on auth.users;
create trigger log_auth_signup_activity
  after insert on auth.users
  for each row execute function public.log_auth_signup_activity();

drop trigger if exists log_auth_verification_activity on auth.users;
create trigger log_auth_verification_activity
  after update on auth.users
  for each row execute function public.log_auth_verification_activity();

-- ---------------------------------------------------------------------------
-- 7. Booking / enquiry / invoice activity triggers
-- ---------------------------------------------------------------------------
create or replace function public.log_package_booking_activity()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_event public.user_activity_event;
  v_title text;
  v_description text;
begin
  if tg_op = 'INSERT' then
    insert into public.user_activity (
      user_id, event_type, title, description, related_booking_id, metadata
    )
    values (
      new.user_id,
      'booking_created',
      'Booking request submitted',
      'Booking ' || new.booking_ref || ' was submitted and is awaiting payment.',
      new.id,
      jsonb_build_object('booking_ref', new.booking_ref)
    );
    return new;
  end if;

  if new.status is distinct from old.status then
    if new.status = 'confirmed' then
      v_event := 'booking_confirmed';
      v_title := 'Booking confirmed';
      v_description := 'Booking ' || new.booking_ref || ' was confirmed.';
    elsif new.status = 'cancelled' then
      v_event := 'booking_cancelled';
      v_title := 'Booking cancelled';
      v_description := 'Booking ' || new.booking_ref || ' was cancelled.';
    else
      v_event := 'booking_updated';
      v_title := 'Booking updated';
      v_description := 'Booking ' || new.booking_ref || ' status changed to ' || new.status::text || '.';
    end if;

    insert into public.user_activity (
      user_id, event_type, title, description, related_booking_id, metadata
    )
    values (
      new.user_id,
      v_event,
      v_title,
      v_description,
      new.id,
      jsonb_build_object('booking_ref', new.booking_ref, 'status', new.status::text)
    );
  end if;

  return new;
end;
$$;

create or replace function public.log_trip_booking_activity()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_event public.user_activity_event;
  v_title text;
  v_description text;
begin
  if tg_op = 'INSERT' then
    if new.user_id is not null then
      insert into public.user_activity (
        user_id, event_type, title, description, related_trip_booking_id, metadata
      )
      values (
        new.user_id,
        'booking_created',
        'Trip request submitted',
        'Trip ' || new.booking_ref || ' was submitted and is awaiting review.',
        new.id,
        jsonb_build_object('booking_ref', new.booking_ref)
      );
    end if;
    return new;
  end if;

  if new.status is distinct from old.status and new.user_id is not null then
    if new.status = 'confirmed' then
      v_event := 'booking_confirmed';
      v_title := 'Trip confirmed';
      v_description := 'Trip ' || new.booking_ref || ' was confirmed.';
    elsif new.status = 'cancelled' then
      v_event := 'booking_cancelled';
      v_title := 'Trip cancelled';
      v_description := 'Trip ' || new.booking_ref || ' was cancelled.';
    else
      v_event := 'booking_updated';
      v_title := 'Trip updated';
      v_description := 'Trip ' || new.booking_ref || ' status changed to ' || new.status::text || '.';
    end if;

    insert into public.user_activity (
      user_id, event_type, title, description, related_trip_booking_id, metadata
    )
    values (
      new.user_id,
      v_event,
      v_title,
      v_description,
      new.id,
      jsonb_build_object('booking_ref', new.booking_ref, 'status', new.status::text)
    );
  end if;

  return new;
end;
$$;

create or replace function public.log_enquiry_activity()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if new.user_id is not null then
    insert into public.user_activity (
      user_id, event_type, title, description, related_enquiry_id, metadata
    )
    values (
      new.user_id,
      'enquiry_submitted',
      'Enquiry submitted',
      'Your enquiry has been received by the Riddhi Tour & Travels team.',
      new.id,
      '{}'::jsonb
    );
  end if;
  return new;
end;
$$;

create or replace function public.log_invoice_activity()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid;
begin
  select user_id into v_user_id
  from public.trip_bookings
  where id = new.booking_id;

  if v_user_id is not null then
    insert into public.user_activity (
      user_id, event_type, title, description, related_trip_booking_id, metadata
    )
    values (
      v_user_id,
      'invoice_generated',
      'Invoice generated',
      'Invoice ' || new.invoice_no || ' is now available.',
      new.booking_id,
      jsonb_build_object('invoice_no', new.invoice_no)
    );
  end if;
  return new;
end;
$$;

drop trigger if exists log_package_booking_activity on public.bookings;
create trigger log_package_booking_activity
  after insert or update on public.bookings
  for each row execute function public.log_package_booking_activity();

drop trigger if exists log_trip_booking_activity on public.trip_bookings;
create trigger log_trip_booking_activity
  after insert or update on public.trip_bookings
  for each row execute function public.log_trip_booking_activity();

drop trigger if exists log_enquiry_activity on public.enquiries;
create trigger log_enquiry_activity
  after insert on public.enquiries
  for each row execute function public.log_enquiry_activity();

drop trigger if exists log_invoice_activity on public.invoices;
create trigger log_invoice_activity
  after insert on public.invoices
  for each row execute function public.log_invoice_activity();

notify pgrst, 'reload schema';


-- ===== 0019_email_activity_hardening.sql =====
-- ===========================================================================
-- 0019_email_activity_hardening.sql
-- Hardens the email/activity system added in 0018:
--   * recursive sensitive-key checks for metadata
--   * RPC-only activity writes
--   * trusted enquiry field normalisation + customer read access
--   * persisted enquiry reply history
-- Additive/replay-safe; no existing table is dropped.
-- ===========================================================================

-- ---------------------------------------------------------------------------
-- 1. Recursive sensitive metadata guard
-- ---------------------------------------------------------------------------
create or replace function public.jsonb_has_sensitive_keys(p_data jsonb)
returns boolean
language plpgsql
immutable
set search_path = public, pg_temp
as $$
declare
  v_key text;
  v_value jsonb;
begin
  if p_data is null then
    return false;
  end if;

  if jsonb_typeof(p_data) = 'object' then
    for v_key, v_value in select e.key, e.value from jsonb_each(p_data) as e(key, value) loop
      if lower(v_key) in (
        'otp', 'code', 'password', 'token', 'access_token', 'refresh_token',
        'api_key', 'secret', 'authorization', 'payment_secret', 'razorpay_signature'
      ) then
        return true;
      end if;
      if public.jsonb_has_sensitive_keys(v_value) then
        return true;
      end if;
    end loop;
  elsif jsonb_typeof(p_data) = 'array' then
    for v_value in select e.value from jsonb_array_elements(p_data) as e(value) loop
      if public.jsonb_has_sensitive_keys(v_value) then
        return true;
      end if;
    end loop;
  end if;

  return false;
end;
$$;

revoke all on function public.jsonb_has_sensitive_keys(jsonb) from public, anon;
grant execute on function public.jsonb_has_sensitive_keys(jsonb) to authenticated, service_role;

alter table public.email_delivery_logs drop constraint if exists email_log_no_sensitive_metadata;
alter table public.email_delivery_logs add constraint email_log_no_sensitive_metadata
  check (not public.jsonb_has_sensitive_keys(metadata));

alter table public.user_activity drop constraint if exists user_activity_no_sensitive_metadata;
alter table public.user_activity add constraint user_activity_no_sensitive_metadata
  check (not public.jsonb_has_sensitive_keys(metadata));

create index if not exists idx_user_activity_user_event_created
  on public.user_activity (user_id, event_type, created_at desc);

-- ---------------------------------------------------------------------------
-- 2. Activity writes only through the audited RPC
-- ---------------------------------------------------------------------------
drop policy if exists user_activity_insert_own on public.user_activity;
revoke insert, update, delete on public.user_activity from authenticated;

create or replace function public.log_user_activity(
  p_user_id uuid,
  p_event_type public.user_activity_event,
  p_title text,
  p_description text default null,
  p_related_booking_id uuid default null,
  p_related_trip_booking_id uuid default null,
  p_related_enquiry_id uuid default null,
  p_metadata jsonb default '{}'::jsonb
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_caller uuid;
  v_role text;
  v_service boolean;
  v_id uuid;
begin
  if p_user_id is null then
    raise exception 'user_id is required';
  end if;
  if p_title is null or char_length(trim(p_title)) not between 3 and 160 then
    raise exception 'invalid activity title';
  end if;
  if public.jsonb_has_sensitive_keys(coalesce(p_metadata, '{}'::jsonb)) then
    raise exception 'sensitive metadata is not allowed';
  end if;

  v_caller := auth.uid();
  v_role := nullif(current_setting('request.jwt.claim.role', true), '');
  v_service := v_role = 'service_role';

  if not v_service and (v_caller is null or v_caller <> p_user_id) then
    raise exception 'not authorized';
  end if;

  if not v_service then
    if p_related_booking_id is not null
       and not exists (
         select 1 from public.bookings b
         where b.id = p_related_booking_id and b.user_id = p_user_id
       ) then
      raise exception 'related booking is not owned by the user';
    end if;
    if p_related_trip_booking_id is not null
       and not exists (
         select 1 from public.trip_bookings tb
         where tb.id = p_related_trip_booking_id and tb.user_id = p_user_id
       ) then
      raise exception 'related trip booking is not owned by the user';
    end if;
    if p_related_enquiry_id is not null
       and not exists (
         select 1 from public.enquiries e
         where e.id = p_related_enquiry_id and e.user_id = p_user_id
       ) then
      raise exception 'related enquiry is not owned by the user';
    end if;
  end if;

  insert into public.user_activity (
    user_id, event_type, title, description, related_booking_id,
    related_trip_booking_id, related_enquiry_id, metadata
  )
  values (
    p_user_id, p_event_type, trim(p_title),
    left(nullif(trim(coalesce(p_description, '')), ''), 1000),
    p_related_booking_id, p_related_trip_booking_id, p_related_enquiry_id,
    coalesce(p_metadata, '{}'::jsonb)
  )
  returning id into v_id;

  return v_id;
end;
$$;

revoke all on function public.log_user_activity(uuid, public.user_activity_event, text, text, uuid, uuid, uuid, jsonb) from public, anon;
grant execute on function public.log_user_activity(uuid, public.user_activity_event, text, text, uuid, uuid, uuid, jsonb) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 3. Enquiry inserts cannot forge identity, status or reply fields
-- ---------------------------------------------------------------------------
create or replace function public.guard_public_enquiry_insert()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_role text;
begin
  v_role := nullif(current_setting('request.jwt.claim.role', true), '');
  if v_role is distinct from 'service_role' then
    new.user_id := auth.uid();
    new.status := 'new';
    new.handled := false;
    new.reply_text := null;
    new.replied_at := null;
    new.replied_by := null;
  end if;
  return new;
end;
$$;

drop trigger if exists guard_public_enquiry_insert on public.enquiries;
create trigger guard_public_enquiry_insert
  before insert on public.enquiries
  for each row execute function public.guard_public_enquiry_insert();

drop policy if exists enquiries_select_own on public.enquiries;
create policy enquiries_select_own
  on public.enquiries for select to authenticated
  using (user_id = auth.uid());

-- ---------------------------------------------------------------------------
-- 4. Enquiry reply history
-- ---------------------------------------------------------------------------
create table if not exists public.enquiry_replies (
  id          uuid primary key default gen_random_uuid(),
  enquiry_id  uuid not null references public.enquiries (id) on delete cascade,
  body        text not null check (char_length(body) between 1 and 2000),
  replied_by  uuid references auth.users (id) on delete set null,
  created_at  timestamptz not null default now()
);

create index if not exists idx_enquiry_replies_enquiry_created
  on public.enquiry_replies (enquiry_id, created_at desc);

alter table public.enquiry_replies enable row level security;
alter table public.enquiry_replies force row level security;
revoke all on public.enquiry_replies from anon, authenticated;
grant select on public.enquiry_replies to authenticated;
grant all on public.enquiry_replies to service_role;

drop policy if exists enquiry_replies_select_own_or_admin on public.enquiry_replies;
create policy enquiry_replies_select_own_or_admin
  on public.enquiry_replies for select to authenticated
  using (
    exists (
      select 1 from public.enquiries e
      where e.id = enquiry_id
        and (e.user_id = auth.uid() or public.is_admin())
    )
  );

create or replace function public.log_enquiry_reply_history()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if new.reply_text is not null
     and (old.reply_text is distinct from new.reply_text
          or old.replied_by is distinct from new.replied_by)
     and not exists (
       select 1 from public.enquiry_replies r
       where r.enquiry_id = new.id
         and r.body = new.reply_text
         and r.replied_by is not distinct from new.replied_by
     ) then
    insert into public.enquiry_replies (enquiry_id, body, replied_by)
    values (new.id, new.reply_text, new.replied_by);
  end if;
  return new;
end;
$$;

drop trigger if exists log_enquiry_reply_history on public.enquiries;
create trigger log_enquiry_reply_history
  after update of reply_text, replied_by on public.enquiries
  for each row execute function public.log_enquiry_reply_history();

notify pgrst, 'reload schema';


-- ===== 0020_trip_booking_email_lookup.sql =====
-- ===========================================================================
-- 0020_trip_booking_email_lookup.sql
-- Lets the public booking form resolve the server-generated trip booking UUID
-- from its own reference + email so the acknowledgement function can derive
-- the recipient from the stored row. No booking details are exposed.
-- ===========================================================================

create or replace function public.trip_booking_id_for_email(p_ref text, p_email text)
returns uuid
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select tb.id
  from public.trip_bookings tb
  where upper(trim(tb.booking_ref)) = upper(trim(p_ref))
    and lower(trim(coalesce(tb.email, ''))) = lower(trim(coalesce(p_email, '')))
  limit 1;
$$;

revoke all on function public.trip_booking_id_for_email(text, text) from public;
grant execute on function public.trip_booking_id_for_email(text, text) to anon, authenticated, service_role;

notify pgrst, 'reload schema';


-- ===== 0021_admin_user_summaries.sql =====
-- Admin user summary fields and last-login tracking.
-- Additive and replay-safe.

alter table public.profiles add column if not exists last_login_at timestamptz;

create or replace function public.sync_profile_last_login()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if old.last_sign_in_at is distinct from new.last_sign_in_at
     and new.last_sign_in_at is not null then
    update public.profiles
    set last_login_at = new.last_sign_in_at
    where id = new.id;
  end if;
  return new;
end;
$$;

drop trigger if exists sync_profile_last_login on auth.users;
create trigger sync_profile_last_login
  after update on auth.users
  for each row execute function public.sync_profile_last_login();

notify pgrst, 'reload schema';


