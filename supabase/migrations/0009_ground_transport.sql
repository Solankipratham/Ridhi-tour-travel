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
