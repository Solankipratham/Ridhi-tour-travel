-- ===========================================================================
-- 0003_functions_and_triggers.sql
-- Business logic enforced in the database:
--   * profile lifecycle on signup
--   * booking reference generation (RT-2026-00001)
--   * server-side amount calculation (never trust the client)
--   * status-transition guards + history
--   * secure customer-facing RPCs
-- ===========================================================================

-- ---------------------------------------------------------------------------
-- 1. New user -> profile + customer role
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
begin
  v_phone := new.phone;
  v_email := coalesce(new.email, null);

  if v_phone is not null and v_phone !~ '^\+91[6-9]\d{9}$' then
    v_phone := null;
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

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- 2. Keep profile verification flags in sync with auth.users
-- ---------------------------------------------------------------------------
create or replace function public.sync_profile_verification()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  update public.profiles
  set phone_verified = new.phone_confirmed_at is not null,
      email_verified = new.email_confirmed_at is not null
  where id = new.id
    and (phone_verified is distinct from (new.phone_confirmed_at is not null)
      or email_verified is distinct from (new.email_confirmed_at is not null));
  return new;
end;
$$;

drop trigger if exists on_auth_user_updated on auth.users;
create trigger on_auth_user_updated
  after update on auth.users
  for each row execute function public.sync_profile_verification();

-- ---------------------------------------------------------------------------
-- 3. Profile write guards — clients may never change identity/verification
-- ---------------------------------------------------------------------------
create or replace function public.protect_profile_fields()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if current_user = 'service_role' then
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

drop trigger if exists protect_profile_fields on public.profiles;
create trigger protect_profile_fields
  before update on public.profiles
  for each row execute function public.protect_profile_fields();

-- ---------------------------------------------------------------------------
-- 4. Booking reference generation: RT-<year>-<00001>
-- ---------------------------------------------------------------------------
create or replace function public.generate_booking_ref()
returns text
language plpgsql
set search_path = public, pg_temp
as $$
declare
  v_seq bigint;
begin
  v_seq := nextval('public.booking_ref_seq');
  return 'RT-' || to_char(now(), 'YYYY') || '-' || lpad(v_seq::text, 5, '0');
end;
$$;

-- ---------------------------------------------------------------------------
-- 5. Booking insert guards:
--    * auto booking reference
--    * amount computed from the package price IN THE DATABASE
--    * customers cannot choose an initial status other than awaiting_payment
-- ---------------------------------------------------------------------------
create or replace function public.prepare_booking()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_price numeric(12, 2);
begin
  if new.booking_ref is null or new.booking_ref = '' then
    new.booking_ref := public.generate_booking_ref();
  end if;

  select coalesce(p.discounted_price, p.price_inr)
  into v_price
  from public.packages p
  where p.id = new.package_id and p.active = true;

  if v_price is null then
    raise exception 'package is not available for booking';
  end if;

  new.amount := round(v_price * new.travellers, 2);
  new.currency := 'INR';

  if new.destination_id is null then
    select destination_id into new.destination_id from public.packages where id = new.package_id;
  end if;

  -- Non-service roles can only ever create an awaiting-payment booking.
  if current_user <> 'service_role' and new.status <> 'awaiting_payment' then
    new.status := 'awaiting_payment';
  end if;

  new.cancelled_at := null;
  new.confirmed_at := null;
  new.completed_at := null;

  return new;
end;
$$;

drop trigger if exists prepare_booking_insert on public.bookings;
create trigger prepare_booking_insert
  before insert on public.bookings
  for each row execute function public.prepare_booking();

-- ---------------------------------------------------------------------------
-- 6. Booking status transitions are service-role/definer only.
--    Regular clients get UPDATE blocked entirely by RLS; this is the
--    second line of defense (mass assignment / compromised key).
-- ---------------------------------------------------------------------------
create or replace function public.guard_booking_update()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
declare
  v_service boolean := (current_user = 'service_role');
begin
  if not v_service then
    -- Immutable commercial + identity fields for non-service writers.
    if new.id is distinct from old.id
       or new.booking_ref is distinct from old.booking_ref
       or new.user_id is distinct from old.user_id
       or new.package_id is distinct from old.package_id
       or new.amount is distinct from old.amount
       or new.currency is distinct from old.currency
       or new.created_at is distinct from old.created_at then
      raise exception 'booking commercial fields are immutable';
    end if;

    if new.status is distinct from old.status then
      raise exception 'booking status may only be changed by the server';
    end if;
  end if;

  -- State sanity regardless of writer.
  if new.status = 'cancelled' and new.cancelled_at is null then
    new.cancelled_at := now();
  end if;
  if new.status = 'confirmed' and new.confirmed_at is null then
    new.confirmed_at := now();
  end if;
  if new.status = 'completed' and new.completed_at is null then
    new.completed_at := now();
  end if;
  if new.status <> 'cancelled' then
    new.cancelled_at := null;
  end if;

  if new.return_date < new.travel_date then
    raise exception 'return date must be on or after travel date';
  end if;

  return new;
end;
$$;

drop trigger if exists guard_booking_update on public.bookings;
create trigger guard_booking_update
  before update on public.bookings
  for each row execute function public.guard_booking_update();

