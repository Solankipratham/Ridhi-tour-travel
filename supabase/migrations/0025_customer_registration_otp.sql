-- ===========================================================================
-- 0025_customer_registration_otp.sql
-- OTP-first customer registration.
--
-- 1. Store a short-lived, hashed email OTP for a pending registration.
--    The customer's password is NEVER written here (or anywhere else):
--    it stays in frontend memory and is submitted only after the OTP is
--    verified, when the confirmed Supabase Auth user is created.
-- 2. Deny all client access to the pending table. Only the service-role key
--    used by the `customer-registration` Edge Function can read/write it.
-- 3. Extend the boolean account-existence RPC so a mobile number captured as
--    signup metadata is also treated as a duplicate account identity.
--
-- Additive/replay-safe. No existing table, policy or function is dropped.
-- ===========================================================================

create table if not exists public.customer_registration_otps (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  phone text not null,
  full_name text not null,
  notification_pref text not null default 'email',
  otp_hash text not null,
  otp_salt text not null,
  expires_at timestamptz not null,
  attempts integer not null default 0,
  max_attempts integer not null default 5,
  last_sent_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint customer_registration_otps_email_key unique (email),
  constraint customer_registration_otps_email_lower check (email = lower(email)),
  constraint customer_registration_otps_phone_check check (phone ~ '^\+91[6-9][0-9]{9}$'),
  constraint customer_registration_otps_name_check check (char_length(full_name) between 2 and 120),
  constraint customer_registration_otps_pref_check check (notification_pref in ('sms', 'email', 'both')),
  constraint customer_registration_otps_hash_check check (otp_hash ~ '^[0-9a-f]{64}$'),
  constraint customer_registration_otps_salt_check check (otp_salt ~ '^[0-9a-f]{32,64}$'),
  constraint customer_registration_otps_attempts_check check (attempts >= 0),
  constraint customer_registration_otps_max_attempts_check check (max_attempts between 3 and 10)
);

comment on table public.customer_registration_otps is
  'Short-lived hashed OTP records for OTP-first customer registration. No plaintext OTP or password is stored. Service-role access only.';
comment on column public.customer_registration_otps.otp_hash is
  'SHA-256 hex digest of the salted six-digit OTP. Never the OTP itself.';

create index if not exists customer_registration_otps_expires_at_idx
  on public.customer_registration_otps (expires_at);
create index if not exists customer_registration_otps_phone_idx
  on public.customer_registration_otps (phone);

-- RLS deny-by-default: there are deliberately no policies. The service role
-- bypasses RLS, while anon/authenticated have no table privileges at all.
alter table public.customer_registration_otps enable row level security;

revoke all on table public.customer_registration_otps from public;
revoke all on table public.customer_registration_otps from anon;
revoke all on table public.customer_registration_otps from authenticated;
grant select, insert, update, delete on table public.customer_registration_otps to service_role;

-- ---------------------------------------------------------------------------
-- Duplicate identity lookup now also checks the phone number captured in
-- auth metadata (the registration flow deliberately keeps phone unverified and
-- does not create a duplicate phone auth identity).
-- ---------------------------------------------------------------------------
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
        or regexp_replace(coalesce(u.raw_user_meta_data ->> 'phone', ''), '\D', '', 'g') = v_digits
    );

    if not v_phone_exists then
      v_phone_exists := exists (
        select 1 from public.profiles p
        where p.phone = v_phone
      );
    end if;
  end if;

  return v_email_exists or v_phone_exists;
end;
$$;

revoke all on function public.auth_identity_exists(text, text) from public;
grant execute on function public.auth_identity_exists(text, text) to anon, authenticated, service_role;

notify pgrst, 'reload schema';
