import { supabase } from '@/lib/supabase';

/** Best-effort transactional email trigger. Delivery is logged server-side. */
export async function requestEmail(
  functionName: string,
  body: Record<string, unknown>,
): Promise<{ ok: boolean; error?: string }> {
  try {
    const { error } = await supabase.functions.invoke(functionName, { body });
    if (error) return { ok: false, error: error.message };
    return { ok: true };
  } catch (error) {
    return { ok: false, error: (error as Error).message };
  }
}
