import type { DisplayVehicle } from '@/lib/fleet';

/**
 * Exact image addresses supplied for the nine fleet photos.
 * The photos are downloaded into `public/images/vehicles/demo/`; these URLs are
 * kept here for provenance and by `scripts/generate-demo-vehicle-images.mjs`.
 */
export const DEMO_VEHICLE_IMAGE_SOURCES: Record<string, string> = {
  'demo-dzire': 'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcTs29wnM5eEMkDile_yNTTHZRh6snQzZzZWGDtr8KVvxA&s=10',
  'demo-hyundai-aura': 'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcRpMFlm1EBdUvi63Pyn2BQ7uf7fgNMKDcG8O4n3s41cfg&s=10',
  'demo-ertiga': 'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcTTQuRb8G_VPQrJRIVdEb28_RQKV1IEhVZdKr9s4NWwyQ&s=10',
  'demo-innova': 'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcQ5KL8v_GXvuu8HG1YKgyN1QA1gDImYlnjyEI0kpExbsA&s=10',
  'demo-innova-crysta': 'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcQ7GxuhnCI2xjeKYVTKjpVvQN_UTs2yCc6xgYddRxd8Yw&s=10',
  'demo-tempo-traveller': 'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcTGHVfvB0ZWPKekA6JFoREh1sjAfXQh1UtTDr6_pEni1Q&s=10',
  'demo-urbania': 'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcQy5q6U6-Ic1Nm3OVKH0hYwA4jiku4obMy80fLK_qsEwA&s=10',
  'demo-mini-bus': 'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcTlePX-XcFyw6zb3tevRRnQ2XeBNh-4QxrQFvNxtRifdQ&s=10',
  'demo-sedan-car': 'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcRfSGz-PAAtr8axQaoW8wJVWwMwnD4wqgH1iJIiwb9WEw&s=10',
};

/**
 * Centralised vehicle content used by Fleet, Home, Booking and Home fares.
 *
 * These records are the local fallback for an unconfigured Supabase project.
 * Admin-published rows in `vehicles` / `home_fare_vehicles` always take
 * precedence. Only the rates supplied by the business are stored here; every
 * vehicle without a confirmed rate is explicitly quote-only.
 */
export interface DemoVehicle extends DisplayVehicle {
  isDemo: true;
  categorySlug: string;
  categoryName: string;
  imagePath: string;
  demoPricing: {
    hourly?: number;
    perKm?: number;
    quoteOnly?: boolean;
  };
}

const CATEGORY_NAMES: Record<string, string> = {
  sedan: 'Sedan',
  suv: 'SUV',
  'tempo-traveller': 'Tempo Traveller',
  urbania: 'Urbania',
  minibus: 'Mini Bus',
};

interface DemoVehicleSeed {
  id: string;
  name: string;
  categorySlug: keyof typeof CATEGORY_NAMES;
  seats: number;
  luggage: string;
  features: string[];
  description: string;
  suitableFor: string;
  imagePath: string;
  pricing: DemoVehicle['demoPricing'];
}

