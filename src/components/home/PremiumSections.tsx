import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion, useReducedMotion } from 'framer-motion';
import {
  ArrowRight, ArrowUpRight, Plane, Route, Repeat2, Clock3, BriefcaseBusiness,
  Compass, ShieldCheck, BadgeCheck, ClipboardList, CalendarCheck2,
  MapPin, Mail, ChevronDown,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { LazyImage } from '@/components/LazyImage';
import { SectionHeader } from '@/components/home/SectionHeader';
import { HeroDeviceShowcase } from '@/components/home/HeroDeviceShowcase';
import { isEmbeddedFrame } from '@/lib/embed';
import { WhatsAppContactLinks } from '@/components/whatsapp/WhatsAppContactLinks';
import { useBusiness } from '@/context/SettingsContext';
import { useSiteContent, useBookingServices } from '@/hooks/useSiteContent';
import { DEFAULT_FAQ_CONTENT, normalizeFaqItems, type FaqContent } from '@/data/faqContent';

import {
  serviceEnquiryMessage,
} from '@/lib/whatsapp';
import { cn } from '@/lib/utils';

/* -------------------------------------------------------------------------- */
/* Hero                                                                        */
/* -------------------------------------------------------------------------- */

const heroStagger = {
  hidden: {},
  visible: { transition: { staggerChildren: 0.08, delayChildren: 0.04 } },
};

const heroItem = {
  hidden: { opacity: 0, y: 14 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.55, ease: [0.22, 1, 0.36, 1] as const },
  },
};

interface HeroContent {
  eyebrow: string;
  title: string;
  accent: string;
  titleSuffix: string;
  description: string;
  primaryCta: string;
  primaryHref: string;
  secondaryCta: string;
  secondaryHref: string;
  trustBadges: { title: string; text: string }[];
}

const DEFAULT_HERO: HeroContent = {
  eyebrow: 'Premium cab & tour booking · Ahmedabad',
  title: 'Travel well,',
  accent: 'wherever',
  titleSuffix: 'life takes you.',
  description: 'One-way taxis, airport transfers, local city rentals and handcrafted tours. Enquire in minutes, get a clear quote and travel with a team you can track.',
  primaryCta: 'Book your journey',
  primaryHref: '/book',
  secondaryCta: 'Explore the fleet',
  secondaryHref: '/fleet',
  trustBadges: [
    { title: 'No payment to enquire', text: 'Confirm availability first' },
    { title: 'Clear, final quotation', text: 'Fare agreed before travel' },
    { title: 'Real booking ID', text: 'Track your enquiry online' },
    { title: 'Local, responsive team', text: 'Based in Ahmedabad' },
  ],
};

