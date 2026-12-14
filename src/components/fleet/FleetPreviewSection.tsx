import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { SectionHeader } from '@/components/home/SectionHeader';
import { FleetCategoryFilter } from '@/components/fleet/FleetCategoryFilter';
import { VehicleGrid } from '@/components/fleet/VehicleGrid';
import { useBusiness } from '@/context/SettingsContext';
import { useFleetData } from '@/hooks/useFleetData';
import { INITIAL_VISIBLE_VEHICLES, VEHICLES_PER_LOAD } from '@/data/demoVehicles';
import { vehicleCategorySlug, vehicleImage, type DisplayVehicle } from '@/lib/fleet';
import { useSiteContent } from '@/hooks/useSiteContent';

const DEFAULT_FLEET_COPY = {
  eyebrow: 'OUR VEHICLES',
  title: 'Choose your ride',
  description: 'SUVs, Tempo Travellers, Mini Buses, Luxury Buses and Sleeper Buses — all with AC, a trained driver and maintained for comfortable journeys.',
  note: 'Prices are indicative; live fleet records, rates and availability are confirmed on enquiry.',
  cta: 'Explore All Vehicles',
};

export function FleetPreviewSection() {
  const business = useBusiness();
  const { categories, allVehicles } = useFleetData();
  const { data: copy } = useSiteContent('fleet-section', DEFAULT_FLEET_COPY);
  const [activeSlug, setActiveSlug] = useState('all');
  const [visibleCount, setVisibleCount] = useState(INITIAL_VISIBLE_VEHICLES);

  const filtered = useMemo<DisplayVehicle[]>(() => {
    if (activeSlug === 'all') return allVehicles;
    return allVehicles.filter((vehicle) => vehicleCategorySlug(vehicle, categories) === activeSlug);
  }, [activeSlug, allVehicles, categories]);

  const selectCategory = (slug: string) => {
    setActiveSlug(slug);
    setVisibleCount(INITIAL_VISIBLE_VEHICLES);

    const nextVehicles = slug === 'all'
      ? allVehicles
      : allVehicles.filter((vehicle) => vehicleCategorySlug(vehicle, categories) === slug);

    nextVehicles.slice(0, INITIAL_VISIBLE_VEHICLES).forEach((vehicle) => {
      const slugForCategory = vehicleCategorySlug(vehicle, categories);
      const image = vehicleImage(vehicle, slugForCategory);
      const preload = new Image();
      preload.src = image.src;
    });
  };

  return (
    <section className="border-y border-line bg-white py-16 lg:py-24" aria-labelledby="our-vehicles-heading">
      <div className="container-site">
        <SectionHeader
          id="our-vehicles-heading"
          eyebrow={copy.eyebrow}
          title={copy.title}
          description={copy.description}
        />

        <FleetCategoryFilter activeSlug={activeSlug} onSelect={selectCategory} />

        <div className="mt-8">
          <VehicleGrid
            vehicles={filtered}
            visibleCount={visibleCount}
            categories={categories}
            whatsapp={business.whatsapp}
            remaining={Math.max(0, filtered.length - visibleCount)}
            onLoadMore={() => setVisibleCount((count) => count + VEHICLES_PER_LOAD)}
            emptyLabel="No vehicles in this category yet. Please enquire and we will suggest a suitable option."
          />
        </div>

        <div className="mt-10 flex flex-col items-center gap-3 border-t border-line pt-8 text-center">
          <p className="text-xs leading-relaxed text-navy-500">{copy.note}</p>
          <Link to="/fleet" className="btn-gold">
            {copy.cta} <ArrowRight size={15} aria-hidden />
          </Link>
        </div>
      </div>
    </section>
  );
}
