import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CalendarClock, CalendarDays } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { bookingGroup, loadAccountData, type AccountData } from '@/lib/account';
import { Alert, PageLoader } from '@/components/ui';
import { formatDate } from '@/lib/utils';
import { BookingCard } from './components/BookingCard';
import { AccountEmptyState } from './components/AccountEmptyState';

export default function Upcoming() {
  const { user } = useAuth();
  const [data, setData] = useState<AccountData | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!user) return;
    let cancelled = false;

    loadAccountData(user.id)
      .then((result) => {
        if (!cancelled) setData(result);
      })
      .catch(() => {
        if (!cancelled) {
          setError('We could not load your upcoming trips. Please refresh.');
          setData({ bookings: [], activities: [], payments: [] });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [user]);

  if (!data) return error ? <Alert type="error">{error}</Alert> : <PageLoader label="Loading upcoming trips" />;

  const upcoming = data.bookings
    .filter((booking) => bookingGroup(booking) === 'upcoming')
    .sort((a, b) => a.travelDate.localeCompare(b.travelDate));
  const nextTrip = upcoming[0];

  return (
    <div className="space-y-5">
      {error && <Alert type="error">{error}</Alert>}

      <section className="portal-card flex flex-wrap items-center justify-between gap-4 p-4 sm:p-5">
        <div className="flex min-w-0 items-center gap-3">
          <span className="portal-icon-tile">
            <CalendarClock size={18} aria-hidden />
          </span>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-portal-ink">
              {upcoming.length} active booking{upcoming.length === 1 ? '' : 's'}
            </p>
            <p className="portal-copy mt-0.5">
              {nextTrip ? `Next departure ${formatDate(nextTrip.travelDate)}` : 'No active trips are scheduled on your account.'}
            </p>
          </div>
        </div>
        {nextTrip && (
          <div className="inline-flex items-center gap-2 rounded-lg border border-portal-line bg-portal-accent-subtle px-3 py-2 text-sm font-semibold text-portal-accent">
            <CalendarDays size={15} aria-hidden />
            {formatDate(nextTrip.travelDate)}
          </div>
        )}
      </section>

      {upcoming.length === 0 ? (
        <AccountEmptyState
          variant="trips"
          title="No upcoming trips"
          description="Once a booking is confirmed, its travel dates and live status will appear here."
          action={
            <>
              <Link to="/book" className="portal-btn-primary">Book a ride</Link>
              <Link to="/packages" className="portal-btn-secondary">Browse packages</Link>
            </>
          }
        />
      ) : (
        <div className="grid gap-4 2xl:grid-cols-2">
          {upcoming.map((booking) => (
            <BookingCard key={booking.id} booking={booking} />
          ))}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-portal-line bg-portal-surface px-4 py-3.5">
        <p className="portal-copy">Looking for a closed or older journey?</p>
        <Link to="/account/history" className="inline-flex items-center gap-1 text-sm font-semibold text-portal-accent hover:underline">
          Booking history <ArrowRight size={14} aria-hidden />
        </Link>
      </div>
    </div>
  );
}
