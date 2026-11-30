import { Link } from 'react-router-dom';
import { FLEET_CATEGORY_ROUTES } from '@/lib/fleet';

interface FleetCategoryFilterProps {
  activeSlug: string;
  onSelect?: (slug: string) => void;
  /** When supplied, category chips navigate instead of changing local state. */
  hrefFor?: (slug: string) => string;
  label?: string;
}

const BASE_CLASS = 'shrink-0 rounded-full border px-4 py-2.5 text-xs font-semibold transition-all duration-200 sm:text-sm';

export function FleetCategoryFilter({
  activeSlug,
  onSelect,
  hrefFor,
  label = 'Browse vehicle categories',
}: FleetCategoryFilterProps) {
  const options = FLEET_CATEGORY_ROUTES;

  return (
    <div
      className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-2 sm:mx-0 sm:px-0"
      role="group"
      aria-label={label}
    >
      {options.map((option) => {
        const active = option.slug === activeSlug;
        const classes = `${BASE_CLASS} ${
          active
            ? 'border-navy-950 bg-navy-950 text-white shadow-sm'
            : 'border-line bg-white text-navy-700 hover:border-gold-300 hover:bg-gold-50 hover:text-navy-950'
        }`;

        if (hrefFor) {
          return (
            <Link key={option.slug} to={hrefFor(option.slug)} aria-current={active ? 'page' : undefined} className={classes}>
              {option.label}
            </Link>
          );
        }

        return (
          <button
            key={option.slug}
            type="button"
            onClick={() => onSelect?.(option.slug)}
            aria-pressed={active}
            className={classes}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
