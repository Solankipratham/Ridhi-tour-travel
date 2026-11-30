import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';

/**
 * Reads an admin-managed `site_content` row and merges it over local defaults.
 * Any section can be edited in Admin → Website Content without a deploy.
 */
export function useSiteContent<T>(sectionKey: string, defaults: T): { data: T; loading: boolean } {
  const [data, setData] = useState<T>(defaults);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    supabase
      .from('site_content')
      .select('data')
      .eq('section_key', sectionKey)
      .eq('active', true)
      .maybeSingle()
      .then(({ data: row }) => {
        if (cancelled) return;
        const stored = row?.data;
        if (stored && typeof stored === 'object' && !Array.isArray(stored)) {
          setData({ ...defaults, ...(stored as Partial<T>) });
        }
        setLoading(false);
      });
    return () => { cancelled = true; };
    // Defaults are module-level constants; this hook only refetches per section.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sectionKey]);

  return { data, loading };
}

export interface BookingServiceRecord {
  code: string;
  title: string;
  description: string;
  short_description: string;
  icon: string;
  enabled: boolean;
  sort_order: number;
  show_on_home: boolean;
  fields: Record<string, unknown>;
}

/** Public presentation of DB-managed booking services. */
export function useBookingServices(): { services: BookingServiceRecord[]; loading: boolean } {
  const [services, setServices] = useState<BookingServiceRecord[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    supabase
      .from('booking_services')
      .select('code, title, description, short_description, icon, enabled, sort_order, show_on_home, fields')
      .eq('enabled', true)
      .order('sort_order')
      .then(({ data }) => {
        if (cancelled) return;
        setServices((data as BookingServiceRecord[] | null) ?? []);
        setLoading(false);
      });
    return () => { cancelled = true; };
  }, []);

  return { services, loading };
}
