import { useEffect, useMemo, useState } from 'react';
import { useReducedMotion } from 'framer-motion';
import { supabase } from '@/lib/supabase';
import { SectionHeader } from '@/components/home/SectionHeader';
import { ReviewCard } from '@/components/ReviewCard';
import { useSiteContent } from '@/hooks/useSiteContent';
import {
  DEMO_REVIEWS,
  REVIEW_SERVICE_LABELS,
  REVIEW_SERVICE_OPTIONS,
  initialsFor,
  normalizeReviewService,
  type ReviewDisplay,
  type ReviewService,
} from '@/data/demoReviews';
import { parseRating } from '@/lib/rating';

interface ReviewRow {
  id: string;
  customer_name: string;
  rating: number;
  title: string | null;
  text: string;
  trip_type: string | null;
  service_category: string | null;
  customer_location: string | null;
  vehicle_category: string | null;
  destination: string | null;
  review_date: string | null;
  avatar_url: string | null;
  source: string | null;
  verified: boolean | null;
  featured: boolean | null;
  display_order: number | null;
  created_at: string | null;
}

function databaseReviewsToDisplay(rows: ReviewRow[]): ReviewDisplay[] {
  return rows.map((row) => {
    const service = normalizeReviewService(row.service_category ?? row.trip_type ?? row.title);
    return {
      id: row.id,
      name: row.customer_name || 'Traveller',
      initials: initialsFor(row.customer_name || 'Traveller'),
      location: row.customer_location || null,
      rating: parseRating(row.rating) ?? 5,
      text: row.text,
      avatarUrl: row.avatar_url || null,
      service,
      journeyType: service ? REVIEW_SERVICE_LABELS[service] : (row.trip_type || row.title || null),
      vehicleCategory: row.vehicle_category || null,
      destination: row.destination || null,
      date: row.review_date || row.created_at || null,
      source: row.source === 'demo' ? 'demo' : 'real',
      verified: Boolean(row.verified),
      featured: Boolean(row.featured),
      displayOrder: Number(row.display_order ?? 0),
    };
  });
}

const DEFAULT_REVIEWS_COPY = {
  eyebrow: 'REVIEWS',
  title: 'What our travellers say',
  description: 'Hear from travellers who have experienced comfortable journeys, reliable drivers and convenient travel services with Riddhi Tour & Travels.',
  action: 'Read all reviews',
};

export function ReviewsSection() {
  const reduceMotion = useReducedMotion();
  const { data: copy } = useSiteContent('reviews-section', DEFAULT_REVIEWS_COPY);
  const [reviews, setReviews] = useState<ReviewDisplay[]>(DEMO_REVIEWS);
  const [service, setService] = useState<ReviewService | 'all'>('all');

  useEffect(() => {
    let cancelled = false;
    supabase
      .from('reviews')
      .select('id, customer_name, rating, title, text, trip_type, service_category, customer_location, vehicle_category, destination, review_date, avatar_url, source, verified, featured, display_order, created_at')
      .eq('status', 'approved')
      .order('featured', { ascending: false })
      .order('display_order', { ascending: true })
      .order('created_at', { ascending: false })
      .then(({ data, error }) => {
        if (cancelled) return;
        if (error) {
          console.warn('[reviews] using local review fallback', error.code);
          return;
        }
        if (!data?.length) return;
        const mapped = databaseReviewsToDisplay(data as ReviewRow[]);
        if (mapped.some((r) => r.source === 'real')) setReviews(mapped);
      });
    return () => { cancelled = true; };
  }, []);

  const visibleReviews = useMemo(() => {
    const filtered = service === 'all' ? reviews : reviews.filter((review) => review.service === service);
    return filtered.slice(0, 6);
  }, [reviews, service]);

  return (
    <section className="py-16 lg:py-24" aria-labelledby="reviews-heading">
      <div className="container-site">
        <SectionHeader
          id="reviews-heading"
          eyebrow={copy.eyebrow}
          title={copy.title}
          description={copy.description}
          action={{ label: copy.action, to: '/reviews' }}
        />

        <div className="no-scrollbar -mx-4 mt-8 flex gap-2 overflow-x-auto px-4 pb-2 sm:mx-0 sm:flex-wrap sm:px-0" role="tablist" aria-label="Filter reviews by service">
          {REVIEW_SERVICE_OPTIONS.map((option) => (
            <button
              key={option.value}
              type="button"
              role="tab"
              aria-selected={service === option.value}
              onClick={() => setService(option.value)}
              className={`shrink-0 rounded-full border px-4 py-2 text-xs font-semibold transition-colors ${
                service === option.value
                  ? 'border-navy-950 bg-navy-950 text-white'
                  : 'border-line bg-white text-navy-600 hover:border-gold-400 hover:text-navy-950'
              }`}
            >
              {option.label}
            </button>
          ))}
        </div>

        <div className="mt-6 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {visibleReviews.length ? visibleReviews.map((review, index) => (
            <ReviewCard
              key={review.id}
              review={review}
              index={index}
              reduceMotion={reduceMotion ?? true}
            />
          )) : (
            <p className="col-span-full rounded-2xl border border-line bg-white p-8 text-center text-sm text-navy-500">
              No reviews are available for this service yet.
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
