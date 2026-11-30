-- ===========================================================================
-- 0016_customer_account.sql
-- Customer account completion (additive, replay-safe).
--
-- 1. Seed profile details from Supabase Auth metadata so registration can
--    collect name + email + phone without writing directly to public.profiles.
-- 2. Expose a boolean-only identity check so the login page can distinguish a
--    missing account from a wrong password and never silently sign up users.
--
-- No tables are dropped. Existing RLS policies are not weakened.
-- ===========================================================================

-- ---------------------------------------------------------------------------
-- 1. New auth user -> profile (name, email and unverified phone from metadata)
-- ---------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_phone text;
  v_email text;
  v_digits text;
begin
  v_email := coalesce(new.email, null);
  v_phone := coalesce(new.phone, nullif(trim(new.raw_user_meta_data ->> 'phone'), ''));

  -- Accept the E.164 value from Supabase or a plain/formatted Indian number
  -- supplied as registration metadata. Anything else is discarded rather than
  -- being allowed to violate the profiles.phone check constraint.
  if v_phone is not null then
    v_digits := regexp_replace(v_phone, '\D', '', 'g');
    if length(v_digits) = 12 and left(v_digits, 2) = '91' then
      v_phone := '+' || v_digits;
    elsif length(v_digits) = 10 and v_digits ~ '^[6-9][0-9]{9}$' then
      v_phone := '+91' || v_digits;
    else
      v_phone := null;
    end if;
  end if;

  insert into public.profiles (id, full_name, phone, email, phone_verified, email_verified)
  values (
    new.id,
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''), ''),
    v_phone,
    v_email,
    coalesce(new.phone_confirmed_at is not null, false),
    coalesce(new.email_confirmed_at is not null, false)
  )
  on conflict (id) do nothing;

  insert into public.user_roles (user_id, role)
  values (new.id, 'customer')
  on conflict (user_id, role) do nothing;

  return new;
end;
$$;

-- The trigger already exists in 0003; keep the definition explicit so this
-- migration is safe to run on a project where only part of the baseline exists.
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- 2. Boolean-only account existence lookup (email and/or phone)
-- ---------------------------------------------------------------------------
-- Deliberately returns only TRUE/FALSE: no user id, role, metadata or email is
-- exposed. Required so the login page can show "no account found" without
-- attempting to create a user, while password errors stay generic.
create or replace function public.auth_identity_exists(
  p_email text default null,
  p_phone text default null
)
returns boolean
language plpgsql
security definer
stable
set search_path = public, auth, pg_temp
as $$
declare
  v_email text := lower(trim(coalesce(p_email, '')));
  v_digits text := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
  v_phone text;
  v_email_exists boolean := false;
  v_phone_exists boolean := false;
begin
  if v_email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    v_email_exists := exists (
      select 1 from auth.users u
      where lower(coalesce(u.email, '')) = v_email
    );
  end if;

  if length(v_digits) = 12 and left(v_digits, 2) = '91' then
    v_phone := '+' || v_digits;
  elsif length(v_digits) = 10 and v_digits ~ '^[6-9][0-9]{9}$' then
    v_phone := '+91' || v_digits;
  else
    v_phone := null;
  end if;

  if v_phone is not null then
    v_phone_exists := exists (
      select 1 from auth.users u
      where u.phone = v_phone
    );
  end if;

  return v_email_exists or v_phone_exists;
end;
$$;

revoke all on function public.auth_identity_exists(text, text) from public;
grant execute on function public.auth_identity_exists(text, text) to anon, authenticated, service_role;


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

