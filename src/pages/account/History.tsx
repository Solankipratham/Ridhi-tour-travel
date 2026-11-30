import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CalendarClock, CheckCircle2, CreditCard, FileClock,
  Luggage, RefreshCw, UserRound,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import {
  loadAccountData,
  type AccountActivity,
  type AccountBooking,
  type BookingGroup,
  bookingGroup,
} from '@/lib/account';
import { Alert, PageLoader, StatusBadge } from '@/components/ui';
import { cn, formatDate, formatINR, statusLabel } from '@/lib/utils';
import { NoBookings } from './AccountLayout';
import { AccountEmptyState } from './components/AccountEmptyState';

type ActivityFilter = 'all' | AccountActivity['kind'];

const FILTERS: Array<{ value: ActivityFilter; label: string }> = [
  { value: 'all', label: 'All activity' },
  { value: 'booking_created', label: 'Bookings' },
  { value: 'status_changed', label: 'Status changes' },
  { value: 'payment_received', label: 'Payments' },
  { value: 'profile_updated', label: 'Profile' },
];

const GROUP_FILTERS: Array<{ value: BookingGroup; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'upcoming', label: 'Upcoming' },
  { value: 'completed', label: 'Completed' },
  { value: 'cancelled', label: 'Cancelled' },
  { value: 'pending', label: 'Pending' },
];

function activityIcon(kind: AccountActivity['kind']) {
  if (kind === 'payment_received') return CreditCard;
  if (kind === 'status_changed') return RefreshCw;
  if (kind === 'profile_updated') return UserRound;
  return Luggage;
}

function ActivityRow({ item }: { item: AccountActivity }) {
  const Icon = activityIcon(item.kind);
  const inner = (
    <>
      <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-portal-accent-soft text-portal-accent">
        <Icon size={15} aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold text-portal-ink">{item.title}</span>
        <span className="block text-xs text-portal-muted">{item.detail}</span>
      </span>
      <span className="shrink-0 whitespace-nowrap text-xs text-portal-muted">{formatDate(item.at)}</span>
    </>
  );

  const className = 'flex w-full flex-wrap items-start gap-3 rounded-xl border border-portal-line bg-portal-surface px-4 py-3.5 text-left transition-colors hover:border-portal-accent/40';

  return item.href ? (
    <Link to={item.href} className={className}>
      {inner}
    </Link>
  ) : (
    <div className={className}>{inner}</div>
  );
}

function BookingRow({ booking }: { booking: AccountBooking }) {
  return (
    <Link
      to={`/account/bookings/${booking.id}`}
      className="portal-card-hover flex flex-wrap items-center justify-between gap-3 px-4 py-3.5"
    >
      <div className="min-w-0">
        <div className="mb-1 flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold text-portal-gold">{booking.ref}</span>
          <span className="rounded-full bg-portal-bg px-2 py-0.5 text-[11px] font-medium text-portal-muted">
            {booking.source === 'trip' ? 'Trip' : 'Package'}
          </span>
          <StatusBadge status={booking.status} />
        </div>
        <p className="truncate text-sm font-semibold text-portal-ink">{booking.title}</p>
        <p className="text-xs text-portal-muted">
          {formatDate(booking.travelDate)}
          {booking.returnDate ? ` → ${formatDate(booking.returnDate)}` : ''}
          {' · '}{booking.tripType}
        </p>
      </div>
      <div className="flex items-center gap-3">
        {booking.price !== null && (
          <span className="whitespace-nowrap text-sm font-semibold text-portal-ink">{formatINR(booking.price)}</span>
        )}
        <FileClock size={16} className="shrink-0 text-portal-accent" aria-hidden />
      </div>
    </Link>
  );
}

