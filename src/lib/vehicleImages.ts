/**
 * Category-appropriate fallback images for fleet cards and hero previews.
 *
 * Real vehicle photos always come first from the database (`vehicles.images`).
 * These local SVGs are used only when a vehicle has no stored image, so cards
 * still show the correct vehicle type without broken or unrelated stock photos.
 * Replace any SVG with a real photo of that category at the same path if you
 * have one; Supabase Storage URLs entered in Admin → Fleet take precedence.
 */
export const VEHICLE_IMAGE_PATHS = {
  sedan: '/images/vehicles/sedan.svg',
  suv: '/images/vehicles/suv.svg',
  urbania: '/images/vehicles/urbania.svg',
  tempoTraveller: '/images/vehicles/tempo-traveller.svg',
  /** Legacy key used by the hero previews. */
  traveller: '/images/vehicles/tempo-traveller.svg',
  miniBus: '/images/vehicles/mini-bus.svg',
  luxuryBus: '/images/vehicles/luxury-bus.svg',
  sleeperBus: '/images/vehicles/sleeper-bus.svg',
  default: '/images/vehicles/default.svg',
} as const;

/** Last-resort fallback; local so it works offline and never breaks a card. */
export const VEHICLE_IMAGE_FALLBACKS = {
  sedan: '/images/vehicles/default.svg',
  suv: '/images/vehicles/default.svg',
  urbania: '/images/vehicles/default.svg',
  tempoTraveller: '/images/vehicles/default.svg',
  traveller: '/images/vehicles/default.svg',
  miniBus: '/images/vehicles/default.svg',
  luxuryBus: '/images/vehicles/default.svg',
  sleeperBus: '/images/vehicles/default.svg',
  default: '/images/vehicles/default.svg',
} as const;
