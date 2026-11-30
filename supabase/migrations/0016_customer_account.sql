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
