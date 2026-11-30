import { Link } from 'react-router-dom';
import { ArrowRight, CalendarDays, CarFront, Luggage, MapPin } from 'lucide-react';
import type { AccountBooking } from '@/lib/account';
import { StatusBadge } from '@/components/ui';
import { formatDate, formatINR } from '@/lib/utils';

/**
 * Shared customer booking card. Every field comes from the user's own Supabase
 * booking rows; no placeholder trips or prices are generated here.
 */
export function BookingCard({ booking }: { booking: AccountBooking }) {
  const needsPayment = booking.status === 'awaiting_payment' || booking.status === 'payment_failed';
  const tripUnpaid = booking.source === 'trip'
    && booking.raw
    && 'payment_status' in booking.raw
    && booking.raw.payment_status === 'unpaid';

  const details = [
    { icon: CalendarDays, label: 'Travel', value: `${formatDate(booking.travelDate)}${booking.returnDate ? ` → ${formatDate(booking.returnDate)}` : ''}` },
    { icon: MapPin, label: 'Pickup', value: booking.pickup || '—' },
    { icon: MapPin, label: 'Destination', value: booking.destination || '—' },
    { icon: CarFront, label: 'Vehicle', value: booking.vehicle || '—' },
  ];

  return (
    <article className="portal-card-hover overflow-hidden">
      <div className="flex flex-col gap-4 p-4 sm:flex-row sm:items-start sm:p-5">
        <div className="grid h-14 w-14 shrink-0 place-items-center rounded-xl bg-portal-accent-soft text-portal-accent sm:h-16 sm:w-16">
          <Luggage size={22} aria-hidden />
        </div>

        <div className="min-w-0 flex-1">
          <div className="mb-1.5 flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-portal-gold">{booking.ref}</span>
            <span className="rounded-full bg-portal-bg px-2 py-0.5 text-[11px] font-medium text-portal-muted">
              {booking.source === 'trip' ? 'Trip' : 'Package'}
            </span>
            <StatusBadge status={booking.status} />
          </div>
          <h3 className="break-words font-sans text-base font-semibold leading-snug text-portal-ink">{booking.title}</h3>
          <p className="mt-0.5 text-xs text-portal-muted">
            {booking.tripType} · {booking.passengers} traveller{booking.passengers === 1 ? '' : 's'} · Booked {formatDate(booking.createdAt)}
          </p>

          <dl className="mt-3 grid gap-x-5 gap-y-2 text-xs sm:grid-cols-2">
            {details.map(({ icon: Icon, label, value }) => (
              <div key={label} className="flex min-w-0 items-start gap-2">
                <Icon size={13} className="mt-0.5 shrink-0 text-portal-accent" aria-hidden />
                <div className="min-w-0">
                  <dt className="text-[11px] font-medium text-portal-muted">{label}</dt>
                  <dd className="break-words text-portal-ink" title={value}>{value}</dd>
                </div>
              </div>
            ))}
          </dl>
        </div>

        <div className="flex items-center justify-between gap-4 border-t border-portal-line pt-3 sm:min-w-[9rem] sm:flex-col sm:items-end sm:border-0 sm:pt-0">
          {booking.price !== null ? (
            <span className="font-sans text-lg font-semibold text-portal-ink">{formatINR(booking.price)}</span>
          ) : (
            <span className="text-sm font-medium text-portal-muted">Quote pending</span>
          )}
          <Link
            to={`/account/bookings/${booking.id}`}
            className="inline-flex items-center gap-1 text-sm font-semibold text-portal-accent transition-colors hover:underline"
          >
            View details <ArrowRight size={14} aria-hidden />
          </Link>
        </div>
      </div>

      {needsPayment && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-amber-100 bg-amber-50 px-5 py-3">
          <p className="text-xs font-medium text-amber-800">
            {booking.status === 'payment_failed'
              ? 'Last payment attempt failed. You can retry safely — no double charges.'
              : 'Your booking is reserved but not yet paid.'}
          </p>
          <Link to={`/account/bookings/${booking.id}`} className="portal-btn-primary !min-h-8 !bg-amber-700 !px-3 !py-1.5 !text-xs hover:!bg-amber-800">
            Complete payment
          </Link>
        </div>
      )}
      {tripUnpaid && !needsPayment && (
        <div className="border-t border-portal-line bg-portal-bg px-5 py-3 text-xs text-portal-muted">
          Quotation and payment details will be updated here by our team.
        </div>
      )}
    </article>
  );
}

export default BookingCard;
