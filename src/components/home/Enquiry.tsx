import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { MessageCircle, Phone, Send, CheckCircle2, ArrowRight } from 'lucide-react';
import { useBusiness } from '@/context/SettingsContext';
import { WhatsAppContactLinks } from '@/components/whatsapp/WhatsAppContactLinks';
import { WhatsAppLink } from '@/components/whatsapp/WhatsAppLink';
import { WhatsAppIcon } from '@/components/whatsapp/WhatsAppIcon';
import { WhatsAppPopup } from '@/components/whatsapp/WhatsAppPopup';
import { SectionHeader } from './SectionHeader';
import { Alert } from '@/components/ui';
import { normaliseIndianMobile, cn } from '@/lib/utils';
import { TRAVEL_IMAGE_BACKGROUND } from '@/lib/imageFallbacks';
import { supabase } from '@/lib/supabase';
import { requestEmail } from '@/lib/email';
import { enquirySummaryMessage } from '@/lib/whatsapp';
import { fadeUpInView } from '@/lib/motionVariants';

/**
 * Travel enquiry section — inserts into the bookings pipeline as an
 * unauthenticated enquiry is intentionally NOT allowed: enquiries go through
 * the public `contact` edge-less path via a rate-limited insert into a
 * dedicated table? For simplicity + security, enquiries are submitted through
 * Supabase with Zod validation and RLS insert policy on `enquiries`.
 *
 * NOTE: The `enquiries` table must exist (see migration 0008). If it does
 * not, the form degrades to WhatsApp/phone CTAs instead of failing loudly.
 */
