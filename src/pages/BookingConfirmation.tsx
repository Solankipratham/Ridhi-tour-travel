import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CheckCircle2, ClipboardCheck, PhoneCall, MapPin, CalendarDays, Users,
  MessageCircle, ArrowRight, Info,
} from 'lucide-react';
import { Seo } from '@/components/Seo';
import { BookingWidget } from '@/components/BookingWidget';
import { useBusiness } from '@/context/SettingsContext';
import { bookingTypeLabel, bookingWhatsappMessage, loadReceipt } from '@/lib/booking';
import { WhatsAppPopup } from '@/components/whatsapp/WhatsAppPopup';

export default function BookingConfirmation() {
  const receipt = loadReceipt();
  const business = useBusiness();
  const [waOpen, setWaOpen] = useState(false);

  if (!receipt) {
    return (
      <>
        <Seo title="Booking Confirmation" path="/booking/confirmation" noindex />
        <div className="container-site py-20">
          <div className="mx-auto max-w-2xl rounded-2xl border border-line bg-white p-8 text-center shadow-card sm:p-12">
            <Info size={36} className="mx-auto mb-4 text-gold-500" aria-hidden />
            <h1 className="font-display text-3xl font-semibold text-navy-950">No recent enquiry found</h1>
            <p className="mt-3 text-sm leading-relaxed text-navy-600">
              Confirmation details are shown in the browser where you submitted the enquiry.
              If you have your booking ID, use Track Booking to check its status.
            </p>
            <div className="mt-7 flex flex-wrap justify-center gap-3">
              <Link to="/book" className="btn-gold">Make an enquiry <ArrowRight size={15} aria-hidden /></Link>
              <Link to="/track" className="btn-outline">Track Booking</Link>
            </div>
          </div>
        </div>
      </>
    );
  }

  return (
    <>
      <Seo title="Enquiry Received" description="Your travel enquiry has been saved." path="/booking/confirmation" noindex />
      <section className="container-site py-14 lg:py-20">
        <div className="mx-auto max-w-3xl">
          <div className="mb-8 text-center">
            <span className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
              <CheckCircle2 size={34} aria-hidden />
            </span>
            <p className="section-eyebrow">Enquiry received</p>
            <h1 className="mt-3 font-display text-3xl font-semibold text-navy-950 sm:text-4xl">
              Thank you, {receipt.customerName.split(' ')[0]}.
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-navy-600">
              Your request is saved. Our team will review availability and call you with the final fare.
              <strong className="font-semibold text-navy-900"> This is not a confirmed booking yet.</strong>
            </p>
          </div>

          <div className="card overflow-hidden">
            <div className="flex flex-col gap-3 border-b border-line bg-navy-50/60 px-6 py-5 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-navy-500">Your booking ID</p>
                <p className="mt-1 font-display text-2xl font-semibold tracking-wide text-navy-950">{receipt.bookingRef}</p>
              </div>
              <span className="badge w-fit border border-amber-200 bg-amber-50 text-amber-700">
                <ClipboardCheck size={12} aria-hidden /> Awaiting review
              </span>
            </div>
            <dl className="grid gap-x-6 gap-y-5 p-6 sm:grid-cols-2">
              <Detail icon={ClipboardCheck} label="Service" value={bookingTypeLabel(receipt.bookingType)} />
              <Detail icon={MapPin} label="Route" value={[receipt.pickupLocation, receipt.dropLocation].filter(Boolean).join(' → ') || 'To be confirmed'} />
              <Detail icon={CalendarDays} label="Travel date" value={`${receipt.travelDate}${receipt.travelTime && receipt.travelTime !== '00:00' ? ` · ${receipt.travelTime}` : ''}`} />
              <Detail icon={Users} label="Passengers" value={receipt.passengers} />
              <Detail icon={PhoneCall} label="Contact" value={`${receipt.customerName} · ${receipt.phone}`} />
              {receipt.notes && <Detail icon={ClipboardCheck} label="Your notes" value={receipt.notes} />}
            </dl>
            <div className="flex flex-col gap-3 border-t border-line bg-navy-50/40 px-6 py-5 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-xs leading-relaxed text-navy-600">
                Save this ID — you'll need it with your mobile number to track the booking.
              </p>
              <Link to="/track" className="btn-outline w-full sm:w-auto">Track Booking <ArrowRight size={15} aria-hidden /></Link>
            </div>
          </div>

          <div className="mt-6 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-5">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="font-display text-base font-semibold text-navy-950">Want to message us the details?</h2>
                <p className="mt-1 text-xs leading-relaxed text-navy-600">
                  Pick a team member — WhatsApp opens with your booking ID and journey details
                  already filled in.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setWaOpen(true)}
                className="btn w-full bg-[#25D366] text-white hover:bg-[#20bd5c] sm:w-auto"
              >
                <MessageCircle size={16} aria-hidden /> Open WhatsApp
              </button>
              <WhatsAppPopup
                open={waOpen}
                onClose={() => setWaOpen(false)}
                message={bookingWhatsappMessage(receipt, business.get('business_name'))}
              />
            </div>
          </div>

          <div className="mt-12">
            <h2 className="mb-4 text-center font-display text-xl font-semibold text-navy-950">Planning something else?</h2>
            <BookingWidget compact />
          </div>
        </div>
      </section>
    </>
  );
}

function Detail({ icon: Icon, label, value }: { icon: typeof MapPin; label: string; value: string }) {
  return (
    <div className="flex gap-3">
      <Icon size={17} className="mt-0.5 shrink-0 text-gold-500" aria-hidden />
      <div>
        <dt className="text-[11px] font-bold uppercase tracking-[0.12em] text-navy-500">{label}</dt>
        <dd className="mt-1 text-sm leading-relaxed text-navy-800">{value}</dd>
      </div>
    </div>
  );
}
