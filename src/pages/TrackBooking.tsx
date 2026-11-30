import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Search, Loader2, ClipboardList, ShieldCheck, ArrowRight, Navigation } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { Seo } from '@/components/Seo';
import { SectionHeader } from '@/components/home/SectionHeader';
import { Alert, StatusBadge, EmptyState } from '@/components/ui';
import { normaliseIndianMobile, formatDate } from '@/lib/utils';
import { bookingTypeLabel, type BookingType } from '@/lib/booking';

interface TrackRow {
  booking_ref: string;
  booking_type: string;
  status: string;
  customer_name: string;
  pickup_location: string;
  drop_location: string;
  travel_date: string;
  travel_time: string;
  return_date: string | null;
  passengers: number;
  vehicle: string;
  final_quotation: number | null;
  payment_status: string;
  created_at: string;
}

export default function TrackBooking() {
  const [ref, setRef] = useState('');
  const [phone, setPhone] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<TrackRow | null>(null);
  const [searched, setSearched] = useState(false);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setResult(null);
    setSearched(true);
    const normalised = normaliseIndianMobile(phone);
    if (!normalised) {
      setError('Enter the mobile number used when you made the enquiry.');
      return;
    }
    setLoading(true);
    const { data, error: rpcError } = await supabase
      .rpc('track_trip_booking', { p_ref: ref.trim(), p_phone: normalised });
    setLoading(false);
    if (rpcError) {
      console.error('[track]', rpcError.message);
      setError('We could not look up that booking. Please check the ID and mobile number.');
      return;
    }
    const row = Array.isArray(data) ? data[0] : null;
    setResult((row as TrackRow) ?? null);
  };

  return (
    <>
      <Seo
        title="Track Your Booking"
        description="Check the status of your Riddhi Tour & Travels enquiry using your booking ID and mobile number."
        path="/track"
      />

      <section className="surface-dark relative overflow-hidden">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_80%_10%,rgba(201,169,110,0.15),transparent_40%)]" aria-hidden />
        <div className="container-site relative py-14 lg:py-20">
          <p className="section-eyebrow-inverse">Booking status</p>
          <h1 className="mt-3 max-w-2xl font-display text-4xl font-semibold leading-tight text-white sm:text-5xl">
            Know exactly where your journey stands.
          </h1>
          <p className="mt-4 max-w-xl text-sm leading-relaxed text-navy-300">
            Enter the booking ID from your confirmation and the mobile number used when enquiring.
          </p>
        </div>
      </section>

      <section className="container-site py-14 lg:py-20">
        <div className="mx-auto max-w-2xl">
          <form onSubmit={onSubmit} className="card p-6 sm:p-8">
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block">
                <span className="label">Booking ID</span>
                <input className="input" value={ref} onChange={(e) => setRef(e.target.value.toUpperCase())} placeholder="RTTR-2026-00001" required />
              </label>
              <label className="block">
                <span className="label">Mobile number</span>
                <input className="input" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="98765 43210" required />
              </label>
            </div>
            {error && <div className="mt-4"><Alert type="error">{error}</Alert></div>}
            <button type="submit" disabled={loading || !ref.trim() || !phone.trim()} className="btn-gold mt-6 w-full sm:w-auto sm:px-8">
              {loading ? <><Loader2 size={16} className="animate-spin" aria-hidden /> Checking…</> : <><Search size={16} aria-hidden /> Track booking</>}
            </button>
            <p className="mt-4 flex items-center gap-1.5 text-xs text-navy-500">
              <ShieldCheck size={13} className="text-emerald-600" aria-hidden /> For privacy, both details are required.
            </p>
          </form>

          <div className="mt-8">
            {result ? (
              <div className="card overflow-hidden">
                <div className="flex flex-col gap-3 border-b border-line bg-navy-50/60 px-6 py-5 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-navy-500">Booking ID</p>
                    <p className="font-display text-xl font-semibold text-navy-950">{result.booking_ref}</p>
                  </div>
                  <StatusBadge status={result.status} />
                </div>
                <dl className="grid gap-x-6 gap-y-5 p-6 sm:grid-cols-2">
                  <Item label="Service" value={bookingTypeLabel(result.booking_type as BookingType)} />
                  <Item label="Customer" value={result.customer_name} />
                  <Item label="Pickup" value={result.pickup_location || '—'} />
                  <Item label="Drop" value={result.drop_location || '—'} />
                  <Item label="Travel date" value={`${formatDate(result.travel_date)}${result.travel_time && result.travel_time !== '00:00' ? ` · ${result.travel_time}` : ''}`} />
                  {result.return_date && <Item label="Return date" value={formatDate(result.return_date)} />}
                  <Item label="Passengers" value={String(result.passengers)} />
                  <Item label="Vehicle" value={result.vehicle || 'To be assigned'} />
                  <Item label="Final quotation" value={result.final_quotation !== null ? `₹${Number(result.final_quotation).toLocaleString('en-IN')}` : 'Confirmed by our team'} />
                  <Item label="Payment" value={result.payment_status.replace(/_/g, ' ')} />
                </dl>
                <div className="flex items-start gap-2 border-t border-line bg-navy-50/40 px-6 py-4 text-xs text-navy-600">
                  <Navigation size={14} className="mt-0.5 shrink-0 text-gold-500" aria-hidden />
                  Status updates as our team reviews, quotes and confirms your trip.
                </div>
              </div>
            ) : searched && !loading && !error ? (
              <EmptyState
                icon={<ClipboardList size={34} aria-hidden />}
                title="No matching booking"
                description="Check the booking ID and mobile number, or contact us for help."
                action={<Link to="/contact" className="btn-outline">Contact support</Link>}
              />
            ) : null}
          </div>

          <div className="mt-14">
            <SectionHeader
              eyebrow="Need help?"
              title="Don't have your booking ID?"
              description="Our team can help you locate your enquiry using your mobile number."
              align="center"
            />
            <div className="text-center">
              <Link to="/contact" className="btn-primary">Contact us <ArrowRight size={15} aria-hidden /></Link>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}

function Item({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-[11px] font-bold uppercase tracking-[0.12em] text-navy-500">{label}</dt>
      <dd className="mt-1 text-sm text-navy-800">{value}</dd>
    </div>
  );
}
