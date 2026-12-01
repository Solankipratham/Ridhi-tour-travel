import { useCallback, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Search, Download, X, Loader2, Phone, MessageCircle, StickyNote, Save,
  ChevronLeft, ChevronRight, CheckCircle2, CarFront, UserRound, Bell, Receipt,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { requestEmail } from '@/lib/email';
import { AdminHeader } from './AdminLayout';
import { Alert, EmptyState, StatusBadge } from '@/components/ui';
import { cn, formatDate } from '@/lib/utils';
import { bookingTypeLabel } from '@/lib/booking';
import type { BookingType } from '@/lib/booking';
import { useBusiness } from '@/context/SettingsContext';
import { vehicleOptions, type Option } from '@/lib/adminOptions';
import { WhatsAppLink } from '@/components/whatsapp/WhatsAppLink';

type Row = Record<string, any>;
const PAGE_SIZE = 10;
const STATUSES = ['new_enquiry', 'pending', 'pending_quotation', 'quoted', 'confirmed', 'driver_assigned', 'vehicle_assigned', 'in_progress', 'completed', 'cancelled'];
const PAYMENT_STATUSES = ['unpaid', 'partial', 'paid', 'failed', 'refunded'];

const STATUS_EMAIL_EVENT: Record<string, 'booking_request_received' | 'booking_confirmed' | 'booking_updated' | 'booking_cancelled'> = {
  new_enquiry: 'booking_request_received',
  confirmed: 'booking_confirmed',
  driver_assigned: 'booking_confirmed',
  vehicle_assigned: 'booking_confirmed',
  in_progress: 'booking_confirmed',
  cancelled: 'booking_cancelled',
};

function statusEmailEvent(status: string) {
  return STATUS_EMAIL_EVENT[status] ?? 'booking_updated';
}

export default function AdminTripBookings() {
  const business = useBusiness();
  const [rows, setRows] = useState<Row[]>([]);
  const [vehicles, setVehicles] = useState<Option[]>([]);
  const [drivers, setDrivers] = useState<Option[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [type, setType] = useState('');
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<Row | null>(null);
  const [form, setForm] = useState<Row>({});
  const [notes, setNotes] = useState<Row[]>([]);
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [emailBusy, setEmailBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    const { data, error: err } = await supabase.from('trip_bookings').select('*').order('created_at', { ascending: false }).limit(500);
    if (err) {
      console.error('[admin:trip-bookings]', err.message);
      setError(`Could not load bookings: ${err.message}`);
      setRows([]);
    } else {
      setRows((data ?? []) as Row[]);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
    void vehicleOptions().then(setVehicles);
    supabase.from('drivers').select('id, name').eq('active', true).order('name').then(({ data }) => {
      setDrivers((data ?? []).map((d: { id: string; name: string }) => ({ value: d.id, label: d.name })));
    });
  }, [load]);

  useEffect(() => {
    if (!selected) return;
    setForm({
      status: selected.status,
      final_quotation: selected.final_quotation ?? '',
      advance_amount: selected.advance_amount ?? 0,
      balance_amount: selected.balance_amount ?? 0,
      distance_km: selected.distance_km ?? '',
      payment_status: selected.payment_status,
      assigned_vehicle_id: selected.assigned_vehicle_id ?? '',
      assigned_driver_id: selected.assigned_driver_id ?? '',
      admin_notes: selected.admin_notes ?? '',
    });
    setNote('');
    supabase.from('trip_booking_notes').select('id, author_role, note, created_at').eq('booking_id', selected.id).order('created_at', { ascending: false })
      .then(({ data }) => setNotes((data ?? []) as Row[]));
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setSelected(null); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selected]);

  useEffect(() => { setPage(1); }, [search, status, type]);

  useEffect(() => {
    if (!success) return;
    const timer = window.setTimeout(() => setSuccess(''), 4000);
    return () => window.clearTimeout(timer);
  }, [success]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((r) => {
      const matches = !q || [r.booking_ref, r.customer_name, r.phone, r.pickup_location, r.drop_location].some((v) => String(v ?? '').toLowerCase().includes(q));
      return matches && (!status || r.status === status) && (!type || r.booking_type === type);
    });
  }, [rows, search, status, type]);

  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const visible = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const save = async () => {
    if (!selected) return;
    setSaving(true);
    setError('');
    setSuccess('');
    const { error: err } = await supabase.from('trip_bookings').update({
      status: form.status,
      final_quotation: form.final_quotation === '' ? null : Number(form.final_quotation),
      advance_amount: Number(form.advance_amount || 0),
      balance_amount: Number(form.balance_amount || 0),
      distance_km: form.distance_km === '' ? null : Number(form.distance_km),
      payment_status: form.payment_status,
      assigned_vehicle_id: form.assigned_vehicle_id || null,
      assigned_driver_id: form.assigned_driver_id || null,
      admin_notes: String(form.admin_notes ?? ''),
    }).eq('id', selected.id);
    setSaving(false);
    if (err) {
      setError(`Could not update booking: ${err.message}`);
      return;
    }
    setSuccess('Booking updated.');
    const emailEvent = statusEmailEvent(form.status);
    void requestEmail('send-booking-email', {
      bookingId: selected.id,
      bookingSource: 'trip',
      eventType: emailEvent,
    });
    setSelected(null);
    await load();
  };

  const addNote = async () => {
    if (!selected || note.trim().length < 2) return;
    setSaving(true);
    const { error: err } = await supabase.from('trip_booking_notes').insert({
      booking_id: selected.id,
      author_role: 'admin',
      note: note.trim(),
    });
    setSaving(false);
    if (err) {
      setError(`Could not add note: ${err.message}`);
      return;
    }
    setNote('');
    const { data } = await supabase.from('trip_booking_notes').select('id, author_role, note, created_at').eq('booking_id', selected.id).order('created_at', { ascending: false });
    setNotes((data ?? []) as Row[]);
  };

  /** Sends the branded trip-reminder email (deduped per travel date server-side). */
  const sendTripReminder = async () => {
    if (!selected) return;
    setEmailBusy(true);
    setError('');
    setSuccess('');
    try {
      const result = await requestEmail('send-trip-reminder', { bookingId: selected.id });
      if (!result.ok) {
        setError(result.error ?? 'Trip reminder could not be sent.');
        return;
      }
      setSuccess(`Trip reminder emailed to ${selected.email}.`);
    } catch {
      setError('Trip reminder could not be sent.');
    } finally {
      setEmailBusy(false);
    }
  };

  /** Emails the branded invoice for this trip booking. */
  const sendTripInvoice = async () => {
    if (!selected) return;
    setEmailBusy(true);
    setError('');
    setSuccess('');
    try {
      const result = await requestEmail('send-booking-email', {
        bookingId: selected.id,
        bookingSource: 'trip',
        eventType: 'invoice',
      });
      if (!result.ok) {
        setError(result.error ?? 'Invoice email could not be sent.');
        return;
      }
      setSuccess(`Invoice emailed to ${selected.email}.`);
    } catch {
      setError('Invoice email could not be sent.');
    } finally {
      setEmailBusy(false);
    }
  };

  const exportCsv = () => {
    const escape = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const header = ['booking_ref', 'type', 'status', 'customer', 'phone', 'pickup', 'drop', 'travel_date', 'passengers', 'final_quotation', 'payment_status', 'created_at'];
    const csv = [header.join(','), ...filtered.map((r) => [
      r.booking_ref, r.booking_type, r.status, r.customer_name, r.phone, r.pickup_location,
      r.drop_location, r.travel_date, r.passengers, r.final_quotation, r.payment_status, r.created_at,
    ].map(escape).join(','))].join('\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `trip-bookings-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const whatsappActions = selected ? [
    { label: 'Acknowledge', message: `Hello ${selected.customer_name}, we have received your enquiry ${selected.booking_ref} for ${bookingTypeLabel(selected.booking_type as BookingType)}. Our team will confirm availability and the final fare shortly. Thank you for choosing Riddhi Tour & Travels.` },
    { label: 'Send quotation', message: `Hello ${selected.customer_name}, regarding booking ${selected.booking_ref}: your final quotation is ${form.final_quotation ? `INR ${Number(form.final_quotation).toLocaleString('en-IN')}` : 'being prepared'}. Please reply to confirm. Toll, parking and extras are explained in the quote.` },
    { label: 'Confirm trip', message: `Hello ${selected.customer_name}, your booking ${selected.booking_ref} is confirmed for ${selected.travel_date}. ${form.assigned_vehicle_id ? `Vehicle: ${vehicles.find((v) => v.value === form.assigned_vehicle_id)?.label ?? 'to be shared'}. ` : ''}We look forward to serving you.` },
    { label: 'Driver details', message: `Hello ${selected.customer_name}, here are the driver details for booking ${selected.booking_ref}: ${drivers.find((d) => d.value === form.assigned_driver_id)?.label ?? 'to be assigned'}. Our team will share the contact number before pickup.` },
    { label: 'Payment reminder', message: `Hello ${selected.customer_name}, a friendly reminder for booking ${selected.booking_ref}. Current payment status: ${form.payment_status}. Please contact us if you need the payment details.` },
    { label: 'Trip reminder', message: `Hello ${selected.customer_name}, reminder for your trip on ${selected.travel_date} (booking ${selected.booking_ref}). Please keep your mobile ready; your driver will contact you.` },
  ] : [];

  return (
    <>
      <AdminHeader title="Ground bookings" description="One-way, round trip, airport, local, package and corporate enquiries." />
      <div className="space-y-5">
        {error && <Alert type="error">{error}</Alert>}
        {success && <Alert type="success">{success}</Alert>}

        <div className="card overflow-hidden">
          <div className="admin-toolbar">
            <div className="flex flex-1 flex-col gap-3 sm:flex-row sm:items-center">
              <div className="relative w-full sm:max-w-xs">
                <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-navy-500" aria-hidden />
                <input className="input !py-2 !pl-9 !text-xs" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search ref, name or phone…" aria-label="Search bookings" />
              </div>
              <select className="input !py-2 !text-xs" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Filter by status">
                <option value="">All statuses</option>
                {STATUSES.map((s) => <option key={s} value={s}>{s.replace(/_/g, ' ')}</option>)}
              </select>
              <select className="input !py-2 !text-xs" value={type} onChange={(e) => setType(e.target.value)} aria-label="Filter by booking type">
                <option value="">All types</option>
                {['one_way', 'round_trip', 'airport_pickup', 'airport_drop', 'local_rental', 'tour_package', 'corporate'].map((t) => (
                  <option key={t} value={t}>{bookingTypeLabel(t as BookingType)}</option>
                ))}
              </select>
            </div>
            <button type="button" onClick={exportCsv} className="btn-outline !min-h-0 !px-3 !py-2 !text-xs" disabled={filtered.length === 0}>
              <Download size={14} aria-hidden /> Export CSV
            </button>
          </div>

          {loading ? (
            <div className="flex items-center justify-center gap-2 py-14 text-sm text-navy-500"><Loader2 size={17} className="animate-spin" aria-hidden /> Loading bookings…</div>
          ) : visible.length === 0 ? (
            <div className="p-5"><EmptyState title="No bookings found" description="Enquiries submitted through the website will appear here." /></div>
          ) : (
            <div className="admin-table-wrap">
              <table className="admin-table min-w-[900px]">
                <thead>
                  <tr>
                    <th>Booking ID</th>
                    <th>Customer</th>
                    <th>Type</th>
                    <th>Journey</th>
                    <th>Travel date</th>
                    <th>Status</th>
                    <th>Quotation</th>
                  </tr>
                </thead>
                <tbody>
                  {visible.map((r) => (
                    <tr key={r.id} className="cursor-pointer" onClick={() => setSelected(r)}>
                      <td className="font-mono text-xs font-semibold text-navy-950">{r.booking_ref}</td>
                      <td>
                        <p className="font-semibold text-navy-900">{r.customer_name}</p>
                        <p className="text-xs text-navy-500">{r.phone}</p>
                      </td>
                      <td>{bookingTypeLabel(r.booking_type as BookingType)}</td>
                      <td className="max-w-[220px] truncate">{[r.pickup_location, r.drop_location].filter(Boolean).join(' → ') || '—'}</td>
                      <td>{formatDate(r.travel_date)}</td>
                      <td><StatusBadge status={r.status} /></td>
                      <td className="font-semibold text-navy-900">{r.final_quotation ? `₹${Number(r.final_quotation).toLocaleString('en-IN')}` : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {filtered.length > PAGE_SIZE && (
            <div className="flex items-center justify-between border-t border-line px-4 py-3 text-xs text-navy-500">
              <span>Page {page} of {pages} · {filtered.length} bookings</span>
              <div className="flex gap-2">
                <button type="button" className="btn-outline !min-h-0 !px-3 !py-1.5 !text-xs" onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page === 1}><ChevronLeft size={14} aria-hidden /> Previous</button>
                <button type="button" className="btn-outline !min-h-0 !px-3 !py-1.5 !text-xs" onClick={() => setPage((p) => Math.min(pages, p + 1))} disabled={page === pages}>Next <ChevronRight size={14} aria-hidden /></button>
              </div>
            </div>
          )}
        </div>
      </div>

      <AnimatePresence>
        {selected && (
          <motion.div
            key="booking-detail-overlay"
            className="fixed inset-0 z-[70] flex justify-end bg-navy-950/60 backdrop-blur-sm"
            role="presentation"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onMouseDown={(event) => { if (event.target === event.currentTarget) setSelected(null); }}
          >
            <motion.div
              className="flex h-full w-full max-w-2xl flex-col overflow-hidden bg-white shadow-float"
              role="dialog"
              aria-modal="true"
              aria-labelledby="booking-detail-title"
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ type: 'tween', duration: 0.24, ease: 'easeOut' }}
            >
            <div className="flex shrink-0 items-start justify-between gap-3 border-b border-line px-6 py-5">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-navy-500">Booking detail</p>
                <h2 id="booking-detail-title" className="mt-1 font-display text-2xl font-semibold text-navy-950">{selected.booking_ref}</h2>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <StatusBadge status={selected.status} />
                  <span className="badge bg-navy-50 text-navy-700">{bookingTypeLabel(selected.booking_type as BookingType)}</span>
                </div>
              </div>
              <button type="button" onClick={() => setSelected(null)} className="rounded-lg p-2 text-navy-500 hover:bg-navy-50" aria-label="Close booking detail"><X size={20} aria-hidden /></button>
            </div>

            <div className="admin-scroll min-h-0 flex-1 overflow-y-auto px-6 py-5">
              <div className="grid gap-5 sm:grid-cols-2">
                <Info label="Customer" value={`${selected.customer_name}${selected.company_name ? ` · ${selected.company_name}` : ''}`} />
                <Info label="Phone" value={selected.phone} />
                <Info label="Email" value={selected.email || 'Not provided'} />
                <Info label="Created" value={formatDate(selected.created_at)} />
                <Info label="Pickup" value={selected.pickup_location || '—'} />
                <Info label="Drop" value={selected.drop_location || '—'} />
                <Info label="Travel" value={`${formatDate(selected.travel_date)}${selected.travel_time && selected.travel_time !== '00:00' ? ` · ${selected.travel_time}` : ''}`} />
                <Info label="Return" value={selected.return_date ? `${formatDate(selected.return_date)}${selected.return_time ? ` · ${selected.return_time}` : ''}` : '—'} />
                <Info label="Passengers" value={String(selected.passengers)} />
                <Info label="Luggage" value={selected.luggage || '—'} />
                {selected.airport && <Info label="Airport" value={selected.airport} />}
                {selected.flight_number && <Info label="Flight" value={`${selected.airline} ${selected.flight_number}`} />}
                {selected.duration_hours && <Info label="Duration" value={`${selected.duration_hours} hours`} />}
                {selected.customer_notes && <div className="sm:col-span-2"><Info label="Customer notes" value={selected.customer_notes} /></div>}
              </div>

              <div className="my-7 h-px bg-line" />
              <h3 className="mb-4 font-display text-lg font-semibold text-navy-950">Manage booking</h3>
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block">
                  <span className="label">Status</span>
                  <select className="input" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                    {STATUSES.map((s) => <option key={s} value={s}>{s.replace(/_/g, ' ')}</option>)}
                  </select>
                </label>
                <label className="block">
                  <span className="label">Payment status</span>
                  <select className="input" value={form.payment_status} onChange={(e) => setForm({ ...form, payment_status: e.target.value })}>
                    {PAYMENT_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                  </select>
                </label>
                <label className="block">
                  <span className="label">Distance (km)</span>
                  <input type="number" min={0} className="input" value={form.distance_km} onChange={(e) => setForm({ ...form, distance_km: e.target.value })} />
                </label>
                <label className="block">
                  <span className="label">Final quotation (₹)</span>
                  <input type="number" min={0} className="input" value={form.final_quotation} onChange={(e) => setForm({ ...form, final_quotation: e.target.value })} />
                </label>
                <label className="block">
                  <span className="label">Advance (₹)</span>
                  <input type="number" min={0} className="input" value={form.advance_amount} onChange={(e) => setForm({ ...form, advance_amount: e.target.value })} />
                </label>
                <label className="block">
                  <span className="label">Balance (₹)</span>
                  <input type="number" min={0} className="input" value={form.balance_amount} onChange={(e) => setForm({ ...form, balance_amount: e.target.value })} />
                </label>
                <label className="block">
                  <span className="label">Assign vehicle</span>
                  <select className="input" value={form.assigned_vehicle_id} onChange={(e) => setForm({ ...form, assigned_vehicle_id: e.target.value })}>
                    <option value="">None</option>
                    {vehicles.map((v) => <option key={v.value} value={v.value}>{v.label}</option>)}
                  </select>
                </label>
                <label className="block">
                  <span className="label">Assign driver</span>
                  <select className="input" value={form.assigned_driver_id} onChange={(e) => setForm({ ...form, assigned_driver_id: e.target.value })}>
                    <option value="">None</option>
                    {drivers.map((d) => <option key={d.value} value={d.value}>{d.label}</option>)}
                  </select>
                </label>
                <label className="block sm:col-span-2">
                  <span className="label">Admin notes</span>
                  <textarea className="input min-h-[80px] resize-y" value={form.admin_notes} onChange={(e) => setForm({ ...form, admin_notes: e.target.value })} />
                </label>
              </div>
              <div className="mt-4 flex flex-wrap gap-2">
                <button type="button" onClick={save} disabled={saving} className="btn-primary">
                  {saving ? <><Loader2 size={15} className="animate-spin" aria-hidden /> Saving…</> : <><Save size={15} aria-hidden /> Save changes</>}
                </button>
                <button type="button" onClick={() => setForm({ ...form, status: 'confirmed' })} className="btn-outline">
                  <CheckCircle2 size={15} aria-hidden /> Mark confirmed (save to apply)
                </button>
                <a href={`tel:${selected.phone.replace(/\D/g, '')}`} className="btn-outline"><Phone size={15} aria-hidden /> Call customer</a>
              </div>

              <div className="my-7 h-px bg-line" />
              <h3 className="mb-2 flex items-center gap-2 font-display text-lg font-semibold text-navy-950">
                <MessageCircle size={17} className="text-gold-500" aria-hidden /> WhatsApp messages
              </h3>
              <p className="mb-4 text-xs text-navy-500">
                {business.whatsapp
                  ? 'Opens a chat with your configured business number. Nothing is sent automatically.'
                  : 'No business WhatsApp configured yet — add it in Admin → Content → Business settings to enable these actions.'}
              </p>
              <div className="flex flex-wrap gap-2">
                {whatsappActions.map((a) => (
                  <WhatsAppLink
                    key={a.label}
                    message={a.message}
                    number={business.whatsapp}
                    className="btn-outline !min-h-0 !px-3 !py-2 !text-xs"
                  >
                    {a.label}
                  </WhatsAppLink>
                ))}
              </div>

              <div className="my-7 h-px bg-line" />
              <h3 className="mb-2 flex items-center gap-2 font-display text-lg font-semibold text-navy-950">
                <Bell size={17} className="text-gold-500" aria-hidden /> Customer emails
              </h3>
              <p className="mb-4 text-xs text-navy-500">
                {selected.email
                  ? `Branded emails sent to ${selected.email}. Every attempt is recorded in Admin → Email logs.`
                  : 'No email address on this booking — emails cannot be sent.'}
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void sendTripReminder()}
                  disabled={emailBusy || !selected.email}
                  className="btn-outline !min-h-0 !px-3 !py-2 !text-xs disabled:opacity-60"
                >
                  {emailBusy ? <Loader2 size={13} className="animate-spin" aria-hidden /> : <Bell size={13} aria-hidden />}
                  Send trip reminder
                </button>
                <button
                  type="button"
                  onClick={() => void sendTripInvoice()}
                  disabled={emailBusy || !selected.email}
                  className="btn-outline !min-h-0 !px-3 !py-2 !text-xs disabled:opacity-60"
                >
                  {emailBusy ? <Loader2 size={13} className="animate-spin" aria-hidden /> : <Receipt size={13} aria-hidden />}
                  Email invoice
                </button>
              </div>

              <div className="my-7 h-px bg-line" />
              <h3 className="mb-4 flex items-center gap-2 font-display text-lg font-semibold text-navy-950">
                <StickyNote size={17} className="text-gold-500" aria-hidden /> Internal notes
              </h3>
              <div className="flex gap-2">
                <input className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Add an internal note…" />
                <button type="button" onClick={addNote} disabled={saving || note.trim().length < 2} className="btn-primary shrink-0">Add</button>
              </div>
              <div className="mt-4 space-y-2">
                {notes.length === 0 ? (
                  <p className="text-xs text-navy-500">No notes yet.</p>
                ) : notes.map((n) => (
                  <div key={n.id} className="rounded-xl border border-line bg-navy-50/50 p-3">
                    <p className="text-sm text-navy-800">{n.note}</p>
                    <p className="mt-1 text-[11px] text-navy-500">{n.author_role} · {formatDate(n.created_at)}</p>
                  </div>
                ))}
              </div>

              <div className="mt-7 flex flex-wrap gap-4 rounded-xl border border-line bg-navy-50/40 p-4 text-xs text-navy-600">
                <span className="inline-flex items-center gap-1.5"><CarFront size={14} className="text-gold-500" aria-hidden /> Vehicle: {vehicles.find((v) => v.value === selected.assigned_vehicle_id)?.label ?? 'Not assigned'}</span>
                <span className="inline-flex items-center gap-1.5"><UserRound size={14} className="text-gold-500" aria-hidden /> Driver: {drivers.find((d) => d.value === selected.assigned_driver_id)?.label ?? 'Not assigned'}</span>
              </div>
            </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-navy-500">{label}</p>
      <p className={cn('mt-1 text-sm leading-relaxed text-navy-800')}>{value}</p>
    </div>
  );
}
