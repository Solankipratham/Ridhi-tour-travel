import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { requestEmail } from '@/lib/email';
import { formatDateTime } from '@/lib/utils';

interface EnquiryRow {
  id: string;
  name: string;
  phone: string;
  email: string | null;
  destination: string | null;
  message: string;
  handled: boolean;
  status: string;
  reply_text: string | null;
  replied_at: string | null;
  internal_notes: string | null;
  created_at: string;
}

interface ReplyRow {
  id: string;
  body: string;
  created_at: string;
}

const SELECT = 'id, name, phone, email, destination, message, handled, status, reply_text, replied_at, internal_notes, created_at';

/** Matches the `enquiries_status_valid` CHECK constraint (migration 0018). */
const STATUSES = ['new', 'replied', 'handled', 'closed'] as const;

function csvCell(value: unknown): string {
  return `"${String(value ?? '').replace(/"/g, '""')}"`;
}

export default function AdminEnquiries() {
  const [rows, setRows] = useState<EnquiryRow[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [replies, setReplies] = useState<ReplyRow[]>([]);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [reply, setReply] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    const { data, error: err } = await supabase
      .from('enquiries')
      .select(SELECT)
      .order('created_at', { ascending: false });

    if (err) {
      setError(err.message);
    } else {
      setRows((data ?? []) as EnquiryRow[]);
      setError('');
    }
    setLoading(false);
  }, []);

  const loadReplies = useCallback(async (enquiryId: string) => {
    const { data, error: err } = await supabase
      .from('enquiry_replies')
      .select('id, body, created_at')
      .eq('enquiry_id', enquiryId)
      .order('created_at', { ascending: false });

    if (!err) setReplies((data ?? []) as ReplyRow[]);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const selected = useMemo(
    () => rows.find((row) => row.id === selectedId) ?? null,
    [rows, selectedId],
  );

  useEffect(() => {
    if (!selected) {
      setReplies([]);
      setReply('');
      return;
    }
    setReply(selected.reply_text ?? '');
    setNotes(selected.internal_notes ?? '');
    void loadReplies(selected.id);
  }, [selected?.id, loadReplies]);

  const filtered = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return rows.filter((row) => {
      const matchesText = !needle
        || [row.name, row.phone, row.email, row.destination, row.message]
          .some((value) => value?.toLowerCase().includes(needle));
      const matchesStatus = filter === 'all'
        || (filter === 'pending' && !row.handled)
        || (filter === 'replied' && row.status === 'replied')
        || (filter === 'handled' && row.handled);
      const day = row.created_at.slice(0, 10);
      const matchesDate = (!dateFrom || day >= dateFrom) && (!dateTo || day <= dateTo);
      return matchesText && matchesStatus && matchesDate;
    });
  }, [rows, search, filter, dateFrom, dateTo]);

  const sendReply = async () => {
    if (!selected) return;
    const body = reply.trim();
    if (body.length < 10 || body.length > 2000) {
      setError('Reply must be between 10 and 2,000 characters.');
      return;
    }
    setSending(true);
    setError('');

    const result = await requestEmail('send-query-email', {
      enquiryId: selected.id,
      eventType: 'enquiry_reply',
      reply: body,
    });

    if (!result.ok) {
      setError(result.error ?? 'Unable to send the reply.');
      setSending(false);
      return;
    }

    await Promise.all([load(), loadReplies(selected.id)]);
    setSending(false);
  };

  /** Admin-only patch, guarded server-side by the is_admin() RLS policy. */
  const persist = async (patch: Record<string, unknown>) => {
    if (!selected) return;
    setSaving(true);
    setError('');
    const { error: err } = await supabase
      .from('enquiries')
      .update(patch)
      .eq('id', selected.id);
    if (err) setError(err.message);
    await load();
    setSaving(false);
  };

  const saveNotes = () => void persist({ internal_notes: notes.trim() || null });

  const changeStatus = (status: string) =>
    void persist({ status, handled: status !== 'new' });

  /** Client-side CSV of the CURRENTLY filtered rows (already admin-gated). */
  const exportCsv = () => {
    const header = [
      'Created', 'Name', 'Phone', 'Email', 'Destination', 'Status', 'Handled',
      'Message', 'Customer reply', 'Internal notes',
    ];
    const body = filtered.map((row) => [
      row.created_at, row.name, row.phone, row.email ?? '', row.destination ?? '',
      row.status, row.handled ? 'Yes' : 'No', row.message, row.reply_text ?? '',
      row.internal_notes ?? '',
    ].map(csvCell).join(','));

    const blob = new Blob([[header.map(csvCell).join(','), ...body].join('\r\n')], {
      type: 'text/csv;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `enquiries-${new Date().toISOString().slice(0, 10)}.csv`;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-semibold text-navy-950">Enquiries</h1>
        <p className="mt-1 text-sm text-navy-500">
          Travel enquiries submitted from the website. Replies are emailed to the customer and saved in history.
        </p>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
        <div className="rounded-2xl border border-line bg-white p-4 shadow-card">
          <div className="mb-4 grid gap-3 sm:grid-cols-2">
            <input
              className="input"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search name, phone, email or message"
              aria-label="Search enquiries"
            />
            <select className="input" value={filter} onChange={(event) => setFilter(event.target.value)} aria-label="Filter enquiries">
              <option value="all">All enquiries</option>
              <option value="pending">Pending</option>
              <option value="replied">Replied</option>
              <option value="handled">Handled</option>
            </select>
            <input
              type="date"
              className="input"
              value={dateFrom}
              max={dateTo || undefined}
              onChange={(event) => setDateFrom(event.target.value)}
              aria-label="Enquiries from date"
            />
            <input
              type="date"
              className="input"
              value={dateTo}
              min={dateFrom || undefined}
              onChange={(event) => setDateTo(event.target.value)}
              aria-label="Enquiries to date"
            />
          </div>

          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-navy-500" aria-live="polite">
              {filtered.length} of {rows.length} enquiries
            </p>
            <div className="flex gap-2">
              {(dateFrom || dateTo) && (
                <button
                  type="button"
                  onClick={() => { setDateFrom(''); setDateTo(''); }}
                  className="text-xs font-semibold text-gold-700 hover:underline"
                >
                  Clear dates
                </button>
              )}
              <button
                type="button"
                onClick={exportCsv}
                disabled={filtered.length === 0}
                className="text-xs font-semibold text-navy-600 hover:text-navy-900 disabled:cursor-not-allowed disabled:opacity-40"
              >
                Export CSV
              </button>
            </div>
          </div>

          {loading ? (
            <p className="py-8 text-center text-sm text-navy-500">Loading enquiries…</p>
          ) : filtered.length === 0 ? (
            <p className="py-8 text-center text-sm text-navy-500">No enquiries found.</p>
          ) : (
            <div className="max-h-[65vh] space-y-2 overflow-y-auto pr-1">
              {filtered.map((row) => (
                <button
                  type="button"
                  key={row.id}
                  onClick={() => setSelectedId(row.id)}
                  className={`w-full rounded-xl border p-3 text-left transition ${
                    selectedId === row.id
                      ? 'border-navy-300 bg-navy-50'
                      : 'border-line bg-white hover:border-navy-200 hover:bg-navy-50/50'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-navy-950">{row.name}</span>
                    <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                      row.handled ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'
                    }`}>
                      {row.status}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-navy-500">{formatDateTime(row.created_at)}</p>
                  <p className="mt-2 line-clamp-2 text-sm text-navy-700">{row.message}</p>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-line bg-white p-5 shadow-card">
          {!selected ? (
            <p className="py-16 text-center text-sm text-navy-500">Select an enquiry to read and reply.</p>
          ) : (
            <div className="space-y-5">
              <div className="border-b border-line pb-4">
                <h2 className="font-display text-xl font-semibold text-navy-950">{selected.name}</h2>
                <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-sm text-navy-600">
                  <span>{selected.phone}</span>
                  {selected.email && <span>{selected.email}</span>}
                  {selected.destination && <span>{selected.destination}</span>}
                </div>
                <p className="mt-3 whitespace-pre-wrap text-sm text-navy-800">{selected.message}</p>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="enquiry-status" className="label">Status</label>
                  <select
                    id="enquiry-status"
                    className="input"
                    value={selected.status}
                    onChange={(event) => changeStatus(event.target.value)}
                    disabled={saving}
                  >
                    {STATUSES.map((status) => (
                      <option key={status} value={status}>
                        {status.charAt(0).toUpperCase() + status.slice(1)}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex items-end pb-1">
                  <p className="text-xs leading-relaxed text-navy-500">
                    {selected.handled ? 'Marked as handled' : 'Awaiting follow-up'}
                    {selected.replied_at ? ` · replied ${formatDateTime(selected.replied_at)}` : ''}
                  </p>
                </div>
              </div>

              <div>
                <label htmlFor="enquiry-notes" className="label">Internal notes</label>
                <textarea
                  id="enquiry-notes"
                  className="input min-h-[90px] resize-y"
                  value={notes}
                  onChange={(event) => setNotes(event.target.value)}
                  maxLength={2000}
                  placeholder="Private follow-up notes — never emailed to the customer…"
                />
                <div className="mt-2 flex flex-wrap items-center gap-3">
                  <button type="button" onClick={saveNotes} disabled={saving} className="btn-outline">
                    {saving ? 'Saving…' : 'Save notes'}
                  </button>
                  <span className="text-xs text-navy-500">Admin only — never sent to the customer.</span>
                </div>
              </div>

              <div>
                <label htmlFor="enquiry-reply" className="label">Email reply</label>
                <textarea
                  id="enquiry-reply"
                  className="input min-h-[140px] resize-y"
                  value={reply}
                  onChange={(event) => setReply(event.target.value)}
                  maxLength={2000}
                  placeholder="Write your reply to the customer…"
                />
                <button
                  type="button"
                  onClick={() => void sendReply()}
                  disabled={sending || reply.trim().length < 10}
                  className="btn-primary mt-3"
                >
                  {sending ? 'Sending…' : 'Send reply by email'}
                </button>
              </div>

              <div>
                <h3 className="mb-3 text-sm font-semibold text-navy-900">Reply history</h3>
                {replies.length === 0 ? (
                  <p className="text-sm text-navy-500">No replies sent yet.</p>
                ) : (
                  <div className="space-y-3">
                    {replies.map((item) => (
                      <div key={item.id} className="rounded-xl border border-line bg-navy-50/50 p-3">
                        <p className="text-xs font-medium text-navy-500">{formatDateTime(item.created_at)}</p>
                        <p className="mt-1 whitespace-pre-wrap text-sm text-navy-800">{item.body}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
