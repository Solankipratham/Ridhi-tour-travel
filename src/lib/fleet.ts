import { formatINR } from '@/lib/utils';
import { VEHICLE_IMAGE_FALLBACKS, VEHICLE_IMAGE_PATHS } from '@/lib/vehicleImages';

/** Shared types for the public fleet experience. */
export interface PricingRule {
  id: string;
  booking_type: string | null;
  vehicle_category_id: string | null;
  rate_per_km: number | null;
  rate_per_hour: number | null;
  rate_per_day: number | null;
  extra_km_rate: number | null;
  extra_hour_rate: number | null;
  driver_allowance: number | null;
  night_charge: number | null;
  toll_charge: number | null;
  parking_charge: number | null;
  tax_percent: number | null;
}

export interface FleetVehicleImage {
  id: string;
  vehicle_id: string;
  url: string;
  kind: string | null;
  alt_text: string | null;
  is_featured: boolean | null;
  sort_order: number | null;
}

export interface FleetCategory {
  id: string;
  name: string;
  slug: string | null;
  description: string | null;
  image_url?: string | null;
  capacity_min?: number | null;
  capacity_max?: number | null;
  featured?: boolean | null;
  sort_order?: number | null;
}

export interface FleetVehicle {
  id: string;
  slug: string | null;
  name: string;
  brand: string | null;
  model: string | null;
  category_id: string | null;
  seating_capacity: number | null;
  ac: boolean | null;
  fuel_type: string | null;
  transmission: string | null;
  images: string[] | null;
  imageRecords?: FleetVehicleImage[];
  pricingRule?: PricingRule | null;
  features: string[] | null;
  description: string | null;
  luggage_capacity: string | null;
  suitable_usage: string | null;
  rate_per_km: number | null;
  local_rental_price: number | null;
  airport_price: number | null;
  extra_km_rate: number | null;
  extra_hour_rate: number | null;
  min_km_per_day: number | null;
  driver_allowance: number | null;
  night_charge: number | null;
  status: string | null;
  featured: boolean | null;
  sort_order: number | null;
  meta_title?: string | null;
  meta_description?: string | null;
  vehicle_categories?: { name: string; slug?: string | null } | null;
}

/** Vehicle shape used by cards: a real DB row or a clearly labelled demo row. */
export interface DisplayVehicle extends FleetVehicle {
  isDemo?: boolean;
  categorySlug?: string | null;
  categoryName?: string | null;
  demoPricing?: {
    hourly?: number;
    perKm?: number;
    quoteOnly?: boolean;
  };
}

export interface CategoryRoute {
  slug: string;
  label: string;
  to: string;
  aliases: string[];
}

/**
 * Category deeplinks. The routes are fixed so they can be registered as real
 * pages, while aliases let the filter match whatever slug the admin uses in
 * `vehicle_categories` without inventing categories in the frontend.
 */
export const FLEET_CATEGORY_ROUTES: CategoryRoute[] = [
  { slug: 'all', label: 'All Vehicles', to: '/fleet', aliases: ['all', 'all-vehicles'] },
  { slug: 'sedan', label: 'Sedan', to: '/fleet/sedan', aliases: ['sedan', 'sedan-car'] },
  { slug: 'suv', label: 'SUV', to: '/fleet/suv', aliases: ['suv', 'suvs'] },
  { slug: 'urbania', label: 'Urbania', to: '/fleet/urbania', aliases: ['urbania', 'force-urbania'] },
  { slug: 'tempo-traveller', label: 'Tempo Traveller', to: '/fleet/tempo-traveller', aliases: ['tempo-traveller', 'tempo-travellers'] },
  { slug: 'minibus', label: 'Mini Bus', to: '/fleet/minibus', aliases: ['minibus', 'mini-bus'] },
  { slug: 'luxury-bus', label: 'Luxury Bus', to: '/fleet/luxury-bus', aliases: ['luxury-bus', 'luxury-coaches', 'luxury-coach'] },
  { slug: 'sleeper-bus', label: 'Sleeper Bus', to: '/fleet/sleeper-bus', aliases: ['sleeper-bus', 'sleeper'] },
];

