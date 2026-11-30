import { LazyImage, type LazyImageProps } from '@/components/LazyImage';
import { VEHICLE_IMAGE_FALLBACKS } from '@/lib/vehicleImages';

/**
 * The single image renderer for vehicle photography across the site.
 *
 * Callers pass the exact URL from the central vehicle record (or a Supabase
 * image record). A failed URL falls back only to the neutral placeholder —
 * never to a different vehicle's photo.
 */
export function VehicleImage({
  src,
  alt,
  fallbackSrc = VEHICLE_IMAGE_FALLBACKS.default,
  ...rest
}: LazyImageProps) {
  return <LazyImage src={src} alt={alt} fallbackSrc={fallbackSrc} {...rest} />;
}
