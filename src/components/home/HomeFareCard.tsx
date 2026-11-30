import { Link } from 'react-router-dom';
import { ArrowUpRight, Luggage, Snowflake, Users } from 'lucide-react';
import { VehicleImage } from '@/components/VehicleImage';
import { WhatsAppContactLinks } from '@/components/whatsapp/WhatsAppContactLinks';
import {
  homeFareBookingHref,
  homeFareWhatsappMessage,
  type HomeFareVehicle,
} from '@/data/homeFares';
import { formatHomeFarePrice, homeFareImage } from '@/lib/homeFares';

interface HomeFareCardProps {
  vehicle: HomeFareVehicle;
  bookLabel: string;
  quoteLabel: string;
  whatsappLabel: string;
  whatsapp: string;
}

export function HomeFareCard({ vehicle, bookLabel, quoteLabel, whatsappLabel, whatsapp }: HomeFareCardProps) {
  const price = formatHomeFarePrice(vehicle);
  const primaryLabel = price.isQuote ? quoteLabel : bookLabel;
  const image = homeFareImage(vehicle);
  const features = vehicle.features.slice(0, 3);
  const extraFeatures = Math.max(0, vehicle.features.length - features.length);
  const message = homeFareWhatsappMessage(vehicle);

  return (
    <article className="group flex h-full flex-col overflow-hidden rounded-xl border border-line bg-white shadow-sm transition duration-300 hover:-translate-y-1 hover:border-gold-300 hover:shadow-md">
      <div className="relative">
        <VehicleImage
          src={image.src}
          fallbackSrc={image.fallbackSrc}
          alt={`${vehicle.name} ${vehicle.categoryLabel}`}
          aspect="aspect-[16/10]"
          className="w-full"
        />
        <span className="absolute left-3 top-3 rounded-md border border-white/70 bg-white/90 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.14em] text-navy-800 backdrop-blur-sm">
          {vehicle.categoryLabel}
        </span>
      </div>

      <div className="flex flex-1 flex-col p-5">
        <h3 className="font-display text-lg font-semibold leading-snug text-navy-950">{vehicle.name}</h3>

        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-navy-500">
          <span className="inline-flex items-center gap-1">
            <Users size={13} aria-hidden /> {vehicle.seats} Seats
          </span>
          <span className="inline-flex items-center gap-1">
            {vehicle.ac && <Snowflake size={13} aria-hidden />} {vehicle.ac ? 'AC' : 'Non-AC'}
          </span>
          {vehicle.luggage && (
            <span className="inline-flex items-center gap-1">
              <Luggage size={13} aria-hidden /> {vehicle.luggage}
            </span>
          )}
        </div>

        {vehicle.description && (
          <p className="mt-3 line-clamp-2 text-sm leading-relaxed text-navy-600">{vehicle.description}</p>
        )}

        {features.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {features.map((feature) => (
              <span
                key={feature}
                className="rounded-md border border-navy-100 bg-navy-50/70 px-2 py-1 text-[11px] font-medium text-navy-600"
              >
                {feature}
              </span>
            ))}
            {extraFeatures > 0 && (
              <span className="rounded-md border border-navy-100 bg-navy-50/70 px-2 py-1 text-[11px] font-medium text-navy-500">
                +{extraFeatures} more
              </span>
            )}
          </div>
        )}

        <div className="mt-auto border-t border-line pt-4">
          <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-navy-500">{price.kicker}</p>
          <p className={`mt-1 font-display font-semibold text-navy-950 ${price.isQuote ? 'text-xl' : 'text-2xl'}`}>
            {price.amount}
            {price.unit && <span className="ml-1 text-sm font-medium text-navy-500">{price.unit}</span>}
          </p>
        </div>

        <div className="mt-4 grid gap-2 sm:grid-cols-2">
          <Link
            to={homeFareBookingHref(vehicle)}
            className="btn-primary w-full justify-center !min-h-0 !py-2.5 !text-xs"
          >
            {primaryLabel} <ArrowUpRight size={14} aria-hidden />
          </Link>
          <WhatsAppContactLinks
            message={message}
            number={whatsapp}
            label={whatsappLabel}
            ariaContext={vehicle.name}
            compact
            className="flex flex-col"
            primaryClassName="btn-outline w-full justify-center !min-h-0 !py-2.5 !text-xs"
          />
        </div>
      </div>
    </article>
  );
}
