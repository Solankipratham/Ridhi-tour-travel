import {
  FLEET_CATEGORY_ROUTES,
  canonicalCategorySlug,
  categoryImage,
} from '@/lib/fleet';
import { formatINR } from '@/lib/utils';
import {
  HOME_FARE_PRICING_TYPE_OPTIONS,
  type HomeFareCategorySlug,
  type HomeFarePricingType,
  type HomeFareVehicle,
} from '@/data/homeFares';
import { DEMO_VEHICLES_BY_SLUG } from '@/data/demoVehicles';

export const HOME_FARE_TABLE_COLUMNS = [
  'id', 'slug', 'booking_slug', 'name', 'category_slug', 'category_label',
  'seats', 'ac', 'luggage', 'features', 'description', 'image_url',
  'pricing_type', 'starting_fare', 'pricing_unit', 'custom_price_label',
  'sort_order', 'featured', 'published', 'source',
].join(', ');

export interface HomeFarePriceSummary {
  kicker: string;
  amount: string;
  unit: string;
  isQuote: boolean;
}

const DEFAULT_UNITS: Record<HomeFarePricingType, string> = {
  per_km: '/km',
  per_hour: '/hour',
  per_day: '/day',
  local_package: '/package',
  airport_transfer: '/transfer',
  outstation: '/km',
  custom_quote: '',
};

const KICKERS: Record<HomeFarePricingType, string> = {
  per_km: 'Starting from',
  per_hour: 'Starting from',
  per_day: 'Starting from',
  local_package: 'Local package from',
  airport_transfer: 'Airport transfer from',
  outstation: 'Outstation from',
  custom_quote: 'Fare on request',
};

/** Formats one admin-managed fare without any prices hardcoded in the UI. */
export function formatHomeFarePrice(vehicle: Pick<
  HomeFareVehicle,
  'pricingType' | 'startingFare' | 'pricingUnit' | 'customPriceLabel'
>): HomeFarePriceSummary {
  const fare = Number(vehicle.startingFare ?? 0);
  if (vehicle.pricingType === 'custom_quote' || !Number.isFinite(fare) || fare <= 0) {
    return {
      kicker: KICKERS.custom_quote,
      amount: vehicle.customPriceLabel?.trim() || 'Price on Request',
      unit: '',
      isQuote: true,
    };
  }
  return {
    kicker: KICKERS[vehicle.pricingType] ?? 'Starting from',
    amount: formatINR(fare),
    unit: vehicle.pricingUnit?.trim() || DEFAULT_UNITS[vehicle.pricingType] || '',
    isQuote: false,
  };
}

/** Uses the admin/central exact vehicle image; neutral placeholder is the only fallback. */
export function homeFareImage(vehicle: Pick<HomeFareVehicle, 'imageUrl' | 'categorySlug'>): { src: string; fallbackSrc: string } {
  const fallback = categoryImage(vehicle.categorySlug);
  const imageUrl = vehicle.imageUrl?.trim();
  return imageUrl ? { src: imageUrl, fallbackSrc: fallback.fallbackSrc } : fallback;
}

function asText(value: unknown): string {
  return typeof value === 'string' || typeof value === 'number' ? String(value).trim() : '';
}

function asFeatures(value: unknown): string[] {
  const items = Array.isArray(value)
    ? value.map(asText)
    : asText(value).split(/[\n,]+/);
  return items.map((item) => item.trim()).filter(Boolean);
}

function asPricingType(value: unknown): HomeFarePricingType {
  const text = asText(value);
  return HOME_FARE_PRICING_TYPE_OPTIONS.some((option) => option.value === text)
    ? text as HomeFarePricingType
    : 'custom_quote';
}

function asCategorySlug(value: unknown): HomeFareCategorySlug {
  const canonical = canonicalCategorySlug(asText(value));
  if (!canonical || canonical === 'all') return 'suv';
  return canonical as HomeFareCategorySlug;
}

/** Maps a Supabase row to the shape used by the public cards. */
export function normalizeHomeFareVehicle(row: Record<string, unknown>): HomeFareVehicle {
  const bookingSlug = asText(row.booking_slug);
  const categorySlug = asCategorySlug(row.category_slug ?? row.category_label);
  const categoryLabel = asText(row.category_label)
    || FLEET_CATEGORY_ROUTES.find((route) => route.slug === categorySlug)?.label
    || categorySlug;
  const rawFare = row.starting_fare;
  const fare = rawFare === null || rawFare === undefined || rawFare === ''
    ? null
    : Number(rawFare);

  return {
    id: asText(row.id) || asText(row.slug) || 'fare-row',
    slug: asText(row.slug) || asText(row.id) || 'fare-row',
    bookingSlug,
    name: asText(row.name) || 'Vehicle',
    categorySlug,
    categoryLabel,
    seats: Number(row.seats ?? 0) || 0,
    ac: row.ac === undefined || row.ac === null ? true : Boolean(row.ac),
    luggage: asText(row.luggage),
    features: asFeatures(row.features),
    description: asText(row.description),
    // Admin-published images remain the source of truth. Blank DB rows still
    // use the exact central image for the same stable booking slug.
    imageUrl: asText(row.image_url) || DEMO_VEHICLES_BY_SLUG.get(bookingSlug)?.imagePath || '',
    pricingType: asPricingType(row.pricing_type),
    startingFare: fare !== null && Number.isFinite(fare) && fare > 0 ? fare : null,
    pricingUnit: asText(row.pricing_unit),
    customPriceLabel: asText(row.custom_price_label) || 'Price on Request',
    featured: Boolean(row.featured),
    published: row.published === undefined || row.published === null ? true : Boolean(row.published),
    sortOrder: Number(row.sort_order ?? 0) || 0,
    source: row.source === 'demo' ? 'demo' : 'admin',
  };
}