function normalise(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/** Returns the fixed route for a database category, or a query-param fallback. */
export function routeForCategory(category: Pick<FleetCategory, 'id' | 'name' | 'slug'>): string {
  const values = [category.slug ?? '', category.name ?? ''].map(normalise).filter(Boolean);
  const route = FLEET_CATEGORY_ROUTES.find((item) =>
    item.slug !== 'all' && item.aliases.some((alias) => values.includes(alias)),
  );
  return route?.to ?? `/fleet?category=${category.id}`;
}

/** True when a database category belongs to a fixed category route. */
export function categoryMatchesRoute(
  category: Pick<FleetCategory, 'id' | 'name' | 'slug'>,
  routeSlug: string,
): boolean {
  const route = FLEET_CATEGORY_ROUTES.find((item) => item.slug === routeSlug);
  if (!route) return false;
  const values = [category.slug ?? '', category.name ?? ''].map(normalise).filter(Boolean);
  return route.aliases.some((alias) => values.includes(alias));
}

/** Accepts route slugs and common DB aliases; returns the canonical UI slug. */
export function canonicalCategorySlug(value: string | null | undefined): string | null {
  const n = normalise(value ?? '');
  if (!n) return null;
  return FLEET_CATEGORY_ROUTES.find((route) =>
    route.slug === n || route.aliases.some((alias) => alias === n),
  )?.slug ?? null;
}

/** Resolves a real or demo vehicle to one of the fixed category slugs. */
export function vehicleCategorySlug(
  vehicle: Pick<DisplayVehicle, 'categorySlug' | 'category_id' | 'vehicle_categories'>,
  categories: FleetCategory[] = [],
): string | null {
  const direct = canonicalCategorySlug(vehicle.categorySlug ?? null);
  if (direct) return direct;
  const category = categories.find((c) => c.id === vehicle.category_id)
    ?? (vehicle.vehicle_categories
      ? { id: '', name: vehicle.vehicle_categories.name ?? '', slug: vehicle.vehicle_categories.slug ?? null }
      : null);
  if (!category) return null;
  return FLEET_CATEGORY_ROUTES.find((route) => route.slug !== 'all' && categoryMatchesRoute(category, route.slug))?.slug ?? null;
}

export function vehicleCategoryLabel(
  vehicle: Pick<DisplayVehicle, 'categoryName' | 'categorySlug' | 'category_id' | 'vehicle_categories'>,
  categories: FleetCategory[] = [],
): string {
  if (vehicle.categoryName) return vehicle.categoryName;
  const slug = vehicleCategorySlug(vehicle, categories);
  if (slug) return FLEET_CATEGORY_ROUTES.find((route) => route.slug === slug)?.label ?? slug;
  const category = categories.find((c) => c.id === vehicle.category_id);
  return category?.name ?? vehicle.vehicle_categories?.name ?? 'Vehicle';
}

/** Shared Book Now URL: real vehicles use UUIDs; demo vehicles use stable slugs. */
export function vehicleBookingHref(
  vehicle: Pick<DisplayVehicle, 'id' | 'slug' | 'isDemo' | 'seating_capacity' | 'categorySlug' | 'category_id' | 'vehicle_categories'>,
  categories: FleetCategory[] = [],
): string {
  const params = new URLSearchParams();
  const category = vehicleCategorySlug(vehicle, categories);
  if (category) params.set('category', category);
  params.set('vehicle', vehicle.isDemo ? String(vehicle.slug ?? vehicle.id) : String(vehicle.id));
  if (Number(vehicle.seating_capacity) > 0) params.set('seats', String(vehicle.seating_capacity));
  return `/book?${params.toString()}`;
}

/** Booking RPC columns are UUIDs; demo/slug values are carried as notes instead. */
export function isUuid(value: string | null | undefined): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test((value ?? '').trim());
}