export function PremiumHero() {
  const reduceMotion = useReducedMotion();
  const inFrame = isEmbeddedFrame();
  const { data: hero } = useSiteContent<HeroContent>('hero', DEFAULT_HERO);
  const primaryHref = hero.primaryHref === '#booking' ? '/book' : hero.primaryHref;
  const [isDesktop, setIsDesktop] = useState(
    () => typeof window !== 'undefined' && window.matchMedia('(min-width: 768px)').matches,
  );

  useEffect(() => {
    const query = window.matchMedia('(min-width: 768px)');
    const update = () => setIsDesktop(query.matches);
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);

  // No entrance animation on mobile; reduced-motion users get neither.
  const allowMotion = isDesktop && !reduceMotion;
  const motionProps = allowMotion
    ? { initial: 'hidden' as const, animate: 'visible' as const }
    : { initial: false as const, animate: undefined };

  return (
    <section className="hero-section relative flex items-center overflow-hidden bg-gradient-to-br from-white via-canvas to-navy-50 text-navy-950">
      <div className="pointer-events-none absolute inset-0" aria-hidden>
        <div className="absolute -right-24 -top-24 h-[420px] w-[420px] rounded-full bg-gold-300/20 blur-3xl" />
      </div>

      <div className="container-site relative">
        <div
          className={cn(
            'grid w-full items-center gap-10 py-14 sm:py-16 lg:grid-cols-[minmax(0,0.94fr)_minmax(0,1.06fr)] lg:gap-8 lg:py-20 xl:gap-12',
            inFrame && 'lg:grid-cols-1',
          )}
        >
          <motion.div
            variants={heroStagger}
            initial={motionProps.initial}
            animate={motionProps.animate}
            className="mx-auto flex w-full max-w-[620px] flex-col justify-center lg:mx-0 lg:max-w-[560px]"
          >
            <motion.p variants={heroItem} className="section-eyebrow text-[10px] text-gold-700 sm:text-[11px]">
              {hero.eyebrow}
            </motion.p>
            <motion.h1 variants={heroItem} className="hero-title mt-5 text-navy-950">
              {hero.title} <span className="text-gold-700">{hero.accent}</span> {hero.titleSuffix}
            </motion.h1>
            <motion.p variants={heroItem} className="lead-copy mt-5 max-w-[560px]">
              {hero.description}
            </motion.p>
            <motion.div variants={heroItem} className="mt-7 flex flex-wrap gap-3 sm:mt-8">
              {primaryHref.startsWith('/') ? (
                <Link to={primaryHref} className="btn-gold">
                  {hero.primaryCta} <ArrowRight size={16} aria-hidden />
                </Link>
              ) : (
                <a href={primaryHref} className="btn-gold">
                  {hero.primaryCta} <ArrowRight size={16} aria-hidden />
                </a>
              )}
              <Link to={hero.secondaryHref} className="btn-outline">
                {hero.secondaryCta} <ArrowUpRight size={15} aria-hidden />
              </Link>
            </motion.div>

            <motion.div
              variants={heroItem}
              className="mt-9 grid max-w-[560px] grid-cols-1 gap-x-6 gap-y-5 border-t border-navy-200 pt-7 sm:mt-10 sm:grid-cols-2"
            >
              {(hero.trustBadges ?? []).map((item) => (
                <div key={item.title} className="flex items-start gap-2.5">
                  <BadgeCheck size={17} className="mt-0.5 shrink-0 text-gold-700" aria-hidden />
                  <div>
                    <p className="text-xs font-semibold text-navy-950">{item.title}</p>
                    <p className="muted-copy mt-0.5 text-[11px]">{item.text}</p>
                  </div>
                </div>
              ))}
            </motion.div>
          </motion.div>

          {!inFrame && (
            <div className="relative flex w-full items-center justify-center lg:pl-2">
              <HeroDeviceShowcase allowMotion={allowMotion} />
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

/* -------------------------------------------------------------------------- */
/* Services                                                                     */
/* -------------------------------------------------------------------------- */

interface ServiceCard {
  code: string;
  icon: LucideIcon;
  title: string;
  text: string;
  to: string;
}

const SERVICE_ICONS: Record<string, LucideIcon> = {
  one_way: ArrowRight,
  round_trip: Repeat2,
  airport_pickup: Plane,
  airport_drop: Plane,
  local_rental: Clock3,
  tour_package: Compass,
  corporate: BriefcaseBusiness,
  Compass,
};

const DEFAULT_SERVICES: ServiceCard[] = [
  {
    code: 'corporate',
    icon: BriefcaseBusiness,
    title: 'Corporate Travel',
    text: 'Transportation for corporate meetings, employees, events and business travel.',
    to: '/corporate',
  },
  {
    code: 'round_trip',
    icon: Repeat2,
    title: 'Outstation Travel',
    text: 'Long-distance journeys, holidays, family trips and group travel.',
    to: '/book?type=round_trip',
  },
  {
    code: 'airport_pickup',
    icon: Plane,
    title: 'Airport Pickup & Drop',
    text: 'Airport transfers, pickups and drop-offs.',
    to: '/book?type=airport_pickup',
  },
  {
    code: 'local_rental',
    icon: Compass,
    title: 'City Tours',
    text: 'Local sightseeing, city exploration and customized local trips.',
    to: '/book?type=local_rental',
  },
];

const SERVICE_LINK: Record<string, string> = {
  tour_package: '/packages',
  corporate: '/corporate',
};

interface SectionCopy {
  eyebrow: string;
  title: string;
  description: string;
}

const DEFAULT_SERVICE_COPY: SectionCopy = {
  eyebrow: 'OUR SERVICES',
  title: 'Travel services for every journey',
  description: 'From business travel to family holidays, choose the service that fits your plans.',
};

function serviceIcon(code: string): LucideIcon {
  return SERVICE_ICONS[code] ?? Route;
}

export function ServicesSection() {
  const { data: copy } = useSiteContent<SectionCopy>('services-section', DEFAULT_SERVICE_COPY);
  const { services } = useBookingServices();
  const cards: ServiceCard[] = services.length
    ? services.filter((s) => s.show_on_home).map((s) => ({
        code: s.code,
        icon: serviceIcon(s.icon || s.code),
        title: s.title,
        text: s.short_description || s.description,
        to: SERVICE_LINK[s.code] ?? `/book?type=${s.code}`,
      }))
    : DEFAULT_SERVICES;

  return (
    <section className="border-y border-line bg-white py-16 lg:py-24">
      <div className="container-site">
        <SectionHeader eyebrow={copy.eyebrow} title={copy.title} description={copy.description} />
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {cards.map((s, i) => (
            <motion.div
              key={s.code}
              initial={{ opacity: 0, y: 18 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.4, delay: Math.min(i * 0.04, 0.2) }}
            >
              <div className="card-hover group flex h-full flex-col p-6">
                <span className="mb-5 flex h-12 w-12 items-center justify-center rounded-xl bg-navy-50 text-navy-800 transition-colors group-hover:bg-gold-50 group-hover:text-gold-700">
                  <s.icon size={21} aria-hidden />
                </span>
                <h3 className="mb-2 font-display text-lg font-semibold text-navy-950">{s.title}</h3>
                <p className="flex-1 text-sm leading-relaxed text-navy-600">{s.text}</p>
                <div className="mt-5 flex items-center gap-3">
                  <WhatsAppContactLinks
                    message={serviceEnquiryMessage(s.code)}
                    label="Enquire"
                    ariaContext={s.title}
                    className="shrink-0"
                    compact
                  />
                  <Link to={s.to} className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap text-sm font-semibold text-gold-700 hover:underline">
                    View details <ArrowRight size={15} aria-hidden className="transition-transform group-hover:translate-x-1" />
                  </Link>
                </div>
              </div>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* -------------------------------------------------------------------------- */
/* How it works                                                                 */
/* -------------------------------------------------------------------------- */

interface HowItWorksContent extends SectionCopy {
  cta: string;
  steps: { title: string; text: string }[];
}

const DEFAULT_HOW: HowItWorksContent = {
  eyebrow: 'Simple process',
  title: 'How booking works',
  description: 'No payment at enquiry stage. Nothing is confirmed until our team confirms it.',
  cta: 'Start your enquiry',
  steps: [
    { title: 'Submit an enquiry', text: 'Route, date, passengers and vehicle preference — takes about a minute.' },
    { title: 'We verify & quote', text: 'Our team checks availability and shares a final, transparent fare.' },
    { title: 'Confirm your trip', text: 'Once confirmed, we share vehicle and driver details before pickup.' },
  ],
};

const STEP_ICONS = [ClipboardList, ShieldCheck, CalendarCheck2];

export function HowItWorks() {
  const { data: content } = useSiteContent<HowItWorksContent>('how-it-works', DEFAULT_HOW);
  const steps = (content.steps ?? DEFAULT_HOW.steps).map((step, i) => ({ ...step, icon: STEP_ICONS[i] ?? ClipboardList }));
  return (
    <section className="surface-dark py-16 lg:py-24">
      <div className="container-site">
        <div className="mb-12 max-w-2xl">
          <p className="section-eyebrow-inverse">{content.eyebrow}</p>
          <h2 className="section-title-inverse mt-3">{content.title}</h2>
          <p className="mt-3 text-sm leading-relaxed text-navy-300">{content.description}</p>
        </div>
        <div className="grid gap-6 md:grid-cols-3">
          {steps.map((s, i) => (
            <div key={s.title} className="rounded-2xl border border-white/10 bg-white/[0.04] p-6">
              <div className="mb-5 flex items-center justify-between">
                <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-gold-400/15 text-gold-400"><s.icon size={20} aria-hidden /></span>
                <span className="font-display text-3xl font-semibold text-white/50">0{i + 1}</span>
              </div>
              <h3 className="mb-2 font-display text-lg font-semibold text-white">{s.title}</h3>
              <p className="text-sm leading-relaxed text-navy-300">{s.text}</p>
            </div>
          ))}
        </div>
        <div className="mt-9">
          <Link to="/book" className="btn-gold">{content.cta} <ArrowRight size={15} aria-hidden /></Link>
        </div>
      </div>
    </section>
  );
}

/* -------------------------------------------------------------------------- */
/* Reviews + gallery previews                                                   */
/* -------------------------------------------------------------------------- */

interface GalleryItem { id: string; title: string; image_url: string }
const DEFAULT_GALLERY_COPY: SectionCopy = {
  eyebrow: 'From our gallery',
  title: 'Scenes from our journeys',
  description: '',
};

export function GalleryPreview() {
  const [items, setItems] = useState<GalleryItem[]>([]);
  const { data: copy } = useSiteContent<SectionCopy>('gallery-section', DEFAULT_GALLERY_COPY);
  useEffect(() => {
    let cancelled = false;
    supabase.from('gallery').select('id, title, image_url').eq('active', true).order('sort_order').limit(4)
      .then(({ data }) => { if (!cancelled) setItems((data as GalleryItem[]) ?? []); });
    return () => { cancelled = true; };
  }, []);

  if (items.length === 0) return null;
  return (
    <section className="border-y border-line bg-white py-16 lg:py-20">
      <div className="container-site">
        <SectionHeader eyebrow={copy.eyebrow} title={copy.title} description={copy.description || undefined} action={{ label: 'View gallery', to: '/gallery' }} />
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {items.map((item) => (
            <LazyImage key={item.id} src={item.image_url} alt={item.title || 'Gallery image'} aspect="aspect-[4/3]" className="rounded-2xl" />
          ))}
        </div>
      </div>
    </section>
  );
}

/* -------------------------------------------------------------------------- */
/* FAQs (editable via site_content) + CTA                                       */
/* -------------------------------------------------------------------------- */

export function FaqSection() {
  const { data: content } = useSiteContent<FaqContent>('faqs', DEFAULT_FAQ_CONTENT);
  const storedFaqs = normalizeFaqItems(content.faqs);
  const faqs = storedFaqs.length ? storedFaqs : DEFAULT_FAQ_CONTENT.faqs;
  const [open, setOpen] = useState<number | null>(0);
  const [hovered, setHovered] = useState<number | null>(null);
  const [hoverSuppressed, setHoverSuppressed] = useState<number | null>(null);

  return (
    <section className="py-16 lg:py-24">
      <div className="container-site grid gap-10 lg:grid-cols-[0.8fr_1.2fr]">
        <div>
          <p className="section-eyebrow">{content.eyebrow}</p>
          <h2 className="section-title mt-3">{content.title}</h2>
          <p className="mt-4 text-sm leading-relaxed text-navy-600">{content.description}</p>
          <Link to="/faq" className="btn-outline mt-5">{content.linkLabel} <ArrowRight size={15} aria-hidden /></Link>
        </div>
        <div className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-white">
          {faqs.map((faq, i) => {
            const expanded = open === i || (hovered === i && hoverSuppressed !== i);
            return (
              <div
                key={faq.question}
                onMouseEnter={() => {
                  setHovered(i);
                  setHoverSuppressed(null);
                }}
                onMouseLeave={() => {
                  setHovered(null);
                  setHoverSuppressed(null);
                }}
              >
                <button
                  type="button"
                  onClick={() => {
                    setOpen(open === i ? null : i);
                    // Keep a click decisive: closing while hovered should
                    // collapse the answer until the pointer leaves and returns.
                    setHoverSuppressed(i);
                  }}
                  className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left text-sm font-semibold text-navy-900 hover:bg-navy-50/60"
                  aria-expanded={expanded}
                >
                  {faq.question}
                  <ChevronDown size={17} className={cn('shrink-0 text-navy-500 transition-transform', expanded && 'rotate-180')} aria-hidden />
                </button>
                {expanded && <p className="px-5 pb-5 text-sm leading-relaxed text-navy-600">{faq.answer}</p>}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

/* -------------------------------------------------------------------------- */
/* Contact CTA                                                                  */
/* -------------------------------------------------------------------------- */

interface CtaContent extends SectionCopy {
  heading: string;
  primaryCta: string;
  secondaryCta: string;
  whatsappMessage: string;
}

const DEFAULT_CTA: CtaContent = {
  eyebrow: "Let's plan your next trip",
  title: 'Ready when you are.',
  description: "Share your plans and we'll come back with availability and a clear fare.",
  heading: 'Ready when you are.',
  primaryCta: 'Make an enquiry',
  secondaryCta: 'Contact us',
  whatsappMessage: 'Hello Riddhi Tour & Travels, I would like to plan a trip.',
};

export function PremiumContactCTA() {
  const business = useBusiness();
  const { data: content } = useSiteContent<CtaContent>('contact-cta', DEFAULT_CTA);
  const email = business.email.includes('@');

  return (
    <section className="relative overflow-hidden rounded-3xl bg-navy-950 px-6 py-14 sm:px-10 lg:py-20">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_85%_20%,rgba(201,169,110,0.2),transparent_45%)]" aria-hidden />
      <div className="relative mx-auto max-w-3xl text-center">
        <p className="section-eyebrow-inverse">{content.eyebrow}</p>
        <h2 className="section-title-inverse mt-3">{content.title}</h2>
        <p className="mt-4 text-sm leading-relaxed text-navy-300">{content.description}</p>
        <div className="mt-7 flex flex-wrap justify-center gap-3">
          <Link to="/book" className="btn-gold">{content.primaryCta} <ArrowRight size={15} aria-hidden /></Link>
          <Link to="/contact" className="btn !border-white/20 !bg-white/5 !text-white hover:!bg-white/10">{content.secondaryCta}</Link>
        </div>
        <div className="mt-8 flex flex-wrap items-center justify-center gap-x-6 gap-y-3 text-xs text-navy-300">
          <span className="inline-flex items-center gap-1.5"><MapPin size={14} className="text-gold-400" aria-hidden /> {business.address}</span>
          <WhatsAppContactLinks
            message={content.whatsappMessage}
            label="WhatsApp"
            className="!gap-x-4"
            primaryClassName="inline-flex items-center gap-1.5 text-emerald-300 transition-colors hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#25D366]"
          />
          {email && (
            <a href={`mailto:${business.email}`} className="inline-flex items-center gap-1.5 hover:text-white">
              <Mail size={14} className="text-gold-400" aria-hidden /> {business.email}
            </a>
          )}
        </div>
      </div>
    </section>
  );
}
