import { createClient, type SupabaseClient } from '@supabase/supabase-js';

/**
 * Browser Supabase client.
 *
 * Only the ANON key is bundled here — every query it issues is gated by the
 * Row Level Security policies in supabase/migrations/0004_rls_policies.sql.
 * The service-role key must NEVER appear in any VITE_* variable.
 */
const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

if (!supabaseUrl || !supabaseAnonKey) {
  // Fail loudly in dev; in production the app renders an error state.
  console.error(
    '[riddhi] Missing VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY. Copy .env.example to .env.local.',
  );
}

export const supabase: SupabaseClient = createClient(supabaseUrl ?? 'https://invalid.supabase.co', supabaseAnonKey ?? 'anon', {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
    storageKey: 'riddhi-auth',
    // Supabase only supports 'implicit' and 'pkce'. The previous 'otp' value
    // was not a real flow type; leaving it out uses the implicit flow, which
    // works with the OTP verification screen and recovery hash parsing.
  },
  global: {
    headers: { 'x-application-name': 'riddhi-tour-travels-web' },
  },
});

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);
