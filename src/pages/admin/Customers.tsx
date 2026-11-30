import { useEffect, useState } from 'react';
import { Search, BadgeCheck, AlertCircle, Mail, Phone } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import type { Profile, Booking } from '@/types';
import { Alert, PageLoader, EmptyState, StatusBadge } from '@/components/ui';
import { formatINR, formatDate } from '@/lib/utils';
import { AdminHeader } from './AdminLayout';

interface CustomerRow extends Profile {
  bookings?: Array<Pick<Booking, 'id' | 'booking_ref' | 'status' | 'amount'>> | null;
}

export default function AdminCustomers() {
  const [items, setItems] = useState<CustomerRow[] | null>(null);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [expanded, setExpanded] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    (async () => {
      const [profilesRes, bookingsRes] = await Promise.all([
        supabase
          .from('profiles')
          .select('*')
          .order('created_at', { ascending: false })
          .limit(500),
        supabase
          .from('bookings')
          .select('id, booking_ref, status, amount, user_id')
          .order('created_at', { ascending: false })
          .limit(2000),
      ]);

      if (cancelled) return;
      const loadError = profilesRes.error ?? bookingsRes.error;
      if (loadError) {
        console.error('[admin:customers]', loadError.message);
        setError('Customers could not be loaded. Please refresh and try again.');
      }

      const bookingsByUser = new Map<string, NonNullable<CustomerRow['bookings']>>();
      for (const booking of (bookingsRes.data ?? []) as Array<Pick<Booking, 'id' | 'booking_ref' | 'status' | 'amount'> & { user_id: string | null }>) {
        if (!booking.user_id) continue;
        const list = bookingsByUser.get(booking.user_id) ?? [];
        list.push({
          id: booking.id,
          booking_ref: booking.booking_ref,
          status: booking.status,
          amount: booking.amount,
        });
        bookingsByUser.set(booking.user_id, list);
      }

      const customers = ((profilesRes.data ?? []) as Profile[]).map((profile) => ({
        ...profile,
        bookings: bookingsByUser.get(profile.id) ?? [],
      }));
      setItems(customers);
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  if (items === null) return <PageLoader label="Loading customers" />;

  const q = search.trim().toLowerCase();
  const filtered = items.filter(
    (c) =>
      q.length === 0 ||
      c.full_name.toLowerCase().includes(q) ||
      (c.email ?? '').toLowerCase().includes(q) ||
      (c.phone ?? '').includes(q),
  );

  return (
    <div className="space-y-5">
      <AdminHeader title="Customers" description={`${items.length} registered customers`} />

      {error && <Alert type="error">{error}</Alert>}

      <div className="flex items-center gap-2 rounded-lg border border-navy-200 bg-white px-3 py-2.5">
        <Search size={16} className="text-navy-500" aria-hidden />
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search by name, email or phone"
          aria-label="Search customers"
          className="w-full bg-transparent text-sm placeholder:text-navy-500 focus:outline-none"
        />
      </div>

      {filtered.length === 0 ? (
        <EmptyState title="No customers found" description="Try a different search term." />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-navy-100 bg-white">
          <div className="hidden border-b border-navy-100 bg-navy-50/60 px-5 py-3 text-xs font-bold uppercase tracking-wider text-navy-500 md:grid md:grid-cols-[1.4fr_1.2fr_90px_100px_100px]">
            <span>Customer</span>
            <span>Contact</span>
            <span>Bookings</span>
            <span>Value</span>
            <span>Since</span>
          </div>

          {filtered.map((c) => {
            const bookings = c.bookings ?? [];
            const total = bookings.reduce((s, b) => s + Number(b.amount), 0);
            const isOpen = expanded === c.id;

            return (
              <div key={c.id} className="border-b border-navy-50 last:border-0">
                <button
                  type="button"
                  onClick={() => setExpanded(isOpen ? null : c.id)}
                  className="grid w-full gap-2 px-5 py-3.5 text-left hover:bg-navy-50/50 md:grid-cols-[1.4fr_1.2fr_90px_100px_100px] md:items-center"
                  aria-expanded={isOpen}
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-navy-950 text-xs font-bold text-gold-400">
                      {(c.full_name || c.email || 'U').charAt(0).toUpperCase()}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-navy-900">{c.full_name || 'Unnamed'}</p>
                      <p className="truncate text-xs text-navy-500">Joined {formatDate(c.created_at)}</p>
                    </div>
                  </div>

                  <div className="min-w-0 space-y-0.5">
                    <p className="flex items-center gap-1.5 truncate text-xs text-navy-600">
                      <Mail size={12} className={c.email_verified ? 'text-emerald-500' : 'text-navy-300'} aria-hidden />
                      <span className="truncate">{c.email ?? '—'}</span>
                      {c.email_verified ? <BadgeCheck size={12} className="text-emerald-500" aria-hidden /> : <AlertCircle size={12} className="text-amber-500" aria-hidden />}
                    </p>
                    <p className="flex items-center gap-1.5 truncate text-xs text-navy-600">
                      <Phone size={12} className={c.phone_verified ? 'text-emerald-500' : 'text-navy-300'} aria-hidden />
                      <span className="truncate">{c.phone ?? '—'}</span>
                      {c.phone_verified ? <BadgeCheck size={12} className="text-emerald-500" aria-hidden /> : <AlertCircle size={12} className="text-amber-500" aria-hidden />}
                    </p>
                  </div>

                  <span className="text-sm font-semibold text-navy-900">{bookings.length}</span>
                  <span className="text-sm font-semibold text-navy-950">{formatINR(total)}</span>
                  <span className="text-xs text-navy-500">{formatDate(c.created_at)}</span>
                </button>

                {isOpen && (
                  <div className="border-t border-navy-100 bg-navy-50/50 px-5 py-4">
                    <p className="mb-2 text-xs font-bold uppercase tracking-wider text-navy-500">Booking history</p>
                    {bookings.length === 0 ? (
                      <p className="text-sm text-navy-500">No bookings yet.</p>
                    ) : (
                      <ul className="space-y-1.5">
                        {bookings.map((b) => (
                          <li key={b.id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
                            <span className="text-navy-700">
                              <span className="font-semibold text-gold-700">{b.booking_ref}</span> · {formatINR(b.amount)}
                            </span>
                            <StatusBadge status={b.status} />
                          </li>
                        ))}
                      </ul>
                    )}
                    <p className="mt-3 break-all text-[11px] text-navy-500">User ID: {c.id}</p>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