export default function History() {
  const { user } = useAuth();
  const [data, setData] = useState<Awaited<ReturnType<typeof loadAccountData>> | null>(null);
  const [error, setError] = useState('');
  const [activityFilter, setActivityFilter] = useState<ActivityFilter>('all');
  const [group, setGroup] = useState<BookingGroup>('all');

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    loadAccountData(user.id)
      .then((result) => {
        if (!cancelled) setData(result);
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Could not load your history.');
      });
    return () => {
      cancelled = true;
    };
  }, [user]);

  if (!data) return error ? <Alert type="error">{error}</Alert> : <PageLoader label="Loading your history" />;

  const activities = data.activities.filter(
    (a) => activityFilter === 'all' || a.kind === activityFilter,
  );
  const bookings = data.bookings.filter((b) => group === 'all' || bookingGroup(b) === group);
  const counts = {
    upcoming: data.bookings.filter((b) => bookingGroup(b) === 'upcoming').length,
    completed: data.bookings.filter((b) => bookingGroup(b) === 'completed').length,
    cancelled: data.bookings.filter((b) => bookingGroup(b) === 'cancelled').length,
    pending: data.bookings.filter((b) => bookingGroup(b) === 'pending').length,
  };

  return (
    <div className="space-y-6">
      {error && <Alert type="error">{error}</Alert>}

      {/* Summary from real records */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {([
          ['Upcoming', counts.upcoming, CalendarClock],
          ['Completed', counts.completed, CheckCircle2],
          ['Cancelled', counts.cancelled, Luggage],
          ['Pending', counts.pending, CreditCard],
        ] as const).map(([label, value, Icon]) => (
          <div key={label} className="portal-card p-4">
            <span className="portal-icon-tile !h-8 !w-8">
              <Icon size={15} aria-hidden />
            </span>
            <p className="mt-3 text-xl font-semibold text-portal-ink">{value}</p>
            <p className="mt-0.5 text-xs font-medium text-portal-muted">{label}</p>
          </div>
        ))}
      </div>

      {/* Timeline */}
      <section>
        <h2 className="portal-section-title mb-3">Activity timeline</h2>
        <div className="-mx-1 mb-4 flex gap-2 overflow-x-auto px-1 pb-1" role="group" aria-label="Filter activity">
          {FILTERS.map((f) => (
            <button
              key={f.value}
              type="button"
              onClick={() => setActivityFilter(f.value)}
              aria-pressed={activityFilter === f.value}
              className={cn('portal-chip', activityFilter === f.value && 'portal-chip-active')}
            >
              {f.label}
            </button>
          ))}
        </div>

        {activities.length === 0 ? (
          <AccountEmptyState
            variant="activity"
            title="No activity to show"
            description="Booking creations, status changes and payments will appear here."
            className="py-9"
          />
        ) : (
          <ol className="space-y-2.5">
            {activities.map((item) => (
              <li key={item.id}>
                <ActivityRow item={item} />
              </li>
            ))}
          </ol>
        )}
      </section>

      {/* Booking record list */}
      <section>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <h2 className="portal-section-title">All bookings</h2>
          <div className="-mx-1 flex flex-wrap gap-2 px-1" role="group" aria-label="Filter booking history">
            {GROUP_FILTERS.map((f) => (
              <button
                key={f.value}
                type="button"
                onClick={() => setGroup(f.value)}
                aria-pressed={group === f.value}
                className={cn('portal-chip !px-2.5 !py-1.5 !text-[11px]', group === f.value && 'portal-chip-active')}
              >
                {f.label}
                {f.value !== 'all' ? ` (${counts[f.value]})` : ''}
              </button>
            ))}
          </div>
        </div>

        {data.bookings.length === 0 ? (
          <NoBookings />
        ) : bookings.length === 0 ? (
          <AccountEmptyState
            variant="bookings"
            title={`No ${statusLabel(group).toLowerCase()} bookings`}
            description="Try a different filter to see your other trips."
            action={
              <button type="button" onClick={() => setGroup('all')} className="portal-btn-secondary">
                Show all bookings
              </button>
            }
          />
        ) : (
          <div className="space-y-2.5">
            {bookings.map((booking) => (
              <BookingRow key={booking.id} booking={booking} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
