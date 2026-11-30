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
