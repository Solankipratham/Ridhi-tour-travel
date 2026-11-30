Brand logo
==========

All logo usage goes through the single BrandLogo component:

  src/components/BrandLogo.tsx

It reads the central asset list in:

  src/lib/brandAssets.ts

The current transparent assets are:

  public/RIddhi-tour-travel.png                    (higher resolution, used first)
  public/RIddhi-tour-travel-removebg-preview.png    (lighter fallback)

BrandLogo never paints a background, border, shadow or filter behind the logo.
It uses object-contain with a natural aspect ratio, so transparent areas show
the real surface beneath it on both light and dark backgrounds. Do not add
`bg-white`, padding or a fixed width/height directly to a BrandLogo wrapper.

To use a different logo later, put it in this folder using one of these names:

  logo.svg   (preferred — keeps its quality at every size)
  logo.png   (transparent background recommended)
  logo.jpg   (only if the logo already has a solid background)

For a different filename or extension, update BRAND_LOGO_PATHS in:
  src/lib/brandAssets.ts
