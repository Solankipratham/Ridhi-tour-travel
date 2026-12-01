-- Invite + security-event support for the activity timeline and email logs.
-- Additive and replay-safe: only widens enums/check constraints, never
-- removes existing values.

-- ---------------------------------------------------------------------------
-- 1. Widen user_activity_event with invite and security events
-- ---------------------------------------------------------------------------
-- ALTER TYPE ... ADD VALUE is allowed inside the migration transaction on
-- PostgreSQL 12+ as long as the new value is not used in the same transaction
-- (we never use them here).
alter type public.user_activity_event add value if not exists 'invite_sent';
alter type public.user_activity_event add value if not exists 'invitation_accepted';
alter type public.user_activity_event add value if not exists 'password_changed';
alter type public.user_activity_event add value if not exists 'email_change_requested';
alter type public.user_activity_event add value if not exists 'email_changed';
alter type public.user_activity_event add value if not exists 'phone_changed';
alter type public.user_activity_event add value if not exists 'identity_linked';
alter type public.user_activity_event add value if not exists 'identity_unlinked';
alter type public.user_activity_event add value if not exists 'mfa_factor_added';
alter type public.user_activity_event add value if not exists 'mfa_factor_removed';
alter type public.user_activity_event add value if not exists 'reauthentication';

-- ---------------------------------------------------------------------------
-- 2. Widen email_delivery_logs.email_type with the new mail categories
-- ---------------------------------------------------------------------------
alter table public.email_delivery_logs
  drop constraint if exists email_delivery_logs_email_type_check;

alter table public.email_delivery_logs
  add constraint email_delivery_logs_email_type_check
  check (email_type in (
    -- existing transactional/admin types
    'signup_otp', 'welcome', 'password_reset',
    'security_alert', 'booking_request_received',
    'booking_received', 'booking_confirmed',
    'booking_updated', 'booking_cancelled',
    'enquiry_received', 'enquiry_reply', 'invoice',
    'trip_reminder', 'admin_new_user',
    'admin_new_booking', 'admin_new_enquiry',
    -- new: auth flows + security notifications
    'invite', 'magic_link', 'email_change',
    'reauthentication', 'security_notification',
    -- new: admin moderation mail
    'admin_new_review'
  ));

notify pgrst, 'reload schema';
