import { useState, type FormEvent, type ReactNode } from 'react';
import { motion } from 'framer-motion';
import { Phone, Mail, MapPin, Clock, Send, CheckCircle2 } from 'lucide-react';
import { Seo } from '@/components/Seo';
import { SectionHeader } from '@/components/home/SectionHeader';
import { Alert } from '@/components/ui';
import { useBusiness } from '@/context/SettingsContext';
import { contactNumbers, telHref } from '@/lib/constants';
import { normaliseIndianMobile } from '@/lib/utils';
import { supabase } from '@/lib/supabase';
import { requestEmail } from '@/lib/email';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { enquiryFormMessage } from '@/lib/whatsapp';
import { WhatsAppIcon } from '@/components/whatsapp/WhatsAppIcon';
import { WhatsAppPopup } from '@/components/whatsapp/WhatsAppPopup';
import { fadeUp } from '@/lib/motionVariants';

interface ContactFormState {
  name: string;
  phone: string;
  email: string;
  pickup: string;
  destination: string;
  travelDate: string;
  returnDate: string;
  passengers: string;
  vehiclePreference: string;
  tripType: string;
  message: string;
}

const EMPTY_FORM: ContactFormState = {
  name: '', phone: '', email: '', pickup: '', destination: '', travelDate: '',
  returnDate: '', passengers: '1', vehiclePreference: '', tripType: 'Outstation', message: '',
};

const TRIP_TYPES = [
  'One Way', 'Outstation', 'Airport Pickup', 'Airport Drop',
  'City Tour', 'Corporate Travel', 'Tour Package', 'Other',
];