export function vehicleName(vehicle: Pick<FleetVehicle, 'name' | 'brand' | 'model'>): string {
  return [vehicle.brand, vehicle.name].filter(Boolean).join(' ') || 'Vehicle';
}

type ImageKey = keyof typeof VEHICLE_IMAGE_PATHS;

function imageKeyForSlug(slug: string | null | undefined): ImageKey {
  const n = normalise(slug ?? '');
  if (n.includes('sedan') || n.includes('dzire') || n.includes('aura')) return 'sedan';
  if (n.includes('suv') || n.includes('ertiga') || n.includes('innova')) return 'suv';
  if (n.includes('urbania')) return 'urbania';
  if (n.includes('tempo') || n.includes('traveller') || n.includes('traveler')) return 'tempoTraveller';
  if (n.includes('mini') || n.includes('minibus')) return 'miniBus';
  if (n.includes('luxury') || n.includes('coach')) return 'luxuryBus';
  if (n.includes('sleeper')) return 'sleeperBus';
  return 'default';
}

/** Local path + remote fallback for a category, used only when the DB has no image. */
export function categoryImage(slug: string | null | undefined): { src: string; fallbackSrc: string } {
  const key = imageKeyForSlug(slug);
  return {
    src: VEHICLE_IMAGE_PATHS[key],
    fallbackSrc: VEHICLE_IMAGE_FALLBACKS[key],
  };
}

/** Prefers a real stored image; falls back to a category-appropriate image. */
export function vehicleImage(
  vehicle: Pick<FleetVehicle, 'images' | 'imageRecords'>,
  categorySlug: string | null | undefined,
): { src: string; fallbackSrc: string } {
  const fallback = categoryImage(categorySlug);
  const records = [...(vehicle.imageRecords ?? [])]
    .filter((record) => Boolean(record.url?.trim()))
    .sort((a, b) =>
      Number(Boolean(b.is_featured)) - Number(Boolean(a.is_featured))
      || (a.sort_order ?? 0) - (b.sort_order ?? 0),
    );
  const stored = records[0]?.url ?? vehicle.images?.find((url) => Boolean(url?.trim()));
  return stored ? { src: stored, fallbackSrc: fallback.fallbackSrc } : fallback;
}

export interface PriceSummary {
  kicker: string;
  amount: string;
  unit: string;
  secondary?: string;
  isQuote: boolean;
}

/**
 * Uses only configured rates. Demo pricing comes from the central demo data
 * file and is always labelled on the card as illustrative.
 */
export function primaryPrice(vehicle: Pick<DisplayVehicle, 'rate_per_km' | 'local_rental_price' | 'airport_price' | 'demoPricing' | 'pricingRule'>): PriceSummary {
  const rule = vehicle.pricingRule;
  const ruleDay = Number(rule?.rate_per_day ?? 0);
  const ruleHour = Number(rule?.rate_per_hour ?? 0);
  const ruleKm = Number(rule?.rate_per_km ?? 0);
  if (ruleDay > 0) return { kicker: 'Configured price from', amount: formatINR(ruleDay), unit: '/ day', isQuote: false };
  if (ruleHour > 0) return { kicker: 'Configured price from', amount: `${formatINR(ruleHour)}/hr`, unit: '', isQuote: false };
  if (ruleKm > 0) return { kicker: 'Configured price from', amount: formatINR(ruleKm), unit: '/ km', isQuote: false };

  const demo = vehicle.demoPricing;
  if (demo?.quoteOnly) return { kicker: 'Fare on request', amount: 'Price on Request', unit: '', isQuote: true };
  const hourly = Number(demo?.hourly ?? 0);
  const demoPerKm = Number(demo?.perKm ?? 0);
  if (hourly > 0 && demoPerKm > 0) {
    return {
      kicker: 'Confirmed rate from',
      amount: `${formatINR(hourly)}/hr`,
      unit: '',
      secondary: `${formatINR(demoPerKm)}/km outstation`,
      isQuote: false,
    };
  }
  if (demoPerKm > 0) return { kicker: 'Confirmed rate', amount: formatINR(demoPerKm), unit: '/km', isQuote: false };
  if (hourly > 0) return { kicker: 'Confirmed rate from', amount: `${formatINR(hourly)}/hr`, unit: '', isQuote: false };

  const perKm = Number(vehicle.rate_per_km ?? 0);
  const local = Number(vehicle.local_rental_price ?? 0);
  const airport = Number(vehicle.airport_price ?? 0);
  if (perKm > 0) return { kicker: 'Starting from', amount: formatINR(perKm), unit: '/ km', isQuote: false };
  if (local > 0) return { kicker: 'Local rental from', amount: formatINR(local), unit: '', isQuote: false };
  if (airport > 0) return { kicker: 'Airport transfer from', amount: formatINR(airport), unit: '', isQuote: false };
  return { kicker: 'Fare on request', amount: 'Price on Request', unit: '', isQuote: true };
}

