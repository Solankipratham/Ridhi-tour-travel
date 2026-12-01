import { useCallback, useEffect, useMemo, useState } from 'react';
import { Search, UserPlus, Mail, CalendarClock, X } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { AdminHeader } from './AdminLayout';
import { formatDateTime } from '@/lib/utils';
import { emailSchema } from '@/lib/validation';

interface UserRow {
  id: string;
  full_name: string;
  email: string | null;
  phone: string | null;
  email_verified: boolean;
  phone_verified: boolean;
  notification_pref: string;
  marketing_opt_in: boolean;
  created_at: string;
  last_login_at: string | null;
}

interface ActivityRow {
  id: string;
  event_type: string;
  title: string;
  description: string | null;
  created_at: string;
}

interface EmailRow {
  id: string;
  email_type: string;
  recipient_email: string;
  status: string;
  subject: string;
  created_at: string;
}

interface Summary {
  packageBookings: number;
  tripBookings: number;
  enquiries: number;
  lastBookingAt: string | null;
}

type FilterKey = 'all' | 'verified' | 'pending' | 'recent';

const FILTERS: Array<{ key: FilterKey; label: string }> = [
  { key: 'all', label: 'All' },
  { key: 'verified', label: 'Verified' },
  { key: 'pending', label: 'Pending' },
  { key: 'recent', label: 'Last 30 days' },
];

