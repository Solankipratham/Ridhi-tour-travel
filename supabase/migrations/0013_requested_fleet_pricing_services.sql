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
