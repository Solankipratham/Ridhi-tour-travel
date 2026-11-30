-- ===========================================================================
-- 0004_rls_policies.sql
-- Row Level Security for every table.
-- Principle: start from zero access, then grant explicitly.
-- Privileged booking / payment / notification / webhook / audit operations
-- are NEVER available to the public database roles.
-- ===========================================================================

-- ---------------------------------------------------------------------------
-- Baseline: strip all privileges from API roles, enable RLS everywhere.
-- ---------------------------------------------------------------------------
revoke all on all tables in schema public from anon, authenticated;
revoke all on all functions in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;

alter table public.profiles              enable row level security;
alter table public.user_roles            enable row level security;
alter table public.destinations          enable row level security;
alter table public.packages              enable row level security;
alter table public.bookings              enable row level security;
alter table public.payments              enable row level security;
alter table public.booking_status_history enable row level security;
alter table public.notification_logs     enable row level security;
alter table public.webhook_events        enable row level security;
alter table public.audit_logs            enable row level security;

-- FORCE RLS: even table owners are subject to policies (except service_role,
-- which bypasses RLS by role configuration).
alter table public.profiles              force row level security;
alter table public.user_roles            force row level security;
alter table public.destinations          force row level security;
alter table public.packages              force row level security;
alter table public.bookings              force row level security;
alter table public.payments              force row level security;
alter table public.booking_status_history force row level security;
alter table public.notification_logs     force row level security;
alter table public.webhook_events        force row level security;
alter table public.audit_logs            force row level security;

-- ---------------------------------------------------------------------------
-- profiles
-- ---------------------------------------------------------------------------
create policy "profiles_select_own_or_admin"
  on public.profiles for select
  to authenticated
  using (id = auth.uid() or public.is_admin());

create policy "profiles_insert_own"
  on public.profiles for insert
  to authenticated
  with check (id = auth.uid());

-- Customers may update non-identity columns of their own row only.
-- Identity/verification changes are blocked by trigger 0003 (protect_profile_fields).
create policy "profiles_update_own"
  on public.profiles for update
  to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

-- No DELETE policy: profiles are deleted with the auth user by the service.

-- ---------------------------------------------------------------------------
-- user_roles — read-only for the owning user (UI hints only).
-- Roles are NEVER written through the API. Granting/revoking happens through
-- the service role (SQL or an admin edge function) so that a compromised
-- client can never escalate privileges.
-- ---------------------------------------------------------------------------
create policy "user_roles_select_own"
  on public.user_roles for select
  to authenticated
  using (user_id = auth.uid() or public.is_admin());

-- No insert/update/delete policies for anon or authenticated, by design.

-- ---------------------------------------------------------------------------
-- destinations — public read of active rows; admin writes only
-- ---------------------------------------------------------------------------
create policy "destinations_public_read"
  on public.destinations for select
  to anon, authenticated
  using (active = true or public.is_admin());

create policy "destinations_admin_insert"
  on public.destinations for insert
  to authenticated
  with check (public.is_admin());

create policy "destinations_admin_update"
  on public.destinations for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create policy "destinations_admin_delete"
  on public.destinations for delete
  to authenticated
  using (public.is_admin());

-- ---------------------------------------------------------------------------
-- packages — public read of active rows; admin writes only
-- ---------------------------------------------------------------------------
create policy "packages_public_read"
  on public.packages for select
  to anon, authenticated
  using (active = true or public.is_admin());

create policy "packages_admin_insert"
  on public.packages for insert
  to authenticated
  with check (public.is_admin());

create policy "packages_admin_update"
  on public.packages for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create policy "packages_admin_delete"
  on public.packages for delete
  to authenticated
  using (public.is_admin());

