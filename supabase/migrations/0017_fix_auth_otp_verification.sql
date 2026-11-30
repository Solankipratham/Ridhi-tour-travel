-- ===========================================================================
-- 0017_fix_auth_otp_verification.sql
-- Fix email OTP verification failing with:
--   "profile identity fields are immutable"
--
-- Root cause: Supabase Auth updates auth.users.email_confirmed_at during OTP
-- verification. The on_auth_user_updated trigger calls the SECURITY DEFINER
-- function sync_profile_verification(), which updates public.profiles.
-- protect_profile_fields() sees that email_verified/phone_verified changed and
-- rejects the update because current_user is the function owner, not
-- service_role. The auth update then rolls back, so the OTP cannot establish a
-- session for a newly registered user.
--
-- Fix: mark the trusted verification sync with a transaction-local flag and
-- let protect_profile_fields() bypass only that flag. Client profile updates
-- remain blocked exactly as before.
--
-- Additive only; no tables or policies are dropped.
-- ===========================================================================

create or replace function public.sync_profile_verification()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  -- Transaction-local marker read by protect_profile_fields(). It cannot be
  -- set by a normal PostgREST client and is reset when the transaction ends.
  perform set_config('app.auth_profile_sync', 'on', true);

  update public.profiles
  set phone_verified = new.phone_confirmed_at is not null,
      email_verified = new.email_confirmed_at is not null
  where id = new.id
    and (phone_verified is distinct from (new.phone_confirmed_at is not null)
      or email_verified is distinct from (new.email_confirmed_at is not null));

  perform set_config('app.auth_profile_sync', '', true);
  return new;
end;
$$;

create or replace function public.protect_profile_fields()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if current_user = 'service_role'
     or coalesce(current_setting('app.auth_profile_sync', true), '') = 'on' then
    return new;
  end if;

  -- Identity fields are managed exclusively through Supabase Auth.
  if new.phone is distinct from old.phone
     or new.email is distinct from old.email
     or new.phone_verified is distinct from old.phone_verified
     or new.email_verified is distinct from old.email_verified
     or new.created_at is distinct from old.created_at
     or new.id is distinct from old.id then
    raise exception 'profile identity fields are immutable';
  end if;

  -- Never allow privilege-ish fields to be flipped by the client.
  if new.notification_pref not in ('sms', 'email', 'both') then
    raise exception 'invalid notification preference';
  end if;

  return new;
end;
$$;

drop trigger if exists on_auth_user_updated on auth.users;
create trigger on_auth_user_updated
  after update on auth.users
  for each row execute function public.sync_profile_verification();

drop trigger if exists protect_profile_fields on public.profiles;
create trigger protect_profile_fields
  before update on public.profiles
  for each row execute function public.protect_profile_fields();
