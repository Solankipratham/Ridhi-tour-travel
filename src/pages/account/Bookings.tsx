import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Search, ArrowRight, RotateCcw } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import {
  bookingGroup,
  loadAccountData,
  type AccountBooking,
  type AccountData,
  type BookingGroup,
} from '@/lib/account';
import { PageLoader, Alert } from '@/components/ui';
import { cn, statusLabel } from '@/lib/utils';
import { NoBookings } from './AccountLayout';
import { BookingCard } from './components/BookingCard';
import { AccountEmptyState } from './components/AccountEmptyState';

type FilterValue = BookingGroup | 'awaiting_payment' | 'payment_failed' | 'paid' | 'confirmed' | 'new_enquiry' | 'quoted' | 'in_progress';

const FILTERS: Array<{ value: FilterValue; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'upcoming', label: 'Upcoming' },
  { value: 'completed', label: 'Completed' },
  { value: 'cancelled', label: 'Cancelled' },
  { value: 'pending', label: 'Pending' },
  { value: 'awaiting_payment', label: 'Awaiting payment' },
  { value: 'paid', label: 'Paid' },
  { value: 'confirmed', label: 'Confirmed' },
  { value: 'new_enquiry', label: 'New enquiry' },
  { value: 'quoted', label: 'Quoted' },
  { value: 'in_progress', label: 'In progress' },
];

function matchesFilter(booking: AccountBooking, filter: FilterValue): boolean {
  if (filter === 'all') return true;
  const groups: BookingGroup[] = ['upcoming', 'completed', 'cancelled', 'pending'];
  if (groups.includes(filter as BookingGroup)) return bookingGroup(booking) === filter;
  return booking.status === filter;
}

export default function Bookings() {
  const { user } = useAuth();
  const location = useLocation();
  const justPaid = (location.state as { justPaid?: boolean } | null)?.justPaid;

  const [data, setData] = useState<AccountData | null>(null);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState<FilterValue>('all');
  const [search, setSearch] = useState('');

  useEffect(() => {
    if (!user) return;
    let cancelled = false;

    loadAccountData(user.id)
      .then((result) => {
        if (!cancelled) setData(result);
      })
      .catch(() => {
        if (!cancelled) {
          setError('We could not load your bookings. Please refresh.');
          setData({ bookings: [], activities: [], payments: [] });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [user]);

  if (!data) return <PageLoader label="Loading your bookings" />;

  const q = search.trim().toLowerCase();
  const filtered = data.bookings.filter((b) => {
    const inFilter = matchesFilter(b, filter);
    const matchesSearch =
      q.length === 0 ||
      b.ref.toLowerCase().includes(q) ||
      b.title.toLowerCase().includes(q) ||
      b.tripType.toLowerCase().includes(q) ||
      b.destination.toLowerCase().includes(q) ||
      b.vehicle.toLowerCase().includes(q);
    return inFilter && matchesSearch;
  });

  return (
    <div className="space-y-5">
      {justPaid && (
        <Alert type="success">
          Payment received! Your booking is being confirmed — you'll get an update shortly.
        </Alert>
      )}
      {error && <Alert type="error">{error}</Alert>}

      <div className="portal-card flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-portal-ink">
            {data.bookings.length} booking{data.bookings.length === 1 ? '' : 's'} on record
          </p>
          <p className="portal-copy mt-0.5">Search by reference, package, destination or vehicle.</p>
        </div>

        <label className="flex w-full items-center gap-2 rounded-lg border border-portal-line bg-portal-surface px-3 py-2 focus-within:border-portal-accent sm:w-80">
          <Search size={15} className="shrink-0 text-portal-muted" aria-hidden />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search bookings"
            aria-label="Search bookings"
            className="w-full bg-transparent text-sm text-portal-ink placeholder:text-[#98A2B3] focus:outline-none"
          />
        </label>
      </div>

      <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1" role="group" aria-label="Filter bookings">
        {FILTERS.map((f) => (
          <button
            key={f.value}
            type="button"
            onClick={() => setFilter(f.value)}
            aria-pressed={filter === f.value}
            className={cn('portal-chip', filter === f.value && 'portal-chip-active')}
          >
            {f.label}
          </button>
        ))}
      </div>

      {data.bookings.length === 0 ? (
        <NoBookings />
      ) : filtered.length === 0 ? (
        <AccountEmptyState
          variant="bookings"
          title={`No ${statusLabel(filter).toLowerCase()} bookings`}
          description="Try a different filter or search term."
          action={
            <button
              type="button"
              className="portal-btn-secondary"
              onClick={() => { setFilter('all'); setSearch(''); }}
            >
              <RotateCcw size={14} aria-hidden /> Reset filters
            </button>
          }
        />
      ) : (
        <div className="space-y-4">
          {filtered.map((booking) => (
            <BookingCard key={booking.id} booking={booking} />
          ))}
        </div>
      )}

      {data.bookings.length > 0 && (
        <Link to="/account/history" className="inline-flex items-center gap-1.5 text-sm font-semibold text-portal-accent hover:underline">
          View full booking history <ArrowRight size={14} aria-hidden />
        </Link>
      )}
    </div>
  );
}
