import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Luggage, CreditCard, ArrowRight, ShieldCheck, CalendarClock, CheckCircle2,
  XCircle, CalendarDays, RefreshCw, UserRound, Sparkles, LifeBuoy, Bell,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { bookingGroup, loadAccountData, type AccountActivity, type AccountData } from '@/lib/account';
import { StatusBadge, PageLoader, Alert } from '@/components/ui';
import { Avatar } from '@/components/Avatar';
import { BookingCard } from './components/BookingCard';
import { AccountEmptyState } from './components/AccountEmptyState';
import { cn, formatINR, formatDate, timeAgo, statusLabel } from '@/lib/utils';

function iconForActivity(kind: AccountActivity['kind']) {
  if (kind === 'payment_received') return CreditCard;
  if (kind === 'status_changed') return RefreshCw;
  if (kind === 'profile_updated') return UserRound;
  return Luggage;
}

function greeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

export default function Overview() {
  const { user, profile } = useAuth();
  const [data, setData] = useState<AccountData | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!user) return;
    let cancelled = false;

    loadAccountData(user.id)
      .then((result) => {
        if (!cancelled) setData(result);
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Could not load your account data.');
      });

    return () => {
      cancelled = true;
    };
  }, [user]);

  if (!data) return error ? <Alert type="error">{error}</Alert> : <PageLoader label="Loading your account" />;

  const { bookings, activities } = data;
  const upcoming = bookings
    .filter((b) => bookingGroup(b) === 'upcoming')
    .sort((a, b) => a.travelDate.localeCompare(b.travelDate));
  const completed = bookings.filter((b) => bookingGroup(b) === 'completed');
  const cancelled = bookings.filter((b) => bookingGroup(b) === 'cancelled');
  const pending = bookings.filter((b) => bookingGroup(b) === 'pending');
  const needsAction = bookings.find(
    (b) => b.status === 'awaiting_payment' || b.status === 'payment_failed',
  );
  const verified = Boolean(profile?.email_verified || profile?.phone_verified);
  const displayName = profile?.full_name || user?.email?.split('@')[0] || 'traveller';
  const nextTrip = upcoming[0];

  const stats = [
    { icon: Luggage, label: 'Total bookings', value: String(bookings.length), hint: 'Packages and trips' },
    { icon: CalendarClock, label: 'Upcoming trips', value: String(upcoming.length), hint: 'Yet to travel' },
    { icon: CheckCircle2, label: 'Completed trips', value: String(completed.length), hint: 'Journeys finished' },
    { icon: XCircle, label: 'Cancelled bookings', value: String(cancelled.length), hint: 'Closed or refunded' },
  ];

  return (
    <div className="space-y-6">
      {error && <Alert type="error">{error}</Alert>}

      {/* Real profile identity — no placeholder name, photo or account data. */}
      <section className="portal-card relative overflow-hidden p-5 sm:p-6">
        <div aria-hidden className="pointer-events-none absolute -right-14 -top-16 h-40 w-40 rounded-full border border-portal-line" />
        <div aria-hidden className="pointer-events-none absolute -bottom-14 right-20 h-32 w-32 rounded-full bg-portal-gold-soft opacity-80 blur-2xl" />

        <div className="relative flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-start gap-4">
            <Avatar
              src={profile?.avatar_url}
              userId={user?.id}
              fullName={profile?.full_name}
              email={profile?.email ?? user?.email}
              size={56}
            />
            <div className="min-w-0">
              <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-portal-gold">
                <Sparkles size={13} aria-hidden /> Your travel space
              </p>
              <h2 className="mt-1 break-words font-sans text-xl font-semibold leading-snug text-portal-ink sm:text-[22px]">
                {greeting()}, {displayName}
              </h2>
              <p className="mt-1 break-words text-sm text-portal-muted">
                {profile?.email ?? user?.email ?? 'Manage your travel details from one place.'}
              </p>
              <span className={cn('mt-3', verified ? 'portal-badge-verified' : 'portal-badge-pending')}>
                <ShieldCheck size={13} aria-hidden />
                {verified ? 'Verified account' : 'Verification pending'}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap gap-2 sm:justify-end">
            <Link to="/book" className="portal-btn-primary">
              Book a ride <ArrowRight size={15} aria-hidden />
            </Link>
            <Link to="/account/bookings" className="portal-btn-secondary">
              My bookings
            </Link>
          </div>
        </div>
      </section>

      {needsAction && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3">
          <div className="flex items-center gap-3">
            <CreditCard size={19} className="shrink-0 text-amber-700" aria-hidden />
            <div className="min-w-0">
              <p className="text-sm font-semibold text-amber-900">
                Payment pending for booking {needsAction.ref}
              </p>
              <p className="text-xs text-amber-700">Complete the payment to confirm your seat.</p>
            </div>
          </div>
          <Link to={`/account/bookings/${needsAction.id}`} className="portal-btn-primary !bg-amber-700 hover:!bg-amber-800">
            Complete payment <ArrowRight size={15} aria-hidden />
          </Link>
        </div>
      )}

      {/* Every counter is computed from the signed-in user's Supabase rows. */}
      <section aria-label="Booking statistics" className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        {stats.map((stat) => (
          <div key={stat.label} className="portal-card-hover p-4">
            <span className="portal-icon-tile">
              <stat.icon size={17} aria-hidden />
            </span>
            <p className="mt-3 text-2xl font-semibold leading-none text-portal-ink">{stat.value}</p>
            <p className="mt-2 text-sm font-medium text-portal-ink">{stat.label}</p>
            <p className="mt-0.5 text-xs text-portal-muted">{stat.hint}</p>
          </div>
        ))}
      </section>

      {pending.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-portal-line bg-portal-accent-subtle px-4 py-3">
          <div className="flex items-center gap-3">
            <CalendarDays size={18} className="shrink-0 text-portal-accent" aria-hidden />
            <p className="text-sm text-portal-ink">
              <strong>{pending.length}</strong> booking{pending.length === 1 ? '' : 's'} awaiting confirmation or quotation.
            </p>
          </div>
          <Link to="/account/bookings" className="text-sm font-semibold text-portal-accent hover:underline">
            Review bookings
          </Link>
        </div>
      )}

      {profile && !verified && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-portal-line bg-portal-gold-soft px-4 py-3">
          <div className="flex items-center gap-3">
            <ShieldCheck size={19} className="shrink-0 text-[#8E6E3C]" aria-hidden />
            <div className="min-w-0">
              <p className="text-sm font-semibold text-portal-ink">Complete your profile verification</p>
              <p className="text-xs text-portal-muted">
                {!profile.phone_verified && 'Verify your mobile number'}
                {!profile.phone_verified && !profile.email_verified && ' and '}
                {!profile.email_verified && 'verify your email'} to receive booking updates.
              </p>
            </div>
          </div>
          <Link to="/account/settings" className="portal-btn-secondary">
            Verify now
          </Link>
        </div>
      )}

      {/* Dedicated upcoming trips section, sourced from real booking records. */}
      <section id="upcoming" className="scroll-mt-24">
        <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
          <div className="min-w-0">
            <h2 className="portal-section-title">Upcoming trips</h2>
            <p className="portal-copy mt-0.5">
              {nextTrip
                ? `Next departure ${formatDate(nextTrip.travelDate)} · ${nextTrip.ref}`
                : 'Nothing scheduled right now.'}
            </p>
          </div>
          <Link to="/account/upcoming" className="inline-flex shrink-0 items-center gap-1 text-sm font-semibold text-portal-accent hover:underline">
            View all <ArrowRight size={14} aria-hidden />
          </Link>
        </div>

        {upcoming.length === 0 ? (
          <AccountEmptyState
            variant="trips"
            title="No upcoming trips"
            description="Book a ride or tour package and your confirmed trips will appear here."
            action={<Link to="/packages" className="portal-btn-primary">Browse packages</Link>}
          />
        ) : (
          <div className="grid gap-4 xl:grid-cols-2">
            {upcoming.slice(0, 2).map((booking) => (
              <BookingCard key={booking.id} booking={booking} />
            ))}
          </div>
        )}
      </section>

      <div className="grid gap-6 xl:grid-cols-2">
        {/* Recent bookings (both package + trip bookings). */}
        <section className="min-w-0">
          <div className="mb-3 flex items-end justify-between gap-3">
            <h2 className="portal-section-title">Recent bookings</h2>
            <Link to="/account/bookings" className="inline-flex shrink-0 items-center gap-1 text-sm font-semibold text-portal-accent hover:underline">
              View all <ArrowRight size={14} aria-hidden />
            </Link>
          </div>

          {bookings.length === 0 ? (
            <AccountEmptyState
              variant="bookings"
              title="No bookings yet"
              description="Your trips will appear here once you book a package."
              action={<Link to="/packages" className="portal-btn-primary">Browse packages</Link>}
            />
          ) : (
            <div className="space-y-2.5">
              {bookings.slice(0, 5).map((b) => (
                <Link
                  key={b.id}
                  to={`/account/bookings/${b.id}`}
                  className="portal-card-hover flex flex-wrap items-center justify-between gap-3 p-4"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-portal-ink">{b.title}</p>
                    <p className="text-xs text-portal-muted">
                      {b.ref} · {formatDate(b.travelDate)} · {b.passengers} traveller{b.passengers === 1 ? '' : 's'}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    {b.price !== null && (
                      <span className="hidden text-sm font-semibold text-portal-ink sm:block">{formatINR(b.price)}</span>
                    )}
                    <StatusBadge status={b.status} />
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>

        {/* Recent activity — generated only from DB records. */}
        <section className="min-w-0">
          <div className="mb-3 flex items-end justify-between gap-3">
            <h2 className="portal-section-title">Recent activity</h2>
            <Link to="/account/history" className="inline-flex shrink-0 items-center gap-1 text-sm font-semibold text-portal-accent hover:underline">
              Full history <ArrowRight size={14} aria-hidden />
            </Link>
          </div>

          {activities.length === 0 ? (
            <AccountEmptyState
              variant="activity"
              title="No activity recorded yet"
              description="Booking updates and profile changes will appear here."
              className="py-9"
            />
          ) : (
            <ol className="space-y-2.5">
              {activities.slice(0, 6).map((item) => {
                const Icon = iconForActivity(item.kind);
                const content = (
                  <>
                    <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-portal-accent-soft text-portal-accent">
                      <Icon size={14} aria-hidden />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold text-portal-ink">{item.title}</span>
                      <span className="block truncate text-xs text-portal-muted">{item.detail}</span>
                    </span>
                    <span className="shrink-0 whitespace-nowrap text-xs text-portal-muted">{timeAgo(item.at)}</span>
                  </>
                );
                const className = 'flex w-full flex-wrap items-start gap-3 rounded-xl border border-portal-line bg-portal-surface px-4 py-3 text-left transition-colors hover:border-portal-accent/40';
                return (
                  <li key={item.id}>
                    {item.href ? (
                      <Link to={item.href} className={className}>{content}</Link>
                    ) : (
                      <div className={className}>{content}</div>
                    )}
                  </li>
                );
              })}
            </ol>
          )}
        </section>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-portal-line bg-portal-surface px-4 py-3.5">
        <div className="flex items-center gap-3">
          <Bell size={18} className="shrink-0 text-portal-gold" aria-hidden />
          <div className="min-w-0">
            <p className="text-sm font-semibold text-portal-ink">
              Booking updates via {statusLabel(profile?.notification_pref ?? 'both')}
            </p>
            <p className="text-xs text-portal-muted">Sent only to your verified contact details.</p>
          </div>
        </div>
        <Link to="/account/settings" className="text-sm font-semibold text-portal-accent hover:underline">
          Change
        </Link>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-portal-line bg-portal-surface px-4 py-3.5">
        <div className="flex items-center gap-3">
          <LifeBuoy size={19} className="shrink-0 text-portal-accent" aria-hidden />
          <div className="min-w-0">
            <p className="text-sm font-semibold text-portal-ink">Need help with a booking?</p>
            <p className="text-xs text-portal-muted">Use your booking reference for the fastest support.</p>
          </div>
        </div>
        <Link to="/account/help" className="portal-btn-secondary">
          Help &amp; support <ArrowRight size={15} aria-hidden />
        </Link>
      </div>
    </div>
  );
}
