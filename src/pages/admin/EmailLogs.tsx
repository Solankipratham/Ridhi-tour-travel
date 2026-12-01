import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Ticket, MessageSquare, ExternalLink } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { AdminHeader } from './AdminLayout';
import { formatDateTime } from '@/lib/utils';

interface EmailLogRow {
  id: string;
  recipient_email: string;
  email_type: string;
  subject: string;
  status: string;
  error_message: string | null;
  provider_message_id: string | null;
  related_booking_id: string | null;
  related_trip_booking_id: string | null;
  related_enquiry_id: string | null;
  created_at: string;
  sent_at: string | null;
}

const TYPES = [
  'signup_otp', 'welcome', 'password_reset', 'security_alert',
  'booking_request_received', 'booking_received', 'booking_confirmed',
  'booking_updated', 'booking_cancelled', 'enquiry_received', 'enquiry_reply',
  'invoice', 'trip_reminder', 'admin_new_user', 'admin_new_booking', 'admin_new_enquiry',
  // auth flows + security + moderation (migration 0022)
  'invite', 'magic_link', 'email_change', 'reauthentication',
  'security_notification', 'admin_new_review',
];

export default function AdminEmailLogs() {
  const [rows, setRows] = useState<EmailLogRow[]>([]);
  const [status, setStatus] = useState('all');
  const [type, setType] = useState('all');
  const [search, setSearch] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const { data, error: err } = await supabase
        .from('email_delivery_logs')
        .select('id, recipient_email, email_type, subject, status, error_message, provider_message_id, related_booking_id, related_trip_booking_id, related_enquiry_id, created_at, sent_at')
        .order('created_at', { ascending: false })
        .limit(300);

      if (cancelled) return;
      if (err) setError(err.message);
      else setRows((data ?? []) as EmailLogRow[]);
      setLoading(false);
    })();
    return () => { cancelled = true; };
  }, []);

  const filtered = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return rows.filter((row) => {
      const matchesStatus = status === 'all' || row.status === status;
      const matchesType = type === 'all' || row.email_type === type;
      const matchesSearch = !needle
        || row.recipient_email.toLowerCase().includes(needle)
        || row.subject.toLowerCase().includes(needle)
        || (row.provider_message_id ?? '').toLowerCase().includes(needle);
      const created = new Date(row.created_at).getTime();
      const matchesFrom = !dateFrom || created >= new Date(`${dateFrom}T00:00:00`).getTime();
      const matchesTo = !dateTo || created <= new Date(`${dateTo}T23:59:59.999`).getTime();
      return matchesStatus && matchesType && matchesSearch && matchesFrom && matchesTo;
    });
  }, [rows, status, type, search, dateFrom, dateTo]);

  return (
    <div className="space-y-5">
      <AdminHeader title="Email logs" description="Delivery status for transactional, auth and admin notification emails." />
      {error && <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <select className="input" value={status} onChange={(change) => setStatus(change.target.value)} aria-label="Filter by status">
          <option value="all">All statuses</option>
          <option value="queued">Queued</option>
          <option value="sent">Sent</option>
          <option value="failed">Failed</option>
        </select>
        <select className="input" value={type} onChange={(change) => setType(change.target.value)} aria-label="Filter by email type">
          <option value="all">All types</option>
          {TYPES.map((item) => <option key={item} value={item}>{item.replaceAll('_', ' ')}</option>)}
        </select>
        <input
          className="input"
          value={search}
          onChange={(change) => setSearch(change.target.value)}
          placeholder="Search recipient, subject or message ID"
          aria-label="Search email logs"
        />
        <input className="input" type="date" value={dateFrom} onChange={(change) => setDateFrom(change.target.value)} aria-label="Sent from date" />
        <input className="input" type="date" value={dateTo} onChange={(change) => setDateTo(change.target.value)} aria-label="Sent to date" />
      </div>

      <div className="overflow-hidden rounded-2xl border border-line bg-white">
        {loading ? (
          <p className="p-8 text-center text-sm text-navy-500">Loading email logs…</p>
        ) : filtered.length === 0 ? (
          <p className="p-8 text-center text-sm text-navy-500">No email logs found.</p>
        ) : (
          <div className="divide-y divide-line">
            {filtered.map((row) => (
              <div key={row.id} className="grid gap-2 p-4 sm:grid-cols-[minmax(0,1fr)_auto]">
                <div>
                  <p className="font-medium text-navy-950">{row.subject}</p>
                  <p className="mt-1 text-sm text-navy-600">{row.recipient_email}</p>
                  <p className="mt-1 text-xs text-navy-500">
                    {row.email_type.replaceAll('_', ' ')}
                    {row.provider_message_id ? ` · ${row.provider_message_id}` : ''}
                  </p>
                  {(row.related_booking_id || row.related_trip_booking_id || row.related_enquiry_id) && (
                    <div className="mt-2 flex flex-wrap gap-2">
                      {row.related_booking_id && (
                        <Link
                          to="/admin/bookings"
                          className="inline-flex items-center gap-1 rounded-full border border-navy-200 bg-navy-50 px-2.5 py-1 text-[11px] font-bold text-navy-700 transition hover:border-navy-400"
                        >
                          <Ticket size={12} aria-hidden /> Booking
                          <ExternalLink size={10} aria-hidden />
                        </Link>
                      )}
                      {row.related_trip_booking_id && (
                        <Link
                          to="/admin/trip-bookings"
                          className="inline-flex items-center gap-1 rounded-full border border-navy-200 bg-navy-50 px-2.5 py-1 text-[11px] font-bold text-navy-700 transition hover:border-navy-400"
                        >
                          <Ticket size={12} aria-hidden /> Trip booking
                          <ExternalLink size={10} aria-hidden />
                        </Link>
                      )}
                      {row.related_enquiry_id && (
                        <Link
                          to="/admin/enquiries"
                          className="inline-flex items-center gap-1 rounded-full border border-navy-200 bg-navy-50 px-2.5 py-1 text-[11px] font-bold text-navy-700 transition hover:border-navy-400"
                        >
                          <MessageSquare size={12} aria-hidden /> Enquiry
                          <ExternalLink size={10} aria-hidden />
                        </Link>
                      )}
                    </div>
                  )}
                  {row.error_message && <p className="mt-1 text-xs text-red-700">{row.error_message}</p>}
                </div>
                <div className="sm:text-right">
                  <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                    row.status === 'sent' ? 'bg-emerald-50 text-emerald-700'
                      : row.status === 'failed' ? 'bg-red-50 text-red-700'
                        : 'bg-amber-50 text-amber-700'
                  }`}>{row.status}</span>
                  <p className="mt-2 text-xs text-navy-500">{formatDateTime(row.sent_at ?? row.created_at)}</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
