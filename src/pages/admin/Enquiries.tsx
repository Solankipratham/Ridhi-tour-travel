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
  created_at: string;
}

interface ReplyRow {
  id: string;
  body: string;
  created_at: string;
}

const SELECT = 'id, name, phone, email, destination, message, handled, status, reply_text, replied_at, created_at';

export default function AdminEnquiries() {
  const [rows, setRows] = useState<EnquiryRow[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [replies, setReplies] = useState<ReplyRow[]>([]);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');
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
      return matchesText && matchesStatus;
    });
  }, [rows, search, filter]);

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
