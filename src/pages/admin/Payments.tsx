import { useEffect, useState } from 'react';
import { Search, Download, IndianRupee } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import type { Payment } from '@/types';
import { PageLoader, EmptyState, StatusBadge, Alert } from '@/components/ui';
import { formatINR, formatDate, statusLabel } from '@/lib/utils';
import { AdminHeader } from './AdminLayout';

export default function AdminPayments() {
  const [items, setItems] = useState<Payment[] | null>(null);
  const [search, setSearch] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;

    supabase
      .from('payments')
      .select('*, bookings(booking_ref, status, customer_name, email)')
      .order('created_at', { ascending: false })
      .limit(500)
      .then(({ data, error: err }) => {
        if (cancelled) return;
        if (err) {
          setError('Payments could not be loaded.');
          setItems([]);
          return;
        }
        setItems((data as Payment[]) ?? []);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const exportCsv = () => {
    if (!items) return;
    const escape = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const header = ['booking_ref', 'status', 'amount_inr', 'method', 'razorpay_order_id', 'razorpay_payment_id', 'refunded_amount', 'created_at'];
    const lines = items.map((p) =>
      [
        (p.bookings as unknown as { booking_ref?: string } | null)?.booking_ref ?? '',
        p.status, p.amount, p.method ?? '', p.razorpay_order_id,
        p.razorpay_payment_id ?? '', p.refunded_amount, p.created_at,
      ].map(escape).join(','),
    );
    const blob = new Blob([[header.join(','), ...lines].join('\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `riddhi-payments-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (items === null) return <PageLoader label="Loading payments" />;

  const captured = items.filter((p) => p.status === 'captured');
  const refunded = items.reduce((s, p) => s + Number(p.refunded_amount || 0), 0);
  const failed = items.filter((p) => p.status === 'failed').length;

  const q = search.trim().toLowerCase();
  const filtered = items.filter((p) => {
    if (q.length === 0) return true;
    const ref = (p.bookings as unknown as { booking_ref?: string } | null)?.booking_ref ?? '';
    return (
      ref.toLowerCase().includes(q) ||
      p.razorpay_order_id.toLowerCase().includes(q) ||
      (p.razorpay_payment_id ?? '').toLowerCase().includes(q) ||
      p.status.includes(q)
    );
  });

  return (
    <div className="space-y-5">
      <AdminHeader
        title="Payments"
        description="Razorpay transactions verified server-side."
        action={
          <button type="button" onClick={exportCsv} className="btn-outline !py-2">
            <Download size={15} aria-hidden /> Export CSV
          </button>
        }
      />

      {error && <Alert type="error">{error}</Alert>}

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-navy-100 bg-white p-5">
          <span className="mb-3 inline-flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-600 text-white">
            <IndianRupee size={18} aria-hidden />
          </span>
          <p className="font-display text-2xl font-bold text-navy-950">
            {formatINR(captured.reduce((s, p) => s + Number(p.amount), 0))}
          </p>
          <p className="text-xs font-medium uppercase tracking-wider text-navy-500">Captured revenue</p>
        </div>
        <div className="rounded-2xl border border-navy-100 bg-white p-5">
          <p className="font-display text-2xl font-bold text-navy-950">{formatINR(refunded)}</p>
          <p className="text-xs font-medium uppercase tracking-wider text-navy-500">Refunded</p>
        </div>
        <div className="rounded-2xl border border-navy-100 bg-white p-5">
          <p className="font-display text-2xl font-bold text-navy-950">{failed}</p>
          <p className="text-xs font-medium uppercase tracking-wider text-navy-500">Failed attempts</p>
        </div>
      </div>

      <div className="flex items-center gap-2 rounded-lg border border-navy-200 bg-white px-3 py-2.5">
        <Search size={16} className="text-navy-500" aria-hidden />
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search by reference, order or payment ID"
          aria-label="Search payments"
          className="w-full bg-transparent text-sm placeholder:text-navy-500 focus:outline-none"
        />
      </div>

      {filtered.length === 0 ? (
        <EmptyState title="No payments found" description="Transactions appear here after the first booking." />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-navy-100 bg-white">
          <div className="hidden border-b border-navy-100 bg-navy-50/60 px-5 py-3 text-xs font-bold uppercase tracking-wider text-navy-500 sm:grid sm:grid-cols-[1fr_110px_140px_1fr_110px]">
            <span>Booking</span>
            <span>Amount</span>
            <span>Status</span>
            <span>Razorpay IDs</span>
            <span>Date</span>
          </div>

          {filtered.map((p) => (
            <div key={p.id} className="grid gap-2 border-b border-navy-50 px-5 py-3.5 last:border-0 hover:bg-navy-50/50 sm:grid-cols-[1fr_110px_140px_1fr_110px] sm:items-center">
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-navy-900">
                  {(p.bookings as unknown as { booking_ref?: string } | null)?.booking_ref ?? '—'}
                </p>
                <p className="truncate text-xs text-navy-500">
                  {(p.bookings as unknown as { customer_name?: string } | null)?.customer_name ?? ''}
                </p>
              </div>
              <span className="text-sm font-semibold text-navy-950">{formatINR(p.amount)}</span>
              <span>
                <StatusBadge status={p.status} />
                {p.method && <span className="ml-1.5 text-[10px] uppercase text-navy-500">{p.method}</span>}
              </span>
              <div className="min-w-0 text-[11px] text-navy-500">
                <p className="truncate">{p.razorpay_order_id}</p>
                <p className="truncate">{p.razorpay_payment_id ?? '—'}</p>
                {Number(p.refunded_amount) > 0 && (
                  <p className="text-purple-600">Refunded {formatINR(Number(p.refunded_amount))}</p>
                )}
              </div>
              <span className="text-xs text-navy-500">{formatDate(p.created_at)}</span>
            </div>
          ))}
        </div>
      )}

      <p className="text-xs text-navy-500">
        Amounts are reconciled against Razorpay's API and webhook signatures — status is never
        accepted from the browser. Filter: {statusLabel('all')} shows every transaction.
      </p>
    </div>
  );
}
