import { Link } from 'react-router-dom';
import {
  ArrowRight, Clock, FileText, LifeBuoy, Mail, MapPin, MessageCircle, Phone, Route,
} from 'lucide-react';
import { WhatsAppLink } from '@/components/whatsapp/WhatsAppLink';
import { useBusiness } from '@/context/SettingsContext';
import { contactNumbers, telHref } from '@/lib/constants';
import { genericEnquiryMessage, WHATSAPP_UNAVAILABLE_LABEL } from '@/lib/whatsapp';

const QUICK_LINKS = [
  { to: '/faq', label: 'Frequently asked questions', hint: 'Common booking and travel answers', icon: FileText },
  { to: '/track', label: 'Track a booking', hint: 'Check the latest trip status', icon: Route },
  { to: '/contact', label: 'Send an enquiry', hint: 'Share trip details with our team', icon: Mail },
  { to: '/cancellation-refund-policy', label: 'Cancellation & refund', hint: 'Read the published policy', icon: FileText },
  { to: '/account/settings', label: 'Account settings', hint: 'Contacts, verification and password', icon: LifeBuoy },
] as const;

export default function Help() {
  const business = useBusiness();
  const phones = contactNumbers();
  const hasEmail = business.email.includes('@');
  const whatsappReady = Boolean(business.whatsapp);

  return (
    <div className="space-y-5">
      <section className="portal-card p-4 sm:p-5">
        <div className="flex items-start gap-3">
          <span className="portal-icon-tile !h-10 !w-10">
            <LifeBuoy size={18} aria-hidden />
          </span>
          <div className="min-w-0">
            <h2 className="portal-section-title">We are here to help</h2>
            <p className="portal-copy mt-1 max-w-2xl">
              For the fastest answer, include your booking reference when you contact us. Live contact details
              below are managed by the business and shown only when configured.
            </p>
          </div>
        </div>
      </section>

      <section aria-label="Contact options" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {phones.length > 0 && (
          <div className="portal-card-hover p-5">
            <span className="portal-icon-tile mb-3 !h-10 !w-10">
              <Phone size={18} aria-hidden />
            </span>
            <h3 className="font-sans text-base font-semibold text-portal-ink">Call us</h3>
            <p className="portal-label mt-1">{business.hours}</p>
            <div className="mt-3 space-y-2">
              {phones.map((contact) => (
                <a
                  key={contact.phone}
                  href={telHref(contact.phone)}
                  className="flex items-center justify-between gap-2 rounded-lg bg-portal-bg px-3 py-2 text-sm font-semibold text-portal-ink transition-colors hover:bg-portal-accent-soft"
                >
                  <span className="min-w-0 truncate">{contact.phone}</span>
                  <span className="shrink-0 text-xs font-normal text-portal-muted">{contact.name}</span>
                </a>
              ))}
            </div>
          </div>
        )}

        {hasEmail && (
          <a
            href={`mailto:${business.email}`}
            className="portal-card-hover block p-5"
          >
            <span className="portal-icon-tile mb-3 !h-10 !w-10">
              <Mail size={18} aria-hidden />
            </span>
            <h3 className="font-sans text-base font-semibold text-portal-ink">Email us</h3>
            <p className="mt-1 break-all text-sm text-portal-ink">{business.email}</p>
            <p className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-portal-accent">
              Open email <ArrowRight size={13} aria-hidden />
            </p>
          </a>
        )}

        <div className="portal-card-hover p-5">
          <span className="portal-icon-tile mb-3 !h-10 !w-10">
            <MessageCircle size={18} aria-hidden />
          </span>
          <h3 className="font-sans text-base font-semibold text-portal-ink">WhatsApp</h3>
          <p className="portal-copy mt-1">
            {whatsappReady ? 'Chat with our team about a booking.' : WHATSAPP_UNAVAILABLE_LABEL}
          </p>
          <WhatsAppLink
            message={genericEnquiryMessage('my account booking')}
            className="portal-btn-primary mt-3 w-full !text-xs"
          >
            Message us
          </WhatsAppLink>
        </div>

        <div className="portal-card p-5 sm:col-span-2 xl:col-span-3">
          <div className="flex flex-wrap items-center gap-4">
            <span className="portal-icon-tile !h-10 !w-10">
              <MapPin size={18} aria-hidden />
            </span>
            <div className="min-w-0 flex-1">
              <h3 className="font-sans text-base font-semibold text-portal-ink">Visit &amp; business hours</h3>
              <p className="portal-copy mt-1">{business.address}</p>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-lg bg-portal-bg px-3 py-2 text-xs font-semibold text-portal-ink">
              <Clock size={14} className="text-portal-accent" aria-hidden /> {business.hours}
            </span>
          </div>
        </div>
      </section>

      <section>
        <h2 className="portal-section-title mb-3">Quick links</h2>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {QUICK_LINKS.map(({ to, label, hint, icon: Icon }) => (
            <Link
              key={to}
              to={to}
              className="portal-card-hover flex min-w-0 items-center gap-3 p-4"
            >
              <span className="portal-icon-tile">
                <Icon size={17} aria-hidden />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold text-portal-ink">{label}</span>
                <span className="block truncate text-xs text-portal-muted">{hint}</span>
              </span>
              <ArrowRight size={15} className="shrink-0 text-portal-accent" aria-hidden />
            </Link>
          ))}
        </div>
      </section>

      <div className="rounded-xl border border-portal-line bg-portal-accent-subtle p-4 text-sm leading-relaxed text-portal-muted">
        <p className="font-semibold text-portal-ink">Before you contact us</p>
        <p className="mt-1">
          Keep your booking reference ready. Payment questions can also be reviewed in Payments, and verification
          or notification changes can be made in Settings.
        </p>
      </div>
    </div>
  );
}
