import { useState } from 'react';
import { BRAND_LOGO_PATHS } from '@/lib/brandAssets';
import { cn } from '@/lib/utils';

export type BrandLogoSize = 'sm' | 'md' | 'lg' | 'xl';
export type BrandLogoTone = 'light' | 'dark';

interface BrandLogoProps {
  /** Responsive height presets. Width follows the asset's natural aspect ratio. */
  size?: BrandLogoSize;
  /** Controls fallback text colour when no image asset can be loaded. */
  tone?: BrandLogoTone;
  className?: string;
  imgClassName?: string;
  fallbackClassName?: string;
  alt?: string;
}

const SIZE_CLASSES: Record<BrandLogoSize, string> = {
  sm: 'h-7 max-w-[2.75rem]',
  md: 'h-9 max-w-[3.5rem]',
  lg: 'h-11 max-w-[4.25rem]',
  xl: 'h-14 max-w-[5.5rem]',
};

const FALLBACK_SIZE_CLASSES: Record<BrandLogoSize, string> = {
  sm: 'text-lg',
  md: 'text-2xl',
  lg: 'text-3xl',
  xl: 'text-4xl',
};

const TONE_CLASSES: Record<BrandLogoTone, string> = {
  light: 'text-navy-950',
  dark: 'text-gold-300',
};

/**
 * Single responsive logo used by the public site and Admin Panel.
 *
 * The supplied logo is transparent; this component deliberately adds no
 * background, padding, border radius, shadow or filter around it. The image
 * keeps its natural aspect ratio via `h-full w-auto object-contain`, so it
 * cannot stretch, crop, or paint a white rectangle on dark surfaces.
 */
export function BrandLogo({
  size = 'md',
  tone = 'light',
  className,
  imgClassName,
  fallbackClassName,
  alt = 'Riddhi Tour & Travels',
}: BrandLogoProps) {
  const [index, setIndex] = useState(0);
  const [useText, setUseText] = useState(false);
  const src = BRAND_LOGO_PATHS[index] ?? '/favicon.svg';

  const handleError = () => {
    if (index < BRAND_LOGO_PATHS.length - 1) {
      setIndex((current) => current + 1);
      return;
    }
    setUseText(true);
  };

  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center justify-center',
        SIZE_CLASSES[size],
        className,
      )}
      role={useText ? 'img' : undefined}
      aria-label={useText ? alt : undefined}
    >
      {useText ? (
        <span
          className={cn(
            'font-display font-bold leading-none',
            FALLBACK_SIZE_CLASSES[size],
            TONE_CLASSES[tone],
            fallbackClassName,
          )}
          aria-hidden
        >
          R
        </span>
      ) : (
        <img
          src={src}
          alt={alt}
          data-brand-logo={src}
          loading="eager"
          decoding="async"
          onError={handleError}
          className={cn('h-full w-auto max-w-full object-contain object-center', imgClassName)}
        />
      )}
    </span>
  );
}
