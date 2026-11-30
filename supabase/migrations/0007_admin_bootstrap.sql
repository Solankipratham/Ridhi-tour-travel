-- ===========================================================================
-- 0007_admin_bootstrap.sql
-- How to create the FIRST administrator. Admin roles are database-assigned
-- only; there is no code path that grants admin from the client, and public
-- signup can never assign a role other than `customer`.
--
-- RUN THIS MANUALLY IN THE SUPABASE SQL EDITOR (service role context).
-- ===========================================================================

-- ---------------------------------------------------------------------------
-- Step 1 — create the admin's auth user (choose ONE method)
-- ---------------------------------------------------------------------------
-- Method A: create the user in Dashboard -> Authentication -> Users -> Add user
--           (email + password, "Auto Confirm User" checked), then note the UUID.
--
-- Method B: create from SQL (password hash is a bcrypt placeholder you replace):
--
-- insert into auth.users (
--   instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
--   raw_app_meta_data, raw_user_meta_data, created_at, updated_at
-- ) values (
--   '00000000-0000-0000-0000-000000000000',
--   gen_random_uuid(), 'authenticated', 'authenticated',
--   'admin@riddhitravels.in',
--   crypt('STRONG-UNIQUE-PASSWORD', gen_salt('bf')),
--   now(),
--   '{"provider":"email","providers":["email"]}'::jsonb,
--   '{"full_name":"Riddhi Admin"}'::jsonb,
--   now(), now()
-- );

-- ---------------------------------------------------------------------------
-- Step 2 — grant the admin role (runs as superuser / service role)
-- ---------------------------------------------------------------------------
-- Replace the email with the real admin address.
create or replace function public.grant_admin_role(p_email text)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid;
begin
  -- This function is intentionally not executable by anon/authenticated.
  select id into v_user_id from auth.users where lower(email) = lower(p_email);

  if v_user_id is null then
    raise exception 'no auth user found for %', p_email;
  end if;

  insert into public.user_roles (user_id, role, granted_by, granted_at)
  values (v_user_id, 'admin', null, now())
  on conflict (user_id, role) do nothing;

  insert into public.profiles (id, full_name, email, email_verified, phone_verified)
  values (v_user_id, coalesce((select raw_user_meta_data ->> 'full_name' from auth.users where id = v_user_id), 'Riddhi Admin'),
          p_email, true, false)
  on conflict (id) do update set email = excluded.email;
end;
$$;

-- Lock the function down: service role / SQL editor only.
revoke execute on function public.grant_admin_role(text) from public, anon, authenticated;
grant execute on function public.grant_admin_role(text) to service_role;

-- Usage:
--   select public.grant_admin_role('admin@riddhitravels.in');

-- ---------------------------------------------------------------------------
-- Step 3 — verification queries (run these after bootstrapping)
-- ---------------------------------------------------------------------------
-- select u.email, ur.role
-- from auth.users u
-- join public.user_roles ur on ur.user_id = u.id
-- order by ur.granted_at desc;

-- ---------------------------------------------------------------------------
-- Notes
-- ---------------------------------------------------------------------------
-- * Never insert into public.user_roles from application code.
-- * Admin actions are performed by edge functions holding the service-role
--   key, and every one of them writes to public.audit_logs.
-- * To demote an admin: delete the row from public.user_roles as service role.
-- * super_admin may grant/revoke roles through the admin-manage-package or a
--   dedicated service endpoint; support/admin cannot modify roles.
