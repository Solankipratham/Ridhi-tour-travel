import { motion } from 'framer-motion';
import {
  ShieldCheck,
  Wallet,
  MapPin,
  Headphones,
  BadgeCheck,
  ClipboardList,
} from 'lucide-react';
import { SectionHeader } from './SectionHeader';

const FEATURES = [
  {
    icon: ClipboardList,
    title: 'Enquiry before payment',
    text: 'Share your plans first. We confirm availability and discuss the fare before any payment.',
  },
  {
    icon: Wallet,
    title: 'Transparent pricing',
    text: 'Quotations explain what is included, so there are no surprises before confirmation.',
  },
  {
    icon: BadgeCheck,
    title: 'Reviewed details',
    text: 'Vehicle, timing and route details are checked with you before the journey is confirmed.',
  },
  {
    icon: MapPin,
    title: 'Practical itineraries',
    text: 'Routes are planned around your pickup, drop, dates and group size.',
  },
  {
    icon: Headphones,
    title: 'Human support',
    text: 'A real team member handles changes and questions through the contact details on this site.',
  },
  {
    icon: ShieldCheck,
    title: 'Trackable enquiries',
    text: 'Every ground enquiry receives a reference and a visible status you can revisit.',
  },
];

export function WhyChooseUs() {
  return (
    <section className="container-site py-16 lg:py-24" aria-labelledby="why-heading">
      <SectionHeader
        eyebrow="Why Choose Us"
        title="Travel planning, handled properly"
        description="Clear communication, honest quotes and a local team that stays accountable from enquiry to drop-off."
        id="why-heading"
      />

      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {FEATURES.map((f, i) => (
          <motion.div
            key={f.title}
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: '-60px' }}
            transition={{ duration: 0.45, delay: i * 0.06 }}
            className="group rounded-2xl border border-navy-100 bg-white p-6 transition-all hover:border-gold-300 hover:shadow-card"
          >
            <span className="mb-4 inline-flex h-11 w-11 items-center justify-center rounded-xl bg-navy-950 text-gold-400 transition-transform group-hover:scale-105">
              <f.icon size={20} aria-hidden />
            </span>
            <h3 className="mb-1.5 font-display text-base font-semibold text-navy-950">{f.title}</h3>
            <p className="text-sm leading-relaxed text-navy-600">{f.text}</p>
          </motion.div>
        ))}
      </div>
    </section>
  );
}
