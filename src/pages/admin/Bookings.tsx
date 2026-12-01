import { useCallback, useEffect, useState } from 'react';
import { Search, Download, CheckCircle2, XCircle, RefreshCw, ChevronDown, Receipt } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { requestEmail } from '@/lib/email';
import type { Booking } from '@/types';
import { StatusBadge, PageLoader, EmptyState, Alert, Spinner } from '@/components/ui';
import { formatINR, formatDate, cn, statusLabel } from '@/lib/utils';
import { AdminHeader } from './AdminLayout';

const STATUSES = [
  'all', 'awaiting_payment', 'payment_failed', 'paid', 'confirmed', 'cancelled', 'completed', 'refunded',
] as const;

/** Statuses an admin may set through the admin-update-booking edge function. */
const SETTABLE = ['paid', 'confirmed', 'cancelled', 'completed', 'refunded'] as const;

function toCsv(rows: Booking[]): string {
  const header = [
    'booking_ref', 'status', 'customer_name', 'phone', 'email', 'package',
    'travel_date', 'return_date', 'travellers', 'amount_inr', 'pickup', 'created_at',
  ];
  const escape = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const lines = rows.map((b) =>
    [
      b.booking_ref, b.status, b.customer_name, b.phone, b.email,
      b.packages?.title ?? '', b.travel_date, b.return_date, b.travellers,
      b.amount, b.pickup_location, b.created_at,
    ].map(escape).join(','),
  );
  return [header.join(','), ...lines].join('\n');
}

