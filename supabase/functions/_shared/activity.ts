// ---------------------------------------------------------------------------
// _shared/activity.ts — writes non-sensitive user activity through the
// database RPC so every Edge Function shares the same authorization rules.
// ---------------------------------------------------------------------------

import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';
import { logger } from './log.ts';

export type ActivityEvent =
  | 'signup_started'
  | 'otp_sent'
  | 'email_verified'
  | 'account_activated'
  | 'login'
  | 'logout'
  | 'profile_updated'
  | 'booking_created'
  | 'booking_updated'
  | 'booking_confirmed'
  | 'booking_cancelled'
  | 'enquiry_submitted'
  | 'query_reply_received'
  | 'invoice_generated'
  | 'email_sent'
  | 'email_failed'
  | 'invite_sent'
  | 'invitation_accepted'
  | 'password_changed'
  | 'email_change_requested'
  | 'email_changed'
  | 'phone_changed'
  | 'identity_linked'
  | 'identity_unlinked'
  | 'mfa_factor_added'
  | 'mfa_factor_removed'
  | 'reauthentication';

const SENSITIVE_KEYS = new Set([
  'otp',
  'code',
  'password',
  'token',
  'access_token',
  'refresh_token',
  'api_key',
  'secret',
  'authorization',
  'payment_secret',
  'razorpay_signature',
]);

/** Remove anything that must never reach user_activity.metadata. */
export function sanitizeActivityMetadata(input: Record<string, unknown> = {}): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(input)) {
    if (SENSITIVE_KEYS.has(key.toLowerCase())) continue;
    if (value === undefined || value === null) continue;
    if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
      out[key] = typeof value === 'string' ? value.slice(0, 200) : value;
    }
  }
  return out;
}

export interface RecordActivityInput {
  userId: string;
  eventType: ActivityEvent;
  title: string;
  description?: string;
  relatedBookingId?: string | null;
  relatedTripBookingId?: string | null;
  relatedEnquiryId?: string | null;
  metadata?: Record<string, unknown>;
}

/** Best-effort activity write. Logging must never break the primary action. */
export async function recordActivity(
  supabase: SupabaseClient,
  input: RecordActivityInput,
): Promise<boolean> {
  const { error } = await supabase.rpc('log_user_activity', {
    p_user_id: input.userId,
    p_event_type: input.eventType,
    p_title: input.title.slice(0, 160),
    p_description: input.description?.slice(0, 1000) ?? null,
    p_related_booking_id: input.relatedBookingId ?? null,
    p_related_trip_booking_id: input.relatedTripBookingId ?? null,
    p_related_enquiry_id: input.relatedEnquiryId ?? null,
    p_metadata: sanitizeActivityMetadata(input.metadata),
  });

  if (error) {
    logger.warn('activity', 'activity_write_failed', {
      eventType: input.eventType,
      reason: error.message.slice(0, 160),
    });
    return false;
  }
  return true;
}
