// ---------------------------------------------------------------------------
// _shared/email-delivery.ts — queue/finalize email_delivery_logs rows and
// mirror delivery outcomes into the user activity timeline.
// ---------------------------------------------------------------------------

import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';
import { recordActivity, sanitizeActivityMetadata } from './activity.ts';
import { logger } from './log.ts';

export type EmailLogType =
  | 'signup_otp'
  | 'welcome'
  | 'password_reset'
  | 'security_alert'
  | 'booking_request_received'
  | 'booking_received'
  | 'booking_confirmed'
  | 'booking_updated'
  | 'booking_cancelled'
  | 'enquiry_received'
  | 'enquiry_reply'
  | 'invoice'
  | 'trip_reminder'
  | 'admin_new_user'
  | 'admin_new_booking'
  | 'admin_new_enquiry'
  | 'invite'
  | 'magic_link'
  | 'email_change'
  | 'reauthentication'
  | 'security_notification'
  | 'admin_new_review';

export interface QueueEmailLogInput {
  recipientEmail: string;
  recipientUserId?: string | null;
  emailType: EmailLogType;
  subject: string;
  relatedBookingId?: string | null;
  relatedTripBookingId?: string | null;
  relatedEnquiryId?: string | null;
  dedupeKey?: string | null;
  metadata?: Record<string, unknown>;
}

export interface QueueEmailLogResult {
  id: string | null;
  duplicate: boolean;
}

export interface FinalizeEmailLogInput {
  logId: string | null;
  ok: boolean;
  providerMessageId?: string | null;
  error?: string | null;
  recipientUserId?: string | null;
  emailType: EmailLogType;
  relatedBookingId?: string | null;
  relatedTripBookingId?: string | null;
  relatedEnquiryId?: string | null;
}

/**
 * Insert a queued delivery row. A duplicate active row returns `duplicate: true`
 * so callers can skip a second provider request. Logging failures are never
 * fatal to delivery.
 */
export async function queueEmailLog(
  supabase: SupabaseClient,
  input: QueueEmailLogInput,
): Promise<QueueEmailLogResult> {
  const { data, error } = await supabase
    .from('email_delivery_logs')
    .insert({
      recipient_email: input.recipientEmail.slice(0, 254),
      recipient_user_id: input.recipientUserId ?? null,
      email_type: input.emailType,
      subject: input.subject.slice(0, 300),
      related_booking_id: input.relatedBookingId ?? null,
      related_trip_booking_id: input.relatedTripBookingId ?? null,
      related_enquiry_id: input.relatedEnquiryId ?? null,
      status: 'queued',
      dedupe_key: input.dedupeKey ? input.dedupeKey.slice(0, 200) : null,
      metadata: sanitizeActivityMetadata(input.metadata),
    })
    .select('id')
    .maybeSingle();

  if (!error && data?.id) return { id: data.id, duplicate: false };

  if ((error as { code?: string } | null)?.code === '23505') {
    return { id: null, duplicate: true };
  }

  logger.warn('email-delivery', 'queue_log_failed', {
    emailType: input.emailType,
    reason: error?.message.slice(0, 160) ?? 'no_id_returned',
  });
  return { id: null, duplicate: false };
}

/** Mark a queued row sent/failed and record the matching activity event. */
export async function finalizeEmailLog(
  supabase: SupabaseClient,
  input: FinalizeEmailLogInput,
): Promise<void> {
  if (!input.logId) return;

  const { error } = await supabase
    .from('email_delivery_logs')
    .update({
      status: input.ok ? 'sent' : 'failed',
      provider_message_id: input.providerMessageId?.slice(0, 200) ?? null,
      error_message: input.ok ? null : String(input.error ?? 'delivery_failed').slice(0, 1000),
      sent_at: input.ok ? new Date().toISOString() : null,
    })
    .eq('id', input.logId);

  if (error) {
    logger.warn('email-delivery', 'finalize_log_failed', {
      reason: error.message.slice(0, 160),
    });
    return;
  }

  if (!input.recipientUserId) return;

  await recordActivity(supabase, {
    userId: input.recipientUserId,
    eventType: input.ok ? 'email_sent' : 'email_failed',
    title: input.ok ? 'Email delivered' : 'Email delivery failed',
    description: input.ok
      ? `A ${input.emailType.replaceAll('_', ' ')} email was delivered.`
      : `A ${input.emailType.replaceAll('_', ' ')} email could not be delivered.`,
    relatedBookingId: input.relatedBookingId ?? null,
    relatedTripBookingId: input.relatedTripBookingId ?? null,
    relatedEnquiryId: input.relatedEnquiryId ?? null,
    metadata: { emailType: input.emailType },
  });
}
