import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '@/lib/supabase';
import { Seo } from '@/components/Seo';
import { LazyImage } from '@/components/LazyImage';
import { Alert, EmptyState, PageLoader } from '@/components/ui';
import { SectionHeader } from '@/components/home/SectionHeader';
import { Camera } from 'lucide-react';

interface GalleryItem { id: string; title: string; image_url: string; category: string }

export default function Gallery() {
  const [items, setItems] = useState<GalleryItem[] | null>(null);
  const [error, setError] = useState('');
  const [category, setCategory] = useState('all');

  useEffect(() => {
    let cancelled = false;
    supabase.from('gallery').select('id, title, image_url, category').eq('active', true).order('sort_order').then(({ data, error: loadError }) => {
      if (cancelled) return;
      if (loadError) {
        console.warn('[gallery] load failed', loadError.code);
        setError('Photos could not be loaded right now. Please try again shortly.');
      }
      setItems((data as GalleryItem[]) ?? []);
    });
    return () => { cancelled = true; };
  }, []);

  const categories = Array.from(new Set((items ?? []).map((i) => i.category).filter(Boolean)));
  const visible = (items ?? []).filter((i) => category === 'all' || i.category === category);

  return (
    <>
      <Seo title="Gallery" description="A look at the vehicles, journeys and destinations curated by Riddhi Tour & Travels." path="/gallery" />
      <section className="surface-dark">
        <div className="container-site py-14 lg:py-20">
          <p className="section-eyebrow-inverse">Gallery</p>
          <h1 className="mt-3 font-display text-4xl font-semibold text-white sm:text-5xl">Moments from the road</h1>
        </div>
      </section>

      <section className="container-site py-14 lg:py-20">
        {error && <div className="mb-6"><Alert type="error">{error}</Alert></div>}
        {categories.length > 1 && (
          <div className="no-scrollbar mb-8 flex gap-2 overflow-x-auto pb-1" role="group" aria-label="Filter gallery">
            {['all', ...categories].map((c) => (
              <button key={c} type="button" onClick={() => setCategory(c)} className={`btn shrink-0 !min-h-0 !px-4 !py-2 !text-xs ${category === c ? 'btn-primary' : 'btn-outline'}`}>
                {c === 'all' ? 'All photos' : c}
              </button>
            ))}
          </div>
        )}

        {items === null ? (
          <PageLoader label="Loading gallery" />
        ) : visible.length === 0 ? (
          <EmptyState icon={<Camera size={34} aria-hidden />} title="No photos published yet" description="Our gallery is being curated. Please check back soon." />
        ) : (
          <div className="columns-1 gap-5 sm:columns-2 lg:columns-3 [&>*]:mb-5">
            {visible.map((item) => (
              <figure key={item.id} className="break-inside-avoid overflow-hidden rounded-2xl border border-line bg-white shadow-card">
                <LazyImage src={item.image_url} alt={item.title || 'Riddhi Tour & Travels gallery image'} aspect="aspect-auto" />
                {(item.title || item.category) && (
                  <figcaption className="px-4 py-3 text-xs font-medium text-navy-600">
                    {item.title || item.category}
                  </figcaption>
                )}
              </figure>
            ))}
          </div>
        )}

        <div className="mt-14">
          <SectionHeader title="Travel with us" description="Your journey could be next." />
          <div className="text-center"><Link to="/book" className="btn-gold">Start an enquiry</Link></div>
        </div>
      </section>
    </>
  );
}
