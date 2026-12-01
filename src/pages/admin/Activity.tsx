import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Ticket, MessageSquare, ExternalLink } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { AdminHeader } from './AdminLayout';
import { formatDateTime } from '@/lib/utils';

interface ActivityRow {
  id: string;
  user_id: string;
  event_type: string;
  title: string;
  description: string | null;
  related_booking_id: string | null;
  related_trip_booking_id: string | null;
  related_enquiry_id: string | null;
  created_at: string;
}

const EVENTS = [
  'signup_started', 'otp_sent', 'email_verified', 'account_activated',
  'login', 'logout', 'profile_updated', 'booking_created', 'booking_updated',
  'booking_confirmed', 'booking_cancelled', 'enquiry_submitted',
  'query_reply_received', 'invoice_generated', 'email_sent', 'email_failed',
  // invites + security events (migration 0022)
  'invite_sent', 'invitation_accepted', 'password_changed',
  'email_change_requested', 'email_changed', 'phone_changed',
  'identity_linked', 'identity_unlinked', 'mfa_factor_added',
  'mfa_factor_removed', 'reauthentication',
];

/** Visual grouping for the timeline — colour alone never carries meaning. */
const EVENT_BADGES = {
  security: {
    label: 'Security',
    className: 'bg-red-50 text-red-700 border-red-100',
  },
  auth: {
    label: 'Auth',
    className: 'bg-indigo-50 text-indigo-700 border-indigo-100',
  },
  booking: {
    label: 'Booking',
    className: 'bg-emerald-50 text-emerald-700 border-emerald-100',
  },
  enquiry: {
    label: 'Enquiry',
    className: 'bg-sky-50 text-sky-700 border-sky-100',
  },
  email: {
    label: 'Email',
    className: 'bg-amber-50 text-amber-700 border-amber-100',
  },
  profile: {
    label: 'Profile',
    className: 'bg-navy-50 text-navy-700 border-navy-100',
  },
} as const;

const SECURITY_EVENTS = new Set([
  'password_changed', 'email_change_requested', 'email_changed', 'phone_changed',
  'identity_linked', 'identity_unlinked', 'mfa_factor_added', 'mfa_factor_removed',
  'reauthentication',
]);
const AUTH_EVENTS = new Set(['signup_started', 'otp_sent', 'email_verified', 'account_activated', 'login', 'logout', 'invite_sent', 'invitation_accepted']);
const BOOKING_EVENTS = new Set(['booking_created', 'booking_updated', 'booking_confirmed', 'booking_cancelled', 'invoice_generated']);
const ENQUIRY_EVENTS = new Set(['enquiry_submitted', 'query_reply_received']);
const EMAIL_EVENTS = new Set(['email_sent', 'email_failed']);

function badgeFor(eventType: string) {
  if (SECURITY_EVENTS.has(eventType)) return EVENT_BADGES.security;
  if (AUTH_EVENTS.has(eventType)) return EVENT_BADGES.auth;
  if (BOOKING_EVENTS.has(eventType)) return EVENT_BADGES.booking;
  if (ENQUIRY_EVENTS.has(eventType)) return EVENT_BADGES.enquiry;
  if (EMAIL_EVENTS.has(eventType)) return EVENT_BADGES.email;
  return EVENT_BADGES.profile;
}

export default function AdminActivity() {
  const [rows, setRows] = useState<ActivityRow[]>([]);
  const [event, setEvent] = useState('all');
  const [search, setSearch] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const { data, error: err } = await supabase
        .from('user_activity')
        .select('id, user_id, event_type, title, description, related_booking_id, related_trip_booking_id, related_enquiry_id, created_at')
        .order('created_at', { ascending: false })
        .limit(300);

      if (cancelled) return;
      if (err) setError(err.message);
      else setRows((data ?? []) as ActivityRow[]);
      setLoading(false);
    })();
    return () => { cancelled = true; };
  }, []);

  const filtered = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return rows.filter((row) => {
      const matchesEvent = event === 'all' || row.event_type === event;
      const matchesSearch = !needle
        || row.user_id.toLowerCase().includes(needle)
        || row.title.toLowerCase().includes(needle)
        || (row.description ?? '').toLowerCase().includes(needle);
      return matchesEvent && matchesSearch;
    });
  }, [rows, event, search]);

  return (
    <div className="space-y-5">
      <AdminHeader title="Activity timeline" description="Account, booking and email events across all users." />
      {error && <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}

      <div className="grid gap-3 sm:grid-cols-2">
        <select className="input" value={event} onChange={(change) => setEvent(change.target.value)} aria-label="Filter by event">
          <option value="all">All events</option>
          {EVENTS.map((item) => <option key={item} value={item}>{item.replaceAll('_', ' ')}</option>)}
        </select>
        <input
          className="input"
          value={search}
          onChange={(change) => setSearch(change.target.value)}
          placeholder="Search title, description or user ID"
          aria-label="Search activity"
        />
      </div>

      <div className="overflow-hidden rounded-2xl border border-line bg-white">
        {loading ? (
          <p className="p-8 text-center text-sm text-navy-500">Loading activity…</p>
        ) : filtered.length === 0 ? (
          <p className="p-8 text-center text-sm text-navy-500">No activity found.</p>
        ) : (
          <div className="divide-y divide-line">
            {filtered.map((row) => {
              const badge = badgeFor(row.event_type);
              return (
                <div key={row.id} className="grid gap-2 p-4 sm:grid-cols-[minmax(0,1fr)_auto]">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`rounded-full border px-2 py-0.5 text-[11px] font-bold ${badge.className}`}>
                        {badge.label}
                      </span>
                      <span className="font-medium text-navy-950">{row.title}</span>
                    </div>
                    <p className="mt-1 text-sm text-navy-600">{row.description || '—'}</p>
                    <p className="mt-1 text-xs text-navy-500">
                      {row.event_type.replaceAll('_', ' ')} · User {row.user_id.slice(0, 8)}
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
                  </div>
                  <p className="text-xs text-navy-500 sm:text-right">{formatDateTime(row.created_at)}</p>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
