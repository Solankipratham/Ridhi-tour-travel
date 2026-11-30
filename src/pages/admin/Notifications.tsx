import { useCallback, useEffect, useState } from 'react';
import { RefreshCw, Search, Send } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import type { NotificationLog } from '@/types';
import { PageLoader, EmptyState, StatusBadge, Alert, Spinner } from '@/components/ui';
import { formatDate, statusLabel, cn } from '@/lib/utils';
import { AdminHeader } from './AdminLayout';

type Filter = 'all' | 'failed' | 'pending' | 'sent' | 'skipped';

export default function AdminNotifications() {
  const [items, setItems] = useState<NotificationLog[] | null>(null);
  const [filter, setFilter] = useState<Filter>('all');
  const [search, setSearch] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    const { data, error: err } = await supabase
      .from('notification_logs')
      .select('*, bookings(booking_ref)')
      .order('created_at', { ascending: false })
      .limit(500);

    if (err) {
      setError('Notification logs could not be loaded.');
      setItems([]);
      return;
    }
    setItems((data as NotificationLog[]) ?? []);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const retry = async (n: NotificationLog) => {
    setBusyId(n.id);
    setError('');
    setNotice('');
    try {
      const { data: session } = await supabase.auth.getSession();
      const token = session?.session?.access_token;
      if (!token) {
        setError('Session expired — sign in again.');
        return;
      }

      const res = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/retry-notification`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
          apikey: import.meta.env.VITE_SUPABASE_ANON_KEY,
        },
        body: JSON.stringify({ notificationId: n.id }),
      });

      const payload = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (!res.ok) {
        setError(String(payload.error ?? 'Retry failed.'));
        return;
      }

      setNotice('Notification resent successfully.');
      await load();
    } catch {
      setError('Retry failed — please try again.');
    } finally {
      setBusyId(null);
    }
  };

  if (items === null) return <PageLoader label="Loading notifications" />;

  const q = search.trim().toLowerCase();
  const filtered = items.filter((n) => {
    const matchesFilter = filter === 'all' || n.status === filter;
    const ref = (n.bookings as unknown as { booking_ref?: string } | null)?.booking_ref ?? '';
    const matchesSearch =
      q.length === 0 ||
      ref.toLowerCase().includes(q) ||
      n.type.includes(q) ||
      n.channel.includes(q) ||
      n.recipient.toLowerCase().includes(q);
    return matchesFilter && matchesSearch;
  });

  const counts = {
    failed: items.filter((n) => n.status === 'failed').length,
    pending: items.filter((n) => n.status === 'pending').length,
    sent: items.filter((n) => n.status === 'sent').length,
    skipped: items.filter((n) => n.status === 'skipped').length,
  };

  return (
    <div className="space-y-5">
      <AdminHeader
        title="Notifications"
        description="SMS and email delivery log — OTPs are never logged or stored."
        action={
          <button type="button" onClick={() => void load()} className="btn-outline !py-2">
            <RefreshCw size={15} aria-hidden /> Refresh
          </button>
        }
      />

      {error && <Alert type="error">{error}</Alert>}
      {notice && <Alert type="success">{notice}</Alert>}

      <div className="grid gap-3 sm:grid-cols-4">
        {([
          ['failed', counts.failed, 'text-red-600'],
          ['pending', counts.pending, 'text-amber-600'],
          ['sent', counts.sent, 'text-emerald-600'],
          ['skipped', counts.skipped, 'text-navy-500'],
        ] as const).map(([label, count, tone]) => (
          <div key={label} className="rounded-2xl border border-navy-100 bg-white p-4">
            <p className={cn('font-display text-2xl font-bold', tone)}>{count}</p>
            <p className="text-xs font-medium uppercase tracking-wider text-navy-500">{statusLabel(label)}</p>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="flex flex-1 items-center gap-2 rounded-lg border border-navy-200 bg-white px-3 py-2.5 min-w-[220px]">
          <Search size={16} className="text-navy-500" aria-hidden />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by reference, type or recipient"
            aria-label="Search notifications"
            className="w-full bg-transparent text-sm placeholder:text-navy-500 focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter notifications">
          {(['all', 'failed', 'pending', 'sent', 'skipped'] as const).map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setFilter(f)}
              aria-pressed={filter === f}
              className={cn(
                'shrink-0 rounded-full border px-3 py-1.5 text-xs font-semibold transition-all',
                filter === f ? 'border-navy-950 bg-navy-950 text-white' : 'border-navy-200 bg-white text-navy-600 hover:border-navy-300',
              )}
            >
              {f === 'all' ? 'All' : statusLabel(f)}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState title="No notifications found" description="Delivery attempts will appear here." />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-navy-100 bg-white">
          <div className="hidden border-b border-navy-100 bg-navy-50/60 px-5 py-3 text-xs font-bold uppercase tracking-wider text-navy-500 md:grid md:grid-cols-[100px_80px_1fr_110px_90px_1fr]">
            <span>Channel</span>
            <span>Type</span>
            <span>Recipient</span>
            <span>Status</span>
            <span>Attempts</span>
            <span>Sent / error</span>
          </div>

          {filtered.map((n) => (
            <div key={n.id} className="grid gap-2 border-b border-navy-50 px-5 py-3.5 last:border-0 hover:bg-navy-50/50 md:grid-cols-[100px_80px_1fr_110px_90px_1fr] md:items-center">
              <span className="text-xs font-bold uppercase tracking-wide text-navy-600">{n.channel}</span>
              <span className="text-xs text-navy-600">{statusLabel(n.type)}</span>
              <div className="min-w-0">
                <p className="truncate text-sm text-navy-800">{n.recipient}</p>
                <p className="truncate text-[11px] text-navy-500">
                  {(n.bookings as unknown as { booking_ref?: string } | null)?.booking_ref ?? '—'} · {formatDate(n.created_at)}
                </p>
              </div>
              <span>
                <StatusBadge status={n.status} />
              </span>
              <span className="text-xs text-navy-600">{n.attempts}/10</span>
              <div className="flex min-w-0 items-center justify-between gap-2">
                <span className="truncate text-[11px] text-navy-500">
                  {n.status === 'sent'
                    ? formatDate(n.sent_at ?? n.created_at)
                    : (n.error_message ?? '—')}
                </span>
                {(n.status === 'failed' || n.status === 'skipped') && (
                  <button
                    type="button"
                    onClick={() => void retry(n)}
                    disabled={busyId === n.id || n.attempts >= 10}
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-navy-200 bg-white px-2 py-1 text-[11px] font-semibold text-navy-700 hover:border-gold-400 disabled:opacity-50"
                  >
                    {busyId === n.id ? <Spinner className="!h-3 !w-3" /> : <Send size={11} aria-hidden />} Retry
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="rounded-2xl border border-navy-100 bg-navy-50/60 p-4 text-xs text-navy-600">
        <p className="mb-1 font-semibold text-navy-900">Delivery rules</p>
        <p>
          Notifications go only to verified contact points matching the customer's preference.
          The recipient shown here is masked, and OTP values are never written to this log —
          enforced by a database constraint.
        </p>
      </div>
    </div>
  );
}
