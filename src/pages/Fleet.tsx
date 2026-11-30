import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  ArrowRight, BadgeCheck, CarFront, Clock3, Search, ShieldCheck,
  SlidersHorizontal, X,
} from 'lucide-react';
import { Seo } from '@/components/Seo';
import { FleetCategoryFilter } from '@/components/fleet/FleetCategoryFilter';
import { VehicleGrid } from '@/components/fleet/VehicleGrid';
import { EmptyState } from '@/components/ui';
import { SectionHeader } from '@/components/home/SectionHeader';
import { useBusiness } from '@/context/SettingsContext';
import { useFleetData } from '@/hooks/useFleetData';
import { INITIAL_VISIBLE_VEHICLES, VEHICLES_PER_LOAD } from '@/data/demoVehicles';
import {
  FLEET_CATEGORY_ROUTES, canonicalCategorySlug, isVehicleAvailable,
  priceForSort, vehicleCategoryLabel, vehicleCategorySlug,
  type DisplayVehicle,
} from '@/lib/fleet';
import { useSiteContent } from '@/hooks/useSiteContent';

interface FleetProps { categorySlug?: string }

const DEFAULT_FLEET_COPY = {
  eyebrow: 'OUR FLEET',
  title: 'Choose your ride',
  description: 'Sedans, SUVs, Urbania vans, Tempo Travellers, Mini Buses, Luxury Buses and Sleeper Buses — all with AC, a trained driver and maintained for comfortable journeys.',
  seoDescription: 'Explore sedans, SUVs, Urbania vans, Tempo Travellers, mini buses, luxury coaches and sleeper buses. Demo listings are marked; live fleet records and rates are confirmed on enquiry.',
};

