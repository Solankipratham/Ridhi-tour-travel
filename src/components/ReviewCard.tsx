import { motion } from 'framer-motion';
import { MapPin, MessageSquareQuote, Route } from 'lucide-react';
import { RatingStars } from '@/components/RatingStars';
import { REVIEW_SERVICE_LABELS, type ReviewDisplay } from '@/data/demoReviews';
import { cn, formatDate } from '@/lib/utils';

interface ReviewCardProps {
  review: ReviewDisplay;
  index?: number;
  reduceMotion?: boolean | null;
  className?: string;
}

/** Shared premium review card used on the homepage and the full reviews page. */
export function ReviewCard({ review, index, reduceMotion = true, className }: ReviewCardProps) {
  const motionProps = index !== undefined && !reduceMotion ? {
    initial: { opacity: 0, y: 16 },
    whileInView: { opacity: 1, y: 0 },
    viewport: { once: true },
    transition: { duration: 0.4, delay: Math.min(index * 0.06, 0.24) },
  } : {};

  const category = review.journeyType || (review.service ? REVIEW_SERVICE_LABELS[review.service] : null);

  return (
    <motion.article
      {...motionProps}
      className={cn(
        'group relative flex h-full flex-col overflow-hidden rounded-[24px] border border-line bg-white p-6',
        'shadow-[0_12px_36px_-26px_rgba(15,23,42,0.45)] transition-all duration-300',
        'hover:-translate-y-1 hover:border-gold-300 hover:shadow-[0_22px_50px_-26px_rgba(15,23,42,0.5)]',
        className,
      )}
    >
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -right-12 -top-14 h-32 w-32 rounded-full bg-gold-50/70 blur-2xl transition-opacity duration-300 group-hover:opacity-70"
      />

      <div className="relative flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="relative flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-full bg-gradient-to-br from-navy-800 to-navy-950 text-sm font-bold text-gold-300">
            <span aria-hidden="true">{review.initials}</span>
            {review.avatarUrl && (
              <img
                src={review.avatarUrl}
                alt=""
                loading="lazy"
                className="absolute inset-0 h-full w-full rounded-full object-cover"
                onError={(e) => { e.currentTarget.style.display = 'none'; }}
              />
            )}
          </span>
          <div>
            <p className="text-[15px] font-semibold leading-snug text-navy-950">{review.name}</p>
            <p className="mt-0.5 text-[11px] text-navy-500">Traveller</p>
          </div>
        </div>
        <RatingStars rating={review.rating} size={15} className="mt-0.5 shrink-0" />
      </div>

      <div className="relative mt-5 flex-1">
        <MessageSquareQuote size={18} className="mb-1 text-gold-300" aria-hidden />
        <p className="text-sm leading-7 text-navy-700">“{review.text}”</p>
      </div>

      <div className="relative mt-5 border-t border-line/80 pt-4">
        <div className="flex flex-wrap gap-1.5">
          {category && (
            <span className="inline-flex items-center gap-1 rounded-full bg-navy-50 px-2.5 py-1 text-[11px] font-medium text-navy-700">
              <Route size={12} className="text-gold-700" aria-hidden /> {category}
            </span>
          )}
          {review.vehicleCategory && (
            <span className="rounded-full bg-gold-50 px-2.5 py-1 text-[11px] font-semibold text-gold-800">
              {review.vehicleCategory}
            </span>
          )}
          {review.location && (
            <span className="inline-flex items-center gap-1 rounded-full bg-navy-50 px-2.5 py-1 text-[11px] font-medium text-navy-700">
              <MapPin size={12} className="text-gold-700" aria-hidden /> {review.location}
            </span>
          )}
        </div>
        {review.date && <p className="mt-3 text-[11px] text-navy-500">{formatDate(review.date)}</p>}
      </div>
    </motion.article>
  );
}
