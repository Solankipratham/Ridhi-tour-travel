import { Link } from 'react-router-dom';
import {
  BriefcaseBusiness, BusFront, CalendarRange, FileText, UsersRound,
  ShieldCheck, Headset, ArrowRight, Check,
} from 'lucide-react';
import { Seo } from '@/components/Seo';
import { BookingWidget } from '@/components/BookingWidget';
import { WhatsAppContactLinks } from '@/components/whatsapp/WhatsAppContactLinks';
import { SectionHeader } from '@/components/home/SectionHeader';
import { serviceEnquiryMessage } from '@/lib/whatsapp';

const SERVICES = [
  { icon: UsersRound, title: 'Employee transport', text: 'Daily pick-up and drop for teams across Ahmedabad and Gandhinagar.' },
  { icon: BusFront, title: 'Bulk vehicle requirements', text: 'Sedans, SUVs, tempo travellers and coaches for larger groups.' },
  { icon: CalendarRange, title: 'Events & conferences', text: 'Coordinated moves for guests, delegates and visiting clients.' },
  { icon: BriefcaseBusiness, title: 'Executive travel', text: 'Discreet, punctual, chauffeured travel for leadership teams.' },
];

const BENEFITS = [
  'A single point of contact for all travel coordination',
  'Invoicing and GST details captured with your enquiry',
  'Flexible daily, weekly, monthly and event-based services',
  'Vehicle and driver details shared before the trip',
];

export default function Corporate() {
  return (
    <>
      <Seo
        title="Corporate Travel & Employee Transportation"
        description="Corporate transportation, employee travel, event transport and bulk vehicle hire in Ahmedabad. Submit a corporate enquiry for a tailored plan."
        path="/corporate"
      />

      <section className="surface-dark relative overflow-hidden">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_75%_15%,rgba(201,169,110,0.15),transparent_45%)]" aria-hidden />
        <div className="container-site relative py-14 lg:py-20">
          <p className="section-eyebrow-inverse">Corporate travel desk</p>
          <h1 className="mt-3 max-w-3xl font-display text-4xl font-semibold leading-tight text-white sm:text-5xl">
            Movement that works around your business.
          </h1>
          <p className="mt-4 max-w-2xl text-sm leading-relaxed text-navy-300">
            From a one-off client transfer to an ongoing employee transport plan — tell us your
            requirements and our team will prepare a tailored quotation.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <a href="#corporate-enquiry" className="btn-gold">Request a quotation <ArrowRight size={15} aria-hidden /></a>
            <Link to="/fleet" className="btn !border-white/20 !bg-white/5 !text-white hover:!bg-white/10">View our fleet</Link>
            <WhatsAppContactLinks
              message={serviceEnquiryMessage('corporate')}
              label="WhatsApp enquiry"
            />
          </div>
        </div>
      </section>

      <section className="container-site py-14 lg:py-20">
        <SectionHeader
          eyebrow="What we handle"
          title="Business travel, without the logistics headache"
          description="One enquiry covers your people, routes, vehicles and billing needs."
        />
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {SERVICES.map((s) => (
            <div key={s.title} className="card p-6">
              <span className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl bg-gold-50 text-gold-700">
                <s.icon size={20} aria-hidden />
              </span>
              <h2 className="mb-2 font-display text-lg font-semibold text-navy-950">{s.title}</h2>
              <p className="text-sm leading-relaxed text-navy-600">{s.text}</p>
            </div>
          ))}
        </div>

        <div className="mt-14 grid min-w-0 gap-8 rounded-3xl border border-line bg-white p-8 shadow-card lg:grid-cols-2 lg:p-12">
          <div className="min-w-0">
            <SectionHeader
              eyebrow="Why partner with us"
              title="Built for reliability"
              align="left"
            />
            <ul className="mt-6 space-y-3">
              {BENEFITS.map((b) => (
                <li key={b} className="flex items-start gap-3 text-sm leading-relaxed text-navy-700">
                  <Check size={16} className="mt-0.5 shrink-0 text-emerald-600" aria-hidden /> {b}
                </li>
              ))}
            </ul>
            <div className="mt-8 grid gap-4 sm:grid-cols-2">
              <div className="flex items-start gap-3">
                <ShieldCheck size={18} className="shrink-0 text-gold-500" aria-hidden />
                <p className="text-xs leading-relaxed text-navy-600">Every request is reviewed by our team before a fare is quoted.</p>
              </div>
              <div className="flex items-start gap-3">
                <Headset size={18} className="shrink-0 text-gold-500" aria-hidden />
                <p className="text-xs leading-relaxed text-navy-600">Your nominated contact stays with you for the full contract.</p>
              </div>
              <div className="flex items-start gap-3 sm:col-span-2">
                <FileText size={18} className="shrink-0 text-gold-500" aria-hidden />
                <p className="text-xs leading-relaxed text-navy-600">GST information can be included at enquiry stage for smoother invoicing.</p>
              </div>
            </div>
          </div>
          <div id="corporate-enquiry" className="min-w-0 scroll-mt-24">
            <BookingWidget initialType="corporate" compact />
          </div>
        </div>
      </section>
    </>
  );
}
