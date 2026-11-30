import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ShieldCheck, HeartHandshake, Compass, Award, Users, Map } from 'lucide-react';
import { Seo } from '@/components/Seo';
import { SectionHeader } from '@/components/home/SectionHeader';
import { LazyImage } from '@/components/LazyImage';
import { ContactCTA } from '@/components/home/Enquiry';
import { TRAVEL_IMAGE_BACKGROUND } from '@/lib/imageFallbacks';

const VALUES = [
  { icon: ShieldCheck, title: 'Safety first', text: 'We confirm vehicle and driver availability before your journey is confirmed.' },
  { icon: HeartHandshake, title: 'Honest pricing', text: 'Itemised quotes explain what is included before you commit.' },
  { icon: Compass, title: 'Practical planning', text: 'Routes and timings are planned around your dates, group size and preferences.' },
  { icon: Award, title: 'Accountable service', text: 'Your booking reference and status stay visible so you know who to contact.' },
];

const STATS = [
  { value: 'Enquiry first', label: 'No payment to ask a question' },
  { value: 'Clear quotes', label: 'Fare discussed before travel' },
  { value: 'Local team', label: 'Based in Ahmedabad' },
  { value: 'One ID', label: 'Track every ground enquiry' },
];

export default function About() {
  return (
    <>
      <Seo
        title="About Us"
        description="Learn about Riddhi Tour & Travels — our story, our values and why thousands of travellers trust us to plan their holidays."
        path="/about"
      />

      {/* Hero */}
      <section className="relative overflow-hidden bg-navy-950 py-20 lg:py-28">
        <div
          aria-hidden
          className="absolute inset-0 opacity-20"
          style={{
            backgroundImage: TRAVEL_IMAGE_BACKGROUND,
            backgroundSize: 'cover',
            backgroundPosition: 'center',
          }}
        />
        <div className="container-site relative">
          <motion.div initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6 }} className="max-w-2xl">
            <p className="section-eyebrow-inverse mb-3">About us</p>
            <h1 className="font-display text-4xl font-semibold text-white sm:text-5xl">
              We plan journeys you remember for a lifetime
            </h1>
            <p className="mt-5 text-base leading-relaxed text-navy-200">
              Riddhi Tour &amp; Travels is a full-service travel company built on a simple idea:
              great holidays should be effortless to book and impossible to forget.
            </p>
          </motion.div>
        </div>
      </section>

      {/* Story */}
      <section className="container-site py-16 lg:py-24">
        <div className="grid items-center gap-10 lg:grid-cols-2">
          <LazyImage
            src="/Trave-about.png"
            alt="About Riddhi Tour & Travels"
            aspect="aspect-[4/3]"
            className="rounded-3xl shadow-card"
          />
          <div>
            <SectionHeader
              eyebrow="Our story"
              title="Travel experts, technology and trust"
              description="A small, local team that helps families, corporate groups and independent travellers plan journeys without losing the personal touch."
              align="left"
            />
            <div className="space-y-4 text-sm leading-relaxed text-navy-600">
              <p>
                Every enquiry is reviewed by a person. We confirm the route, vehicle availability and
                inclusions with you before a booking is confirmed.
              </p>
              <p>
                Our booking platform is built with the same standard of care: clear status tracking,
                secure sessions and privacy controls over your personal data.
              </p>
            </div>
            <div className="mt-7 flex flex-wrap gap-3">
              <Link to="/packages" className="btn-primary">Explore packages</Link>
              <Link to="/contact" className="btn-outline">Talk to an expert</Link>
            </div>
          </div>
        </div>
      </section>

      {/* Stats */}
      <section className="bg-navy-950 py-14">
        <div className="container-site grid grid-cols-2 gap-8 lg:grid-cols-4">
          {STATS.map((s) => (
            <div key={s.label} className="text-center">
              <div className="font-display text-3xl font-bold text-gold-400 sm:text-4xl">{s.value}</div>
              <div className="mt-1 text-xs font-medium uppercase tracking-wider text-navy-300 sm:text-sm">{s.label}</div>
            </div>
          ))}
        </div>
      </section>

      {/* Values */}
      <section className="container-site py-16 lg:py-24">
        <SectionHeader
          eyebrow="What we stand for"
          title="Values that shape every trip"
          description="The principles our team lives by, from the first phone call to the final airport drop."
        />
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {VALUES.map((v) => (
            <div key={v.title} className="rounded-2xl border border-navy-100 bg-white p-6">
              <span className="mb-4 inline-flex h-11 w-11 items-center justify-center rounded-xl bg-navy-950 text-gold-400">
                <v.icon size={20} aria-hidden />
              </span>
              <h3 className="mb-1.5 font-display text-base font-semibold text-navy-950">{v.title}</h3>
              <p className="text-sm leading-relaxed text-navy-600">{v.text}</p>
            </div>
          ))}
        </div>

        <div className="mt-12 grid gap-5 md:grid-cols-3">
          <div className="flex items-start gap-3 rounded-2xl bg-navy-50 p-5">
            <Users className="mt-0.5 shrink-0 text-gold-700" size={20} aria-hidden />
            <div>
              <h3 className="mb-1 font-display text-sm font-semibold text-navy-950">People-powered</h3>
              <p className="text-xs leading-relaxed text-navy-600">A dedicated trip coordinator for every booking.</p>
            </div>
          </div>
          <div className="flex items-start gap-3 rounded-2xl bg-navy-50 p-5">
            <Map className="mt-0.5 shrink-0 text-gold-700" size={20} aria-hidden />
            <div>
              <h3 className="mb-1 font-display text-sm font-semibold text-navy-950">Pan-India network</h3>
              <p className="text-xs leading-relaxed text-navy-600">Local partners in every destination we sell.</p>
            </div>
          </div>
          <div className="flex items-start gap-3 rounded-2xl bg-navy-50 p-5">
            <Award className="mt-0.5 shrink-0 text-gold-700" size={20} aria-hidden />
            <div>
              <h3 className="mb-1 font-display text-sm font-semibold text-navy-950">Licensed & insured</h3>
              <p className="text-xs leading-relaxed text-navy-600">Registered travel agency with GST compliance.</p>
            </div>
          </div>
        </div>
      </section>

      <ContactCTA />
    </>
  );
}