-- ---------------------------------------------------------------------------
-- bookings
--   * customers can READ only their own bookings
--   * customers can INSERT only for themselves (status forced by trigger)
--   * customers can NEVER UPDATE (status/commercial fields) — cancellation
--     goes through the cancel_own_booking() RPC; admin changes go through
--     the admin-update-booking edge function (service role)
-- ---------------------------------------------------------------------------
create policy "bookings_select_own_or_admin"
  on public.bookings for select
  to authenticated
  using (user_id = auth.uid() or public.is_admin());

create policy "bookings_insert_own"
  on public.bookings for insert
  to authenticated
  with check (
    user_id = auth.uid()
    and status = 'awaiting_payment'
    and currency = 'INR'
  );

create policy "bookings_admin_update"
  on public.bookings for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create policy "bookings_admin_delete"
  on public.bookings for delete
  to authenticated
  using (public.is_admin());

-- ---------------------------------------------------------------------------
-- payments — read for the booking owner or admin. Writes: service role only.
-- ---------------------------------------------------------------------------
create policy "payments_select_owner_or_admin"
  on public.payments for select
  to authenticated
  using (
    public.is_admin()
    or exists (
      select 1 from public.bookings b
      where b.id = payments.booking_id and b.user_id = auth.uid()
    )
  );

-- ---------------------------------------------------------------------------
-- booking_status_history — read for the booking owner or admin.
-- ---------------------------------------------------------------------------
create policy "history_select_owner_or_admin"
  on public.booking_status_history for select
  to authenticated
  using (
    public.is_admin()
    or exists (
      select 1 from public.bookings b
      where b.id = booking_status_history.booking_id and b.user_id = auth.uid()
    )
  );

-- ---------------------------------------------------------------------------
-- notification_logs — owner of the booking/user or admin. No client writes.
-- ---------------------------------------------------------------------------
create policy "notifications_select_owner_or_admin"
  on public.notification_logs for select
  to authenticated
  using (
    public.is_admin()
    or user_id = auth.uid()
    or exists (
      select 1 from public.bookings b
      where b.id = notification_logs.booking_id and b.user_id = auth.uid()
    )
  );

-- ---------------------------------------------------------------------------
-- webhook_events — service role only (no policies for API roles at all)
-- ---------------------------------------------------------------------------
-- Intentionally no policies: anon and authenticated have zero access.

-- ---------------------------------------------------------------------------
-- audit_logs — admin read; service-role write
-- ---------------------------------------------------------------------------
create policy "audit_select_admin"
  on public.audit_logs for select
  to authenticated
  using (public.is_admin());

-- ---------------------------------------------------------------------------
-- Table grants (RLS still gates row access; these allow statement execution)
-- ---------------------------------------------------------------------------
grant usage on schema public to anon, authenticated;

grant select on public.profiles              to authenticated;
grant select, insert                        on public.user_roles      to authenticated;
grant select                                on public.destinations    to anon, authenticated;
grant select                                on public.packages        to anon, authenticated;
grant select, insert                        on public.bookings        to authenticated;
grant select                                on public.payments        to authenticated;
grant select                                on public.booking_status_history to authenticated;
grant select                                on public.notification_logs to authenticated;
grant select                                on public.audit_logs      to authenticated;

grant select on public.profiles              to service_role;
grant select, insert, update, delete        on public.user_roles      to service_role;
grant select, insert, update, delete        on public.destinations    to service_role;
grant select, insert, update, delete        on public.packages        to service_role;
grant select, insert, update, delete        on public.bookings        to service_role;
grant select, insert, update, delete        on public.payments        to service_role;
grant select, insert, update, delete        on public.booking_status_history to service_role;
grant select, insert, update, delete        on public.notification_logs to service_role;
grant select, insert, update, delete        on public.webhook_events  to service_role;
grant select, insert, update, delete        on public.audit_logs      to service_role;

-- Sequences
grant usage, select on sequence public.booking_ref_seq to public, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Default privileges for future objects
-- ---------------------------------------------------------------------------
alter default privileges in schema public
  revoke all on tables from anon, authenticated;
alter default privileges in schema public
  grant select on tables to authenticated;
alter default privileges in schema public
  grant usage on sequences to authenticated;
