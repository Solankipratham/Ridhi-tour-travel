/**
 * Central brand logo configuration.
 *
 * Both local PNGs are transparent. The original file is higher resolution and
 * is tried first; the remove-bg export is a lighter fallback. Replacement files
 * may be dropped into `public/images/brand/` using one of the names below.
 * Every BrandLogo call site reads this list, so the same asset is used across
 * the public site and Admin Panel.
 */
export const BRAND_LOGO_PATHS = [
  '/RIddhi-tour-travel.png',
  '/RIddhi-tour-travel-removebg-preview.png',
  '/images/brand/logo.svg',
  '/images/brand/logo.png',
  '/images/brand/logo.jpg',
  '/favicon.svg',
] as const;
