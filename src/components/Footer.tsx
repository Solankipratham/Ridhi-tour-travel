import { Link } from 'react-router-dom';
import { Mail, Phone, MapPin, Clock, ArrowUpRight } from 'lucide-react';
import { contactNumbers, FOOTER_LINKS, SITE, telHref } from '@/lib/constants';
import { useBusiness } from '@/context/SettingsContext';
import { BrandLogo } from '@/components/BrandLogo';
import { WhatsAppContactLinks } from '@/components/whatsapp/WhatsAppContactLinks';
import { genericEnquiryMessage } from '@/lib/whatsapp';

export function Footer() {
  const year = new Date().getFullYear();
  const business = useBusiness();
  const hasEmail = business.email.includes('@');

  return (
    <footer className="surface-dark">
      <div className="container-site py-14 lg:py-20">
        <div className="grid gap-12 md:grid-cols-2 lg:grid-cols-12">
          {/* Brand */}
          <div className="lg:col-span-4">
            <div className="mb-5 flex items-center gap-3">
              <BrandLogo
                size="lg"
                tone="dark"
                className="sm:h-12 sm:max-w-[4.5rem]"
                alt={SITE.name}
              />
              <span className="font-display text-lg font-semibold text-white">
                Riddhi <span className="text-gold-400">Tour &amp; Travels</span>
              </span>
            </div>
            <p className="mb-6 max-w-sm text-sm leading-relaxed text-navy-300">
              One-way taxis, airport transfers, local rentals and thoughtfully planned tours —
              from New Ranip, Ahmedabad. Every enquiry is personally reviewed by our team.
            </p>
            <div className="flex flex-wrap gap-2">
              <Link to="/book" className="btn-gold !px-5">
                Plan a journey <ArrowUpRight size={15} aria-hidden />
              </Link>
              <WhatsAppContactLinks
                message={genericEnquiryMessage()}
                label="WhatsApp"
                compact
                className="flex flex-col"
                primaryClassName="btn !border-white/20 !bg-white/5 !text-white hover:!bg-white/10"
              />
            </div>
          </div>

          {/* Service links */}
          <nav aria-label="Service links" className="lg:col-span-2">
            <h3 className="mb-4 text-[11px] font-bold uppercase tracking-[0.18em] text-gold-400">Services</h3>
            <ul className="space-y-3 text-sm">
              {FOOTER_LINKS.services.map((l) => (
                <li key={l.to}>
                  <Link to={l.to} className="text-navy-300 transition-colors hover:text-white">{l.label}</Link>
                </li>
              ))}
            </ul>
          </nav>

          {/* Company links */}
          <nav aria-label="Company links" className="lg:col-span-2">
            <h3 className="mb-4 text-[11px] font-bold uppercase tracking-[0.18em] text-gold-400">Company</h3>
            <ul className="space-y-3 text-sm">
              {FOOTER_LINKS.company.map((l) => (
                <li key={l.to}>
                  <Link to={l.to} className="text-navy-300 transition-colors hover:text-white">{l.label}</Link>
                </li>
              ))}
            </ul>
          </nav>

          {/* Explore + legal */}
          <nav aria-label="Explore and legal links" className="lg:col-span-2">
            <h3 className="mb-4 text-[11px] font-bold uppercase tracking-[0.18em] text-gold-400">Explore</h3>
            <ul className="space-y-3 text-sm">
              {FOOTER_LINKS.explore.map((l) => (
                <li key={l.to}>
                  <Link to={l.to} className="text-navy-300 transition-colors hover:text-white">{l.label}</Link>
                </li>
              ))}
            </ul>
            <h3 className="mb-4 mt-7 text-[11px] font-bold uppercase tracking-[0.18em] text-gold-400">Legal</h3>
            <ul className="space-y-3 text-sm">
              {FOOTER_LINKS.legal.map((l) => (
                <li key={l.to}>
                  <Link to={l.to} className="text-navy-300 transition-colors hover:text-white">{l.label}</Link>
                </li>
              ))}
            </ul>
          </nav>

          {/* Contact */}
          <div className="lg:col-span-2">
            <h3 className="mb-4 text-[11px] font-bold uppercase tracking-[0.18em] text-gold-400">Contact</h3>
            <ul className="space-y-4 text-sm">
              <li className="flex items-start gap-2.5">
                <MapPin size={16} className="mt-0.5 shrink-0 text-gold-400" aria-hidden />
                <span className="leading-relaxed text-navy-300">{business.address}</span>
              </li>
              {contactNumbers().map((contact) => (
                <li key={contact.phone} className="flex items-start gap-2.5">
                  <Phone size={16} className="mt-0.5 shrink-0 text-gold-400" aria-hidden />
                  <a href={telHref(contact.phone)} className="text-navy-300 hover:text-white">
                    {contact.phone} <span className="text-navy-400">({contact.name})</span>
                  </a>
                </li>
              ))}
              {hasEmail && (
                <li className="flex items-start gap-2.5">
                  <Mail size={16} className="mt-0.5 shrink-0 text-gold-400" aria-hidden />
                  <a href={`mailto:${business.email}`} className="break-all text-navy-300 hover:text-white">{business.email}</a>
                </li>
              )}
              <li className="flex items-start gap-2.5">
                <Clock size={16} className="mt-0.5 shrink-0 text-gold-400" aria-hidden />
                <span className="text-navy-300">{business.hours}</span>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-12 flex flex-col items-center justify-between gap-4 border-t border-white/10 pt-6 text-xs text-navy-400 sm:flex-row">
          <p>© {year} {SITE.name}. All rights reserved.</p>
          <p>
            Crafted for travellers in Ahmedabad ·{' '}
            <Link to="/contact" className="text-navy-300 underline decoration-navy-400 underline-offset-4 hover:text-white hover:decoration-white">Get in touch</Link>
          </p>
        </div>
      </div>
    </footer>
  );
}
