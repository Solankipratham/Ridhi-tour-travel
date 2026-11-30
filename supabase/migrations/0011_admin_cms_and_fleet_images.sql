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
