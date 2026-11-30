import type { ReactNode } from 'react';
import { CalendarClock, Compass, CreditCard, History, Luggage, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

type Variant = 'trips' | 'bookings' | 'payments' | 'activity' | 'generic';

const ICONS: Record<Variant, LucideIcon> = {
  trips: CalendarClock,
  bookings: Luggage,
  payments: CreditCard,
  activity: History,
  generic: Compass,
};

/**
 * Light, travel-inspired empty state for account pages. All content is
 * supplied by the caller; no sample trips or figures are generated here.
 */
export function AccountEmptyState({
  variant = 'generic',
  title,
  description,
  action,
  className,
}: {
  variant?: Variant;
  title: string;
  description?: string;
  action?: ReactNode;
  className?: string;
}) {
  const Icon = ICONS[variant];

  return (
    <div className={cn('portal-card flex flex-col items-center px-6 py-11 text-center', className)}>
      <div className="portal-empty-art" aria-hidden>
        <Icon size={27} strokeWidth={1.8} />
        <span className="absolute -bottom-1 -right-1 grid h-6 w-6 place-items-center rounded-full border border-portal-line bg-portal-surface text-portal-gold shadow-sm">
          <Compass size={12} />
        </span>
      </div>
      <h3 className="portal-section-title">{title}</h3>
      {description && <p className="portal-copy mt-2 max-w-sm">{description}</p>}
      {action && <div className="mt-5 flex flex-wrap justify-center gap-2">{action}</div>}
    </div>
  );
}

export default AccountEmptyState;
