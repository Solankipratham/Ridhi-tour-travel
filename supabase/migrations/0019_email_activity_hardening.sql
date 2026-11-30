-- ===========================================================================
-- 0019_email_activity_hardening.sql
-- Hardens the email/activity system added in 0018:
--   * recursive sensitive-key checks for metadata
--   * RPC-only activity writes
--   * trusted enquiry field normalisation + customer read access
--   * persisted enquiry reply history
-- Additive/replay-safe; no existing table is dropped.
-- ===========================================================================

-- ---------------------------------------------------------------------------
-- 1. Recursive sensitive metadata guard
-- ---------------------------------------------------------------------------
create or replace function public.jsonb_has_sensitive_keys(p_data jsonb)
returns boolean
language plpgsql
immutable
set search_path = public, pg_temp
as $$
declare
  v_key text;
  v_value jsonb;
begin
  if p_data is null then
    return false;
  end if;

  if jsonb_typeof(p_data) = 'object' then
    for v_key, v_value in select e.key, e.value from jsonb_each(p_data) as e(key, value) loop
      if lower(v_key) in (
        'otp', 'code', 'password', 'token', 'access_token', 'refresh_token',
        'api_key', 'secret', 'authorization', 'payment_secret', 'razorpay_signature'
      ) then
        return true;
      end if;
      if public.jsonb_has_sensitive_keys(v_value) then
        return true;
      end if;
    end loop;
  elsif jsonb_typeof(p_data) = 'array' then
    for v_value in select e.value from jsonb_array_elements(p_data) as e(value) loop
      if public.jsonb_has_sensitive_keys(v_value) then
        return true;
      end if;
    end loop;
  end if;

  return false;
end;
$$;

revoke all on function public.jsonb_has_sensitive_keys(jsonb) from public, anon;
grant execute on function public.jsonb_has_sensitive_keys(jsonb) to authenticated, service_role;

alter table public.email_delivery_logs drop constraint if exists email_log_no_sensitive_metadata;
alter table public.email_delivery_logs add constraint email_log_no_sensitive_metadata
  check (not public.jsonb_has_sensitive_keys(metadata));

alter table public.user_activity drop constraint if exists user_activity_no_sensitive_metadata;
alter table public.user_activity add constraint user_activity_no_sensitive_metadata
  check (not public.jsonb_has_sensitive_keys(metadata));

create index if not exists idx_user_activity_user_event_created
  on public.user_activity (user_id, event_type, created_at desc);

-- ---------------------------------------------------------------------------
-- 2. Activity writes only through the audited RPC
-- ---------------------------------------------------------------------------
drop policy if exists user_activity_insert_own on public.user_activity;
revoke insert, update, delete on public.user_activity from authenticated;

