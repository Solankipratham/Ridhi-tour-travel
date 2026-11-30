-- ===========================================================================
-- 0015_deterministic_admin_role.sql
-- Resolve the HIGHEST assigned role instead of whichever role row PostgreSQL
-- happens to return first.
--
-- A user can legitimately have multiple role rows, e.g. the signup trigger in
-- 0003 inserts `customer` and the secure bootstrap in 0007 inserts `admin`.
-- Role readers must prefer privileged roles so a multi-role admin is not
-- mistaken for a customer. This changes no RLS policy and grants no new
-- privileges to anon/authenticated clients.
-- ===========================================================================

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

revoke all on function public.current_role_name() from public, anon;
grant execute on function public.current_role_name() to authenticated, service_role;
