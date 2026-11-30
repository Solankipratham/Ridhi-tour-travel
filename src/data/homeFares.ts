import { FLEET_CATEGORY_ROUTES, canonicalCategorySlug } from '@/lib/fleet';
import { DEMO_VEHICLES } from '@/data/demoVehicles';
import { vehicleEnquiryMessage, type VehicleEnquiryDetails } from '@/lib/whatsapp';

/**
 * Home fare cards are derived from the same central vehicle records used by
 * Fleet and Booking. No price is duplicated here. Admin-published rows in
 * `public.home_fare_vehicles` override the local demo cards without a deploy.
 */

export type HomeFareCategorySlug =
  | 'sedan'
  | 'suv'
  | 'urbania'
  | 'tempo-traveller'
  | 'minibus'
  | 'luxury-bus'
  | 'sleeper-bus';

export type HomeFarePricingType =
  | 'per_km'
  | 'per_hour'
  | 'per_day'
  | 'local_package'
  | 'airport_transfer'
  | 'outstation'
  | 'custom_quote';

export interface HomeFareVehicle {
  id: string;
  slug: string;
  /** Stable fleet slug used to preselect the existing BookingWidget. */
  bookingSlug: string;
  name: string;
  categorySlug: HomeFareCategorySlug;
  categoryLabel: string;
  seats: number;
  ac: boolean;
  luggage: string;
  features: string[];
  description: string;
  imageUrl: string;
  pricingType: HomeFarePricingType;
  startingFare: number | null;
  pricingUnit: string;
  customPriceLabel: string;
  featured: boolean;
  published: boolean;
  sortOrder: number;
  source: 'demo' | 'admin';
}

export interface HomeFaresCopy {
  eyebrow: string;
  title: string;
  description: string;
  supportingText: string;
  bookLabel: string;
  quoteLabel: string;
  whatsappLabel: string;
  loadMoreLabel: string;
  showDemoFares: boolean;
}

export const DEFAULT_HOME_FARES_COPY: HomeFaresCopy = {
  eyebrow: 'OUR FARES',
  title: 'Tempo Traveller & Cab Rental Prices in Ahmedabad',
  description: 'Explore our comfortable vehicles for local travel, airport transfers, family trips, group journeys and outstation tours from Ahmedabad.',
  supportingText: 'The per-km rates shown below are confirmed for the listed vehicles. Your final fare is confirmed for your route and dates before booking.',
  bookLabel: 'Book This Vehicle',
  quoteLabel: 'Get a Quote',
  whatsappLabel: 'WhatsApp Enquiry',
  loadMoreLabel: 'Explore More Vehicles',
  showDemoFares: true,
};

export const HOME_FARE_FILTERS = FLEET_CATEGORY_ROUTES.map(({ slug, label }) => ({ slug, label }));

export const HOME_FARE_CATEGORY_OPTIONS = FLEET_CATEGORY_ROUTES
  .filter((route) => route.slug !== 'all')
  .map(({ slug, label }) => ({ value: slug, label }));

export const HOME_FARE_PRICING_TYPE_OPTIONS: { value: HomeFarePricingType; label: string }[] = [
  { value: 'per_km', label: 'Per kilometre' },
  { value: 'per_hour', label: 'Per hour' },
  { value: 'per_day', label: 'Per day' },
  { value: 'local_package', label: 'Local rental package' },
  { value: 'airport_transfer', label: 'Airport transfer' },
  { value: 'outstation', label: 'Outstation' },
  { value: 'custom_quote', label: 'Custom quotation' },
];

export const HOME_FARES_INITIAL_VISIBLE = 6;
export const HOME_FARES_LOAD_STEP = 6;

function labelFor(slug: HomeFareCategorySlug): string {
  return FLEET_CATEGORY_ROUTES.find((route) => route.slug === slug)?.label ?? slug;
}

function fareCategorySlug(slug: string | null | undefined): HomeFareCategorySlug {
  const canonical = canonicalCategorySlug(slug);
  if (canonical && canonical !== 'all') return canonical as HomeFareCategorySlug;
  return 'suv';
}

/** One card per central vehicle record — never a second, conflicting list. */
export const DEMO_HOME_FARE_VEHICLES: HomeFareVehicle[] = DEMO_VEHICLES.map((vehicle, index) => {
  const quoteOnly = Boolean(vehicle.demoPricing?.quoteOnly);
  const perKm = Number(vehicle.demoPricing?.perKm ?? 0);
  return {
    id: `fare-${vehicle.slug ?? vehicle.id}`,
    slug: `fare-${vehicle.slug ?? vehicle.id}`,
    bookingSlug: String(vehicle.slug ?? vehicle.id),
    name: vehicle.name,
    categorySlug: fareCategorySlug(vehicle.categorySlug),
    categoryLabel: vehicle.categoryName || labelFor(fareCategorySlug(vehicle.categorySlug)),
    seats: Number(vehicle.seating_capacity ?? 0),
    ac: Boolean(vehicle.ac),
    luggage: vehicle.luggage_capacity ?? '',
    features: [...(vehicle.features ?? [])],
    description: vehicle.description ?? '',
    imageUrl: vehicle.imagePath,
    pricingType: quoteOnly ? 'custom_quote' : 'per_km',
    startingFare: quoteOnly || !perKm ? null : perKm,
    pricingUnit: quoteOnly ? '' : '/km',
    customPriceLabel: 'Price on Request',
    featured: index < 6,
    published: true,
    sortOrder: index + 1,
    source: 'demo',
  };
});

/** Reuses the canonical booking URL builder's category mapping. */
export function homeFareBookingHref(vehicle: Pick<HomeFareVehicle, 'categorySlug' | 'bookingSlug' | 'slug' | 'id' | 'seats'>): string {
  const params = new URLSearchParams();
  const category = canonicalCategorySlug(vehicle.categorySlug);
  if (category) params.set('category', category);
  params.set('vehicle', vehicle.bookingSlug || vehicle.slug || vehicle.id);
  if (Number(vehicle.seats) > 0) params.set('seats', String(vehicle.seats));
  return `/book?${params.toString()}`;
}

export function homeFareWhatsappMessage(
  vehicle: Pick<HomeFareVehicle, 'name'>,
  details: Partial<VehicleEnquiryDetails> = {},
): string {
  return vehicleEnquiryMessage({ ...details, vehicle: vehicle.name });
}
