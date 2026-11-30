import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { DEMO_HOME_FARE_VEHICLES, type HomeFareVehicle } from '@/data/homeFares';
import { HOME_FARE_TABLE_COLUMNS, normalizeHomeFareVehicle } from '@/lib/homeFares';

/**
 * Reads Admin-published fare cards. Local demo rows are a clearly separated
 * fallback for offline/unconfigured sites and are overridden by any live rows.
 */
export function useHomeFares(useDemoFallback = true): { data: HomeFareVehicle[]; loading: boolean } {
  const [data, setData] = useState<HomeFareVehicle[]>(
    useDemoFallback ? DEMO_HOME_FARE_VEHICLES : [],
  );
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);

    void (async () => {
      try {
        const { data: rows, error } = await supabase
          .from('home_fare_vehicles')
          .select(HOME_FARE_TABLE_COLUMNS)
          .eq('published', true)
          .order('featured', { ascending: false })
          .order('sort_order', { ascending: true });

        if (cancelled) return;
        if (error) {
          console.warn('[home-fares] using local demo fares', error.code ?? error.message);
          setData(useDemoFallback ? DEMO_HOME_FARE_VEHICLES : []);
        } else {
          const mapped = ((rows ?? []) as unknown as Record<string, unknown>[]).map(normalizeHomeFareVehicle);
          setData(mapped.length ? mapped : (useDemoFallback ? DEMO_HOME_FARE_VEHICLES : []));
        }
        setLoading(false);
      } catch {
        if (cancelled) return;
        setData(useDemoFallback ? DEMO_HOME_FARE_VEHICLES : []);
        setLoading(false);
      }
    })();

    return () => { cancelled = true; };
  }, [useDemoFallback]);

  return { data, loading };
}