-- ---------------------------------------------------------------------------
-- 7. Status history + audit trail
-- ---------------------------------------------------------------------------
create or replace function public.record_booking_status_history()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if new.status is distinct from old.status then
    insert into public.booking_status_history
      (booking_id, old_status, new_status, changed_by, changed_by_role, reason)
    values (
      new.id,
      old.status,
      new.status,
      auth.uid(),
      case when auth.uid() is null then 'system' else public.current_role_name() end,
      left(new.status_reason, 500)
    );
  end if;
  return new;
end;
$$;

drop trigger if exists record_booking_status on public.bookings;
create trigger record_booking_status
  after update on public.bookings
  for each row execute function public.record_booking_status_history();

-- ---------------------------------------------------------------------------
-- 8. Payment record guards (service-role only writer, defense in depth)
-- ---------------------------------------------------------------------------
create or replace function public.guard_payment_write()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if current_user <> 'service_role' then
    raise exception 'payments may only be written by the server';
  end if;
  if new.refunded_amount > new.amount then
    raise exception 'refund exceeds payment amount';
  end if;
  return new;
end;
$$;

drop trigger if exists guard_payment_insert on public.payments;
create trigger guard_payment_insert
  before insert or update on public.payments
  for each row execute function public.guard_payment_write();

-- ---------------------------------------------------------------------------
-- 9. Customer RPCs (security definer, explicit grants)
-- ---------------------------------------------------------------------------

-- 9a. Whitelisted profile update — prevents mass assignment.
create or replace function public.update_own_profile(
  p_full_name text default null,
  p_notification_pref text default null,
  p_avatar_url text default null,
  p_marketing_opt_in boolean default null
)
returns public.profiles
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_profile public.profiles;
begin
  if v_uid is null then
    raise exception 'not authenticated';
  end if;

  if p_full_name is not null then
    if char_length(trim(p_full_name)) < 2 or char_length(trim(p_full_name)) > 120 then
      raise exception 'invalid full name';
    end if;
  end if;

  if p_notification_pref is not null and p_notification_pref not in ('sms', 'email', 'both') then
    raise exception 'invalid notification preference';
  end if;

  if p_avatar_url is not null and p_avatar_url !~ '^https://' then
    raise exception 'invalid avatar url';
  end if;

  update public.profiles
  set full_name = coalesce(nullif(trim(p_full_name), ''), full_name),
      notification_pref = coalesce(p_notification_pref, notification_pref),
      avatar_url = coalesce(p_avatar_url, avatar_url),
      marketing_opt_in = coalesce(p_marketing_opt_in, marketing_opt_in)
  where id = v_uid
  returning * into v_profile;

  return v_profile;
end;
$$;

-- 9b. Customer cancellation with policy enforcement.
--     Refunds themselves are executed server-side by admin/edge functions.
create or replace function public.cancel_own_booking(
  p_booking_id uuid,
  p_reason text default ''
)
returns table (booking_ref text, status booking_status, refund_expected boolean)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_booking public.bookings;
  v_refund boolean;
begin
  if v_uid is null then
    raise exception 'not authenticated';
  end if;

  select * into v_booking
  from public.bookings
  where id = p_booking_id and user_id = v_uid
  for update;

  if not found then
    -- Do not reveal whether the booking exists (IDOR protection).
    raise exception 'booking not found';
  end if;

  if v_booking.status not in ('awaiting_payment', 'payment_failed', 'paid') then
    raise exception 'booking cannot be cancelled in its current status';
  end if;

  if (v_booking.travel_date - (now() at time zone 'utc')::date) >= 15 then
    v_refund := true; -- >15 days out: full refund eligible
  elsif (v_booking.travel_date - (now() at time zone 'utc')::date) >= 7 then
    v_refund := false; -- 7-15 days: cancellation allowed, 50% handled by admin
  else
    raise exception 'cancellation window has closed; contact support';
  end if;

  update public.bookings
  set status = 'cancelled',
      status_reason = left(coalesce(nullif(trim(p_reason), ''), 'Cancelled by customer'), 500),
      cancelled_at = now()
  where id = p_booking_id;

  return query
    select b.booking_ref, b.status, v_refund
    from public.bookings b
    where b.id = p_booking_id;
end;
$$;

-- 9c. Customer booking detail read (single row, IDOR-safe).
create or replace function public.get_own_booking(p_booking_id uuid)
returns setof public.bookings
language sql
security definer
set search_path = public, pg_temp
stable
as $$
  select b.*
  from public.bookings b
  where b.id = p_booking_id and b.user_id = auth.uid();
$$;

-- ---------------------------------------------------------------------------
-- 10. Grants — least privilege for RPCs
-- ---------------------------------------------------------------------------
revoke all on function public.update_own_profile(text, text, text, boolean) from public, anon;
revoke all on function public.cancel_own_booking(uuid, text) from public, anon;
revoke all on function public.get_own_booking(uuid) from public, anon;

grant execute on function public.update_own_profile(text, text, text, boolean) to authenticated;
grant execute on function public.cancel_own_booking(uuid, text) to authenticated;
grant execute on function public.get_own_booking(uuid) to authenticated;