export default function AdminUsers() {
  const [users, setUsers] = useState<UserRow[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [activity, setActivity] = useState<ActivityRow[]>([]);
  const [emails, setEmails] = useState<EmailRow[]>([]);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<FilterKey>('all');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  // Invite dialog state
  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteName, setInviteName] = useState('');
  const [inviteNote, setInviteNote] = useState('');
  const [inviteError, setInviteError] = useState('');
  const [inviteBusy, setInviteBusy] = useState(false);
  const [inviteSuccess, setInviteSuccess] = useState('');

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const { data, error: err } = await supabase
        .from('profiles')
        .select('id, full_name, email, phone, email_verified, phone_verified, notification_pref, marketing_opt_in, created_at, last_login_at')
        .order('created_at', { ascending: false })
        .limit(500);

      if (cancelled) return;
      if (err) setError(err.message);
      else setUsers((data ?? []) as UserRow[]);
      setLoading(false);
    })();
    return () => { cancelled = true; };
  }, []);

  const loadDetail = useCallback(async (userId: string) => {
    const [activityRes, emailRes, bookingCount, tripCount, enquiryCount, lastBooking] = await Promise.all([
      supabase
        .from('user_activity')
        .select('id, event_type, title, description, created_at')
        .eq('user_id', userId)
        .order('created_at', { ascending: false })
        .limit(50),
      supabase
        .from('email_delivery_logs')
        .select('id, email_type, recipient_email, status, subject, created_at')
        .eq('recipient_user_id', userId)
        .order('created_at', { ascending: false })
        .limit(50),
      supabase
        .from('bookings')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', userId),
      supabase
        .from('trip_bookings')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', userId),
      supabase
        .from('enquiries')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', userId),
      supabase
        .from('bookings')
        .select('created_at')
        .eq('user_id', userId)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle(),
    ]);

    if (!activityRes.error) setActivity((activityRes.data ?? []) as ActivityRow[]);
    if (!emailRes.error) setEmails((emailRes.data ?? []) as EmailRow[]);

    setSummary({
      packageBookings: bookingCount.count ?? 0,
      tripBookings: tripCount.count ?? 0,
      enquiries: enquiryCount.count ?? 0,
      lastBookingAt: (lastBooking.data as { created_at: string } | null)?.created_at ?? null,
    });
  }, []);

  const selected = useMemo(
    () => users.find((user) => user.id === selectedId) ?? null,
    [users, selectedId],
  );

  useEffect(() => {
    if (!selectedId) {
      setActivity([]);
      setEmails([]);
      setSummary(null);
      return;
    }
    void loadDetail(selectedId);
  }, [selectedId, loadDetail]);

  const filtered = useMemo(() => {
    const needle = search.trim().toLowerCase();
    const cutoff = Date.now() - 30 * 24 * 60 * 60 * 1000;
    return users.filter((user) => {
      const matchesSearch = !needle || [user.full_name, user.email, user.phone]
        .some((value) => value?.toLowerCase().includes(needle));
      if (!matchesSearch) return false;
      if (filter === 'verified') return user.email_verified;
      if (filter === 'pending') return !user.email_verified;
      if (filter === 'recent') return new Date(user.created_at).getTime() >= cutoff;
      return true;
    });
  }, [users, search, filter]);

  const stats = useMemo(() => {
    const verified = users.filter((u) => u.email_verified).length;
    return {
      total: users.length,
      verified,
      pending: users.length - verified,
    };
  }, [users]);

  const submitInvite = async () => {
    setInviteError('');
    setInviteSuccess('');

    const parsed = emailSchema.safeParse(inviteEmail);
    if (!parsed.success) {
      setInviteError('Enter a valid email address.');
      return;
    }
    if (users.some((u) => u.email?.toLowerCase() === parsed.data)) {
      setInviteError('That email already belongs to a registered user.');
      return;
    }

    setInviteBusy(true);
    try {
      const { data: session } = await supabase.auth.getSession();
      const token = session?.session?.access_token;
      if (!token) {
        setInviteError('Session expired — sign in again.');
        return;
      }

      const res = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/admin-invite-user`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
          apikey: import.meta.env.VITE_SUPABASE_ANON_KEY,
        },
        body: JSON.stringify({
          email: parsed.data,
          fullName: inviteName.trim(),
          message: inviteNote.trim(),
        }),
      });

      const payload = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (!res.ok) {
        setInviteError(String(payload.error ?? 'Unable to send the invitation.'));
        return;
      }

      setInviteSuccess(`Invitation sent to ${parsed.data}. They set their own password when they accept.`);
      setInviteEmail('');
      setInviteName('');
      setInviteNote('');
      window.setTimeout(() => { setInviteOpen(false); setInviteSuccess(''); }, 2200);
    } catch {
      setInviteError('Unable to send the invitation. Please try again.');
    } finally {
      setInviteBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <AdminHeader title="User accounts" description={`${stats.total} registered users`} />

      {error && <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}

      {/* Summary + invite */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex flex-wrap gap-2 text-xs font-semibold">
          <span className="rounded-full bg-navy-50 px-3 py-1.5 text-navy-700">{stats.total} total</span>
          <span className="rounded-full bg-emerald-50 px-3 py-1.5 text-emerald-700">{stats.verified} verified</span>
          <span className="rounded-full bg-amber-50 px-3 py-1.5 text-amber-700">{stats.pending} pending</span>
        </div>
        <button
          type="button"
          onClick={() => { setInviteOpen(true); setInviteError(''); setInviteSuccess(''); }}
          className="ml-auto inline-flex items-center gap-1.5 rounded-lg bg-navy-950 px-3.5 py-2 text-xs font-bold text-white transition hover:bg-navy-800"
        >
          <UserPlus size={14} aria-hidden /> Invite user
        </button>
      </div>

      {/* Invite dialog */}
      {inviteOpen && (
        <div className="rounded-2xl border border-gold-300 bg-white p-5 shadow-card" role="dialog" aria-label="Invite a user">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-display text-lg font-semibold text-navy-950">Invite a user</h2>
            <button type="button" onClick={() => setInviteOpen(false)} aria-label="Close invite dialog" className="text-navy-400 hover:text-navy-700">
              <X size={18} aria-hidden />
            </button>
          </div>
          <p className="mb-4 text-sm text-navy-600">
            Supabase Auth emails a single-use invitation link. The invited person chooses their own
            password — roles are never assigned from this screen.
          </p>

          {inviteError && <div className="mb-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{inviteError}</div>}
          {inviteSuccess && <div className="mb-3 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700">{inviteSuccess}</div>}

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="invite-email" className="label">Email address *</label>
              <input
                id="invite-email"
                type="email"
                className="input"
                placeholder="person@example.com"
                maxLength={254}
                value={inviteEmail}
                onChange={(e) => { setInviteEmail(e.target.value); setInviteError(''); }}
                required
              />
            </div>
            <div>
              <label htmlFor="invite-name" className="label">Full name (optional)</label>
              <input
                id="invite-name"
                type="text"
                className="input"
                placeholder="Full name"
                maxLength={120}
                value={inviteName}
                onChange={(e) => setInviteName(e.target.value)}
              />
            </div>
          </div>
          <div className="mt-3">
            <label htmlFor="invite-note" className="label">Personal note (optional)</label>
            <textarea
              id="invite-note"
              rows={2}
              className="input resize-y"
              maxLength={500}
              placeholder="Included in the invitation email."
              value={inviteNote}
              onChange={(e) => setInviteNote(e.target.value)}
            />
          </div>

          <div className="mt-4 flex gap-2">
            <button
              type="button"
              onClick={() => void submitInvite()}
              disabled={inviteBusy || !inviteEmail.trim()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-navy-950 px-4 py-2 text-xs font-bold text-white transition hover:bg-navy-800 disabled:opacity-60"
            >
              <Mail size={14} aria-hidden /> {inviteBusy ? 'Sending…' : 'Send invitation'}
            </button>
            <button
              type="button"
              onClick={() => setInviteOpen(false)}
              className="rounded-lg border border-navy-200 px-4 py-2 text-xs font-bold text-navy-600 hover:bg-navy-50"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
        <div className="rounded-2xl border border-line bg-white p-4 shadow-card">
          <div className="mb-3 flex items-center gap-2 rounded-lg border border-navy-200 px-3 py-2.5">
            <Search size={16} className="text-navy-500" aria-hidden />
            <input
              className="w-full bg-transparent text-sm focus:outline-none"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search users"
              aria-label="Search users"
            />
          </div>

          <div className="mb-3 flex flex-wrap gap-1.5">
            {FILTERS.map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => setFilter(item.key)}
                aria-pressed={filter === item.key}
                className={`rounded-full px-3 py-1 text-[11px] font-bold transition ${
                  filter === item.key ? 'bg-navy-950 text-white' : 'bg-navy-50 text-navy-600 hover:bg-navy-100'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          {loading ? (
            <p className="py-8 text-center text-sm text-navy-500">Loading users…</p>
          ) : filtered.length === 0 ? (
            <p className="py-8 text-center text-sm text-navy-500">No users found.</p>
          ) : (
            <div className="max-h-[65vh] space-y-2 overflow-y-auto pr-1">
              {filtered.map((user) => (
                <button
                  type="button"
                  key={user.id}
                  onClick={() => setSelectedId(user.id)}
                  className={`w-full rounded-xl border p-3 text-left transition ${
                    selectedId === user.id ? 'border-navy-300 bg-navy-50' : 'border-line hover:bg-navy-50/50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-navy-950">{user.full_name || 'Unnamed user'}</span>
                    <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                      user.email_verified ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'
                    }`}>
                      {user.email_verified ? 'Verified' : 'Pending'}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-navy-500">{user.email || user.phone || '—'}</p>
                  <p className="mt-1 text-xs text-navy-500">Joined {formatDateTime(user.created_at)}</p>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-line bg-white p-5 shadow-card">
          {!selected ? (
            <p className="py-16 text-center text-sm text-navy-500">Select a user to view their details.</p>
          ) : (
            <div className="space-y-6">
              <div className="border-b border-line pb-4">
                <h2 className="font-display text-xl font-semibold text-navy-950">{selected.full_name || 'Unnamed user'}</h2>
                <div className="mt-2 grid gap-1 text-sm text-navy-600">
                  <span>Email: {selected.email || '—'}</span>
                  <span>Phone: {selected.phone || '—'}</span>
                  <span>Email verified: {selected.email_verified ? 'Yes' : 'No'}</span>
                  <span>Phone verified: {selected.phone_verified ? 'Yes' : 'No'}</span>
                  <span>Notifications: {selected.notification_pref}</span>
                  <span>Marketing opt-in: {selected.marketing_opt_in ? 'Yes' : 'No'}</span>
                  <span>Account created: {formatDateTime(selected.created_at)}</span>
                  <span>Last login: {selected.last_login_at ? formatDateTime(selected.last_login_at) : '—'}</span>
                </div>
              </div>

              {summary && (
                <section>
                  <h3 className="mb-3 text-sm font-semibold text-navy-900">Booking &amp; enquiry summary</h3>
                  <div className="grid grid-cols-3 gap-2 text-center">
                    <div className="rounded-xl border border-line bg-navy-50/60 px-2 py-3">
                      <p className="font-display text-xl font-bold text-navy-950">{summary.packageBookings}</p>
                      <p className="mt-0.5 text-[11px] text-navy-500">Package trips</p>
                    </div>
                    <div className="rounded-xl border border-line bg-navy-50/60 px-2 py-3">
                      <p className="font-display text-xl font-bold text-navy-950">{summary.tripBookings}</p>
                      <p className="mt-0.5 text-[11px] text-navy-500">Ground trips</p>
                    </div>
                    <div className="rounded-xl border border-line bg-navy-50/60 px-2 py-3">
                      <p className="font-display text-xl font-bold text-navy-950">{summary.enquiries}</p>
                      <p className="mt-0.5 text-[11px] text-navy-500">Enquiries</p>
                    </div>
                  </div>
                  <p className="mt-2 flex items-center gap-1.5 text-xs text-navy-500">
                    <CalendarClock size={13} aria-hidden />
                    Last booking: {summary.lastBookingAt ? formatDateTime(summary.lastBookingAt) : 'None yet'}
                  </p>
                </section>
              )}

              <section>
                <h3 className="mb-3 text-sm font-semibold text-navy-900">Account activity</h3>
                {activity.length === 0 ? (
                  <p className="text-sm text-navy-500">No activity recorded.</p>
                ) : (
                  <div className="space-y-2">
                    {activity.map((item) => (
                      <div key={item.id} className="rounded-xl border border-line bg-navy-50/50 p-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-sm font-medium text-navy-900">{item.title}</span>
                          <span className="text-xs text-navy-500">{formatDateTime(item.created_at)}</span>
                        </div>
                        <p className="mt-1 text-xs text-navy-500">{item.event_type}</p>
                        {item.description && <p className="mt-1 text-sm text-navy-700">{item.description}</p>}
                      </div>
                    ))}
                  </div>
                )}
              </section>

              <section>
                <h3 className="mb-3 text-sm font-semibold text-navy-900">Recent emails</h3>
                {emails.length === 0 ? (
                  <p className="text-sm text-navy-500">No emails recorded.</p>
                ) : (
                  <div className="space-y-2">
                    {emails.map((item) => (
                      <div key={item.id} className="rounded-xl border border-line p-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-sm font-medium text-navy-900">{item.subject}</span>
                          <span className={`text-xs font-bold ${
                            item.status === 'sent' ? 'text-emerald-700' : item.status === 'failed' ? 'text-red-700' : 'text-amber-700'
                          }`}>{item.status}</span>
                        </div>
                        <p className="mt-1 text-xs text-navy-500">{item.email_type} · {formatDateTime(item.created_at)}</p>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
