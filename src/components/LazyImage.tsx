import { useEffect, useState, type ImgHTMLAttributes } from 'react';
import { cn } from '@/lib/utils';

export interface LazyImageProps extends Omit<ImgHTMLAttributes<HTMLImageElement>, 'loading'> {
  src: string;
  alt: string;
  className?: string;
  /** Aspect ratio class applied to the wrapper, e.g. "aspect-[4/3]". */
  aspect?: string;
  /** Tried automatically when `src` fails to load. */
  fallbackSrc?: string;
  priority?: boolean;
}

/**
 * Fast image renderer with blur-up placeholder and graceful error state.
 * Vehicle cards opt in to eager loading so category changes show photos immediately.
 */
export function LazyImage({ src, alt, className, aspect = 'aspect-[4/3]', fallbackSrc, priority = false, onLoad, onError, ...rest }: LazyImageProps) {
  const [activeSrc, setActiveSrc] = useState(src);
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  // React 18 expects the lowercase DOM attribute; camelCase logs a console warning.
  const fetchPriorityProps = priority ? { fetchpriority: 'high' } : {};

  useEffect(() => {
    setActiveSrc(src);
    setLoaded(false);
    setFailed(false);
  }, [src]);

  return (
    <div className={cn('relative overflow-hidden bg-navy-100', aspect, className)}>
      {!loaded && !failed && <div className="absolute inset-0 animate-shimmer bg-gradient-to-r from-navy-50 via-navy-100 to-navy-50" />}
      {failed ? (
        <div className="absolute inset-0 flex items-center justify-center bg-navy-50 text-xs font-medium text-navy-500">
          Image unavailable
        </div>
      ) : (
        <img
          src={activeSrc}
          alt={alt}
          loading={priority ? 'eager' : 'lazy'}
          decoding={priority ? 'sync' : 'async'}
          {...fetchPriorityProps}
          onLoad={(event) => {
            setLoaded(true);
            onLoad?.(event);
          }}
          onError={(event) => {
            onError?.(event);
            if (fallbackSrc && activeSrc !== fallbackSrc) {
              setActiveSrc(fallbackSrc);
              setLoaded(false);
              return;
            }
            setFailed(true);
          }}
          className={cn(
            'h-full w-full object-cover transition-all duration-700',
            loaded ? 'scale-100 opacity-100 blur-0' : 'scale-105 opacity-0 blur-sm',
          )}
          {...rest}
        />
      )}
    </div>
  );
}
