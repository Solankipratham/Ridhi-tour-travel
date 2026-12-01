import { supabase } from '@/lib/supabase';

export type ActivityEvent =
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

/** Best-effort audit write. Logging must never interrupt the primary action. */
export async function recordUserActivity(input: {
  userId: string;
  eventType: ActivityEvent;
  title: string;
  description?: string;
  relatedBookingId?: string | null;
  relatedEnquiryId?: string | null;
  metadata?: Record<string, string | number | boolean>;
}): Promise<void> {
  try {
    const { error } = await supabase.rpc('log_user_activity', {
      p_user_id: input.userId,
      p_event_type: input.eventType,
      p_title: input.title.slice(0, 160),
      p_description: input.description?.slice(0, 1000) ?? null,
      p_related_booking_id: input.relatedBookingId ?? null,
      p_related_trip_booking_id: null,
      p_related_enquiry_id: input.relatedEnquiryId ?? null,
      p_metadata: input.metadata ?? {},
    });
    if (error) console.warn('[activity] write failed', error.message);
  } catch {
    // Non-fatal; the RPC is also called by trusted database triggers.
  }
}
