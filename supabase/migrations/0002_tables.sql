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
