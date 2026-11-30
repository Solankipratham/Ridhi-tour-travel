import { useCallback, useEffect, useState } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft, CreditCard, Download, XCircle, CheckCircle2, Clock,
  MapPin, Users, CalendarDays, Mail, Phone, CarFront,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { loadAccountBookingDetail, type AccountBooking } from '@/lib/account';
import type { Booking, Payment } from '@/types';
import { StatusBadge, PageLoader, Alert } from '@/components/ui';
import { formatINR, formatDate, cn, statusLabel } from '@/lib/utils';
import { SITE } from '@/lib/constants';
import { useOptionalBusiness } from '@/context/SettingsContext';
import { WhatsAppLink } from '@/components/whatsapp/WhatsAppLink';
import { AccountEmptyState } from './components/AccountEmptyState';

type Detail = NonNullable<Awaited<ReturnType<typeof loadAccountBookingDetail>>>;

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[c] ?? c);
}

/** Print-friendly receipt from the signed-in user's own booking record. */
function openReceipt(booking: AccountBooking): void {
  const win = window.open('', '_blank', 'width=800,height=900');
  if (!win) return;

  const rows: Array<[string, string]> = [
    ['Booking reference', booking.ref],
    ['Trip', booking.title],
    ['Booking type', booking.tripType],
    ['Travel dates', `${formatDate(booking.travelDate)}${booking.returnDate ? ` → ${formatDate(booking.returnDate)}` : ''}`],
    ['Travellers', String(booking.passengers)],
    ['Pickup', booking.pickup],
    ['Status', statusLabel(booking.status)],
    ['Booked on', formatDate(booking.createdAt)],
  ];

  const html = `<!doctype html><html><head><title>Receipt ${escapeHtml(booking.ref)}</title>
  <style>
    body{font-family:Arial,Helvetica,sans-serif;color:#14233B;padding:40px;max-width:700px;margin:0 auto}
    h1{font-size:20px;border-bottom:3px solid #C7A56B;padding-bottom:8px}
    table{width:100%;border-collapse:collapse;margin-top:16px}
    td{padding:8px 0;border-bottom:1px solid #E6EAF0;font-size:14px}
    td:last-child{text-align:right;font-weight:bold}
    .total{font-size:18px;color:#14233B}
    .muted{color:#667085;font-size:12px;margin-top:24px}
    @media print{body{padding:0}}
  </style></head><body>
  <h1>Riddhi Tour &amp; Travels — Booking Receipt</h1>
  <table>
    ${rows.map(([label, value]) => `<tr><td>${escapeHtml(label)}</td><td>${escapeHtml(value)}</td></tr>`).join('')}
    ${booking.price !== null ? `<tr><td class="total">Amount</td><td class="total">${escapeHtml(formatINR(booking.price))}</td></tr>` : ''}
  </table>
  <p class="muted">Computer-generated from your account records. GST invoicing is issued separately where applicable.<br>
  Riddhi Tour &amp; Travels · ${escapeHtml(SITE.email)}</p>
  <script>window.onload=function(){window.print()}</script>
  </body></html>`;

  win.document.write(html);
  win.document.close();
}

function normaliseHistory(history: Detail['history']) {
  return history.map((row) => {
    const item = row as {
      id: string;
      old_status: string | null;
      new_status: string;
      reason: string | null;
      created_at: string;
      changed_by_role?: string;
      changed_by?: string | null;
    };
    return {
      id: item.id,
      oldStatus: item.old_status,
      newStatus: item.new_status,
      reason: item.reason ?? '',
      at: item.created_at,
      by: item.changed_by_role ?? (item.changed_by ? 'account update' : 'system'),
    };
  });
}