export function EnquirySection() {
  const business = useBusiness();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [destination, setDestination] = useState('');
  const [message, setMessage] = useState('');
  const [status, setStatus] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');
  const [error, setError] = useState('');
  const [waOpen, setWaOpen] = useState(false);
  const [waMessage, setWaMessage] = useState('');

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');

    if (name.trim().length < 2) return setError('Please enter your name.');
    const e164 = normaliseIndianMobile(phone);
    if (!e164) return setError('Please enter a valid Indian mobile number.');
    const cleanEmail = email.trim().toLowerCase();
    if (cleanEmail && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(cleanEmail)) return setError('Please enter a valid email address.');
    if (message.trim().length < 10) return setError('Please tell us a little more (min. 10 characters).');

    setStatus('sending');
    try {
      const enquiryId = crypto.randomUUID();
      const { error: insertError } = await supabase.from('enquiries').insert({
        id: enquiryId,
        name: name.trim(),
        phone: e164,
        email: cleanEmail || null,
        destination: destination.trim() || null,
        message: message.trim(),
      });

      if (insertError) {
        // Table missing or rate-limited — degrade gracefully.
        console.warn('[enquiry] insert failed:', insertError.code);
        setStatus('error');
        setError(
          'We could not submit your enquiry right now. Please WhatsApp or call us — we will respond within 30 minutes.',
        );
        return;
      }

      setWaMessage(enquirySummaryMessage({
        name: name.trim(),
        phone: e164,
        email: cleanEmail,
        destination: destination.trim(),
        message: message.trim(),
      }));
      // Always fire the query email: it acknowledges the customer when one was
      // given and always raises the admin notification (server-side, deduped).
      void requestEmail('send-query-email', { enquiryId, eventType: 'enquiry_received' });
      setStatus('sent');
    } catch {
      setStatus('error');
      setError('Something went wrong. Please try WhatsApp or call us directly.');
    }
  };

  if (status === 'sent') {
    return (
      <section className="container-site py-16 lg:py-24" aria-labelledby="enquiry-heading">
        <div className="mx-auto max-w-xl rounded-3xl border border-emerald-200 bg-emerald-50 p-10 text-center">
          <CheckCircle2 size={44} className="mx-auto mb-4 text-emerald-600" aria-hidden />
          <h2 className="mb-2 font-display text-2xl font-semibold text-navy-950">Enquiry received!</h2>
          <p className="mb-6 text-sm leading-relaxed text-navy-600">
            Our travel expert will call you within 30 minutes during working hours.
          </p>
          <div className="flex flex-col gap-3 sm:flex-row sm:justify-center">
            <button
              type="button"
              onClick={() => setWaOpen(true)}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#25D366] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#1fbe5b] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#25D366]"
            >
              <WhatsAppIcon size={16} aria-hidden /> Continue on WhatsApp
            </button>
            <Link to="/packages" className="btn-primary">
              Browse packages <ArrowRight size={15} aria-hidden />
            </Link>
          </div>
          <WhatsAppPopup open={waOpen} onClose={() => setWaOpen(false)} message={waMessage} />
        </div>
      </section>
    );
  }

  return (
    <section className="bg-navy-50/60 py-16 lg:py-24" aria-labelledby="enquiry-heading">
      <div className="container-site grid items-center gap-10 lg:grid-cols-2">
        <div>
          <SectionHeader
            eyebrow="Travel Enquiry"
            title="Not sure where to start? Tell us your dream trip."
            description="Share a few details and our travel experts will craft a personalised itinerary with transparent pricing — no obligation, no spam."
            align="left"
            id="enquiry-heading"
          />

          <div className="flex flex-col gap-3 sm:flex-row">
            <WhatsAppLink
              message="Hello Riddhi Tour & Travels, I would like a custom itinerary."
              number={business.whatsapp}
              className="btn-gold flex-1"
            >
              <MessageCircle size={16} aria-hidden /> WhatsApp us
            </WhatsAppLink>
            <Link to="/contact" className="btn-outline flex-1">
              <Phone size={16} aria-hidden /> Contact us
            </Link>
          </div>
        </div>

        <motion.form
          {...fadeUpInView}
          onSubmit={onSubmit}
          className="rounded-3xl border border-navy-100 bg-white p-6 shadow-card sm:p-8"
          noValidate
        >
          {error && (
            <div className="mb-4">
              <Alert type="error">{error}</Alert>
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="enq-name" className="label">Full name *</label>
              <input
                id="enq-name"
                className="input"
                value={name}
                onChange={(e) => setName(e.target.value)}
                autoComplete="name"
                maxLength={120}
                required
              />
            </div>
            <div>
              <label htmlFor="enq-phone" className="label">Mobile number *</label>
              <input
                id="enq-phone"
                className="input"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                inputMode="tel"
                placeholder="98765 43210"
                autoComplete="tel"
                maxLength={16}
                required
              />
            </div>
          </div>

          <div className="mt-4">
            <label htmlFor="enq-email" className="label">Email address (for a written reply)</label>
            <input
              id="enq-email"
              className="input"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              autoComplete="email"
              maxLength={254}
            />
          </div>

          <div className="mt-4">
            <label htmlFor="enq-dest" className="label">Interested destination</label>
            <input
              id="enq-dest"
              className="input"
              value={destination}
              onChange={(e) => setDestination(e.target.value)}
              placeholder="Goa, Kashmir, Bali…"
              maxLength={120}
            />
          </div>

          <div className="mt-4">
            <label htmlFor="enq-msg" className="label">Tell us about your trip *</label>
            <textarea
              id="enq-msg"
              className={cn('input min-h-[120px] resize-y')}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Travel dates, number of travellers, budget, preferences…"
              maxLength={2000}
              required
            />
          </div>

          <button type="submit" disabled={status === 'sending'} className="btn-primary mt-5 w-full !py-3">
            {status === 'sending' ? 'Sending…' : (<>Send enquiry <Send size={15} aria-hidden /></>)}
          </button>

          <p className="mt-3 text-center text-xs text-navy-500">
            By submitting you agree to our{' '}
            <Link to="/privacy-policy" className="underline hover:text-navy-600">Privacy Policy</Link>.
          </p>
        </motion.form>
      </div>
    </section>
  );
}

export function ContactCTA() {
  return (
    <section className="container-site py-16 lg:py-20" aria-label="Contact call to action">
      <div className="relative overflow-hidden rounded-3xl bg-navy-950 px-6 py-12 text-center sm:px-12 lg:py-16">
        <div
          aria-hidden
          className="absolute inset-0 opacity-25"
          style={{
            backgroundImage:
              TRAVEL_IMAGE_BACKGROUND,
            backgroundSize: 'cover',
            backgroundPosition: 'center',
          }}
        />
        <div className="relative">
          <p className="section-eyebrow-inverse mb-3">Ready when you are</p>
          <h2 className="section-title-inverse mx-auto max-w-2xl text-center">
            Your next great journey starts with a conversation
          </h2>
          <p className="page-lead mx-auto">
            Speak to a travel expert for a free, personalised itinerary — usually within 30 minutes.
          </p>
          <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <WhatsAppContactLinks
              message="Hello Riddhi Tour & Travels, I am ready to plan my next trip!"
              label="Chat on WhatsApp"
              className="w-full sm:w-auto"
              primaryClassName="btn-gold !px-7 !py-3"
            />
            <Link to="/book" className="btn-gold !px-7 !py-3">
              Make an enquiry <ArrowRight size={16} aria-hidden />
            </Link>
            <Link to="/contact" className="btn-outline !border-white/30 !bg-transparent !text-white hover:!bg-white/10 !px-7 !py-3">
              Contact us <ArrowRight size={16} aria-hidden />
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