/** Comparable number for sorting; null prices always sort last. */
export function priceForSort(vehicle: Pick<DisplayVehicle, 'rate_per_km' | 'local_rental_price' | 'airport_price' | 'demoPricing' | 'pricingRule'>): number | null {
  const ruleValue = Number(vehicle.pricingRule?.rate_per_km ?? vehicle.pricingRule?.rate_per_hour ?? vehicle.pricingRule?.rate_per_day ?? 0);
  if (ruleValue > 0) return ruleValue;
  const demo = vehicle.demoPricing;
  if (demo?.quoteOnly) return null;
  const demoValue = Number(demo?.perKm ?? demo?.hourly ?? 0);
  if (demoValue > 0) return demoValue;
  const perKm = Number(vehicle.rate_per_km ?? 0);
  const local = Number(vehicle.local_rental_price ?? 0);
  const airport = Number(vehicle.airport_price ?? 0);
  if (perKm > 0) return perKm;
  if (local > 0) return local;
  if (airport > 0) return airport;
  return null;
}

export interface PriceRow { label: string; value: string }

/** All configured pricing models for the details page. */
export function configuredPrices(vehicle: FleetVehicle): PriceRow[] {
  const rows: PriceRow[] = [];
  const add = (label: string, value: number | null | undefined, suffix = '') => {
    const n = Number(value ?? 0);
    if (n > 0) rows.push({ label, value: `${formatINR(n)}${suffix}` });
  };
  const rule = vehicle.pricingRule;
  add('Configured hourly rate', rule?.rate_per_hour, ' / hour');
  add('Configured daily rate', rule?.rate_per_day, ' / day');
  add('Toll', rule?.toll_charge);
  add('Parking', rule?.parking_charge);
  if (Number(rule?.tax_percent ?? 0) > 0) rows.push({ label: 'Taxes', value: `${rule?.tax_percent}%` });
  add('Outstation rate', vehicle.rate_per_km, ' / km');
  add('Extra km', vehicle.extra_km_rate, ' / km');
  add('Extra hour', vehicle.extra_hour_rate, ' / hour');
  add('Local rental from', vehicle.local_rental_price);
  add('Airport transfer from', vehicle.airport_price);
  if (Number(vehicle.min_km_per_day ?? 0) > 0) rows.push({ label: 'Minimum per day', value: `${vehicle.min_km_per_day} km` });
  add('Driver allowance', vehicle.driver_allowance);
  add('Night charge', vehicle.night_charge);
  return rows;
}

export function isVehicleAvailable(vehicle: Pick<FleetVehicle, 'status'>): boolean {
  const status = (vehicle.status ?? 'available').toLowerCase();
  return status === 'available';
}

export function vehicleStatusLabel(status: string | null | undefined): string {
  return (status ?? 'available').replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}
