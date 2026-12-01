-- ===========================================================================
-- 0024_enquiries_internal_notes.sql
-- Additive only: a private, admin-only note column on public.enquiries so the
-- enquiry dashboard can record internal follow-up. No existing rows, columns,
-- policies or constraints are changed.
--
-- Access is already covered by the RLS policies created in 0008:
--   enquiries_admin_read    select ... using (public.is_admin())
--   enquiries_admin_update  update ... using/with check (public.is_admin())
-- so no new policy is required and customers can never read or write this.
-- ===========================================================================

alter table public.enquiries
  add column if not exists internal_notes text;

comment on column public.enquiries.internal_notes is
  'Internal follow-up notes for the admin team. Never emailed to the customer; readable and writable only through the is_admin() RLS policies.';