export default function Fleet({ categorySlug }: FleetProps) {
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const business = useBusiness();
  const reduceMotion = useReducedMotion();
  const { categories, allVehicles, loading } = useFleetData();
  const { data: copy } = useSiteContent('fleet-section', DEFAULT_FLEET_COPY);

  const [query, setQuery] = useState('');
  const [seats, setSeats] = useState('');
  const [ac, setAc] = useState('all');
  const [availableOnly, setAvailableOnly] = useState(false);
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [feature, setFeature] = useState('');
  const [sort, setSort] = useState('recommended');
  const [showFilters, setShowFilters] = useState(false);
  const [visibleCount, setVisibleCount] = useState(INITIAL_VISIBLE_VEHICLES);

  const requestedCategory = searchParams.get('category');
  const activeSlug = useMemo(() => {
    const direct = canonicalCategorySlug(categorySlug ?? requestedCategory ?? 'all');
    if (direct) return direct;
    const match = categories.find((c) => c.id === (categorySlug ?? requestedCategory));
    return match ? vehicleCategorySlug({ ...match, category_id: match.id }, categories) ?? 'all' : 'all';
  }, [categorySlug, requestedCategory, categories]);

  const activeLabel = FLEET_CATEGORY_ROUTES.find((route) => route.slug === activeSlug)?.label ?? 'All Vehicles';

  const seatOptions = useMemo(
    () => Array.from(new Set(allVehicles.map((v) => Number(v.seating_capacity)).filter((n) => n > 0))).sort((a, b) => a - b),
    [allVehicles],
  );
  const featureOptions = useMemo(
    () => Array.from(new Set(allVehicles.flatMap((v) => v.features ?? []).filter(Boolean))).sort((a, b) => a.localeCompare(b)),
    [allVehicles],
  );
  const priceBounds = useMemo(() => {
    const values = allVehicles.map(priceForSort).filter((n): n is number => n !== null);
    return {
      min: values.length ? Math.floor(Math.min(...values)) : 0,
      max: values.length ? Math.ceil(Math.max(...values)) : 0,
    };
  }, [allVehicles]);

  const filtered = useMemo<DisplayVehicle[]>(() => {
    const q = query.trim().toLowerCase();
    const min = minPrice === '' ? null : Number(minPrice);
    const max = maxPrice === '' ? null : Number(maxPrice);

    const list = allVehicles.filter((v) => {
      if ((v.status ?? 'available').toLowerCase() === 'inactive') return false;
      if (activeSlug !== 'all' && vehicleCategorySlug(v, categories) !== activeSlug) return false;

      const haystack = [
        v.name, v.brand, v.model, vehicleCategoryLabel(v, categories), v.seating_capacity,
        v.description, v.suitable_usage, ...(v.features ?? []),
      ].filter(Boolean).join(' ').toLowerCase();

      if (q && !haystack.includes(q)) return false;
      if (seats && Number(v.seating_capacity) !== Number(seats)) return false;
      if (ac === 'ac' && !v.ac) return false;
      if (ac === 'non_ac' && v.ac) return false;
      if (availableOnly && !isVehicleAvailable(v)) return false;
      if (feature && !(v.features ?? []).includes(feature)) return false;

      const price = priceForSort(v);
      if (min !== null && (price === null || price < min)) return false;
      if (max !== null && (price === null || price > max)) return false;
      return true;
    });

    const byRecommended = (a: DisplayVehicle, b: DisplayVehicle) =>
      Number(Boolean(b.featured)) - Number(Boolean(a.featured)) || (a.sort_order ?? 0) - (b.sort_order ?? 0);

    return list.sort((a, b) => {
      if (sort === 'price_asc' || sort === 'price_desc') {
        const pa = priceForSort(a);
        const pb = priceForSort(b);
        if (pa === null && pb === null) return byRecommended(a, b);
        if (pa === null) return 1;
        if (pb === null) return -1;
        return sort === 'price_asc' ? pa - pb : pb - pa;
      }
      if (sort === 'seats') return (b.seating_capacity ?? 0) - (a.seating_capacity ?? 0) || byRecommended(a, b);
      return byRecommended(a, b);
    });
  }, [allVehicles, categories, activeSlug, query, seats, ac, availableOnly, feature, minPrice, maxPrice, sort]);

  useEffect(() => {
    setVisibleCount(INITIAL_VISIBLE_VEHICLES);
  }, [activeSlug, query, seats, ac, availableOnly, feature, minPrice, maxPrice, sort]);

  const filterCount = [
    Boolean(query.trim()), Boolean(seats), ac !== 'all', availableOnly,
    Boolean(minPrice), Boolean(maxPrice), Boolean(feature),
  ].filter(Boolean).length;

  const resetFilters = () => {
    setQuery('');
    setSeats('');
    setAc('all');
    setAvailableOnly(false);
    setMinPrice('');
    setMaxPrice('');
    setFeature('');
    setSort('recommended');
  };

  const filterMotion = reduceMotion ? {} : {
    initial: { opacity: 0, height: 0 },
    animate: { opacity: 1, height: 'auto' },
    exit: { opacity: 0, height: 0 },
    transition: { duration: 0.22 },
  };

  return (
    <>
      <Seo
        title={activeSlug === 'all' ? 'Our Fleet | Choose Your Ride' : `${activeLabel} Fleet | Choose Your Ride`}
        description={copy.seoDescription}
        path={location.pathname}
      />

      <section className="relative overflow-hidden border-b border-line bg-canvas">
        <div className="pointer-events-none absolute -right-32 -top-40 h-[420px] w-[420px] rounded-full bg-gold-100/50 blur-3xl" aria-hidden />
        <div className="container-site relative py-12 lg:py-16">
          <p className="section-eyebrow">{copy.eyebrow}</p>
          <h1 className="mt-3 font-display text-4xl font-semibold leading-[1.08] tracking-tight text-navy-950 sm:text-5xl lg:text-[3.5rem]">
            {copy.title}
          </h1>
          <p className="mt-4 max-w-2xl text-sm leading-relaxed text-navy-600 sm:text-base">{copy.description}</p>

          <div className="mt-6 flex flex-wrap gap-x-6 gap-y-2 text-xs font-semibold text-navy-600">
            <span className="inline-flex items-center gap-1.5"><BadgeCheck size={15} className="text-gold-700" aria-hidden /> Demo listings clearly marked</span>
            <span className="inline-flex items-center gap-1.5"><ShieldCheck size={15} className="text-gold-700" aria-hidden /> Live fleet records preserved</span>
            <span className="inline-flex items-center gap-1.5"><Clock3 size={15} className="text-gold-700" aria-hidden /> No payment to enquire</span>
          </div>

          <div className="mt-8">
            <FleetCategoryFilter
              activeSlug={activeSlug}
              hrefFor={(slug) => FLEET_CATEGORY_ROUTES.find((route) => route.slug === slug)?.to ?? '/fleet'}
            />
          </div>
        </div>
      </section>

      <section className="container-site py-10 lg:py-14">
        <div className="mb-6 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="font-display text-2xl font-semibold text-navy-950">{activeLabel}</h2>
            <p className="mt-1 text-xs text-navy-500" aria-live="polite">
              {loading ? `${filtered.length} shown · refreshing live fleet…` : `${filtered.length} ${filtered.length === 1 ? 'vehicle' : 'vehicles'} found`}
            </p>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="relative w-full sm:w-64 lg:w-72">
              <Search size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-navy-500" aria-hidden />
              <input
                className="input !pl-10"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search name, category, seats"
                aria-label="Search vehicles"
              />
            </div>
            <select className="input sm:w-44" value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort vehicles">
              <option value="recommended">Recommended</option>
              <option value="price_asc">Price: low to high</option>
              <option value="price_desc">Price: high to low</option>
              <option value="seats">Most seats</option>
            </select>
            <button
              type="button"
              onClick={() => setShowFilters((v) => !v)}
              aria-expanded={showFilters}
              className={`btn-outline !min-h-[46px] shrink-0 !px-4 !text-xs ${showFilters ? '!border-navy-950 !bg-navy-50' : ''}`}
            >
              <SlidersHorizontal size={15} aria-hidden /> Refine
              {filterCount > 0 && (
                <span className="ml-0.5 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-gold-400 px-1 text-[10px] font-bold text-navy-950">
                  {filterCount}
                </span>
              )}
            </button>
          </div>
        </div>

        <AnimatePresence initial={false}>
          {showFilters && (
            <motion.div {...filterMotion} className="mb-7 overflow-hidden">
              <div className="card rounded-2xl p-4 sm:p-5">
                <div className="mb-4 flex items-center justify-between gap-3">
                  <h3 className="font-display text-base font-semibold text-navy-950">Refine results</h3>
                  <button type="button" onClick={resetFilters} className="inline-flex items-center gap-1 text-xs font-semibold text-gold-700 hover:underline">
                    <X size={13} aria-hidden /> Clear all
                  </button>
                </div>
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  <label className="block">
                    <span className="label">Seats</span>
                    <select className="input" value={seats} onChange={(e) => setSeats(e.target.value)}>
                      <option value="">Any capacity</option>
                      {seatOptions.map((n) => <option key={n} value={n}>{n} seater</option>)}
                    </select>
                  </label>
                  <label className="block">
                    <span className="label">Air conditioning</span>
                    <select className="input" value={ac} onChange={(e) => setAc(e.target.value)}>
                      <option value="all">Any</option>
                      <option value="ac">AC</option>
                      <option value="non_ac">Non-AC</option>
                    </select>
                  </label>
                  <label className="block">
                    <span className="label">Features</span>
                    <select className="input" value={feature} onChange={(e) => setFeature(e.target.value)}>
                      <option value="">Any feature</option>
                      {featureOptions.map((f) => <option key={f} value={f}>{f}</option>)}
                    </select>
                  </label>
                  <label className="block">
                    <span className="label">Min price (₹)</span>
                    <input type="number" min={0} className="input" value={minPrice} onChange={(e) => setMinPrice(e.target.value)} placeholder={priceBounds.min ? String(priceBounds.min) : '—'} />
                  </label>
                  <label className="block">
                    <span className="label">Max price (₹)</span>
                    <input type="number" min={0} className="input" value={maxPrice} onChange={(e) => setMaxPrice(e.target.value)} placeholder={priceBounds.max ? String(priceBounds.max) : '—'} />
                  </label>
                  <div className="flex items-end">
                    <button
                      type="button"
                      role="checkbox"
                      aria-checked={availableOnly}
                      onClick={() => setAvailableOnly((v) => !v)}
                      className={`flex min-h-[46px] w-full items-center gap-2 rounded-xl border px-4 text-sm font-semibold transition-colors ${availableOnly ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : 'border-line bg-white text-navy-600 hover:bg-navy-50'}`}
                    >
                      <ShieldCheck size={16} aria-hidden /> Available now only
                    </button>
                  </div>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {filtered.length === 0 ? (
          <EmptyState
            icon={<CarFront size={36} aria-hidden />}
            title="No vehicles match your filters"
            description="Try another filter, or ask us to recommend the closest match."
            action={<Link to="/book" className="btn-gold">Enquire about a vehicle <ArrowRight size={15} aria-hidden /></Link>}
          />
        ) : (
          <VehicleGrid
            vehicles={filtered}
            visibleCount={visibleCount}
            categories={categories}
            whatsapp={business.whatsapp}
            remaining={Math.max(0, filtered.length - visibleCount)}
            onLoadMore={() => setVisibleCount((count) => count + VEHICLES_PER_LOAD)}
          />
        )}

        <div className="mt-14 rounded-3xl border border-line bg-navy-50/60 p-6 sm:p-8">
          <SectionHeader
            align="left"
            eyebrow="Group travel"
            title="Need a custom group quotation?"
            description="Tell us your route, passenger count and luggage. We will recommend the right vehicle and share a clear, final fare."
          />
          <div className="flex flex-wrap gap-3">
            <Link to="/contact" className="btn-gold">Contact us for a quotation <ArrowRight size={15} aria-hidden /></Link>
            <Link to="/book?type=corporate" className="btn-outline">Corporate enquiry <ArrowRight size={15} aria-hidden /></Link>
          </div>
        </div>
      </section>
    </>
  );
}
