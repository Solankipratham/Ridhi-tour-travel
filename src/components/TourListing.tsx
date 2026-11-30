import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Search, SlidersHorizontal, X } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import type { Package, PackageCategory } from '@/types';
import { PackageCard, PackageCardSkeleton } from '@/components/packages/PackageCard';
import { EmptyState, Alert } from '@/components/ui';
import { Seo } from '@/components/Seo';
import { SectionHeader } from '@/components/home/SectionHeader';
import { formatINR, cn } from '@/lib/utils';
import { ContactCTA } from '@/components/home/Enquiry';

interface TourListingProps {
  category?: PackageCategory;
  eyebrow: string;
  title: string;
  description: string;
  path: string;
}

type SortKey = 'popular' | 'price_asc' | 'price_desc' | 'duration';

export function TourListing({ category, eyebrow, title, description, path }: TourListingProps) {
  const [searchParams, setSearchParams] = useSearchParams();
  const [items, setItems] = useState<Package[] | null>(null);
  const [error, setError] = useState('');
  const [search, setSearch] = useState(searchParams.get('search') ?? '');
  const [maxPrice, setMaxPrice] = useState<number | null>(null);
  const [sort, setSort] = useState<SortKey>('popular');
  const [filtersOpen, setFiltersOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      let query = supabase
        .from('packages')
        .select('*, destinations(slug, name, region, country, image_url)')
        .eq('active', true)
        .order('featured', { ascending: false })
        .order('sort_order', { ascending: true });

      if (category) query = query.eq('category', category);

      const { data, error: err } = await query;
      if (cancelled) return;
      if (err) {
        console.error('[packages] load failed', err.message);
        setError('We could not load packages right now. Please refresh the page.');
        setItems([]);
        return;
      }
      setItems((data as Package[]) ?? []);
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [category]);

  const filtered = useMemo(() => {
    if (!items) return [];
    const q = search.trim().toLowerCase();
    let list = items.filter((p) => {
      const haystack = [p.title, p.subtitle, p.description, p.destinations?.name, p.destinations?.region]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      const matchesSearch = q.length === 0 || haystack.includes(q);
      const price = p.discounted_price ?? p.price_inr;
      const matchesPrice = maxPrice === null || price <= maxPrice;
      return matchesSearch && matchesPrice;
    });

    list = [...list].sort((a, b) => {
      switch (sort) {
        case 'price_asc':
          return (a.discounted_price ?? a.price_inr) - (b.discounted_price ?? b.price_inr);
        case 'price_desc':
          return (b.discounted_price ?? b.price_inr) - (a.discounted_price ?? a.price_inr);
        case 'duration':
          return a.duration_days - b.duration_days;
        default:
          return Number(b.featured) - Number(a.featured) || a.sort_order - b.sort_order;
      }
    });

    return list;
  }, [items, search, maxPrice, sort]);

  const onSearch = (value: string) => {
    setSearch(value);
    const next = new URLSearchParams(searchParams);
    if (value) next.set('search', value);
    else next.delete('search');
    setSearchParams(next, { replace: true });
  };

  const priceBounds = useMemo(() => {
    if (!items || items.length === 0) return { min: 0, max: 0 };
    const prices = items.map((p) => p.discounted_price ?? p.price_inr);
    return { min: Math.min(...prices), max: Math.max(...prices) };
  }, [items]);

  return (
    <>
      <Seo title={title} description={description} path={path} />

      {/* Page header */}
      <section className="bg-navy-950 py-14 lg:py-20">
        <div className="container-site">
          <p className="section-eyebrow-inverse mb-3">{eyebrow}</p>
          <h1 className="page-title max-w-3xl text-white">{title}</h1>
          <p className="page-lead">{description}</p>

          {/* Search bar */}
          <div className="mt-8 flex max-w-xl items-center gap-3 rounded-xl border border-white/15 bg-white/95 px-4 py-2.5 backdrop-blur">
            <Search size={18} className="shrink-0 text-navy-500" aria-hidden />
            <input
              type="search"
              value={search}
              onChange={(e) => onSearch(e.target.value)}
              placeholder="Search packages, destinations…"
              aria-label="Search packages"
              className="w-full bg-transparent text-sm text-navy-950 placeholder:text-navy-500 focus:outline-none"
            />
            {search && (
              <button type="button" onClick={() => onSearch('')} aria-label="Clear search" className="text-navy-500 hover:text-navy-700">
                <X size={16} />
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Toolbar */}
      <section className="container-site py-8">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-navy-500" aria-live="polite">
            {items === null ? 'Loading packages…' : `${filtered.length} package${filtered.length === 1 ? '' : 's'} found`}
          </p>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              className="btn-outline !py-2"
              onClick={() => setFiltersOpen((v) => !v)}
              aria-expanded={filtersOpen}
            >
              <SlidersHorizontal size={15} aria-hidden /> Filters
            </button>
            <label className="sr-only" htmlFor="sort-select">Sort packages</label>
            <select
              id="sort-select"
              className="input !w-auto !py-2"
              value={sort}
              onChange={(e) => setSort(e.target.value as SortKey)}
            >
              <option value="popular">Most popular</option>
              <option value="price_asc">Price: low to high</option>
              <option value="price_desc">Price: high to low</option>
              <option value="duration">Duration: shortest first</option>
            </select>
          </div>
        </div>

        {filtersOpen && (
          <div className="mb-6 rounded-xl border border-navy-100 bg-navy-50/60 p-5">
            <div className="max-w-md">
              <label htmlFor="price-range" className="label flex items-center justify-between">
                <span>Maximum price per person</span>
                <span className="font-semibold text-navy-950">
                  {maxPrice === null ? formatINR(priceBounds.max) : formatINR(maxPrice)}
                </span>
              </label>
              <input
                id="price-range"
                type="range"
                min={priceBounds.min}
                max={priceBounds.max}
                step={500}
                value={maxPrice ?? priceBounds.max}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  setMaxPrice(v >= priceBounds.max ? null : v);
                }}
                className="w-full accent-gold-500"
              />
              {maxPrice !== null && (
                <button type="button" className="mt-2 text-xs font-semibold text-gold-700 hover:underline" onClick={() => setMaxPrice(null)}>
                  Clear price filter
                </button>
              )}
            </div>
          </div>
        )}

        {error && (
          <div className="mb-6">
            <Alert type="error">{error}</Alert>
          </div>
        )}

        {items === null ? (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <PackageCardSkeleton key={i} />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <EmptyState
            title="No packages match your search"
            description="Try a different keyword or clear the filters. Need something specific? We build custom itineraries too."
            action={
              <button type="button" className="btn-outline" onClick={() => { onSearch(''); setMaxPrice(null); }}>
                Reset filters
              </button>
            }
          />
        ) : (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {filtered.map((pkg, i) => (
              <PackageCard key={pkg.id} pkg={pkg} index={i} />
            ))}
          </div>
        )}
      </section>

      <div className={cn('container-site pb-4')}>
        <SectionHeader
          eyebrow="Need something custom?"
          title="We build itineraries to fit you"
          description="Dates, budget, group size — tell us what you need and our experts will design a trip around it."
        />
      </div>
      <ContactCTA />
    </>
  );
}
