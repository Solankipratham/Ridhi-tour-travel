import { Star } from 'lucide-react';
import { formatRating, normalizeRating, starFill } from '@/lib/rating';
import { cn } from '@/lib/utils';

interface RatingStarsProps {
  rating: number;
  size?: number;
  showValue?: boolean;
  className?: string;
}

/** Five stars with partial fills, plus the exact one-decimal rating. */
export function RatingStars({ rating, size = 16, showValue = true, className }: RatingStarsProps) {
  const normalized = normalizeRating(rating);
  const label = `${formatRating(normalized)} out of 5 stars`;

  return (
    <div role="img" aria-label={label} title={label} className={cn('inline-flex items-center gap-2', className)}>
      <span className="inline-flex shrink-0 items-center gap-0.5" aria-hidden="true">
        {Array.from({ length: 5 }, (_, index) => {
          const fill = starFill(normalized, index);
          return (
            <span key={index} className="relative inline-block shrink-0" style={{ width: size, height: size }}>
              <Star size={size} strokeWidth={1.6} className="absolute left-0 top-0 text-navy-200" aria-hidden />
              {fill > 0 && (
                <span className="absolute inset-0" style={{ clipPath: `inset(0 ${100 - fill * 100}% 0 0)` }}>
                  <Star
                    size={size}
                    strokeWidth={1.6}
                    className="block fill-gold-400 text-gold-400"
                    style={{ width: size, height: size }}
                    aria-hidden
                  />
                </span>
              )}
            </span>
          );
        })}
      </span>
      {showValue && (
        <span className="text-xs font-bold tabular-nums text-navy-800" aria-hidden="true">
          {formatRating(normalized)}
        </span>
      )}
    </div>
  );
}