const SEEDS: DemoVehicleSeed[] = [
  {
    id: 'demo-dzire',
    name: 'Dzire',
    categorySlug: 'sedan',
    seats: 4,
    luggage: '2 medium bags',
    features: ['AC sedan', 'City friendly', 'Fuel efficient'],
    description: 'A compact sedan for city rides, airport transfers and everyday travel around Ahmedabad.',
    suitableFor: 'City rides and airport transfers',
    imagePath: '/images/vehicles/demo/dzire.jpg',
    pricing: { perKm: 12 },
  },
  {
    id: 'demo-hyundai-aura',
    name: 'Hyundai Aura',
    categorySlug: 'sedan',
    seats: 4,
    luggage: '2 medium bags',
    features: ['AC sedan', 'Comfortable cabin', 'City friendly'],
    description: 'A comfortable sedan with a refined cabin for local trips, errands and business travel.',
    suitableFor: 'Local travel and business errands',
    imagePath: '/images/vehicles/demo/hyundai-aura.jpg',
    pricing: { perKm: 12 },
  },
  {
    id: 'demo-ertiga',
    name: 'Ertiga',
    categorySlug: 'suv',
    seats: 6,
    luggage: '2–3 medium bags',
    features: ['Family seating', 'Automatic AC', 'Good mileage'],
    description: 'A roomy people-mover for family outings, airport runs and short outstation trips.',
    suitableFor: 'Family city rides and short trips',
    imagePath: '/images/vehicles/demo/ertiga.jpg',
    pricing: { perKm: 14 },
  },
  {
    id: 'demo-innova',
    name: 'Innova',
    categorySlug: 'suv',
    seats: 7,
    luggage: '3 medium bags',
    features: ['Seven seats', 'Automatic AC', 'Long-distance comfort'],
    description: 'A dependable multi-purpose vehicle for family journeys and longer outstation routes.',
    suitableFor: 'Family trips and outstation travel',
    imagePath: '/images/vehicles/demo/innova.jpg',
    pricing: { quoteOnly: true },
  },
  {
    id: 'demo-innova-crysta',
    name: 'Innova Crysta',
    categorySlug: 'suv',
    seats: 7,
    luggage: '3–4 medium bags',
    features: ['Premium cabin', 'Seven seats', 'USB charging'],
    description: 'A premium MPV with extra space and comfort for executive travel and family holidays.',
    suitableFor: 'Executive travel and family holidays',
    imagePath: '/images/vehicles/demo/innova-crysta.jpg',
    pricing: { perKm: 20 },
  },
  {
    id: 'demo-tempo-traveller',
    name: 'Tempo Traveller',
    categorySlug: 'tempo-traveller',
    seats: 12,
    luggage: 'Roof carrier + boot',
    features: ['Reclining seats', 'AC every row', 'Group travel'],
    description: 'A spacious group vehicle for pilgrimages, family tours and long-distance journeys.',
    suitableFor: 'Group tours and outstation travel',
    imagePath: '/images/vehicles/demo/tempo-traveller.jpg',
    pricing: { quoteOnly: true },
  },
  {
    id: 'demo-urbania',
    name: 'Urbania',
    categorySlug: 'urbania',
    seats: 9,
    luggage: 'Separate luggage space',
    features: ['Pushback seats', 'Automatic AC', 'Ambient lighting'],
    description: 'A modern van for comfortable group transfers, family tours and outstation travel.',
    suitableFor: 'Group transfers and family tours',
    imagePath: '/images/vehicles/demo/urbania.jpg',
    pricing: { quoteOnly: true },
  },
  {
    id: 'demo-mini-bus',
    name: 'Mini Bus',
    categorySlug: 'minibus',
    seats: 25,
    luggage: 'Large luggage bay',
    features: ['High-back seats', 'Automatic AC', 'Group transfers'],
    description: 'A mid-size bus for school trips, events and larger coordinated group transfers.',
    suitableFor: 'Events, schools and group transfers',
    imagePath: '/images/vehicles/demo/mini-bus.jpg',
    pricing: { quoteOnly: true },
  },
  {
    id: 'demo-sedan-car',
    name: 'Sedan Car',
    categorySlug: 'sedan',
    seats: 4,
    luggage: '2 medium bags',
    features: ['AC sedan', 'Professional driver', 'City friendly'],
    description: 'A clean, comfortable AC sedan for local rides, airport pickups and business travel.',
    suitableFor: 'Local rides and airport pickups',
    imagePath: '/images/vehicles/demo/sedan-car.jpg',
    pricing: { perKm: 12 },
  },
];

function toDemoVehicle(seed: DemoVehicleSeed, index: number): DemoVehicle {
  const quoteOnly = Boolean(seed.pricing.quoteOnly);
  const perKm = Number(seed.pricing.perKm ?? 0);
  return {
    id: seed.id,
    slug: seed.id,
    name: seed.name,
    brand: null,
    model: null,
    category_id: `demo-${seed.categorySlug}`,
    categorySlug: seed.categorySlug,
    categoryName: CATEGORY_NAMES[seed.categorySlug] ?? seed.categorySlug,
    seating_capacity: seed.seats,
    ac: true,
    fuel_type: null,
    transmission: null,
    images: [seed.imagePath],
    features: seed.features,
    description: seed.description,
    luggage_capacity: seed.luggage,
    suitable_usage: seed.suitableFor,
    rate_per_km: quoteOnly ? null : perKm || null,
    local_rental_price: null,
    airport_price: null,
    extra_km_rate: null,
    extra_hour_rate: null,
    min_km_per_day: null,
    driver_allowance: null,
    night_charge: null,
    status: 'available',
    featured: index < 6,
    sort_order: index + 1,
    isDemo: true,
    imagePath: seed.imagePath,
    demoPricing: seed.pricing,
  };
}

/** The nine requested vehicles, in the order supplied by the business. */
export const DEMO_VEHICLES: DemoVehicle[] = SEEDS.map(toDemoVehicle);

export const DEMO_VEHICLES_BY_SLUG = new Map(DEMO_VEHICLES.map((vehicle) => [vehicle.slug ?? vehicle.id, vehicle]));

/** Single lookup for the exact supplied image of a known vehicle. */
export function demoVehicleImagePath(reference: string | null | undefined): string | null {
  if (!reference) return null;
  return DEMO_VEHICLES_BY_SLUG.get(reference)?.imagePath
    ?? DEMO_VEHICLES.find((vehicle) => vehicle.id === reference)?.imagePath
    ?? null;
}

/** Representative vehicle image for a category preview, never a new URL. */
const CATEGORY_IMAGE_VEHICLE_SLUGS: Record<string, string> = {
  sedan: 'demo-dzire',
  suv: 'demo-innova-crysta',
  urbania: 'demo-urbania',
  'tempo-traveller': 'demo-tempo-traveller',
  minibus: 'demo-mini-bus',
};

export function demoVehicleForCategory(slug: string | null | undefined): DemoVehicle | null {
  if (!slug) return null;
  return DEMO_VEHICLES_BY_SLUG.get(CATEGORY_IMAGE_VEHICLE_SLUGS[slug] ?? '') ?? null;
}

export function demoVehicleImagePathForCategory(slug: string | null | undefined): string | null {
  return demoVehicleForCategory(slug)?.imagePath ?? null;
}

export const INITIAL_VISIBLE_VEHICLES = 9;
export const VEHICLES_PER_LOAD = 7;
