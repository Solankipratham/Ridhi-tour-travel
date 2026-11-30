import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowRight, MapPin } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import type { Destination } from '@/types';
import { Seo } from '@/components/Seo';
import { LazyImage } from '@/components/LazyImage';
import { EmptyState } from '@/components/ui';
import { SectionHeader } from '@/components/home/SectionHeader';
import { ContactCTA } from '@/components/home/Enquiry';
import { WhatsAppContactLinks } from '@/components/whatsapp/WhatsAppContactLinks';
import { TRAVEL_IMAGE_FALLBACK } from '@/lib/imageFallbacks';
import { destinationEnquiryMessage } from '@/lib/whatsapp';

export default function Destinations() {
  const [items, setItems] = useState<Destination[] | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    supabase
      .from('destinations')
      .select('*')
      .eq('active', true)
      .order('featured', { ascending: false })
      .order('sort_order', { ascending: true })
      .then(({ data, error: err }) => {
        if (cancelled) return;
        if (err) {
          console.error('[destinations]', err.message);
          setError('Destinations could not be loaded. Please refresh.');
          setItems([]);
          return;
        }
        setItems((data as Destination[]) ?? []);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const domestic = (items ?? []).filter((d) => d.category === 'domestic');
  const international = (items ?? []).filter((d) => d.category === 'international');

  const renderGrid = (list: Destination[]) => (
    <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
      {list.map((d, i) => (
        <motion.article
          key={d.id}
          id={d.slug}
          initial={{ opacity: 0, y: 22 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: '-60px' }}
          transition={{ duration: 0.45, delay: Math.min(i * 0.06, 0.3) }}
          className="card-hover group flex flex-col overflow-hidden scroll-mt-24"
        >
          <div className="relative">
            <LazyImage
              src={d.image_url ?? TRAVEL_IMAGE_FALLBACK}
              alt={d.name}
              aspect="aspect-[16/10]"
              className="transition-transform duration-500 group-hover:scale-105"
            />
            {d.featured && (
              <span className="badge absolute left-3 top-3 bg-gold-500 text-navy-950">Popular</span>
            )}
          </div>
          <div className="flex flex-1 flex-col p-5">
            <div className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-navy-500">
              <MapPin size={13} className="text-gold-500" aria-hidden />
              {d.region || d.country}
            </div>
            <h2 className="mb-1.5 font-display text-lg font-semibold text-navy-950">{d.name}</h2>
            <p className="mb-4 line-clamp-3 flex-1 text-sm leading-relaxed text-navy-600">{d.summary}</p>

            {d.attractions.length > 0 && (
              <div className="mb-4 flex flex-wrap gap-1.5">
                {d.attractions.slice(0, 3).map((a) => (
                  <span key={a} className="rounded-full bg-navy-50 px-2.5 py-1 text-[11px] font-medium text-navy-600">
                    {a}
                  </span>
                ))}
              </div>
            )}

            <Link
              to={`/packages?search=${encodeURIComponent(d.name)}`}
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-navy-900 transition-colors hover:text-gold-700"
            >
              View packages <ArrowRight size={15} aria-hidden />
            </Link>

            <WhatsAppContactLinks
              message={destinationEnquiryMessage(d.name)}
              label="WhatsApp"
              ariaContext={d.name}
              compact
              className="mt-3 flex flex-col items-start"
            />
          </div>
        </motion.article>
      ))}
    </div>
  );

  return (
    <>
      <Seo
        title="Destinations"
        description="Browse popular travel destinations across India and the world — Goa, Kashmir, Kerala, Dubai, Bali, Thailand, Europe and more."
        path="/destinations"
      />

      <section className="bg-navy-950 py-14 lg:py-20">
        <div className="container-site">
          <p className="section-eyebrow-inverse mb-3">Destinations</p>
          <h1 className="page-title max-w-3xl text-white">
            Handpicked places our travellers love
          </h1>
          <p className="page-lead">
            Every destination we sell is visited and verified by our team. Tap any place to see the
            packages we run there.
          </p>
        </div>
      </section>

      <section className="container-site py-14 lg:py-20">
        {error && <div className="mb-8"><EmptyState title="Something went wrong" description={error} /></div>}

        {items === null ? (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="skeleton aspect-[16/10] rounded-2xl" />
            ))}
          </div>
        ) : items.length === 0 ? (
          <EmptyState title="No destinations yet" description="Check back soon — new destinations are added every week." />
        ) : (
          <>
            {domestic.length > 0 && (
              <div className="mb-14">
                <SectionHeader
                  eyebrow="India"
                  title="Domestic destinations"
                  description="Mountain valleys, backwater escapes, desert forts and island beaches."
                  align="left"
                />
                {renderGrid(domestic)}
              </div>
            )}
            {international.length > 0 && (
              <div>
                <SectionHeader
                  eyebrow="International"
                  title="Worldwide destinations"
                  description="Short-haul favourites and long-haul classics, with visa support included."
                  align="left"
                />
                {renderGrid(international)}
              </div>
            )}
          </>
        )}
      </section>

      <ContactCTA />
    </>
  );
}
