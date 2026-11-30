import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowRight, Clock, Star, BadgeCheck } from 'lucide-react';
import type { Package } from '@/types';
import { LazyImage } from '@/components/LazyImage';
import { WhatsAppContactLinks } from '@/components/whatsapp/WhatsAppContactLinks';
import { formatINR, cn } from '@/lib/utils';
import { TRAVEL_IMAGE_FALLBACK } from '@/lib/imageFallbacks';
import { packageEnquiryMessage } from '@/lib/whatsapp';

interface PackageCardProps {
  pkg: Package;
  index?: number;
}

export function PackageCard({ pkg, index = 0 }: PackageCardProps) {
  const effective = pkg.discounted_price ?? pkg.price_inr;
  const hasDiscount = pkg.discounted_price !== null && pkg.discounted_price < pkg.price_inr;
  const offPercent = hasDiscount
    ? Math.round(((pkg.price_inr - pkg.discounted_price!) / pkg.price_inr) * 100)
    : 0;

  return (
    <motion.article
      initial={{ opacity: 0, y: 24 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '-60px' }}
      transition={{ duration: 0.5, delay: Math.min(index * 0.07, 0.35) }}
      className="card-hover group flex flex-col overflow-hidden"
    >
      <Link to={`/packages/${pkg.slug}`} className="relative block overflow-hidden" tabIndex={-1} aria-hidden>
        <LazyImage
          src={pkg.image_url ?? TRAVEL_IMAGE_FALLBACK}
          alt={pkg.title}
          aspect="aspect-[16/10]"
          className="transition-transform duration-500 group-hover:scale-105"
        />
        <div className="absolute left-3 top-3 flex flex-col gap-1.5">
          {hasDiscount && (
            <span className="badge bg-gold-500 text-navy-950">{offPercent}% OFF</span>
          )}
          <span className="badge bg-navy-950/85 text-white backdrop-blur">
            {pkg.category === 'domestic' ? 'India' : 'International'}
          </span>
        </div>
        <div className="absolute bottom-3 right-3 inline-flex items-center gap-1 rounded-full bg-white/95 px-2.5 py-1 text-xs font-semibold text-navy-900 backdrop-blur">
          <Star size={12} className="fill-gold-400 text-gold-400" aria-hidden />
          {pkg.rating.toFixed(1)}
        </div>
      </Link>

      <div className="flex flex-1 flex-col p-5">
        <div className="mb-2 flex items-center gap-2 text-xs font-medium text-navy-500">
          <Clock size={13} className="text-gold-500" aria-hidden />
          {pkg.duration_days} Days / {pkg.duration_nights} Nights
          {pkg.destinations?.name && <span className="text-navy-500">· {pkg.destinations.name}</span>}
        </div>

        <h3 className="mb-1.5 font-display text-lg font-semibold leading-snug text-navy-950">
          <Link to={`/packages/${pkg.slug}`} className="transition-colors hover:text-gold-700">
            {pkg.title}
          </Link>
        </h3>

        <p className="mb-4 line-clamp-2 text-sm leading-relaxed text-navy-500">{pkg.subtitle}</p>

        <div className="mt-auto">
          <div className="mb-3 flex items-baseline gap-2">
            <span className="font-display text-2xl font-bold text-navy-950">{formatINR(effective)}</span>
            <span className="text-xs text-navy-500">per person</span>
            {hasDiscount && (
              <span className="ml-auto text-sm font-medium text-navy-500 line-through">
                {formatINR(pkg.price_inr)}
              </span>
            )}
          </div>

          <div className="flex items-center justify-between gap-3">
            <span className={cn('inline-flex items-center gap-1 text-xs font-semibold', pkg.active ? 'text-emerald-600' : 'text-navy-500')}>
              <BadgeCheck size={13} aria-hidden /> Instant confirmation
            </span>
            <Link
              to={`/packages/${pkg.slug}`}
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-navy-900 transition-colors hover:text-gold-700"
              aria-label={`View ${pkg.title}`}
            >
              View details <ArrowRight size={15} aria-hidden />
            </Link>
          </div>

          <WhatsAppContactLinks
            message={packageEnquiryMessage(pkg.title)}
            label="WhatsApp"
            ariaContext={pkg.title}
            compact
            className="mt-3 flex flex-col items-start"
          />
        </div>
      </div>
    </motion.article>
  );
}

export function PackageCardSkeleton() {
  return (
    <div className="card overflow-hidden">
      <div className="skeleton aspect-[16/10] w-full !rounded-none" />
      <div className="space-y-3 p-5">
        <div className="skeleton h-3 w-24" />
        <div className="skeleton h-5 w-full" />
        <div className="skeleton h-4 w-3/4" />
        <div className="skeleton h-7 w-32" />
      </div>
    </div>
  );
}
