-- ===========================================================================
-- ensure-admin-functions.sql
-- Paste/run in the Supabase SQL editor (service-role / superuser context).
--
-- The connected project already has the application tables, but the admin
-- helper functions from migrations 0001, 0007 and 0015 are missing. This file
-- is replay-safe: it creates/replaces only those functions and restores their
-- intended EXECUTE grants. No RLS policy is changed.
-- ===========================================================================

create or replace function public.is_admin()
returns boolean
language sql
security definer
set search_path = public, pg_temp
stable
as $$
  select exists (
    select 1
    from public.user_roles
    where user_id = auth.uid()
      and role in ('admin', 'super_admin')
  );
$$;

create or replace function public.is_admin_or_staff()
returns boolean
language sql
security definer
set search_path = public, pg_temp
stable
as $$
  select exists (
    select 1
    from public.user_roles
    where user_id = auth.uid()
      and role in ('support', 'admin', 'super_admin')
  );
$$;

create or replace function public.current_role_name()
returns text
language sql
security definer
set search_path = public, pg_temp
stable
as $$
  select coalesce(
    (
      select role::text
      from public.user_roles
      where user_id = auth.uid()
      order by case role
        when 'super_admin' then 4
        when 'admin' then 3
        when 'support' then 2
        else 1
      end desc
      limit 1
    ),
    'customer'
  );
$$;

create or replace function public.grant_admin_role(p_email text)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid;
begin
  select id into v_user_id from auth.users where lower(email) = lower(p_email);

  if v_user_id is null then
    raise exception 'no auth user found for %', p_email;
  end if;

  insert into public.user_roles (user_id, role, granted_by, granted_at)
  values (v_user_id, 'admin', null, now())
  on conflict (user_id, role) do nothing;

  insert into public.profiles (id, full_name, email, email_verified, phone_verified)
  values (
    v_user_id,
    coalesce((select raw_user_meta_data ->> 'full_name' from auth.users where id = v_user_id), 'Riddhi Admin'),
    p_email,
    true,
    false
  )
  on conflict (id) do update set email = excluded.email;
end;
$$;

-- anon needs is_admin() because public catalogue policies call it with a null
-- auth.uid(); it still resolves to false for anonymous callers.
revoke all on function public.is_admin() from public;
revoke all on function public.is_admin_or_staff() from public;
revoke all on function public.current_role_name() from public;
revoke all on function public.grant_admin_role(text) from public;

grant execute on function public.is_admin() to anon, authenticated, service_role;
grant execute on function public.is_admin_or_staff() to authenticated, service_role;
grant execute on function public.current_role_name() to authenticated, service_role;
-- Only the service role may grant admin. No anon/authenticated EXECUTE grant.
grant execute on function public.grant_admin_role(text) to service_role;

-- Force PostgREST to refresh its schema cache after creating the functions.
notify pgrst, 'reload schema';

-- Verification:
-- select public.is_admin(), public.current_role_name();
-- select has_function_privilege('service_role', 'public.grant_admin_role(text)', 'EXECUTE');
