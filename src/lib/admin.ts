import { supabase } from '@/lib/supabase';

export interface DeleteCustomerResult {
  ok: boolean;
  error: string | null;
  code?: string;
}

/**
 * Permanently deletes the customer's Supabase Auth identity through the
 * admin-only Edge Function. The browser never receives the service-role key.
 */
export async function permanentlyDeleteCustomer(userId: string): Promise<DeleteCustomerResult> {
  try {
    const { data: session, error: sessionError } = await supabase.auth.getSession();
    const token = session?.session?.access_token;
    if (sessionError || !token) {
      return { ok: false, error: 'Session expired — sign in again.' };
    }

    const res = await fetch(
      `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/admin-delete-customer`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
          apikey: import.meta.env.VITE_SUPABASE_ANON_KEY,
        },
        body: JSON.stringify({ userId }),
      },
    );

    const payload = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!res.ok) {
      return {
        ok: false,
        error: typeof payload.error === 'string' ? payload.error : 'Unable to delete this customer.',
        code: typeof payload.code === 'string' ? payload.code : undefined,
      };
    }

    return { ok: true, error: null };
  } catch {
    return {
      ok: false,
      error: 'Unable to reach the server. Check your connection and try again.',
    };
  }
}
