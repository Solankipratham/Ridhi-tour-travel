/* eslint-disable react-refresh/only-export-components */
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { supabase } from '@/lib/supabase';
import { SITE } from '@/lib/constants';
import {
  resolveFloatingButton,
  resolveWhatsappNumber,
} from '@/lib/whatsapp';

interface BusinessSettings {
  phone: string;
  email: string;
  whatsapp: string;
  address: string;
  hours: string;
  whatsappFloatingEnabled: boolean;
  get: (key: string) => string | undefined;
  ready: boolean;
}

const SettingsContext = createContext<BusinessSettings | null>(null);

/**
 * Loads public, admin-editable business details from `business_settings`.
 * Values fall back to environment configuration; if neither is present the
 * relevant contact action is hidden rather than showing a fabricated number.
 */
export function SettingsProvider({ children }: { children: ReactNode }) {
  const [values, setValues] = useState<Record<string, string>>({});
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    supabase
      .from('business_settings')
      .select('key, value')
      .eq('is_public', true)
      .then(({ data }) => {
        if (cancelled) return;
        const map: Record<string, string> = {};
        for (const row of data ?? []) map[row.key] = row.value;
        setValues(map);
        setReady(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const value = useMemo<BusinessSettings>(() => {
    const get = (key: string) => values[key];
    return {
      phone: get('phone') || SITE.phone,
      email: get('email') || SITE.email,
      whatsapp: resolveWhatsappNumber(values, SITE.whatsapp),
      address: get('address') || SITE.address,
      hours: get('hours') || SITE.hours,
      whatsappFloatingEnabled: resolveFloatingButton(values),
      get,
      ready,
    };
  }, [values, ready]);

  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
}

export function useBusiness(): BusinessSettings {
  const ctx = useContext(SettingsContext);
  if (!ctx) throw new Error('useBusiness must be used within <SettingsProvider>');
  return ctx;
}

/** Safe variant for shared UI that may render in isolated component tests. */
export function useOptionalBusiness(): BusinessSettings | null {
  return useContext(SettingsContext);
}
