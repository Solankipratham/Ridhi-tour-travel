-- ===========================================================================
-- 0029_clerk_integration.sql
-- Additive Clerk integration support.
--
-- - Adds external Clerk identity mapping and account metadata to profiles.
-- - Keeps existing Supabase auth users/profiles/bookings intact.
-- - Does NOT weaken existing RLS policies.
-- - Provides a service-role helper for idempotent Clerk->profile mapping.
-- ===========================================================================

alter table public.profiles
  add column if not exists clerk_user_id text,
  add column if not exists auth_provider text not null default 'email',
  add column if not exists account_status text not null default 'active',
  add column if not exists last_login_at timestamptz;

-- Clerk user IDs are stable external identifiers (e.g. user_...).
create unique index if not exists profiles_clerk_user_id_key
  on public.profiles (clerk_user_id)
  where clerk_user_id is not null;

alter table public.profiles
  drop constraint if exists profiles_account_status_check;
alter table public.profiles
  add constraint profiles_account_status_check
  check (account_status in ('active', 'disabled', 'invited', 'deleted'));

alter table public.profiles
  drop constraint if exists profiles_auth_provider_check;
alter table public.profiles
  add constraint profiles_auth_provider_check
  check (char_length(auth_provider) between 1 and 40);

comment on column public.profiles.clerk_user_id is
  'External Clerk user ID (user_...). Used as the primary identity mapping for Clerk-authenticated sessions.';
comment on column public.profiles.last_login_at is
  'Last successful sign-in timestamp observed by the application/webhook sync.';

-- Keep identity protection trigger behavior intact; allow service-role updates.
-- (protect_profile_fields already allows service_role.)

-- Service-role helper: upsert/attach a Clerk identity to an existing profile row.
-- This is used by backend sync/webhook code. It is not callable by anon/authenticated.
create or replace function public.link_profile_to_clerk(
  p_profile_id uuid,
  p_clerk_user_id text,
  p_email text default null,
  p_phone text default null,
  p_full_name text default null,
  p_email_verified boolean default null,
  p_auth_provider text default null,
  p_last_login_at timestamptz default null
)
returns public.profiles
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_row public.profiles;
begin
  update public.profiles
  set
    clerk_user_id = coalesce(nullif(trim(p_clerk_user_id), ''), clerk_user_id),
    email = coalesce(nullif(lower(trim(p_email)), ''), email),
    phone = coalesce(nullif(trim(p_phone), ''), phone),
    full_name = case
      when p_full_name is not null and char_length(trim(p_full_name)) >= 2 then left(trim(p_full_name), 120)
      else full_name
    end,
    email_verified = coalesce(p_email_verified, email_verified),
    auth_provider = coalesce(nullif(trim(p_auth_provider), ''), auth_provider),
    last_login_at = coalesce(p_last_login_at, last_login_at),
    updated_at = now()
  where id = p_profile_id
  returning * into v_row;

  if not found then
    raise exception 'profile not found for clerk link';
  end if;

  return v_row;
end;
$$;

revoke all on function public.link_profile_to_clerk(uuid, text, text, text, text, boolean, text, timestamptz) from public, anon, authenticated;
grant execute on function public.link_profile_to_clerk(uuid, text, text, text, text, boolean, text, timestamptz) to service_role;

notify pgrst, 'reload schema';