function ContactForm() {
  const [form, setForm] = useState<ContactFormState>(EMPTY_FORM);
  const [status, setStatus] = useState<'idle' | 'sending' | 'sent'>('idle');
  const [error, setError] = useState('');
  const [waOpen, setWaOpen] = useState(false);
  const [waMessage, setWaMessage] = useState('');

  const set = <K extends keyof ContactFormState>(key: K, value: ContactFormState[K]) => {
    setForm((current) => ({ ...current, [key]: value }));
  };

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');

    if (form.name.trim().length < 2) return setError('Please enter your name.');
    const phone = normaliseIndianMobile(form.phone);
    if (!phone) return setError('Please enter a valid Indian mobile number.');
    if (form.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(form.email)) return setError('Please enter a valid email.');
    if (form.pickup.trim().length < 2) return setError('Please enter a pickup location.');
    if (form.destination.trim().length < 2) return setError('Please enter a destination.');
    if (!form.travelDate) return setError('Please select a travel date.');
    if (form.returnDate && form.returnDate < form.travelDate) return setError('Return date must be on or after the travel date.');
    const passengers = Number(form.passengers || 0);
    if (!Number.isInteger(passengers) || passengers < 1 || passengers > 60) return setError('Please enter between 1 and 60 passengers.');
    if (form.message.trim().length < 10) return setError('Please tell us more (minimum 10 characters).');

    const message = enquiryFormMessage({
      name: form.name,
      phone: form.phone,
      email: form.email,
      pickupLocation: form.pickup,
      destination: form.destination,
      travelDate: form.travelDate,
      returnDate: form.returnDate,
      passengers: form.passengers,
      vehiclePreference: form.vehiclePreference,
      tripType: form.tripType,
      additionalMessage: form.message,
    });

    // Save FIRST: the enquiry must never depend on an email or WhatsApp hand-off.
    // WhatsApp is only offered afterwards, as an explicit customer action.
    setWaMessage(message);
    setStatus('sending');
    const enquiryId = crypto.randomUUID();
    const { error: err } = await supabase.from('enquiries').insert({
      id: enquiryId,
      name: form.name.trim(),
      phone,
      email: form.email.trim().toLowerCase() || null,
      destination: form.destination.trim() || null,
      message,
    });

    if (err) {
      console.warn('[contact] insert failed', err.code);
      setStatus('idle');
      setError('We could not save this right now. Please try again or call us using the numbers on this page.');
      return;
    }
    // Always fire the query email: it acknowledges the customer when one was
    // given and always raises the admin notification (server-side, deduped).
    void requestEmail('send-query-email', { enquiryId, eventType: 'enquiry_received' });
    setStatus('sent');
  };

  if (status === 'sent') {
    return (
      <div className="rounded-3xl border border-emerald-200 bg-emerald-50 p-8 text-center">
        <CheckCircle2 size={42} className="mx-auto mb-4 text-emerald-600" aria-hidden />
        <h2 className="mb-2 font-display text-2xl font-semibold text-navy-950">Message sent!</h2>
        <p className="text-sm text-navy-600">
          Your enquiry is saved. Our team will review it and contact you using the details you
          provided.
        </p>

        <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:justify-center">
          <button
            type="button"
            onClick={() => setWaOpen(true)}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#25D366] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#1fbe5b] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#25D366]"
          >
            <WhatsAppIcon size={16} aria-hidden /> Continue on WhatsApp
          </button>
          <button
            type="button"
            onClick={() => {
              setForm(EMPTY_FORM);
              setWaMessage('');
              setWaOpen(false);
              setStatus('idle');
            }}
            className="btn-outline"
          >
            Send another enquiry
          </button>
        </div>

        <WhatsAppPopup open={waOpen} onClose={() => setWaOpen(false)} message={waMessage} />
      </div>
    );
  }

  return (
    <motion.form
      {...fadeUp}
      onSubmit={onSubmit}
      noValidate
      className="card-lg"
    >
      {error && <div className="mb-4"><Alert type="error">{error}</Alert></div>}

      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="c-name" label="Full name *">
          <input id="c-name" className="input" autoComplete="name" maxLength={120} value={form.name} onChange={(e) => set('name', e.target.value)} />
        </Field>
        <Field id="c-phone" label="Mobile *">
          <input id="c-phone" className="input" inputMode="tel" placeholder="98765 43210" autoComplete="tel" maxLength={16} value={form.phone} onChange={(e) => set('phone', e.target.value)} />
        </Field>
        <Field id="c-email" label="Email" optional>
          <input id="c-email" type="email" className="input" autoComplete="email" maxLength={254} value={form.email} onChange={(e) => set('email', e.target.value)} />
        </Field>
        <Field id="c-trip" label="Trip type">
          <select id="c-trip" className="input" value={form.tripType} onChange={(e) => set('tripType', e.target.value)}>
            {TRIP_TYPES.map((type) => <option key={type} value={type}>{type}</option>)}
          </select>
        </Field>
        <Field id="c-pickup" label="Pickup location *">
          <input id="c-pickup" className="input" placeholder="City, area or airport" maxLength={120} value={form.pickup} onChange={(e) => set('pickup', e.target.value)} />
        </Field>
        <Field id="c-dest" label="Destination *">
          <input id="c-dest" className="input" placeholder="Goa, Bali, Ahmedabad…" maxLength={120} value={form.destination} onChange={(e) => set('destination', e.target.value)} />
        </Field>
        <Field id="c-date" label="Travel date *">
          <input id="c-date" type="date" className="input" value={form.travelDate} onChange={(e) => set('travelDate', e.target.value)} />
        </Field>
        <Field id="c-return" label="Return date" optional>
          <input id="c-return" type="date" min={form.travelDate} className="input" value={form.returnDate} onChange={(e) => set('returnDate', e.target.value)} />
        </Field>
        <Field id="c-passengers" label="Number of passengers">
          <input id="c-passengers" type="number" min={1} max={60} className="input" value={form.passengers} onChange={(e) => set('passengers', e.target.value)} />
        </Field>
        <Field id="c-vehicle" label="Vehicle preference" optional>
          <input id="c-vehicle" className="input" placeholder="e.g. Innova Crysta, Tempo Traveller" maxLength={120} value={form.vehiclePreference} onChange={(e) => set('vehiclePreference', e.target.value)} />
        </Field>
      </div>

      <div className="mt-4">
        <Field id="c-msg" label="Additional message *">
          <textarea id="c-msg" rows={5} className="input resize-y" maxLength={2000} placeholder="Travel dates, luggage, budget, landmarks…" value={form.message} onChange={(e) => set('message', e.target.value)} />
        </Field>
      </div>

      <div className="mt-4 rounded-xl border border-navy-100 bg-navy-50/60 p-4">
        <p className="mb-2 text-xs font-semibold uppercase tracking-[0.12em] text-navy-700">What happens next</p>
        <p className="text-[11px] leading-relaxed text-navy-600">
          Your enquiry is saved first and our team is notified straight away. Nothing opens
          automatically — after submitting you can optionally continue the same conversation on
          WhatsApp.
        </p>
      </div>

      <button type="submit" disabled={status === 'sending'} className="btn-primary btn-submit mt-5">
        {status === 'sending' ? 'Sending…' : (<>Submit enquiry <Send size={15} aria-hidden /></>)}
      </button>
    </motion.form>
  );
}

