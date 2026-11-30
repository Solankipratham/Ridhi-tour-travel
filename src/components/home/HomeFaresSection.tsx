import { useEffect, useMemo, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { SectionHeader } from '@/components/home/SectionHeader';
import { HomeFareCard } from '@/components/home/HomeFareCard';
import { EmptyState } from '@/components/ui';
import { useBusiness } from '@/context/SettingsContext';
import {
  DEFAULT_HOME_FARES_COPY,
  HOME_FARE_FILTERS,
  HOME_FARES_INITIAL_VISIBLE,
  HOME_FARES_LOAD_STEP,
} from '@/data/homeFares';
import { useHomeFares } from '@/hooks/useHomeFares';
import { useSiteContent } from '@/hooks/useSiteContent';
import { cn } from '@/lib/utils';

export function HomeFaresSection() {
  const { data: copy } = useSiteContent('home-fares', DEFAULT_HOME_FARES_COPY);
  const { data: vehicles } = useHomeFares(copy.showDemoFares);
  const { whatsapp } = useBusiness();
  const [activeCategory, setActiveCategory] = useState<string>('all');
  const [visibleCount, setVisibleCount] = useState(HOME_FARES_INITIAL_VISIBLE);

  useEffect(() => {
    setVisibleCount(HOME_FARES_INITIAL_VISIBLE);
  }, [activeCategory]);

  const filtered = useMemo(() => {
    const sorted = [...vehicles].sort((a, b) =>
      Number(b.featured) - Number(a.featured)
      || a.sortOrder - b.sortOrder
      || a.name.localeCompare(b.name),
    );
    return activeCategory === 'all'
      ? sorted
      : sorted.filter((vehicle) => vehicle.categorySlug === activeCategory);
  }, [vehicles, activeCategory]);

  const visible = filtered.slice(0, visibleCount);
  const remaining = Math.max(0, filtered.length - visible.length);

  return (
    <section id="our-fares" className="border-y border-line bg-navy-50/40 py-16 lg:py-24" aria-labelledby="home-fares-heading">
      <div className="container-site">
        <SectionHeader
          id="home-fares-heading"
          eyebrow={copy.eyebrow}
          title={copy.title}
          description={copy.description}
        />

        <p className="mx-auto -mt-4 mb-9 max-w-3xl text-center text-sm font-medium leading-relaxed text-navy-700">
          {copy.supportingText}
        </p>

        <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-2 sm:mx-0 sm:flex-wrap sm:justify-center sm:px-0" role="tablist" aria-label="Filter fares by vehicle category">
          {HOME_FARE_FILTERS.map((filter) => (
            <button
              key={filter.slug}
              type="button"
              role="tab"
              aria-selected={activeCategory === filter.slug}
              onClick={() => setActiveCategory(filter.slug)}
              className={cn(
                'shrink-0 rounded-md border px-4 py-2 text-xs font-semibold transition-colors',
                activeCategory === filter.slug
                  ? 'border-navy-950 bg-navy-950 text-white'
                  : 'border-line bg-white text-navy-600 hover:border-gold-400 hover:text-navy-950',
              )}
            >
              {filter.label}
            </button>
          ))}
        </div>

        {visible.length ? (
          <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {visible.map((vehicle) => (
              <HomeFareCard
                key={vehicle.id}
                vehicle={vehicle}
                bookLabel={copy.bookLabel}
                quoteLabel={copy.quoteLabel}
                whatsappLabel={copy.whatsappLabel}
                whatsapp={whatsapp}
              />
            ))}
          </div>
        ) : (
          <div className="mt-8">
            <EmptyState
              title="No vehicles in this category"
              description="Choose another category to see more vehicles, or ask our team for a custom quote."
            />
          </div>
        )}

        {remaining > 0 && (
          <div className="mt-9 flex flex-col items-center gap-2">
            <button
              type="button"
              onClick={() => setVisibleCount((count) => count + HOME_FARES_LOAD_STEP)}
              className="btn-outline !px-5 !py-2.5 !text-sm"
            >
              {copy.loadMoreLabel} <ChevronDown size={15} aria-hidden />
            </button>
            <p className="text-xs text-navy-500" aria-live="polite">
              {remaining} more vehicle{remaining === 1 ? '' : 's'} available
            </p>
          </div>
        )}
      </div>
    </section>
  );
}
