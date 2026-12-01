import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { CheckCircle2, Loader2, MessageSquareQuote } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { Seo } from '@/components/Seo';
import { SectionHeader } from '@/components/home/SectionHeader';
import { Alert, EmptyState, PageLoader } from '@/components/ui';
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
import { requestEmail } from '@/lib/email';

/** Client-generated UUID so the insert can return the id without a select policy. */
function newUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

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
  created_at: string;
}

const DEFAULT_REVIEWS_COPY = {
  eyebrow: 'REVIEWS',
  title: 'What our travellers say',
  description: 'Hear from travellers who have experienced comfortable journeys, reliable drivers and convenient travel services with Riddhi Tour & Travels.',
};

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

export default function Reviews() {
  const { data: copy } = useSiteContent('reviews-section', DEFAULT_REVIEWS_COPY);
  const [items, setItems] = useState<ReviewDisplay[] | null>(null);
  const [service, setService] = useState<ReviewService | 'all'>('all');
  const [form, setForm] = useState({ customer_name: '', customer_location: '', rating: '4.5', title: '', text: '', service_category: 'round_trip' });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);

  useEffect(() => {
    let cancelled = false;
    supabase.from('reviews')
      .select('id, customer_name, rating, title, text, trip_type, service_category, customer_location, vehicle_category, destination, review_date, avatar_url, source, verified, featured, display_order, created_at')
      .eq('status', 'approved')
      .order('featured', { ascending: false })
      .order('display_order', { ascending: true })
      .order('created_at', { ascending: false })
      .then(({ data, error: fetchError }) => {
        if (cancelled) return;
        if (fetchError) console.warn('[reviews] using local review fallback', fetchError.code);
        const rows = (data as ReviewRow[] | null) ?? [];
        setItems(rows.length ? databaseReviewsToDisplay(rows) : DEMO_REVIEWS);
      });
    return () => { cancelled = true; };
  }, []);

  const visible = useMemo(() => {
    if (!items) return null;
    const filtered = service === 'all' ? items : items.filter((r) => r.service === service);
    return filtered.sort((a, b) => Number(Boolean(b.featured)) - Number(Boolean(a.featured)) || (a.displayOrder ?? 0) - (b.displayOrder ?? 0));
  }, [items, service]);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess(false);
    const rating = parseRating(form.rating);
    if (form.customer_name.trim().length < 2 || form.text.trim().length < 10 || rating === null) {
      setError('Please add your name, a rating from 1.0 to 5.0 and a review of at least 10 characters.');
      return;
    }
    setSubmitting(true);
    const reviewId = newUuid();
    const { error: err } = await supabase.from('reviews').insert({
      id: reviewId,
      customer_name: form.customer_name.trim(),
      customer_location: form.customer_location.trim(),
      rating,
      title: form.title.trim(),
      text: form.text.trim(),
      trip_type: REVIEW_SERVICE_LABELS[form.service_category as ReviewService] ?? '',
      service_category: form.service_category,
      status: 'pending',
      source: 'real',
      verified: false,
    });
    setSubmitting(false);
    if (err) {
      console.error('[review]', err.message);
      setError('We could not save your review. Please try again.');
      return;
    }
    // Best-effort admin alert — the review itself already succeeded.
    void requestEmail('send-review-notification', { reviewId });
    setSuccess(true);
    setForm({ customer_name: '', customer_location: '', rating: '4.5', title: '', text: '', service_category: 'round_trip' });
  };

  return (
    <>
      <Seo title="Customer Reviews" description="Read traveller feedback about Riddhi Tour & Travels and share your own experience." path="/reviews" />
      <section className="surface-dark">
        <div className="container-site py-14 lg:py-20">
          <p className="section-eyebrow-inverse">{copy.eyebrow}</p>
          <h1 className="mt-3 font-display text-4xl font-semibold text-white sm:text-5xl">{copy.title}</h1>
          <p className="mt-4 max-w-2xl text-sm leading-relaxed text-navy-300">{copy.description}</p>
        </div>
      </section>

      <section className="container-site py-14 lg:py-20">
        <div className="no-scrollbar -mx-4 mb-8 flex gap-2 overflow-x-auto px-4 pb-2 sm:mx-0 sm:flex-wrap sm:px-0" role="tablist" aria-label="Filter reviews by service">
          {REVIEW_SERVICE_OPTIONS.map((option) => (
            <button
              key={option.value}
              type="button"
              role="tab"
              aria-selected={service === option.value}
              onClick={() => setService(option.value)}
              className={`shrink-0 rounded-full border px-4 py-2 text-xs font-semibold transition-colors ${
                service === option.value ? 'border-navy-950 bg-navy-950 text-white' : 'border-line bg-white text-navy-600 hover:border-gold-400 hover:text-navy-950'
              }`}
            >
              {option.label}
            </button>
          ))}
        </div>

        {visible === null ? (
          <PageLoader label="Loading reviews" />
        ) : visible.length === 0 ? (
          <EmptyState icon={<MessageSquareQuote size={34} aria-hidden />} title="No reviews published yet" description="No approved reviews are available for this service yet." />
        ) : (
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {visible.map((r) => <ReviewCard key={r.id} review={r} />)}
          </div>
        )}

        <div className="mt-16 grid gap-10 rounded-3xl border border-line bg-white p-8 shadow-card lg:grid-cols-[1fr_1.1fr] lg:p-12">
          <div>
            <SectionHeader eyebrow="Share your experience" title="Travelled with us?" description="Your feedback helps other travellers plan with confidence. Reviews are published after a quick review." align="left" />
          </div>
          <form onSubmit={onSubmit} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block">
                <span className="label">Your name</span>
                <input className="input" value={form.customer_name} onChange={(e) => setForm({ ...form, customer_name: e.target.value })} required />
              </label>
              <label className="block">
                <span className="label">Your location</span>
                <input className="input" value={form.customer_location} onChange={(e) => setForm({ ...form, customer_location: e.target.value })} placeholder="e.g. New Ranip, Ahmedabad" maxLength={120} />
              </label>
              <label className="block">
                <span className="label">Rating (1.0–5.0)</span>
                <input
                  className="input"
                  type="number"
                  min={1}
                  max={5}
                  step={0.1}
                  value={form.rating}
                  onChange={(e) => setForm({ ...form, rating: e.target.value })}
                  required
                />
              </label>
              <label className="block">
                <span className="label">Service</span>
                <select className="input" value={form.service_category} onChange={(e) => setForm({ ...form, service_category: e.target.value })}>
                  {REVIEW_SERVICE_OPTIONS.filter((o) => o.value !== 'all').map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                </select>
              </label>
            </div>
            <label className="block">
              <span className="label">Title (optional)</span>
              <input className="input" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} maxLength={120} />
            </label>
            <label className="block">
              <span className="label">Your review</span>
              <textarea className="input min-h-[110px] resize-y" value={form.text} onChange={(e) => setForm({ ...form, text: e.target.value })} minLength={10} maxLength={2000} required />
            </label>
            {error && <Alert type="error">{error}</Alert>}
            {success && (
              <Alert type="success">
                <span className="inline-flex items-center gap-2"><CheckCircle2 size={15} aria-hidden /> Thank you — your review was saved and is awaiting approval.</span>
              </Alert>
            )}
            <button type="submit" disabled={submitting} className="btn-gold w-full sm:w-auto">
              {submitting ? <><Loader2 size={16} className="animate-spin" aria-hidden /> Submitting…</> : 'Submit review'}
            </button>
          </form>
        </div>
      </section>
    </>
  );
}
