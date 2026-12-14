import { Link } from 'react-router-dom';
import { motion, useReducedMotion } from 'framer-motion';
import {
  ArrowUpRight, CalendarCheck2, Fuel, Gauge, Luggage,
  Snowflake, Users,
} from 'lucide-react';
import { VehicleImage } from '@/components/VehicleImage';
import { WhatsAppContactLinks } from '@/components/whatsapp/WhatsAppContactLinks';
import { vehicleEnquiryMessage, type VehicleEnquiryDetails } from '@/lib/whatsapp';
import {
  primaryPrice, vehicleBookingHref, vehicleCategoryLabel, vehicleCategorySlug,
  vehicleImage, vehicleName, vehicleStatusLabel,
  type DisplayVehicle, type FleetCategory,
} from '@/lib/fleet';

interface VehicleCardProps {
  vehicle: DisplayVehicle;
  category?: FleetCategory;
  whatsapp: string;
  index?: number;
  /** Optional journey details supplied by the calling page when available. */
  tripDetails?: Partial<VehicleEnquiryDetails>;
}

const STATUS_CLASSES: Record<string, string> = {
  booked: 'bg-amber-50 text-amber-700 border-amber-200',
  on_trip: 'bg-sky-50 text-sky-700 border-sky-200',
  maintenance: 'bg-slate-100 text-slate-600 border-slate-200',
};

export function VehicleCard({ vehicle, category, whatsapp, index = 0, tripDetails }: VehicleCardProps) {
  const reduceMotion = useReducedMotion();
  const name = vehicleName(vehicle);
  const categorySlug = vehicleCategorySlug(vehicle, category ? [category] : []);
  const categoryName = vehicleCategoryLabel(vehicle, category ? [category] : []);
  const image = vehicleImage(vehicle, categorySlug);
  const price = primaryPrice(vehicle);
  const primaryLabel = price.isQuote ? 'Get a Quote' : 'Book This Vehicle';
  const status = (vehicle.status ?? 'available').toLowerCase();
  const bookTo = vehicleBookingHref(vehicle, category ? [category] : []);
  const detailsTo = vehicle.slug && !vehicle.isDemo ? `/fleet/${vehicle.slug}` : null;
  const waMessage = vehicleEnquiryMessage({ ...tripDetails, vehicle: name });
  const features = vehicle.features?.filter(Boolean) ?? [];

  // Category changes must render immediately. A whileInView entrance can leave
  // filtered cards at opacity 0 until the browser reports another intersection.
  const motionProps = reduceMotion ? {} : {
    initial: { opacity: 1, y: 0 },
    animate: { opacity: 1, y: 0 },
    transition: { duration: 0.12, delay: Math.min(index * 0.025, 0.1) },
  };

  return (
    <motion.article
      {...motionProps}
      className="card-hover group flex h-full flex-col overflow-hidden rounded-[22px]"
    >
      <div className="relative">
        <VehicleImage
          src={image.src}
          fallbackSrc={image.fallbackSrc}
          alt={`${name} — ${categoryName}`}
          aspect="aspect-[16/10]"
          priority={index < 3}
          className="transition-transform duration-700 ease-out group-hover:scale-[1.045]"
        />
        <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between gap-2 p-4">
          <div className="flex flex-col items-start gap-2">
            <span className="rounded-full border border-white/25 bg-navy-950/75 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.16em] text-white backdrop-blur-sm">
              {categoryName}
            </span>
          </div>
          {status !== 'available' && status !== 'inactive' && (
            <span className={`rounded-full border px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide ${STATUS_CLASSES[status] ?? 'border-navy-200 bg-white text-navy-700'}`}>
              {vehicleStatusLabel(status)}
            </span>
          )}
        </div>
        {vehicle.featured && !vehicle.isDemo && (
          <span className="pointer-events-none absolute bottom-3 left-4 rounded-full bg-gold-400 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.14em] text-navy-950 shadow-sm">
            Featured
          </span>
        )}
      </div>

      <div className="flex flex-1 flex-col p-5 sm:p-6">
        <div className="min-h-[56px]">
          <h2 className="font-display text-lg font-semibold leading-snug text-navy-950 sm:text-xl">{name}</h2>
          <p className="mt-1 text-xs text-navy-500">{categoryName}</p>
        </div>

        <div className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2 border-y border-line py-3 text-xs text-navy-700">
          <span className="inline-flex min-w-0 items-center gap-1.5"><Users size={14} className="shrink-0 text-gold-500" aria-hidden /> {vehicle.seating_capacity ?? '—'} Seats</span>
          <span className="inline-flex min-w-0 items-center gap-1.5"><Snowflake size={14} className="shrink-0 text-gold-500" aria-hidden /> {vehicle.ac ? 'AC' : 'Non-AC'}</span>
          {vehicle.luggage_capacity && (
            <span className="inline-flex min-w-0 items-center gap-1.5 col-span-2"><Luggage size={14} className="shrink-0 text-gold-500" aria-hidden /> <span className="truncate">{vehicle.luggage_capacity}</span></span>
          )}
          {vehicle.transmission && (
            <span className="inline-flex min-w-0 items-center gap-1.5"><Gauge size={14} className="shrink-0 text-gold-500" aria-hidden /> <span className="capitalize">{vehicle.transmission}</span></span>
          )}
          {vehicle.fuel_type && (
            <span className="inline-flex min-w-0 items-center gap-1.5"><Fuel size={14} className="shrink-0 text-gold-500" aria-hidden /> <span className="capitalize">{vehicle.fuel_type}</span></span>
          )}
        </div>

        <p className="mt-3 line-clamp-2 min-h-[40px] text-sm leading-relaxed text-navy-600">
          {vehicle.description || category?.description || 'A well-maintained vehicle for your journey.'}
        </p>

        {vehicle.suitable_usage && (
          <p className="mt-2 text-xs font-medium text-gold-700">Best for: {vehicle.suitable_usage}</p>
        )}

        <div className="mt-4 flex min-h-[30px] flex-wrap gap-1.5">
          {features.slice(0, 4).map((feature) => (
            <span key={feature} className="rounded-full bg-navy-50 px-2.5 py-1 text-[11px] font-medium text-navy-700">
              {feature}
            </span>
          ))}
          {features.length > 4 && (
            <span className="rounded-full bg-gold-50 px-2.5 py-1 text-[11px] font-semibold text-gold-700">
              +{features.length - 4} more
            </span>
          )}
        </div>

        <div className="mt-auto pt-5">
          <div className="mb-4 border-t border-line pt-4">
            <div className="flex items-end justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-navy-500">{price.kicker}</p>
                <p className={`font-display text-lg font-semibold leading-tight ${price.isQuote ? 'text-gold-700' : 'text-navy-950'}`}>
                  {price.amount} {price.unit && <span className="font-sans text-xs font-medium text-navy-500">{price.unit}</span>}
                </p>
                {price.secondary && <p className="mt-0.5 text-xs font-medium text-navy-500">{price.secondary}</p>}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <Link to={bookTo} className="btn-gold !min-h-[44px] !px-3 !text-xs sm:!text-sm">
              <CalendarCheck2 size={15} aria-hidden /> {primaryLabel}
            </Link>
            <WhatsAppContactLinks
              message={waMessage}
              number={whatsapp}
              label="WhatsApp"
              ariaContext={name}
              compact
              className="flex flex-col"
            />
          </div>
          {detailsTo && (
            <Link to={detailsTo} className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-gold-700 hover:underline">
              View full details <ArrowUpRight size={13} aria-hidden />
            </Link>
          )}
        </div>
      </div>
    </motion.article>
  );
}