export default function AdminBookings() {
  const [items, setItems] = useState<Booking[] | null>(null);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<(typeof STATUSES)[number]>('all');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<string | null>(null);

  const load = useCallback(async () => {
    const { data, error: err } = await supabase
      .from('bookings')
      .select('*, packages(title, slug), destinations(name, slug)')
      .order('created_at', { ascending: false })
      .limit(500);

    if (err) {
      console.error('[admin-bookings]', err.message);
      setError('Bookings could not be loaded. Check your admin role assignment.');
      setItems([]);
      return;
    }
    setItems((data as Booking[]) ?? []);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const updateStatus = async (booking: Booking, status: (typeof SETTABLE)[number], reason = '') => {
    setBusyId(booking.id);
    setError('');
    setNotice('');
    try {
      const { data: session } = await supabase.auth.getSession();
      const token = session?.session?.access_token;
      if (!token) {
        setError('Session expired — please sign in again.');
        return;
      }

      const res = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/admin-update-booking`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
          apikey: import.meta.env.VITE_SUPABASE_ANON_KEY,
        },
        body: JSON.stringify({ bookingId: booking.id, status, reason }),
      });

      const payload = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (!res.ok) {
        setError(String(payload.error ?? 'Update failed.'));
        return;
      }

      setNotice(`${booking.booking_ref} moved to ${statusLabel(status)}.`);
      await load();
    } catch {
      setError('Update failed — please try again.');
    } finally {
      setBusyId(null);
      setExpanded(null);
    }
  };

  const exportCsv = () => {
    if (!items) return;
    const blob = new Blob([toCsv(items)], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `riddhi-bookings-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  /** Emails the branded invoice for one booking (idempotent server-side). */
  const sendInvoice = async (booking: Booking) => {
    setBusyId(booking.id);
    setError('');
    setNotice('');
    try {
      const result = await requestEmail('send-booking-email', {
        bookingId: booking.id,
        bookingSource: 'package',
        eventType: 'invoice',
      });
      if (!result.ok) {
        setError(result.error ?? 'Invoice email could not be sent.');
        return;
      }
      setNotice(`Invoice emailed to ${booking.email}.`);
    } catch {
      setError('Invoice email could not be sent.');
    } finally {
      setBusyId(null);
    }
  };

  if (items === null) return <PageLoader label="Loading bookings" />;

  const q = search.trim().toLowerCase();
  const filtered = items.filter((b) => {
    const matchesStatus = filter === 'all' || b.status === filter;
    const matchesSearch =
      q.length === 0 ||
      b.booking_ref.toLowerCase().includes(q) ||
      b.customer_name.toLowerCase().includes(q) ||
      b.email.toLowerCase().includes(q) ||
      b.phone.includes(q) ||
      (b.packages?.title ?? '').toLowerCase().includes(q);
    return matchesStatus && matchesSearch;
  });

  return (
    <div className="space-y-5">
      <AdminHeader
        title="Bookings"
        description={`${items.length} total · ${filtered.length} shown`}
        action={
          <button type="button" onClick={exportCsv} className="btn-outline !py-2">
            <Download size={15} aria-hidden /> Export CSV
          </button>
        }
      />

      {error && <Alert type="error">{error}</Alert>}
      {notice && <Alert type="success">{notice}</Alert>}

      <div className="flex flex-wrap items-center gap-3">
        <div className="flex flex-1 items-center gap-2 rounded-lg border border-navy-200 bg-white px-3 py-2.5 min-w-[240px]">
          <Search size={16} className="text-navy-500" aria-hidden />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by reference, name, email, phone or package"
            aria-label="Search bookings"
            className="w-full bg-transparent text-sm placeholder:text-navy-500 focus:outline-none"
          />
        </div>

        <label className="sr-only" htmlFor="bk-filter">Filter by status</label>
        <select id="bk-filter" className="input !w-auto" value={filter} onChange={(e) => setFilter(e.target.value as (typeof STATUSES)[number])}>
          {STATUSES.map((s) => (
            <option key={s} value={s}>
              {s === 'all' ? 'All statuses' : statusLabel(s)}
            </option>
          ))}
        </select>
      </div>

      {filtered.length === 0 ? (
        <EmptyState title="No bookings found" description="Adjust your search or filters." />
      ) : (
        <div className="space-y-3">
          {filtered.map((b) => (
            <div key={b.id} className="overflow-hidden rounded-2xl border border-navy-100 bg-white">
              <div className="flex flex-wrap items-center justify-between gap-3 p-4">
                <div className="min-w-0 flex-1">
                  <div className="mb-1 flex flex-wrap items-center gap-2">
                    <span className="text-xs font-bold text-gold-700">{b.booking_ref}</span>
                    <StatusBadge status={b.status} />
                  </div>
                  <p className="text-sm font-semibold text-navy-900">
                    {b.customer_name} · {b.packages?.title ?? 'Package'}
                  </p>
                  <p className="text-xs text-navy-500">
                    {b.email} · {b.phone} · {b.travellers} pax · {formatDate(b.travel_date)} → {formatDate(b.return_date)}
                  </p>
                </div>

                <div className="flex items-center gap-3">
                  <span className="font-semibold text-navy-950">{formatINR(b.amount)}</span>
                  <button
                    type="button"
                    onClick={() => setExpanded(expanded === b.id ? null : b.id)}
                    className="btn-outline !py-1.5 text-xs"
                    aria-expanded={expanded === b.id}
                  >
                    Actions <ChevronDown size={13} aria-hidden className={cn('transition-transform', expanded === b.id && 'rotate-180')} />
                  </button>
                </div>
              </div>

              {expanded === b.id && (
                <div className="border-t border-navy-100 bg-navy-50/50 p-4">
                  <dl className="mb-4 grid gap-3 text-xs sm:grid-cols-3">
                    <div>
                      <dt className="font-medium text-navy-500">Pickup</dt>
                      <dd className="text-navy-700">{b.pickup_location}</dd>
                    </div>
                    <div>
                      <dt className="font-medium text-navy-500">Booked</dt>
                      <dd className="text-navy-700">{formatDate(b.created_at)}</dd>
                    </div>
                    <div>
                      <dt className="font-medium text-navy-500">Requirements</dt>
                      <dd className="text-navy-700">{b.special_requirements || '—'}</dd>
                    </div>
                  </dl>

                  <div className="flex flex-wrap gap-2">
                    {SETTABLE.filter((s) => s !== b.status).map((s) => (
                      <button
                        key={s}
                        type="button"
                        disabled={busyId === b.id}
                        onClick={() => void updateStatus(b, s)}
                        className={cn(
                          'btn !py-1.5 text-xs',
                          s === 'confirmed' && 'bg-emerald-600 text-white hover:bg-emerald-700',
                          s === 'cancelled' && 'bg-red-600 text-white hover:bg-red-700',
                          s === 'refunded' && 'bg-purple-600 text-white hover:bg-purple-700',
                          !['confirmed', 'cancelled', 'refunded'].includes(s) && 'btn-outline',
                        )}
                      >
                        {busyId === b.id ? <Spinner className="!h-3 !w-3" /> : null}
                        Mark {statusLabel(s)}
                      </button>
                    ))}
                    <button
                      type="button"
                      disabled={busyId === b.id}
                      onClick={() => void sendInvoice(b)}
                      className="btn-outline !py-1.5 text-xs"
                    >
                      {busyId === b.id ? <Spinner className="!h-3 !w-3" /> : <Receipt size={13} aria-hidden />}
                      Email invoice
                    </button>
                  </div>
                  <p className="mt-2.5 text-[11px] text-navy-500">
                    Status changes are recorded in history, audit-logged, and trigger customer
                    notifications through verified channels. Refunds are executed at Razorpay
                    server-side.
                  </p>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      <div className="flex items-center gap-4 text-xs text-navy-500">
        <span className="inline-flex items-center gap-1"><CheckCircle2 size={12} className="text-emerald-500" /> Verified payments only</span>
        <span className="inline-flex items-center gap-1"><XCircle size={12} className="text-red-500" /> Failed attempts tracked</span>
        <span className="inline-flex items-center gap-1"><RefreshCw size={12} className="text-navy-500" /> Auto-refresh on action</span>
      </div>
    </div>
  );
}
