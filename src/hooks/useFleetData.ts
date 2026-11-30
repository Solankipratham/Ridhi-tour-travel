import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { DEMO_VEHICLES, type DemoVehicle } from '@/data/demoVehicles';
import {
  FLEET_CATEGORY_ROUTES, categoryMatchesRoute,
  type DisplayVehicle, type FleetCategory, type FleetVehicle, type FleetVehicleImage, type PricingRule,
} from '@/lib/fleet';

export interface FleetData {
  loading: boolean;
  loadError: string;
  categories: FleetCategory[];
  realVehicles: FleetVehicle[];
  demoVehicles: DemoVehicle[];
  /** Demo records first so the nine seeded vehicles are visible immediately. */
  allVehicles: DisplayVehicle[];
}

const INITIAL: FleetData = {
  loading: true,
  loadError: '',
  categories: [],
  realVehicles: [],
  demoVehicles: DEMO_VEHICLES,
  allVehicles: DEMO_VEHICLES,
};

/**
 * Single source for Home and Fleet. Real Supabase records are never replaced:
 * they are merged after the labelled demo seed so demo data cannot masquerade
 * as confirmed inventory and cannot be written back to the database.
 */
export function useFleetData(): FleetData {
  const [data, setData] = useState<FleetData>(INITIAL);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      supabase
        .from('vehicle_categories')
        .select('id, name, slug, description, image_url, capacity_min, capacity_max, featured, sort_order')
        .eq('active', true)
        .order('sort_order'),
      supabase
        .from('vehicles')
        .select('*')
        .eq('active', true)
        .order('featured', { ascending: false })
        .order('sort_order'),
      supabase
        .from('vehicle_images')
        .select('id, vehicle_id, url, kind, alt_text, is_featured, sort_order')
        .order('sort_order'),
      supabase
        .from('pricing_rules')
        .select('id, booking_type, vehicle_category_id, rate_per_km, rate_per_hour, rate_per_day, extra_km_rate, extra_hour_rate, driver_allowance, night_charge, toll_charge, parking_charge, tax_percent')
        .eq('active', true),
    ]).then(([cats, vcls, imgs, prices]) => {
      if (cancelled) return;
      const dbCategories = (cats.data as FleetCategory[]) ?? [];
      const imageRecords = (imgs.data as FleetVehicleImage[] | null) ?? [];
      const pricingRules = (prices.data as PricingRule[] | null) ?? [];
      const realVehicles: FleetVehicle[] = ((vcls.data as FleetVehicle[] | null) ?? []).map((vehicle) => ({
        ...vehicle,
        imageRecords: imageRecords
          .filter((image) => image.vehicle_id === vehicle.id)
          .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0)),
        pricingRule: pricingRules
          .filter((rule) => !rule.vehicle_category_id || rule.vehicle_category_id === vehicle.category_id)
          .sort((a, b) => Number(Boolean(b.vehicle_category_id)) - Number(Boolean(a.vehicle_category_id)))[0] ?? null,
      }));
      const fixedRoutes = FLEET_CATEGORY_ROUTES.filter((route) => route.slug !== 'all');
      const primary = fixedRoutes.map((route): FleetCategory => {
        const match = dbCategories.find((category) => categoryMatchesRoute(category, route.slug));
        return match ?? {
          id: `static-${route.slug}`,
          name: route.label,
          slug: route.slug,
          description: null,
          sort_order: Number(route.slug === 'suv' ? 1 : fixedRoutes.indexOf(route) + 1),
        };
      });
      const extras = dbCategories.filter((category) =>
        !fixedRoutes.some((route) => categoryMatchesRoute(category, route.slug)),
      );
      setData({
        loading: false,
        loadError: cats.error || vcls.error || imgs.error || prices.error ? 'Live fleet details could not be refreshed. Showing demo listings for now.' : '',
        categories: [...primary, ...extras],
        realVehicles,
        demoVehicles: DEMO_VEHICLES,
        allVehicles: [...DEMO_VEHICLES, ...realVehicles],
      });
    });
    return () => { cancelled = true; };
  }, []);

  return data;
}
