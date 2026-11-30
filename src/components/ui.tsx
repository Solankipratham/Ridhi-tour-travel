import type { ReactNode } from 'react';
import { cn, STATUS_STYLES, statusLabel } from '@/lib/utils';
import { Loader2, MapPin, Star, Clock, Users } from 'lucide-react';

export function Spinner({ className, label = 'Loading' }: { className?: string; label?: string }) {
  return (
    <span role="status" aria-label={label} className={cn('inline-flex items-center justify-center', className)}>
      <Loader2 className="h-5 w-5 animate-spin text-navy-500" aria-hidden />
      <span className="sr-only">{label}</span>
    </span>
  );
}

export function PageLoader({ label = 'Loading' }: { label?: string }) {
  return (
    <div className="flex min-h-[50vh] items-center justify-center">
      <Spinner className="h-8 w-8" label={label} />
    </div>
  );
}

export function StatusBadge({ status, className }: { status: string; className?: string }) {
  return (
    <span className={cn('badge', STATUS_STYLES[status] ?? 'bg-navy-50 text-navy-700 border border-navy-200', className)}>
      {statusLabel(status)}
    </span>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon?: ReactNode;
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-navy-200 bg-navy-50/40 px-6 py-14 text-center">
      {icon && <div className="mb-3 text-navy-300">{icon}</div>}
      <h3 className="mb-1 font-display text-lg font-semibold text-navy-900">{title}</h3>
      {description && <p className="mb-4 max-w-sm text-sm text-navy-500">{description}</p>}
      {action}
    </div>
  );
}

export function PackageMeta({ duration, travellers, location }: { duration?: string; travellers?: string; location?: string }) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-navy-500">
      {location && (
        <span className="inline-flex items-center gap-1">
          <MapPin size={13} className="text-gold-500" aria-hidden /> {location}
        </span>
      )}
      {duration && (
        <span className="inline-flex items-center gap-1">
          <Clock size={13} className="text-gold-500" aria-hidden /> {duration}
        </span>
      )}
      {travellers && (
        <span className="inline-flex items-center gap-1">
          <Users size={13} className="text-gold-500" aria-hidden /> {travellers}
        </span>
      )}
    </div>
  );
}

export function Rating({ value, count }: { value: number; count?: number }) {
  return (
    <span className="inline-flex items-center gap-1 text-xs font-semibold text-navy-700">
      <Star size={13} className="fill-gold-400 text-gold-400" aria-hidden />
      {value.toFixed(1)}
      {count !== undefined && <span className="font-normal text-navy-500">({count})</span>}
    </span>
  );
}

export function Alert({ type = 'error', children }: { type?: 'error' | 'success' | 'info'; children: ReactNode }) {
  const styles = {
    error: 'border-red-200 bg-red-50 text-red-700',
    success: 'border-emerald-200 bg-emerald-50 text-emerald-700',
    info: 'border-navy-200 bg-navy-50 text-navy-700',
  } as const;
  return (
    <div role={type === 'error' ? 'alert' : 'status'} className={cn('rounded-lg border px-4 py-3 text-sm', styles[type])}>
      {children}
    </div>
  );
}