create or replace function public.log_user_activity(
  p_user_id uuid,
  p_event_type public.user_activity_event,
  p_title text,
  p_description text default null,
  p_related_booking_id uuid default null,
  p_related_trip_booking_id uuid default null,
  p_related_enquiry_id uuid default null,
  p_metadata jsonb default '{}'::jsonb
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_caller uuid;
  v_role text;
  v_service boolean;
  v_id uuid;
begin
  if p_user_id is null then
    raise exception 'user_id is required';
  end if;
  if p_title is null or char_length(trim(p_title)) not between 3 and 160 then
    raise exception 'invalid activity title';
  end if;
  if public.jsonb_has_sensitive_keys(coalesce(p_metadata, '{}'::jsonb)) then
    raise exception 'sensitive metadata is not allowed';
  end if;

  v_caller := auth.uid();
  v_role := nullif(current_setting('request.jwt.claim.role', true), '');
  v_service := v_role = 'service_role';

  if not v_service and (v_caller is null or v_caller <> p_user_id) then
    raise exception 'not authorized';
  end if;

  if not v_service then
    if p_related_booking_id is not null
       and not exists (
         select 1 from public.bookings b
         where b.id = p_related_booking_id and b.user_id = p_user_id
       ) then
      raise exception 'related booking is not owned by the user';
    end if;
    if p_related_trip_booking_id is not null
       and not exists (
         select 1 from public.trip_bookings tb
         where tb.id = p_related_trip_booking_id and tb.user_id = p_user_id
       ) then
      raise exception 'related trip booking is not owned by the user';
    end if;
    if p_related_enquiry_id is not null
       and not exists (
         select 1 from public.enquiries e
         where e.id = p_related_enquiry_id and e.user_id = p_user_id
       ) then
      raise exception 'related enquiry is not owned by the user';
    end if;
  end if;

  insert into public.user_activity (
    user_id, event_type, title, description, related_booking_id,
    related_trip_booking_id, related_enquiry_id, metadata
  )
  values (
    p_user_id, p_event_type, trim(p_title),
    left(nullif(trim(coalesce(p_description, '')), ''), 1000),
    p_related_booking_id, p_related_trip_booking_id, p_related_enquiry_id,
    coalesce(p_metadata, '{}'::jsonb)
  )
  returning id into v_id;

  return v_id;
end;
$$;

revoke all on function public.log_user_activity(uuid, public.user_activity_event, text, text, uuid, uuid, uuid, jsonb) from public, anon;
grant execute on function public.log_user_activity(uuid, public.user_activity_event, text, text, uuid, uuid, uuid, jsonb) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 3. Enquiry inserts cannot forge identity, status or reply fields
-- ---------------------------------------------------------------------------
create or replace function public.guard_public_enquiry_insert()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_role text;
begin
  v_role := nullif(current_setting('request.jwt.claim.role', true), '');
  if v_role is distinct from 'service_role' then
    new.user_id := auth.uid();
    new.status := 'new';
    new.handled := false;
    new.reply_text := null;
    new.replied_at := null;
    new.replied_by := null;
  end if;
  return new;
end;
$$;

drop trigger if exists guard_public_enquiry_insert on public.enquiries;
create trigger guard_public_enquiry_insert
  before insert on public.enquiries
  for each row execute function public.guard_public_enquiry_insert();

drop policy if exists enquiries_select_own on public.enquiries;
create policy enquiries_select_own
  on public.enquiries for select to authenticated
  using (user_id = auth.uid());

-- ---------------------------------------------------------------------------
-- 4. Enquiry reply history
-- ---------------------------------------------------------------------------
create table if not exists public.enquiry_replies (
  id          uuid primary key default gen_random_uuid(),
  enquiry_id  uuid not null references public.enquiries (id) on delete cascade,
  body        text not null check (char_length(body) between 1 and 2000),
  replied_by  uuid references auth.users (id) on delete set null,
  created_at  timestamptz not null default now()
);

create index if not exists idx_enquiry_replies_enquiry_created
  on public.enquiry_replies (enquiry_id, created_at desc);

alter table public.enquiry_replies enable row level security;
alter table public.enquiry_replies force row level security;
revoke all on public.enquiry_replies from anon, authenticated;
grant select on public.enquiry_replies to authenticated;
grant all on public.enquiry_replies to service_role;

drop policy if exists enquiry_replies_select_own_or_admin on public.enquiry_replies;
create policy enquiry_replies_select_own_or_admin
  on public.enquiry_replies for select to authenticated
  using (
    exists (
      select 1 from public.enquiries e
      where e.id = enquiry_id
        and (e.user_id = auth.uid() or public.is_admin())
    )
  );

create or replace function public.log_enquiry_reply_history()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if new.reply_text is not null
     and (old.reply_text is distinct from new.reply_text
          or old.replied_by is distinct from new.replied_by)
     and not exists (
       select 1 from public.enquiry_replies r
       where r.enquiry_id = new.id
         and r.body = new.reply_text
         and r.replied_by is not distinct from new.replied_by
     ) then
    insert into public.enquiry_replies (enquiry_id, body, replied_by)
    values (new.id, new.reply_text, new.replied_by);
  end if;
  return new;
end;
$$;

drop trigger if exists log_enquiry_reply_history on public.enquiries;
create trigger log_enquiry_reply_history
  after update of reply_text, replied_by on public.enquiries
  for each row execute function public.log_enquiry_reply_history();

notify pgrst, 'reload schema';
