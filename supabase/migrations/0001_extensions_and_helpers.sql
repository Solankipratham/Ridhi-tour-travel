-- ===========================================================================
-- 0001_extensions_and_helpers.sql
-- Riddhi Tour & Travels — base extensions, enums and security helpers.
-- Run order: supabase migrations run in filename order.
-- ===========================================================================

create extension if not exists pgcrypto with schema extensions; -- gen_random_uuid()
create extension if not exists citext with schema extensions;    -- case-insensitive email

-- ---------------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------------
do $$
begin
  if not exists (select 1 from pg_type where typname = 'app_user_role') then
    create type app_user_role as enum ('customer', 'support', 'admin', 'super_admin');
  end if;
  if not exists (select 1 from pg_type where typname = 'booking_status') then
    create type booking_status as enum (
      'awaiting_payment', 'payment_failed', 'paid', 'confirmed',
      'cancelled', 'completed', 'refunded'
    );
  end if;
  if not exists (select 1 from pg_type where typname = 'payment_status') then
    create type payment_status as enum (
      'created', 'authorized', 'captured', 'failed',
      'refunded', 'partially_refunded'
    );
  end if;
  if not exists (select 1 from pg_type where typname = 'notification_channel') then
    create type notification_channel as enum ('sms', 'email');
  end if;
  if not exists (select 1 from pg_type where typname = 'notification_type') then
    create type notification_type as enum (
      'booking_received', 'payment_successful', 'booking_confirmed',
      'booking_cancelled', 'payment_receipt', 'refund_update', 'booking_update'
    );
  end if;
  if not exists (select 1 from pg_type where typname = 'notification_status') then
    create type notification_status as enum ('pending', 'sent', 'failed', 'skipped');
  end if;
  if not exists (select 1 from pg_type where typname = 'package_category') then
    create type package_category as enum ('domestic', 'international');
  end if;
  if not exists (select 1 from pg_type where typname = 'webhook_status') then
    create type webhook_status as enum ('received', 'processed', 'failed', 'duplicate');
  end if;
end
$$;

-- ---------------------------------------------------------------------------
-- updated_at helper
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Authorization helpers (SECURITY DEFINER so RLS policies can call them
-- without recursing into user_roles RLS). Never exposed to clients.
--
-- plpgsql is intentional: public.user_roles is created in the next migration,
-- and LANGUAGE sql bodies are validated at creation time.
-- ---------------------------------------------------------------------------
create or replace function public.is_admin()
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
stable
as $$
begin
  return exists (
    select 1
    from public.user_roles
    where user_id = auth.uid()
      and role in ('admin', 'super_admin')
  );
end;
$$;

create or replace function public.is_admin_or_staff()
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
stable
as $$
begin
  return exists (
    select 1
    from public.user_roles
    where user_id = auth.uid()
      and role in ('support', 'admin', 'super_admin')
  );
end;
$$;

create or replace function public.current_role_name()
returns text
language plpgsql
security definer
set search_path = public, pg_temp
stable
as $$
declare
  v_role text;
begin
  select role::text into v_role
  from public.user_roles
  where user_id = auth.uid()
  limit 1;
  return coalesce(v_role, 'customer');
end;
$$;

revoke execute on function public.is_admin() from public, anon;
revoke execute on function public.is_admin_or_staff() from public, anon;
revoke execute on function public.current_role_name() from public, anon;
grant execute on function public.is_admin() to authenticated, service_role;
grant execute on function public.is_admin_or_staff() to authenticated, service_role;
grant execute on function public.current_role_name() to authenticated, service_role;