export default function BookingDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const business = useOptionalBusiness();

  const [detail, setDetail] = useState<Detail | null>(null);
  const [loading, setLoading] = useState(true);
  const [payError, setPayError] = useState('');
  const [busy, setBusy] = useState(false);
  const [cancelConfirm, setCancelConfirm] = useState(false);
  const [cancelReason, setCancelReason] = useState('');

  const load = useCallback(async () => {
    if (!id || !user) return;
    setLoading(true);
    try {
      const result = await loadAccountBookingDetail(user.id, id);
      setDetail(result);
    } catch {
      setDetail(null);
    } finally {
      setLoading(false);
    }
  }, [id, user]);

  useEffect(() => {
    void load();
  }, [load]);

  /** Re-create a Razorpay order for a pending/failed PACKAGE booking. */
  const retryPayment = async () => {
    if (!detail || detail.booking.source !== 'package' || !user) return;
    const raw = detail.booking.raw as Booking;
    setPayError('');
    setBusy(true);

    try {
      const { data: session } = await supabase.auth.getSession();
      const token = session?.session?.access_token;
      if (!token) {
        navigate('/login', { state: { from: `/account/bookings/${raw.id}` } });
        return;
      }

      const res = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/create-booking-order`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
          apikey: import.meta.env.VITE_SUPABASE_ANON_KEY,
        },
        body: JSON.stringify({
          packageId: raw.package_id,
          travelDate: raw.travel_date,
          returnDate: raw.return_date,
          travellers: raw.travellers,
          customerName: raw.customer_name,
          phone: raw.phone,
          email: raw.email,
          pickupLocation: raw.pickup_location,
          specialRequirements: raw.special_requirements,
          notes: raw.notes,
        }),
      });

      const payload = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (!res.ok) {
        setPayError(String(payload.error ?? 'Unable to start payment. Please try again.'));
        return;
      }
      await openCheckout(payload, token, raw);
    } catch {
      setPayError('Something went wrong. Please try again or contact support.');
    } finally {
      setBusy(false);
    }
  };

  const openCheckout = async (payload: Record<string, unknown>, token: string, raw: Booking) => {
    const keyId = import.meta.env.VITE_RAZORPAY_KEY_ID as string | undefined;
    if (!keyId) {
      setPayError('Online payments are being configured. Please call us to complete payment.');
      return;
    }

    await new Promise<void>((resolve) => {
      if ((window as unknown as { Razorpay?: unknown }).Razorpay) return resolve();
      const script = document.createElement('script');
      script.src = 'https://checkout.razorpay.com/v1/checkout.js';
      script.async = true;
      script.onload = () => resolve();
      script.onerror = () => resolve();
      document.body.appendChild(script);
    });

    const orderId = String(payload.razorpayOrderId);
    const amount = Number(payload.amount);
    const bookingId = String(payload.bookingId);

    const rzp = new (window as unknown as {
      Razorpay: new (o: Record<string, unknown>) => { open: () => void; on: (e: string, cb: (d: unknown) => void) => void };
    }).Razorpay({
      key: keyId,
      amount: Math.round(amount * 100),
      currency: 'INR',
      name: SITE.name,
      description: raw.packages?.title ?? 'Tour booking',
      order_id: orderId,
      prefill: { name: raw.customer_name, email: raw.email, contact: raw.phone },
      theme: { color: '#315F95' },
    });

    rzp.on('payment.failed', (resp: unknown) => {
      const r = resp as { error?: { description?: string } };
      setPayError(r?.error?.description ?? 'Payment failed. You can retry safely.');
    });

    rzp.on('payment.success', async (resp: unknown) => {
      const r = resp as { razorpay_payment_id: string; razorpay_order_id: string; razorpay_signature: string };
      try {
        const verifyRes = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/verify-payment`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
            apikey: import.meta.env.VITE_SUPABASE_ANON_KEY,
          },
          body: JSON.stringify({
            bookingId,
            razorpay_order_id: r.razorpay_order_id,
            razorpay_payment_id: r.razorpay_payment_id,
            razorpay_signature: r.razorpay_signature,
          }),
        });
        if (!verifyRes.ok) {
          setPayError('Payment received but verification is pending. It will update automatically.');
          return;
        }
        await load();
      } catch {
        setPayError('Payment received — confirmation pending. Check back in a moment.');
      }
    });

    rzp.open();
  };

  const cancelBooking = async () => {
    if (!detail || detail.booking.source !== 'package') return;
    setBusy(true);
    setPayError('');
    try {
      const { error } = await supabase.rpc('cancel_own_booking', {
        p_booking_id: detail.booking.id,
        p_reason: cancelReason,
      });
      if (error) {
        setPayError(error.message.replace('PGRST', '').trim() || 'Could not cancel this booking.');
        return;
      }
      setCancelConfirm(false);
      await load();
    } catch {
      setPayError('Could not cancel this booking. Please contact support.');
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <PageLoader label="Loading booking" />;

  if (!detail) {
    return (
      <AccountEmptyState
        variant="bookings"
        title="Booking not found"
        description="This booking does not exist or belongs to another account."
        action={
          <Link to="/account/bookings" className="portal-btn-primary">
            <ArrowLeft size={15} aria-hidden /> Back to bookings
          </Link>
        }
      />
    );
  }

  const { booking, payments } = detail;
  const history = normaliseHistory(detail.history);
  const isPackage = booking.source === 'package';
  const raw = isPackage ? (booking.raw as Booking) : null;
  const canCancel = isPackage && ['awaiting_payment', 'payment_failed', 'paid'].includes(booking.status);
  const canPay = isPackage && (booking.status === 'awaiting_payment' || booking.status === 'payment_failed');
  const isPaid = ['paid', 'confirmed', 'completed', 'refunded'].includes(booking.status) || (payments ?? []).some((p: Payment) => p.status === 'captured');

  const steps = isPackage
    ? [
        { label: 'Booking received', done: true },
        { label: 'Payment verified', done: ['paid', 'confirmed', 'completed', 'refunded'].includes(booking.status) },
        { label: 'Booking confirmed', done: ['confirmed', 'completed', 'refunded'].includes(booking.status) },
        { label: 'Trip completed', done: booking.status === 'completed' },
      ]
    : [
        { label: 'Enquiry received', done: true },
        { label: 'Quotation shared', done: !['new_enquiry', 'pending', 'pending_quotation'].includes(booking.status) },
        { label: 'Confirmed', done: ['confirmed', 'driver_assigned', 'vehicle_assigned', 'in_progress', 'completed'].includes(booking.status) },
        { label: 'Trip completed', done: booking.status === 'completed' },
      ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link to="/account/bookings" className="inline-flex items-center gap-1.5 text-sm text-portal-muted hover:text-portal-accent">
          <ArrowLeft size={15} aria-hidden /> All bookings
        </Link>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => openReceipt(booking)} className="portal-btn-secondary !py-2" disabled={!isPaid}>
            <Download size={15} aria-hidden /> Receipt
          </button>
          <WhatsAppLink
            message={`Hello Riddhi Tour & Travels, I need help with booking ${booking.ref}.`}
            number={business?.whatsapp}
            className="portal-btn-secondary !py-2"
          >
            <Phone size={15} aria-hidden /> Support
          </WhatsAppLink>
        </div>
      </div>

      {payError && <Alert type="error">{payError}</Alert>}

      <div className="portal-card p-5 sm:p-6">
        <div className="mb-5 flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="mb-1.5 flex flex-wrap items-center gap-2.5">
              <span className="text-xs font-bold tracking-wide text-portal-accent">{booking.ref}</span>
              <span className="rounded-full bg-portal-bg px-2 py-0.5 text-[11px] font-medium text-portal-muted">
                {booking.tripType}
              </span>
              <StatusBadge status={booking.status} />
            </div>
            <h2 className="font-sans text-xl font-semibold leading-snug text-portal-ink sm:text-2xl">{booking.title}</h2>
            <p className="mt-1 text-sm text-portal-muted">
              {booking.destination ? `${booking.destination} · ` : ''}Booked on {formatDate(booking.createdAt)}
            </p>
          </div>
          <div className="text-right">
            {booking.price !== null ? (
              <>
                <p className="font-sans text-xl font-semibold text-portal-ink sm:text-2xl">{formatINR(booking.price)}</p>
                <p className="text-xs text-portal-muted">{isPaid ? 'Paid' : 'Amount on record'}</p>
              </>
            ) : (
              <p className="text-sm font-semibold text-portal-muted">Awaiting quotation</p>
            )}
          </div>
        </div>

        <ol className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4" aria-label="Booking progress">
          {steps.map((s) => (
            <li key={s.label} className="flex items-center gap-2">
              <span
                className={cn(
                  'flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold',
                  s.done ? 'bg-emerald-100 text-emerald-700' : 'bg-portal-bg text-portal-muted',
                )}
              >
                {s.done ? <CheckCircle2 size={15} aria-hidden /> : <Clock size={13} aria-hidden />}
              </span>
              <span className={cn('text-xs font-semibold', s.done ? 'text-portal-ink' : 'text-portal-muted')}>{s.label}</span>
            </li>
          ))}
        </ol>

        {booking.status === 'payment_failed' && raw?.status_reason && (
          <div className="mb-5 rounded-xl border border-portal-danger/20 bg-portal-danger-soft px-4 py-3 text-sm text-portal-danger">
            <strong>Payment failed.</strong> {raw.status_reason} You can retry safely — you will only be charged once.
          </div>
        )}
        {booking.status === 'awaiting_payment' && (
          <div className="mb-5 rounded-xl border border-amber-100 bg-amber-50 px-4 py-3 text-sm text-amber-800">
            <strong>Awaiting payment.</strong> Complete the payment to confirm your booking.
          </div>
        )}
        {booking.status === 'cancelled' && (
          <div className="mb-5 rounded-xl border border-portal-line bg-portal-bg px-4 py-3 text-sm text-portal-muted">
            <strong>Cancelled.</strong> {raw?.status_reason || 'This booking was cancelled.'}
          </div>
        )}

        {canPay && (
          <button type="button" onClick={() => void retryPayment()} disabled={busy} className="portal-btn-primary !py-3">
            <CreditCard size={16} aria-hidden /> {busy ? 'Starting…' : 'Pay securely'}
          </button>
        )}

        <dl className="grid gap-x-8 gap-y-4 border-t border-portal-line pt-5 text-sm sm:grid-cols-2 lg:grid-cols-3">
          {[
            { icon: CalendarDays, label: 'Travel dates', value: `${formatDate(booking.travelDate)}${booking.returnDate ? ` → ${formatDate(booking.returnDate)}` : ''}` },
            { icon: Users, label: 'Travellers', value: String(booking.passengers) },
            { icon: CarFront, label: 'Vehicle', value: booking.vehicle },
            { icon: MapPin, label: 'Pickup', value: booking.pickup || '—' },
            ...(booking.destination ? [{ icon: MapPin, label: 'Destination', value: booking.destination }] : []),
            ...(raw
              ? [
                  { icon: Mail, label: 'Email', value: raw.email || '—' },
                  { icon: Phone, label: 'Phone', value: raw.phone },
                ]
              : []),
          ].map((row) => (
            <div key={row.label} className="flex items-start gap-2.5">
              <row.icon size={15} className="mt-0.5 shrink-0 text-portal-accent" aria-hidden />
              <div className="min-w-0">
                <dt className="portal-label">{row.label}</dt>
                <dd className="break-words font-medium text-portal-ink">{row.value}</dd>
              </div>
            </div>
          ))}
        </dl>
      </div>

      {/* Status history — from booking_status_history / trip_booking_status_history */}
      <div className="portal-card p-5 sm:p-6">
        <h2 className="mb-4 font-sans text-lg font-semibold text-portal-ink">Status history</h2>
        {history.length === 0 ? (
          <p className="text-sm text-portal-muted">No status changes yet — your booking is in its initial state.</p>
        ) : (
          <ol className="space-y-3">
            {history.map((h) => (
              <li key={h.id} className="flex items-start gap-3 text-sm">
                <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-portal-gold" aria-hidden />
                <div className="min-w-0">
                  <p className="font-medium text-portal-ink">
                    {h.oldStatus ? `${statusLabel(h.oldStatus)} → ` : ''}
                    <span className="text-portal-accent">{statusLabel(h.newStatus)}</span>
                  </p>
                  <p className="text-xs text-portal-muted">
                    {formatDate(h.at)} · by {h.by}
                    {h.reason ? ` · ${h.reason}` : ''}
                  </p>
                </div>
              </li>
            ))}
          </ol>
        )}
      </div>

      {/* Payment records for package bookings */}
      {(payments ?? []).length > 0 && (
        <div className="portal-card p-5 sm:p-6">
          <h2 className="mb-4 font-sans text-lg font-semibold text-portal-ink">Payments</h2>
          <ul className="space-y-2.5">
            {(payments ?? []).map((p: Payment) => (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-portal-bg px-4 py-3">
                <div>
                  <p className="text-sm font-semibold text-portal-ink">{formatINR(Number(p.amount))}</p>
                  <p className="text-xs text-portal-muted">{formatDate(p.created_at)} · {p.method ?? 'Online'}</p>
                </div>
                <StatusBadge status={p.status} />
              </li>
            ))}
          </ul>
        </div>
      )}

      {canCancel && (
        <div className="rounded-xl border border-portal-danger/20 bg-portal-danger-soft p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="font-sans text-lg font-semibold text-portal-ink">Cancel this booking</h2>
              <p className="text-sm text-portal-muted">
                Free cancellation 15+ days before travel · 50% between 7–14 days · non-refundable inside 7 days.{' '}
                <Link to="/cancellation-refund-policy" className="font-semibold text-portal-accent underline">
                  Full policy
                </Link>
              </p>
            </div>
            <button type="button" onClick={() => setCancelConfirm(true)} className="portal-btn-secondary !border-portal-danger/30 !text-portal-danger hover:!bg-portal-danger-soft">
              <XCircle size={15} aria-hidden /> Cancel booking
            </button>
          </div>

          {cancelConfirm && (
            <div className="portal-card mt-4 space-y-3 p-4">
              <div>
                <label htmlFor="cancel-reason" className="mb-1.5 block text-xs font-medium text-portal-ink">Reason (optional)</label>
                <input
                  id="cancel-reason"
                  className="portal-input"
                  maxLength={500}
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                  placeholder="Tell us why you're cancelling"
                />
              </div>
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => void cancelBooking()} disabled={busy} className="portal-btn-primary !bg-portal-danger hover:!bg-[#93251C]">
                  {busy ? 'Cancelling…' : 'Confirm cancellation'}
                </button>
                <button type="button" onClick={() => setCancelConfirm(false)} className="portal-btn-ghost">
                  Keep booking
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
