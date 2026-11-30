import { useEffect, useMemo, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { AdminHeader } from './AdminLayout';
import { formatDateTime } from '@/lib/utils';

interface ActivityRow {
  id: string;
  user_id: string;
  event_type: string;
  title: string;
  description: string | null;
  created_at: string;
}

const EVENTS = [
  'signup_started', 'otp_sent', 'email_verified', 'account_activated',
  'login', 'logout', 'profile_updated', 'booking_created', 'booking_updated',
  'booking_confirmed', 'booking_cancelled', 'enquiry_submitted',
  'query_reply_received', 'invoice_generated', 'email_sent', 'email_failed',
];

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
        .select('id, user_id, event_type, title, description, created_at')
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
            {filtered.map((row) => (
              <div key={row.id} className="grid gap-2 p-4 sm:grid-cols-[minmax(0,1fr)_auto]">
                <div>
                  <p className="font-medium text-navy-950">{row.title}</p>
                  <p className="mt-1 text-sm text-navy-600">{row.description || '—'}</p>
                  <p className="mt-1 text-xs text-navy-500">
                    {row.event_type.replaceAll('_', ' ')} · User {row.user_id.slice(0, 8)}
                  </p>
                </div>
                <p className="text-xs text-navy-500 sm:text-right">{formatDateTime(row.created_at)}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
