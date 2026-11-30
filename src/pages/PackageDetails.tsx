import { useCallback, useEffect, useState } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  CalendarDays, MapPin, Users, Clock, ShieldCheck, Check, X,
  Star, ArrowLeft, CreditCard, Phone,
} from 'lucide-react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { supabase } from '@/lib/supabase';
import type { Package } from '@/types';
import { Seo } from '@/components/Seo';
import { LazyImage } from '@/components/LazyImage';
import { PageLoader, Alert, StatusBadge } from '@/components/ui';
import { PackageCard } from '@/components/packages/PackageCard';
import { bookingFormSchema, type BookingFormValues } from '@/lib/validation';
import { formatINR, cn, normaliseIndianMobile } from '@/lib/utils';
import { TRAVEL_IMAGE_FALLBACK } from '@/lib/imageFallbacks';
import { SITE } from '@/lib/constants';
import { useAuth } from '@/context/AuthContext';
import { WhatsAppContactLinks } from '@/components/whatsapp/WhatsAppContactLinks';
import { packageEnquiryMessage } from '@/lib/whatsapp';

/** Loads the Razorpay checkout script once, on demand. */
function loadRazorpayScript(): Promise<boolean> {
  return new Promise((resolve) => {
    if (typeof window === 'undefined') return resolve(false);
    if ((window as unknown as { Razorpay?: unknown }).Razorpay) return resolve(true);
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

export default function PackageDetails() {
  const { slug } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const { user, profile } = useAuth();

  const [pkg, setPkg] = useState<Package | null>(null);
  const [related, setRelated] = useState<Package[]>([]);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [tab, setTab] = useState<'overview' | 'itinerary' | 'inclusions'>('overview');
  const [submitting, setSubmitting] = useState(false);
  const [payError, setPayError] = useState('');
  const [bookingRef, setBookingRef] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    formState: { errors },
  } = useForm<BookingFormValues>({
    resolver: zodResolver(bookingFormSchema),
    defaultValues: {
      customerName: profile?.full_name ?? '',
      phone: profile?.phone ?? '',
      email: profile?.email ?? '',
      travellers: 2,
      specialRequirements: '',
      notes: '',
    },
  });

  // Keep form in sync once the profile loads.
  useEffect(() => {
    if (profile?.full_name && !watch('customerName')) setValue('customerName', profile.full_name);
    if (profile?.phone && !watch('phone')) setValue('phone', profile.phone);
    if (profile?.email && !watch('email')) setValue('email', profile.email);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile]);

  useEffect(() => {
    if (!slug) return;
    let cancelled = false;
    setLoading(true);
    setNotFound(false);

    (async () => {
      const { data, error } = await supabase
        .from('packages')
        .select('*, destinations(slug, name, region, country, image_url)')
        .eq('slug', slug)
        .eq('active', true)
        .maybeSingle();

      if (cancelled) return;
      if (error || !data) {
        setNotFound(true);
        setLoading(false);
        return;
      }
      setPkg(data as Package);
      // `bookingFormSchema` requires a UUID; the hidden field must be set from
      // the loaded package or the existing payment submit can never validate.
      setValue('packageId', data.id);

      const { data: rel } = await supabase
        .from('packages')
        .select('*, destinations(slug, name, region, country, image_url)')
        .eq('active', true)
        .neq('id', data.id)
        .eq('category', data.category)
        .limit(3);
      if (!cancelled) setRelated((rel as Package[]) ?? []);
      setLoading(false);
    })();

    return () => {
      cancelled = true;
    };
  }, [slug, setValue]);

  const today = new Date().toISOString().slice(0, 10);
  const travelDate = watch('travelDate');
  const minReturn = travelDate || today;

  const onSubmit = useCallback(
    async (values: BookingFormValues) => {
      setPayError('');
      setSubmitting(true);

      try {
        if (!user) {
          // Send the traveller to login, preserving intent.
          navigate('/login', { state: { from: `/packages/${slug}`, intent: 'booking' } });
          return;
        }

        const phone = normaliseIndianMobile(values.phone);
        if (!phone) {
          setPayError('Please enter a valid Indian mobile number.');
          return;
        }

        // 1. Create the booking + Razorpay order SERVER-SIDE.
        //    The price is never sent — the server reads it from the DB.
        const { data: session } = await supabase.auth.getSession();
        const token = session?.session?.access_token;
        if (!token) {
          navigate('/login', { state: { from: `/packages/${slug}` } });
          return;
        }

        const res = await fetch(
          `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/create-booking-order`,
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
              apikey: import.meta.env.VITE_SUPABASE_ANON_KEY,
            },
            body: JSON.stringify({
              packageId: pkg!.id,
              travelDate: values.travelDate,
              returnDate: values.returnDate,
              travellers: values.travellers,
              customerName: values.customerName,
              phone,
              email: values.email,
              pickupLocation: values.pickupLocation,
              specialRequirements: values.specialRequirements ?? '',
              notes: values.notes ?? '',
            }),
          },
        );

        const payload = (await res.json().catch(() => ({}))) as Record<string, unknown>;
        if (!res.ok) {
          setPayError(String(payload.error ?? 'Unable to create your booking. Please try again.'));
          return;
        }

        setBookingRef(String(payload.bookingRef ?? ''));

        // 2. Open Razorpay Checkout with the SERVER-provided order id + amount.
        const ready = await loadRazorpayScript();
        if (!ready) {
          setPayError('Payment window could not be loaded. Please check your connection and try again.');
          return;
        }

        const keyId = import.meta.env.VITE_RAZORPAY_KEY_ID as string | undefined;
        if (!keyId) {
          setPayError('Online payments are being configured. Please call us to complete this booking.');
          return;
        }

        const orderId = String(payload.razorpayOrderId);
        const amount = Number(payload.amount);
        const id = String(payload.bookingId);

        const rzp = new (window as unknown as {
          Razorpay: new (options: Record<string, unknown>) => { open: () => void; on: (e: string, cb: (d: unknown) => void) => void };
        }).Razorpay({
          key: keyId,
          amount: Math.round(amount * 100),
          currency: 'INR',
          name: SITE.name,
          description: pkg!.title,
          order_id: orderId,
          // PII sent to Razorpay for the receipt only.
          prefill: {
            name: values.customerName,
            email: values.email,
            contact: phone,
          },
          notes: { booking_ref: String(payload.bookingRef) },
          theme: { color: '#0a1729' },
          modal: {
            dismiss: false,
            ondismiss: () => {
              setSubmitting(false);
              setPayError('');
            },
          },
        });

        rzp.on('payment.failed', (resp: unknown) => {
          const r = resp as { error?: { description?: string } };
          setSubmitting(false);
          setPayError(
            `Payment failed${r?.error?.description ? `: ${r.error.description}` : ''}. You can retry from My Bookings.`,
          );
        });

        rzp.on('payment.success', async (resp: unknown) => {
          const r = resp as { razorpay_payment_id: string; razorpay_order_id: string; razorpay_signature: string };

          // 3. Verify on the SERVER — the browser callback is not trusted.
          try {
            const verifyRes = await fetch(
              `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/verify-payment`,
              {
                method: 'POST',
                headers: {
                  'Content-Type': 'application/json',
                  Authorization: `Bearer ${token}`,
                  apikey: import.meta.env.VITE_SUPABASE_ANON_KEY,
                },
                body: JSON.stringify({
                  bookingId: id,
                  razorpay_order_id: r.razorpay_order_id,
                  razorpay_payment_id: r.razorpay_payment_id,
                  razorpay_signature: r.razorpay_signature,
                }),
              },
            );

            const verifyPayload = (await verifyRes.json().catch(() => ({}))) as Record<string, unknown>;
            if (!verifyRes.ok) {
              setSubmitting(false);
              setPayError(
                String(
                  verifyPayload.error ??
                    'Payment could not be verified. Do not pay again — our team will reconcile it within 24 hours.',
                ),
              );
              return;
            }

            navigate('/account/bookings', { state: { justPaid: true, ref: payload.bookingRef } });
          } catch {
            setSubmitting(false);
            setPayError(
              'Payment received but confirmation is pending. Your booking will update automatically — check My Bookings.',
            );
          }
        });

        rzp.open();
      } catch {
        setPayError('Something went wrong while starting your booking. Please try again.');
      } finally {
        setSubmitting(false);
      }
    },
    [user, navigate, slug, pkg],
  );

  if (loading) return <PageLoader label="Loading package" />;

  if (notFound || !pkg) {
    return (
      <div className="container-site flex min-h-[60vh] flex-col items-center justify-center text-center">
        <h1 className="mb-3 font-display text-3xl font-semibold text-navy-950">Package not found</h1>
        <p className="mb-6 max-w-md text-sm text-navy-600">
          This package may have been deactivated or the link is incorrect.
        </p>
        <Link to="/packages" className="btn-primary">
          <ArrowLeft size={16} aria-hidden /> Browse all packages
        </Link>
      </div>
    );
  }

  const effective = pkg.discounted_price ?? pkg.price_inr;
  const hasDiscount = pkg.discounted_price !== null && pkg.discounted_price < pkg.price_inr;

  return (
    <>
      <Seo
        title={pkg.meta_title ?? pkg.title}
        description={pkg.meta_description ?? pkg.subtitle}
        path={`/packages/${pkg.slug}`}
        image={pkg.image_url ?? undefined}
      />

      {/* Gallery hero */}
      <section className="relative bg-navy-950">
        <div className="container-site py-6">
          <Link to="/packages" className="inline-flex items-center gap-1.5 text-sm text-navy-300 hover:text-gold-400">
            <ArrowLeft size={15} aria-hidden /> All packages
          </Link>
        </div>
        <div className="mx-auto max-w-7xl px-4 pb-10 sm:px-6 lg:px-8">
          <LazyImage
            src={pkg.image_url ?? TRAVEL_IMAGE_FALLBACK}
            alt={pkg.title}
            aspect="aspect-[21/9]"
            priority
            className="rounded-3xl"
          />
        </div>
      </section>

      {/* Content + sticky booking */}
      <section className="container-site grid gap-8 pb-16 lg:grid-cols-[1fr_400px] lg:gap-10">
        <div className="min-w-0 pt-8">
          <div className="mb-3 flex flex-wrap items-center gap-3">
            <span className="badge bg-navy-950 text-white">
              {pkg.category === 'domestic' ? 'Domestic' : 'International'}
            </span>
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-navy-700">
              <Star size={13} className="fill-gold-400 text-gold-400" aria-hidden />
              {pkg.rating.toFixed(1)} ({pkg.review_count} reviews)
            </span>
          </div>

          <h1 className="font-display text-3xl font-semibold tracking-tight text-navy-950 sm:text-4xl">
            {pkg.title}
          </h1>
          <p className="mt-2 text-base text-navy-600">{pkg.subtitle}</p>

          <div className="mt-5 flex flex-wrap gap-x-6 gap-y-2 border-y border-navy-100 py-4 text-sm text-navy-600">
            <span className="inline-flex items-center gap-2">
              <Clock size={15} className="text-gold-500" aria-hidden />
              {pkg.duration_days} Days / {pkg.duration_nights} Nights
            </span>
            <span className="inline-flex items-center gap-2">
              <MapPin size={15} className="text-gold-500" aria-hidden />
              {pkg.destinations?.name ?? 'Multiple destinations'}
            </span>
            <span className="inline-flex items-center gap-2">
              <Users size={15} className="text-gold-500" aria-hidden />
              {pkg.min_travellers}–{pkg.max_travellers} travellers
            </span>
            <span className="inline-flex items-center gap-2">
              <CalendarDays size={15} className="text-gold-500" aria-hidden />
              {pkg.departure_cities.length > 0 ? `Departures from ${pkg.departure_cities.join(', ')}` : 'Flexible departures'}
            </span>
          </div>

          {/* Tabs */}
          <div className="no-scrollbar mt-8 flex gap-1 overflow-x-auto border-b border-navy-100" role="tablist" aria-label="Package information">
            {([
              ['overview', 'Overview'],
              ['itinerary', 'Day-by-day itinerary'],
              ['inclusions', 'Inclusions & exclusions'],
            ] as const).map(([key, label]) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={tab === key}
                onClick={() => setTab(key)}
                className={cn(
                  'shrink-0 whitespace-nowrap border-b-2 px-4 py-3 text-sm font-semibold transition-colors',
                  tab === key
                    ? 'border-gold-500 text-navy-950'
                    : 'border-transparent text-navy-500 hover:text-navy-800',
                )}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="mt-6">
            {tab === 'overview' && (
              <div className="prose-sm space-y-4 text-sm leading-relaxed text-navy-700">
                <p>{pkg.description}</p>
                {pkg.departure_cities.length > 0 && (
                  <p>
                    <strong className="text-navy-900">Departure cities:</strong> {pkg.departure_cities.join(', ')}.
                  </p>
                )}
              </div>
            )}

            {tab === 'itinerary' && (
              <ol className="space-y-4">
                {pkg.itinerary.map((day) => (
                  <li key={day.day} className="relative rounded-xl border border-navy-100 bg-white p-5">
                    <span className="mb-2 inline-flex h-7 items-center rounded-full bg-navy-950 px-3 text-xs font-bold text-gold-400">
                      Day {day.day}
                    </span>
                    <h3 className="mb-1 font-display text-base font-semibold text-navy-950">{day.title}</h3>
                    <p className="text-sm leading-relaxed text-navy-600">{day.details}</p>
                  </li>
                ))}
              </ol>
            )}

            {tab === 'inclusions' && (
              <div className="grid gap-6 sm:grid-cols-2">
                <div className="rounded-xl border border-emerald-100 bg-emerald-50/50 p-5">
                  <h3 className="mb-3 flex items-center gap-2 font-display text-base font-semibold text-emerald-800">
                    <Check size={17} aria-hidden /> What's included
                  </h3>
                  <ul className="space-y-2">
                    {pkg.inclusions.map((inc) => (
                      <li key={inc} className="flex items-start gap-2 text-sm text-navy-700">
                        <Check size={15} className="mt-0.5 shrink-0 text-emerald-600" aria-hidden /> {inc}
                      </li>
                    ))}
                  </ul>
                </div>
                <div className="rounded-xl border border-red-100 bg-red-50/50 p-5">
                  <h3 className="mb-3 flex items-center gap-2 font-display text-base font-semibold text-red-800">
                    <X size={17} aria-hidden /> What's not included
                  </h3>
                  <ul className="space-y-2">
                    {pkg.exclusions.map((exc) => (
                      <li key={exc} className="flex items-start gap-2 text-sm text-navy-700">
                        <X size={15} className="mt-0.5 shrink-0 text-red-500" aria-hidden /> {exc}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Sticky booking panel */}
        <motion.aside
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4 }}
          className="lg:sticky lg:top-24 lg:self-start"
          aria-label="Book this package"
        >
          <div className="rounded-3xl border border-navy-100 bg-white p-6 shadow-card">
            <div className="mb-4 flex items-baseline justify-between">
              <div>
                <span className="font-display text-3xl font-bold text-navy-950">{formatINR(effective)}</span>
                <span className="ml-1 text-xs text-navy-500">/ person</span>
              </div>
              {hasDiscount && (
                <span className="text-right">
                  <span className="block text-sm font-medium text-navy-500 line-through">{formatINR(pkg.price_inr)}</span>
                  <span className="badge bg-gold-100 text-gold-700">
                    Save {formatINR(pkg.price_inr - pkg.discounted_price!)}
                  </span>
                </span>
              )}
            </div>

            <div className="mb-4 flex items-center gap-2 rounded-lg bg-navy-50 px-3 py-2 text-xs text-navy-600">
              <ShieldCheck size={15} className="shrink-0 text-emerald-600" aria-hidden />
              Server-verified pricing · Secure Razorpay checkout
            </div>

            {bookingRef && !payError && (
              <div className="mb-4">
                <Alert type="info">
                  Booking <strong>{bookingRef}</strong> created. Complete the payment to confirm.
                </Alert>
              </div>
            )}
            {payError && (
              <div className="mb-4">
                <Alert type="error">{payError}</Alert>
              </div>
            )}

            <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-3.5">
              <div>
                <label htmlFor="bk-name" className="label">Full name *</label>
                <input id="bk-name" className={cn('input', errors.customerName && 'input-error')} autoComplete="name" {...register('customerName')} />
                {errors.customerName && <p className="mt-1 text-xs text-red-600">{errors.customerName.message}</p>}
              </div>

              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <div>
                  <label htmlFor="bk-phone" className="label">Mobile *</label>
                  <input id="bk-phone" className={cn('input', errors.phone && 'input-error')} inputMode="tel" placeholder="98765 43210" autoComplete="tel" {...register('phone')} />
                  {errors.phone && <p className="mt-1 text-xs text-red-600">{errors.phone.message}</p>}
                </div>
                <div>
                  <label htmlFor="bk-email" className="label">Email *</label>
                  <input id="bk-email" type="email" className={cn('input', errors.email && 'input-error')} autoComplete="email" {...register('email')} />
                  {errors.email && <p className="mt-1 text-xs text-red-600">{errors.email.message}</p>}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <div>
                  <label htmlFor="bk-travel" className="label">Travel date *</label>
                  <input id="bk-travel" type="date" min={today} className={cn('input', errors.travelDate && 'input-error')} {...register('travelDate')} />
                  {errors.travelDate && <p className="mt-1 text-xs text-red-600">{errors.travelDate.message}</p>}
                </div>
                <div>
                  <label htmlFor="bk-return" className="label">Return date *</label>
                  <input id="bk-return" type="date" min={minReturn} className={cn('input', errors.returnDate && 'input-error')} {...register('returnDate')} />
                  {errors.returnDate && <p className="mt-1 text-xs text-red-600">{errors.returnDate.message}</p>}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <div>
                  <label htmlFor="bk-travellers" className="label">Travellers *</label>
                  <input
                    id="bk-travellers"
                    type="number"
                    min={pkg.min_travellers}
                    max={pkg.max_travellers}
                    className={cn('input', errors.travellers && 'input-error')}
                    {...register('travellers', { valueAsNumber: true })}
                  />
                  {errors.travellers && <p className="mt-1 text-xs text-red-600">{errors.travellers.message}</p>}
                </div>
                <div>
                  <label htmlFor="bk-pickup" className="label">Pickup location *</label>
                  <input id="bk-pickup" className={cn('input', errors.pickupLocation && 'input-error')} placeholder="City / airport" {...register('pickupLocation')} />
                  {errors.pickupLocation && <p className="mt-1 text-xs text-red-600">{errors.pickupLocation.message}</p>}
                </div>
              </div>

              <div>
                <label htmlFor="bk-special" className="label">Special requirements</label>
                <textarea id="bk-special" rows={2} className="input resize-y" placeholder="Vegetarian meals, wheelchair access, infant seat…" maxLength={1000} {...register('specialRequirements')} />
              </div>

              <div>
                <label htmlFor="bk-notes" className="label">Additional notes</label>
                <textarea id="bk-notes" rows={2} className="input resize-y" placeholder="Anything else we should know?" maxLength={2000} {...register('notes')} />
              </div>

              <div className="rounded-lg bg-navy-50 p-3 text-xs text-navy-600">
                <div className="flex justify-between py-0.5">
                  <span>{formatINR(effective)} × <span id="qty-display">{Number.isFinite(watch('travellers')) ? watch('travellers') : 1}</span> travellers</span>
                  <strong className="text-navy-950">
                    {formatINR(effective * (Number.isFinite(watch('travellers')) ? watch('travellers') : 1))}
                  </strong>
                </div>
                <div className="flex justify-between border-t border-navy-100 pt-1.5 text-navy-500">
                  <span>Taxes &amp; fees</span>
                  <span>Included</span>
                </div>
              </div>

              <button type="submit" disabled={submitting} className="btn-gold w-full !py-3">
                <CreditCard size={17} aria-hidden />
                {submitting ? 'Processing…' : 'Book now — pay securely'}
              </button>

              {!user && (
                <p className="text-center text-xs text-navy-500">
                  You'll sign in with an OTP before paying.
                </p>
              )}
            </form>

            <div className="mt-4 flex flex-wrap items-start gap-2">
              <WhatsAppContactLinks
                message={packageEnquiryMessage(pkg.title)}
                label="WhatsApp"
                ariaContext={pkg.title}
                compact
                className="min-w-0 flex-1"
                primaryClassName="btn-outline w-full justify-center !py-2 !text-xs"
              />
              <Link to="/contact" className="btn-outline flex-1 !py-2 text-xs">
                <Phone size={14} aria-hidden /> Call us
              </Link>
            </div>
          </div>

          <div className="mt-4 rounded-2xl border border-navy-100 bg-navy-50/60 p-4 text-xs text-navy-600">
            <p className="mb-1.5 font-semibold text-navy-900">Cancellation policy (summary)</p>
            <p>
              Full refund for cancellations 15+ days before travel · 50% between 7–14 days ·
              non-refundable inside 7 days. See the{' '}
              <Link to="/cancellation-refund-policy" className="font-semibold text-gold-700 underline">
                full policy
              </Link>.
            </p>
          </div>
        </motion.aside>
      </section>

      {/* Related */}
      {related.length > 0 && (
        <section className="bg-navy-50/60 py-14">
          <div className="container-site">
            <h2 className="mb-6 font-display text-2xl font-semibold text-navy-950">You may also like</h2>
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {related.map((r, i) => (
                <PackageCard key={r.id} pkg={r} index={i} />
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Status reference for returning visitors */}
      {bookingRef && (
        <div className="sr-only" aria-live="polite">
          Booking {bookingRef} created with status awaiting payment.
        </div>
      )}
      <StatusBadge status="awaiting_payment" className="hidden" />
    </>
  );
}
