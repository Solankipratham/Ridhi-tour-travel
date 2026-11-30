import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft, ArrowUpRight, BadgeCheck, CalendarCheck2, Check, Fuel, Gauge,
  Luggage, MapPin, Snowflake, Users,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { Seo } from '@/components/Seo';
import { VehicleImage } from '@/components/VehicleImage';
import { BookingWidget } from '@/components/BookingWidget';
import { PageLoader, Alert } from '@/components/ui';
import { WhatsAppContactLinks } from '@/components/whatsapp/WhatsAppContactLinks';
import { vehicleEnquiryMessage } from '@/lib/whatsapp';
import {
  categoryImage, configuredPrices, routeForCategory, vehicleBookingHref, vehicleImage,
  vehicleName, vehicleStatusLabel, type FleetCategory, type FleetVehicle,
  type FleetVehicleImage, type PricingRule,
} from '@/lib/fleet';

export default function VehicleDetails() {
  const { slug } = useParams();
  const [vehicle, setVehicle] = useState<FleetVehicle | null>(null);
  const [category, setCategory] = useState<FleetCategory | null>(null);
  const [activeImage, setActiveImage] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    if (!slug) return;
    Promise.all([
      supabase
        .from('vehicles')
        .select('*, vehicle_categories(id, name, slug, description, image_url, capacity_min, capacity_max)')
        .eq('slug', slug)
        .eq('active', true)
        .maybeSingle(),
      supabase
        .from('vehicle_images')
        .select('id, vehicle_id, url, kind, alt_text, is_featured, sort_order')
        .order('sort_order'),
      supabase
        .from('pricing_rules')
        .select('id, booking_type, vehicle_category_id, rate_per_km, rate_per_hour, rate_per_day, extra_km_rate, extra_hour_rate, driver_allowance, night_charge, toll_charge, parking_charge, tax_percent')
        .eq('active', true),
    ]).then(([result, imagesResult, pricesResult]) => {
      if (cancelled) return;
      const { data, error: err } = result;
      if (err) {
        console.error('[vehicle]', err.message);
        setError('This vehicle could not be loaded. Please try again.');
      } else {
        const row = data as (FleetVehicle & { vehicle_categories: FleetCategory | null }) | null;
        const records = ((imagesResult.data as FleetVehicleImage[] | null) ?? [])
          .filter((image) => image.vehicle_id === row?.id)
          .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
        const rules = (pricesResult.data as PricingRule[] | null) ?? [];
        setVehicle(row ? {
          ...row,
          imageRecords: records,
          pricingRule: rules.find((rule) => rule.vehicle_category_id === row.category_id) ?? null,
        } : null);
        setCategory(row?.vehicle_categories ?? null);
        setActiveImage(0);
      }
      setLoading(false);
    });
    return () => { cancelled = true; };
  }, [slug]);

  if (loading) return <PageLoader label="Loading vehicle" />;

  if (error || !vehicle) {
    return (
      <>
        <Seo title="Vehicle Not Found" path={`/fleet/${slug ?? ''}`} noindex />
        <div className="container-site py-24">
          <div className="mx-auto max-w-lg text-center">
            <Alert type="error">{error || 'That vehicle is not currently listed.'}</Alert>
            <Link to="/fleet" className="btn-outline mt-6"><ArrowLeft size={15} aria-hidden /> Back to fleet</Link>
          </div>
        </div>
      </>
    );
  }

  const name = vehicleName(vehicle);
  const categoryName = category?.name ?? vehicle.vehicle_categories?.name ?? 'Vehicle';
  const categoryTo = category ? routeForCategory(category) : '/fleet';
  const images = [
    ...[...(vehicle.imageRecords ?? [])]
      .sort((a, b) => Number(Boolean(b.is_featured)) - Number(Boolean(a.is_featured)) || (a.sort_order ?? 0) - (b.sort_order ?? 0))
      .map((record) => record.url),
    ...(vehicle.images?.filter(Boolean) ?? []),
  ].filter((url, i, all) => all.indexOf(url) === i);
  const image = vehicleImage(vehicle, category?.slug ?? vehicle.vehicle_categories?.slug);
  const fallback = categoryImage(category?.slug ?? vehicle.vehicle_categories?.slug);
  const prices = configuredPrices(vehicle);
  const primaryLabel = prices.length ? 'Book This Vehicle' : 'Get a Quote';
  const status = (vehicle.status ?? 'available').toLowerCase();
  const bookTo = vehicleBookingHref(vehicle, category ? [category] : []);
  const waMessage = vehicleEnquiryMessage({ vehicle: name, tripType: 'Outstation' });

  return (
    <>
      <Seo
        title={vehicle.meta_title || `${name} on Hire in Ahmedabad`}
        description={vehicle.meta_description || `${vehicle.seating_capacity}-seater ${vehicle.ac ? 'AC' : 'non-AC'} ${name} for local, outstation and airport travel. Enquire for a confirmed fare.`}
        path={`/fleet/${slug}`}
        image={images[0] ?? fallback.src}
      />

      <section className="container-site py-8 lg:py-12">
        <Link to={categoryTo} className="mb-6 inline-flex items-center gap-1.5 text-sm font-semibold text-navy-600 transition-colors hover:text-gold-700">
          <ArrowLeft size={15} aria-hidden /> Back to {categoryName}
        </Link>

        <div className="grid gap-8 lg:grid-cols-[1.25fr_1fr] lg:gap-10">
          <div>
            <div className="overflow-hidden rounded-[22px] border border-line bg-white shadow-card">
              <VehicleImage
                src={images[activeImage] ?? image.src}
                fallbackSrc={image.fallbackSrc}
                alt={`${name} — view ${activeImage + 1}`}
                aspect="aspect-[16/10]"
                priority
                className="rounded-[22px]"
              />
            </div>
            {images.length > 1 && (
              <div className="no-scrollbar mt-3 flex gap-2 overflow-x-auto pb-1" role="group" aria-label="Vehicle photos">
                {images.map((src, i) => (
                  <button
                    key={`${src}-${i}`}
                    type="button"
                    onClick={() => setActiveImage(i)}
                    aria-label={`Show photo ${i + 1}`}
                    aria-pressed={activeImage === i}
                    className={`w-24 shrink-0 overflow-hidden rounded-xl border-2 transition-all sm:w-28 ${activeImage === i ? 'border-gold-400 shadow-sm' : 'border-transparent opacity-70 hover:opacity-100'}`}
                  >
                    <VehicleImage src={src} fallbackSrc={fallback.fallbackSrc} alt="" aspect="aspect-[16/10]" />
                  </button>
                ))}
              </div>
            )}
          </div>

          <div>
            <div className="flex flex-wrap items-center gap-2">
              <Link to={categoryTo} className="rounded-full bg-gold-50 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.14em] text-gold-700 hover:bg-gold-100">
                {categoryName}
              </Link>
              {status !== 'available' && status !== 'inactive' && (
                <span className="rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-[11px] font-bold uppercase tracking-wide text-amber-700">
                  {vehicleStatusLabel(status)}
                </span>
              )}
            </div>
            <h1 className="mt-3 font-display text-3xl font-semibold leading-tight text-navy-950 sm:text-4xl">{name}</h1>
            {vehicle.model && <p className="mt-1 text-sm text-navy-500">Model: {vehicle.model}</p>}

            <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
              <Spec icon={Users} label="Seating" value={`${vehicle.seating_capacity ?? '—'} seater`} />
              <Spec icon={Snowflake} label="Climate" value={vehicle.ac ? 'Air conditioned' : 'Non-AC'} />
              <Spec icon={Gauge} label="Transmission" value={vehicle.transmission || '—'} />
              <Spec icon={Fuel} label="Fuel" value={vehicle.fuel_type || '—'} />
              {vehicle.luggage_capacity && <Spec icon={Luggage} label="Luggage" value={vehicle.luggage_capacity} />}
              {vehicle.suitable_usage && <Spec icon={MapPin} label="Best for" value={vehicle.suitable_usage} />}
            </div>

            <p className="mt-5 text-sm leading-relaxed text-navy-600">
              {vehicle.description || category?.description || 'A well-maintained vehicle available for local and outstation travel.'}
            </p>

            {vehicle.features && vehicle.features.length > 0 && (
              <div className="mt-6">
                <h2 className="mb-3 font-display text-lg font-semibold text-navy-950">Features &amp; amenities</h2>
                <ul className="grid gap-2 sm:grid-cols-2">
                  {vehicle.features.filter(Boolean).map((item) => (
                    <li key={item} className="flex items-center gap-2 text-sm text-navy-700">
                      <Check size={14} className="shrink-0 text-emerald-600" aria-hidden /> {item}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="mt-7 rounded-2xl border border-line bg-white p-5 shadow-card">
              <p className="mb-3 text-[11px] font-bold uppercase tracking-[0.14em] text-navy-500">Configured pricing</p>
              {prices.length > 0 ? (
                <div className="space-y-3">
                  {prices.map((row) => (
                    <div key={row.label} className="flex items-center justify-between gap-3 border-b border-line pb-3 text-sm last:border-0 last:pb-0">
                      <span className="text-navy-600">{row.label}</span>
                      <span className="font-semibold text-navy-950">{row.value}</span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="font-display text-xl font-semibold text-gold-700">Price on Request</p>
              )}
              <p className="mt-3 text-xs leading-relaxed text-navy-500">
                Toll, parking, driver allowance and night charges are confirmed with your quotation.
              </p>
              <div className="mt-5 grid gap-2 sm:grid-cols-2">
                <Link to={bookTo} className="btn-gold !px-3 !text-xs sm:!text-sm">
                  <CalendarCheck2 size={16} aria-hidden /> {primaryLabel}
                </Link>
                <WhatsAppContactLinks
                  message={waMessage}
                  label="WhatsApp enquiry"
                  ariaContext={name}
                  className="flex flex-col"
                  primaryClassName="btn-outline !px-3 !text-xs sm:!text-sm"
                />
              </div>
            </div>
          </div>
        </div>
      </section>

      <section id="book-vehicle" className="border-t border-line bg-canvas py-12 lg:py-16">
        <div className="container-site">
          <div className="mb-7 max-w-2xl">
            <p className="section-eyebrow">Reserve your ride</p>
            <h2 className="section-title mt-3">Book {name}</h2>
            <p className="mt-3 text-sm leading-relaxed text-navy-600">
              Share your pickup, destination, dates and passengers. This vehicle is preselected in the form;
              our team confirms availability and the final fare before travel.
            </p>
            <p className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
              <BadgeCheck size={15} aria-hidden /> No payment is taken at the enquiry step
            </p>
          </div>
          <BookingWidget compact initialVehicleId={vehicle.id} />
          <div className="mt-5 text-center">
            <Link to={bookTo} className="inline-flex items-center gap-1.5 text-sm font-semibold text-gold-700 hover:underline">
              Open the full booking desk <ArrowUpRight size={15} aria-hidden />
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}

function Spec({ icon: Icon, label, value }: { icon: typeof Users; label: string; value: string }) {
  return (
    <div className="rounded-xl border border-line bg-white p-3">
      <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.12em] text-navy-500">
        <Icon size={13} className="text-gold-500" aria-hidden /> {label}
      </span>
      <p className="mt-1 truncate text-sm font-semibold text-navy-950" title={value}>{value}</p>
    </div>
  );
}
