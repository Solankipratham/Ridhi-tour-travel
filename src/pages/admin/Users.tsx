import { useCallback, useEffect, useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { AdminHeader } from './AdminLayout';
import { formatDateTime } from '@/lib/utils';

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

export default function AdminUsers() {
  const [users, setUsers] = useState<UserRow[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [activity, setActivity] = useState<ActivityRow[]>([]);
  const [emails, setEmails] = useState<EmailRow[]>([]);
  const [search, setSearch] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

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
    const [activityRes, emailRes] = await Promise.all([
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
    ]);

    if (!activityRes.error) setActivity((activityRes.data ?? []) as ActivityRow[]);
    if (!emailRes.error) setEmails((emailRes.data ?? []) as EmailRow[]);
  }, []);

  const selected = useMemo(
    () => users.find((user) => user.id === selectedId) ?? null,
    [users, selectedId],
  );

  useEffect(() => {
    if (!selectedId) {
      setActivity([]);
      setEmails([]);
      return;
    }
    void loadDetail(selectedId);
  }, [selectedId, loadDetail]);

  const filtered = useMemo(() => {
    const needle = search.trim().toLowerCase();
    if (!needle) return users;
    return users.filter((user) => [user.full_name, user.email, user.phone]
      .some((value) => value?.toLowerCase().includes(needle)));
  }, [users, search]);

  return (
    <div className="space-y-5">
      <AdminHeader title="User accounts" description={`${users.length} registered users`} />
      {error && <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}

      <div className="grid gap-5 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
        <div className="rounded-2xl border border-line bg-white p-4 shadow-card">
          <div className="mb-4 flex items-center gap-2 rounded-lg border border-navy-200 px-3 py-2.5">
            <Search size={16} className="text-navy-500" aria-hidden />
            <input
              className="w-full bg-transparent text-sm focus:outline-none"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search users"
              aria-label="Search users"
            />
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
                        <p className="mt-1 text-xs text-navy-600">{item.event_type}</p>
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
