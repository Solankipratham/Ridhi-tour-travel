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
