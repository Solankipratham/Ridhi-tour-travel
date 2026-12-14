import { useEffect, useMemo, useState } from 'react';
import { Search, BadgeCheck, AlertCircle, Mail, Phone, ShieldAlert, Trash2, X, Users, UserCheck, UserX, Chrome } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import type { Profile, Booking } from '@/types';
import { Alert, PageLoader, EmptyState, StatusBadge } from '@/components/ui';
import { formatINR, formatDate, formatDateTime } from '@/lib/utils';
import { permanentlyDeleteCustomer } from '@/lib/admin';
import { AdminHeader } from './AdminLayout';

interface CustomerRow extends Profile {
  bookings?: Array<Pick<Booking, 'id' | 'booking_ref' | 'status' | 'amount'>> | null;
}

const DELETE_CONFIRMATION = 'DELETE';

export default function AdminCustomers() {
  const [items, setItems] = useState<CustomerRow[] | null>(null);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [expanded, setExpanded] = useState<string | null>(null);
  const [notice, setNotice] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<CustomerRow | null>(null);
  const [deleteConfirmation, setDeleteConfirmation] = useState('');
  const [deleteError, setDeleteError] = useState('');
  const [deleteBusy, setDeleteBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [profilesRes, bookingsRes] = await Promise.all([
        supabase.from('profiles').select('*').order('created_at', { ascending: false }).limit(500),
        supabase.from('bookings').select('id, booking_ref, status, amount, user_id').order('created_at', { ascending: false }).limit(2000),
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
        list.push({ id: booking.id, booking_ref: booking.booking_ref, status: booking.status, amount: booking.amount });
        bookingsByUser.set(booking.user_id, list);
      }

      const customers = ((profilesRes.data ?? []) as Profile[]).map((profile) => ({
        ...profile,
        bookings: bookingsByUser.get(profile.id) ?? [],
      }));
      setItems(customers);
    })();
    return () => { cancelled = true; };
  }, []);

  const stats = useMemo(() => {
    const list = items ?? [];
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
    return {
      total: list.length,
      verified: list.filter((c) => c.email_verified).length,
      unverified: list.filter((c) => !c.email_verified).length,
      google: list.filter((c) => (c.auth_provider ?? '').toLowerCase() === 'google').length,
      email: list.filter((c) => (c.auth_provider ?? 'email').toLowerCase() !== 'google').length,
      newToday: list.filter((c) => new Date(c.created_at).getTime() >= startOfToday).length,
      newMonth: list.filter((c) => new Date(c.created_at).getTime() >= startOfMonth).length,
    };
  }, [items]);

  const openDeleteDialog = (customer: CustomerRow) => { setDeleteTarget(customer); setDeleteConfirmation(''); setDeleteError(''); setNotice(''); };
  const closeDeleteDialog = () => { if (deleteBusy) return; setDeleteTarget(null); setDeleteConfirmation(''); setDeleteError(''); };

  const confirmPermanentDelete = async () => {
    const target = deleteTarget;
    if (!target || deleteConfirmation !== DELETE_CONFIRMATION) return;
    setDeleteBusy(true); setDeleteError('');
    const result = await permanentlyDeleteCustomer(target.id);
    if (!result.ok) { setDeleteError(result.error ?? 'Unable to delete this customer.'); setDeleteBusy(false); return; }
    setItems((current) => current?.filter((customer) => customer.id !== target.id) ?? current);
    setExpanded((current) => (current === target.id ? null : current));
    setNotice(`${target.full_name || target.email || 'Customer'} was permanently deleted. The same email address can be used for a new registration.`);
    setDeleteTarget(null); setDeleteConfirmation(''); setDeleteBusy(false);
  };

  if (items === null) return <PageLoader label="Loading customers" />;

  const q = search.trim().toLowerCase();
  const filtered = items.filter((c) =>
    q.length === 0 ||
    c.full_name.toLowerCase().includes(q) ||
    (c.email ?? '').toLowerCase().includes(q) ||
    (c.phone ?? '').includes(q) ||
    (c.clerk_user_id ?? '').toLowerCase().includes(q)
  );

  return (
    <div className="space-y-5">
      <AdminHeader title="Customer Management" description={`${items.length} registered customers`} />

      {error && <Alert type="error">{error}</Alert>}
      {notice && <Alert type="success">{notice}</Alert>}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { label: 'Total Registered Users', value: stats.total, icon: Users },
          { label: 'Verified Users', value: stats.verified, icon: UserCheck },
          { label: 'Unverified Users', value: stats.unverified, icon: UserX },
          { label: 'Google Login Users', value: stats.google, icon: Chrome },
          { label: 'Email Login Users', value: stats.email, icon: Mail },
          { label: 'New Users Today', value: stats.newToday, icon: BadgeCheck },
          { label: 'New Users This Month', value: stats.newMonth, icon: BadgeCheck },
        ].map((card) => (
          <div key={card.label} className="rounded-2xl border border-navy-100 bg-white p-4 shadow-sm">
            <div className="flex items-center justify-between gap-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-navy-500">{card.label}</p>
              <card.icon size={16} className="text-gold-600" aria-hidden />
            </div>
            <p className="mt-2 font-display text-2xl font-semibold text-navy-950">{card.value}</p>
          </div>
        ))}
      </div>

      {deleteTarget && (
        <div role="dialog" aria-modal="true" aria-labelledby="delete-customer-title" className="rounded-2xl border border-red-200 bg-white p-5 shadow-card">
          <div className="mb-3 flex items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-red-50 text-red-600"><ShieldAlert size={20} aria-hidden /></span>
              <div>
                <h2 id="delete-customer-title" className="font-display text-lg font-semibold text-navy-950">Permanently delete customer</h2>
                <p className="mt-1 text-sm text-navy-600">
                  This removes the account for <strong>{deleteTarget.full_name || deleteTarget.email || deleteTarget.id}</strong>
                  {deleteTarget.email ? ` (${deleteTarget.email})` : ''}. Booking history is retained.
                </p>
              </div>
            </div>
            <button type="button" onClick={closeDeleteDialog} disabled={deleteBusy} aria-label="Close delete dialog" className="rounded-lg p-1 text-navy-400 hover:bg-navy-50 hover:text-navy-700 disabled:opacity-50"><X size={18} aria-hidden /></button>
          </div>
          {deleteError && <Alert type="error">{deleteError}</Alert>}
          <div className="mt-3 grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
            <div>
              <label htmlFor="delete-customer-confirmation" className="label">Type <span className="font-mono text-red-600">{DELETE_CONFIRMATION}</span> to confirm</label>
              <input id="delete-customer-confirmation" type="text" className="input" autoComplete="off" value={deleteConfirmation} onChange={(event) => setDeleteConfirmation(event.target.value)} disabled={deleteBusy} placeholder={DELETE_CONFIRMATION} />
            </div>
            <div className="flex gap-2">
              <button type="button" onClick={closeDeleteDialog} disabled={deleteBusy} className="rounded-lg border border-navy-200 px-4 py-2 text-xs font-bold text-navy-600 hover:bg-navy-50 disabled:opacity-60">Cancel</button>
              <button type="button" onClick={() => void confirmPermanentDelete()} disabled={deleteBusy || deleteConfirmation !== DELETE_CONFIRMATION} className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-4 py-2 text-xs font-bold text-white transition hover:bg-red-700 disabled:opacity-50">
                <Trash2 size={14} aria-hidden /> {deleteBusy ? 'Deleting...' : 'Delete permanently'}
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="flex items-center gap-2 rounded-lg border border-navy-200 bg-white px-3 py-2.5">
        <Search size={16} className="text-navy-500" aria-hidden />
        <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search by name, email, phone, or Clerk ID" aria-label="Search customers" className="w-full bg-transparent text-sm placeholder:text-navy-500 focus:outline-none" />
      </div>

      {filtered.length === 0 ? (
        <EmptyState title="No customers found" description="Try a different search term." />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-navy-100 bg-white">
          <div className="hidden border-b border-navy-100 bg-navy-50/60 px-5 py-3 text-[11px] font-bold uppercase tracking-wider text-navy-500 xl:grid xl:grid-cols-[1.2fr_1.1fr_120px_110px_120px_90px_100px]">
            <span>Customer</span><span>Contact</span><span>Provider</span><span>Verification</span><span>Last login</span><span>Bookings</span><span>Status</span>
          </div>

          {filtered.map((c) => {
            const bookings = c.bookings ?? [];
            const total = bookings.reduce((s, b) => s + Number(b.amount), 0);
            const isOpen = expanded === c.id;
            const provider = (c.auth_provider ?? 'email').toLowerCase() === 'google' ? 'Google' : 'Email';
            return (
              <div key={c.id} className="border-b border-navy-50 last:border-0">
                <button type="button" onClick={() => setExpanded(isOpen ? null : c.id)} className="grid w-full gap-2 px-5 py-3.5 text-left hover:bg-navy-50/50 xl:grid-cols-[1.2fr_1.1fr_120px_110px_120px_90px_100px] xl:items-center" aria-expanded={isOpen}>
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
                    <p className="flex items-center gap-1.5 truncate text-xs text-navy-600"><Mail size={12} className={c.email_verified ? 'text-emerald-500' : 'text-navy-300'} aria-hidden /><span className="truncate">{c.email ?? '—'}</span></p>
                    <p className="flex items-center gap-1.5 truncate text-xs text-navy-600"><Phone size={12} className={c.phone_verified ? 'text-emerald-500' : 'text-navy-300'} aria-hidden /><span className="truncate">{c.phone ?? '—'}</span></p>
                  </div>

                  <span className="text-xs font-semibold text-navy-700">{provider}</span>
                  <span className={`inline-flex w-fit items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold ${c.email_verified ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}`}>
                    {c.email_verified ? <BadgeCheck size={12} aria-hidden /> : <AlertCircle size={12} aria-hidden />} {c.email_verified ? 'Verified' : 'Unverified'}
                  </span>
                  <span className="text-xs text-navy-500">{c.last_login_at ? formatDateTime(c.last_login_at) : '—'}</span>
                  <span className="text-sm font-semibold text-navy-900">{bookings.length}</span>
                  <span className={`text-xs font-semibold ${(c.account_status ?? 'active') === 'active' ? 'text-emerald-700' : 'text-red-600'}`}>{c.account_status ?? 'active'}</span>
                </button>

                {isOpen && (
                  <div className="border-t border-navy-100 bg-navy-50/50 px-5 py-4">
                    <div className="grid gap-4 lg:grid-cols-2">
                      <div>
                        <p className="mb-2 text-xs font-bold uppercase tracking-wider text-navy-500">Customer details</p>
                        <dl className="space-y-1.5 text-sm">
                          <div className="flex gap-2"><dt className="w-32 shrink-0 text-navy-500">Customer ID</dt><dd className="break-all font-mono text-xs text-navy-700">{c.id}</dd></div>
                          <div className="flex gap-2"><dt className="w-32 shrink-0 text-navy-500">Clerk User ID</dt><dd className="break-all font-mono text-xs text-navy-700">{c.clerk_user_id ?? '—'}</dd></div>
                          <div className="flex gap-2"><dt className="w-32 shrink-0 text-navy-500">Name</dt><dd className="text-navy-800">{c.full_name || '—'}</dd></div>
                          <div className="flex gap-2"><dt className="w-32 shrink-0 text-navy-500">Email</dt><dd className="text-navy-800">{c.email ?? '—'}</dd></div>
                          <div className="flex gap-2"><dt className="w-32 shrink-0 text-navy-500">Phone</dt><dd className="text-navy-800">{c.phone ?? '—'}</dd></div>
                          <div className="flex gap-2"><dt className="w-32 shrink-0 text-navy-500">Provider</dt><dd className="text-navy-800">{provider}</dd></div>
                          <div className="flex gap-2"><dt className="w-32 shrink-0 text-navy-500">Registered</dt><dd className="text-navy-800">{formatDateTime(c.created_at)}</dd></div>
                          <div className="flex gap-2"><dt className="w-32 shrink-0 text-navy-500">Last login</dt><dd className="text-navy-800">{c.last_login_at ? formatDateTime(c.last_login_at) : '—'}</dd></div>
                          <div className="flex gap-2"><dt className="w-32 shrink-0 text-navy-500">Total value</dt><dd className="font-semibold text-navy-900">{formatINR(total)}</dd></div>
                        </dl>
                      </div>
                      <div>
                        <p className="mb-2 text-xs font-bold uppercase tracking-wider text-navy-500">Booking history</p>
                        {bookings.length === 0 ? (
                          <p className="text-sm text-navy-500">No bookings yet.</p>
                        ) : (
                          <ul className="space-y-1.5">
                            {bookings.map((b) => (
                              <li key={b.id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
                                <span className="text-navy-700"><span className="font-semibold text-gold-700">{b.booking_ref}</span> · {formatINR(b.amount)}</span>
                                <StatusBadge status={b.status} />
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    </div>
                    <div className="mt-3 flex flex-wrap items-center justify-end gap-3 border-t border-navy-100 pt-3">
                      <button type="button" onClick={() => openDeleteDialog(c)} className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3 py-1.5 text-xs font-bold text-red-600 transition hover:bg-red-50">
                        <Trash2 size={13} aria-hidden /> Delete customer
                      </button>
                    </div>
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