function Field({ id, label, optional, children }: { id: string; label: string; optional?: boolean; children: ReactNode }) {
  return (
    <div>
      <label htmlFor={id} className="label">
        {label} {optional && <span className="font-normal normal-case tracking-normal text-navy-500">(optional)</span>}
      </label>
      {children}
    </div>
  );
}

export default function Contact() {
  const business = useBusiness();
  const hasEmail = business.email.includes('@');

  const channels = [
    ...contactNumbers().map((contact) => ({
      key: `phone-${contact.phone}`,
      icon: Phone,
      label: 'Phone',
      value: `${contact.phone} (${contact.name})`,
      href: telHref(contact.phone),
    })),
    ...(hasEmail ? [{
      key: 'email',
      icon: Mail,
      label: 'Email',
      value: business.email,
      href: `mailto:${business.email}`,
    }] : []),
  ];

  return (
    <>
      <Seo
        title="Contact Us"
        description="Get in touch with Riddhi Tour & Travels — call, WhatsApp or send us a message. Our travel experts respond within 30 minutes."
        path="/contact"
      />

      <section className="bg-navy-950 py-14 lg:py-20">
        <div className="container-site">
          <p className="section-eyebrow-inverse mb-3">Contact us</p>
          <h1 className="page-title max-w-3xl text-white">
            We'd love to plan your next trip
          </h1>
          <p className="page-lead">
            Reach out any way you like — a real travel expert responds within 30 minutes during
            working hours.
          </p>
        </div>
      </section>

      <section className="container-site grid gap-10 py-14 lg:grid-cols-2 lg:py-20">
        <div>
          <SectionHeader
            eyebrow="Reach us"
            title="Talk to a travel expert"
            description="No chatbots, no hold music — our team is here to help."
            align="left"
          />

          <div className="space-y-4">
            {channels.length === 0 && (
              <Alert type="info">Direct contact details have not been published yet. Please use the enquiry form below.</Alert>
            )}
            {channels.map((c) => (
              <a
                key={c.key}
                href={c.href}
                className="flex items-center gap-4 rounded-2xl border border-navy-100 bg-white p-5 transition-all hover:border-gold-300 hover:shadow-card"
              >
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-navy-950 text-gold-400">
                  <c.icon size={20} aria-hidden />
                </span>
                <span className="min-w-0">
                  <span className="block text-xs font-bold uppercase tracking-wider text-navy-500">{c.label}</span>
                  <span className="block break-words font-semibold text-navy-950">{c.value}</span>
                </span>
              </a>
            ))}

            <div className="flex items-start gap-4 rounded-2xl border border-navy-100 bg-white p-5">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-navy-950 text-gold-400">
                <MapPin size={20} aria-hidden />
              </span>
              <span className="min-w-0">
                <span className="block text-xs font-bold uppercase tracking-wider text-navy-500">Office</span>
                <span className="block break-words font-semibold text-navy-950">{business.address}</span>
              </span>
            </div>

            <div className="flex items-start gap-4 rounded-2xl border border-navy-100 bg-white p-5">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-navy-950 text-gold-400">
                <Clock size={20} aria-hidden />
              </span>
              <span>
                <span className="block text-xs font-bold uppercase tracking-wider text-navy-500">Working hours</span>
                <span className="block font-semibold text-navy-950">{business.hours}</span>
                <span className="block text-sm text-navy-500">Emergency support for active trips: 24×7</span>
              </span>
            </div>
          </div>
        </div>

        <ErrorBoundary fallbackTitle="Contact form unavailable">
          <ContactForm />
        </ErrorBoundary>
      </section>
    </>
  );
}
