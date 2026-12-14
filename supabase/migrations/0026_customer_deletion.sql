-- ===========================================================================
-- 0026_customer_deletion.sql
-- Permanent customer deletion must release the Auth identity.
--
-- Root cause of "User already exists" / "An account already exists" after an
-- admin deleted a customer:
--   * public.bookings.user_id was NOT NULL REFERENCES auth.users ON DELETE
--     RESTRICT, so Supabase Auth could not delete the auth.users row while any
--     booking existed. Deleting only public.profiles therefore left the email
--     and phone behind in auth.users.
--   * auth_identity_exists() also treated any auth.users row as an account,
--     even when its profile had already been deleted (an orphaned identity).
--
-- This migration:
--   1. keeps booking/payment history but detaches it from the auth identity
--      when that identity is permanently deleted (bookings already store the
--      customer_name/phone/email snapshot);
--   2. makes the public identity check ignore orphaned auth.users rows, so a
--      profile-less identity can be repaired instead of blocking signup;
--   3. adds a service-role-only lookup used by customer-registration to find
--      and remove those orphaned identities after the email OTP is verified.
--
-- Additive/replay-safe. No table or existing policy is dropped.
-- ===========================================================================

-- ---------------------------------------------------------------------------
-- 1. bookings.user_id -> nullable, ON DELETE SET NULL
-- ---------------------------------------------------------------------------
do $$
declare
  v_constraint text;
begin
  select con.conname
    into v_constraint
  from pg_constraint con
  join pg_class rel on rel.oid = con.conrelid
  join pg_namespace nsp on nsp.oid = rel.relnamespace
  where nsp.nspname = 'public'
    and rel.relname = 'bookings'
    and con.contype = 'f'
    and con.conkey = array[
      (select att.attnum
         from pg_attribute att
        where att.attrelid = rel.oid
          and att.attname = 'user_id')
    ];

  if v_constraint is not null then
    execute format('alter table public.bookings drop constraint %I', v_constraint);
  end if;
end $$;

alter table public.bookings alter column user_id drop not null;

do $$
begin
  if not exists (
    select 1
    from pg_constraint con
    join pg_class rel on rel.oid = con.conrelid
    join pg_namespace nsp on nsp.oid = rel.relnamespace
    where nsp.nspname = 'public'
      and rel.relname = 'bookings'
      and con.conname = 'bookings_user_id_fkey'
  ) then
    alter table public.bookings
      add constraint bookings_user_id_fkey
      foreign key (user_id) references auth.users (id) on delete set null;
  end if;
end $$;

comment on column public.bookings.user_id is
  'Auth identity that created the booking. Becomes NULL when a customer is permanently deleted; customer_name/phone/email keep the booking snapshot for history.';

-- ---------------------------------------------------------------------------
-- 2. Public boolean identity check: only COMPLETE accounts count.
--
-- A complete account is an auth user that still has its public.profiles row.
-- Orphaned auth users (profile already deleted) are intentionally ignored so
-- registration can reclaim the email/phone after the OTP is verified.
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
      select 1
      from auth.users u
      join public.profiles p on p.id = u.id
      where lower(coalesce(u.email, '')) = v_email
    ) or exists (
      select 1
      from public.profiles p
      where lower(coalesce(p.email, '')) = v_email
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
      select 1
      from auth.users u
      join public.profiles p on p.id = u.id
      where u.phone = v_phone
        or regexp_replace(coalesce(u.raw_user_meta_data ->> 'phone', ''), '\D', '', 'g') = v_digits
    ) or exists (
      select 1
      from public.profiles p
      where p.phone = v_phone
    );
  end if;

  return v_email_exists or v_phone_exists;
end;
$$;

revoke all on function public.auth_identity_exists(text, text) from public;
grant execute on function public.auth_identity_exists(text, text) to anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 3. Service-role-only identity lookup used to repair orphaned accounts.
--    Returns ids only; the Edge Function checks which ones still have a profile
--    and removes only profile-less rows after OTP verification.
-- ---------------------------------------------------------------------------
create or replace function public.auth_identity_user_ids(
  p_email text default null,
  p_phone text default null
)
returns setof uuid
language plpgsql
security definer
stable
set search_path = public, auth, pg_temp
as $$
declare
  v_email text := lower(trim(coalesce(p_email, '')));
  v_digits text := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
  v_phone text;
begin
  if length(v_digits) = 12 and left(v_digits, 2) = '91' then
    v_phone := '+' || v_digits;
  elsif length(v_digits) = 10 and v_digits ~ '^[6-9][0-9]{9}$' then
    v_phone := '+91' || v_digits;
  else
    v_phone := null;
  end if;

  return query
  select u.id
  from auth.users u
  where (v_email <> '' and lower(coalesce(u.email, '')) = v_email)
     or (v_phone is not null and u.phone = v_phone)
     or (
       v_phone is not null
       and regexp_replace(coalesce(u.raw_user_meta_data ->> 'phone', ''), '\D', '', 'g') = v_digits
     );
end;
$$;

revoke all on function public.auth_identity_user_ids(text, text) from public;
revoke all on function public.auth_identity_user_ids(text, text) from anon;
revoke all on function public.auth_identity_user_ids(text, text) from authenticated;
grant execute on function public.auth_identity_user_ids(text, text) to service_role;

comment on function public.auth_identity_user_ids(text, text) is
  'Service-role only: auth user ids matching an email/phone identity, used by customer-registration to repair orphaned (profile-less) identities.';

notify pgrst, 'reload schema';
