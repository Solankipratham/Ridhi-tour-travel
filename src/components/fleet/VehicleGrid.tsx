import { ArrowDown, CheckCircle2 } from 'lucide-react';
import { VehicleCard } from '@/components/fleet/VehicleCard';
import type { DisplayVehicle, FleetCategory } from '@/lib/fleet';

interface VehicleGridProps {
  vehicles: DisplayVehicle[];
  visibleCount: number;
  categories: FleetCategory[];
  whatsapp: string;
  onLoadMore: () => void;
  remaining: number;
  emptyLabel?: string;
}

export function VehicleGrid({
  vehicles,
  visibleCount,
  categories,
  whatsapp,
  onLoadMore,
  remaining,
  emptyLabel = 'No vehicles match these filters.',
}: VehicleGridProps) {
  if (vehicles.length === 0) {
    return <p className="py-10 text-center text-sm text-navy-500">{emptyLabel}</p>;
  }

  const visible = vehicles.slice(0, visibleCount);

  return (
    <>
      <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {visible.map((vehicle, index) => (
          <VehicleCard
            key={vehicle.id}
            vehicle={vehicle}
            category={categories.find((c) => c.id === vehicle.category_id)}
            whatsapp={whatsapp}
            index={index}
          />
        ))}
      </div>

      <div className="mt-10 flex min-h-[52px] flex-col items-center justify-center gap-2" aria-live="polite">
        {remaining > 0 ? (
          <button type="button" onClick={onLoadMore} className="btn-outline !min-h-[48px] !px-6">
            Load More Vehicles · {remaining} More <ArrowDown size={15} aria-hidden />
          </button>
        ) : (
          <p className="inline-flex items-center gap-2 text-xs font-semibold text-emerald-700">
            <CheckCircle2 size={15} aria-hidden /> All vehicles loaded
          </p>
        )}
      </div>
    </>
  );
}
