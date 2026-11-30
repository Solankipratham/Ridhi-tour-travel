-- ===========================================================================
-- 0018_email_activity_system.sql
-- Email delivery logs, user activity timeline, enquiry reply history, and
-- trusted database triggers/RPCs for Riddhi Tour & Travels.
--
-- Additive and replay-safe. No existing table is dropped and no existing RLS
-- policy is weakened. Sensitive values (OTP/password/token/secret/payment
-- secret) are rejected by CHECK constraints and are never written by the RPC.
-- ===========================================================================

-- ---------------------------------------------------------------------------
-- 1. Enums
-- ---------------------------------------------------------------------------
do $$
begin
  if not exists (select 1 from pg_type where typname = 'email_delivery_status') then
    create type public.email_delivery_status as enum ('queued', 'sent', 'failed');
  end if;
  if not exists (select 1 from pg_type where typname = 'user_activity_event') then
    create type public.user_activity_event as enum (
      'signup_started',
      'otp_sent',
      'email_verified',
      'account_activated',
      'login',
      'logout',
      'profile_updated',
      'booking_created',
      'booking_updated',
      'booking_confirmed',
      'booking_cancelled',
      'enquiry_submitted',
      'query_reply_received',
      'invoice_generated',
      'email_sent',
      'email_failed'
    );
  end if;
end
$$;

-- ---------------------------------------------------------------------------
-- 2. Email delivery log
-- ---------------------------------------------------------------------------
create table if not exists public.email_delivery_logs (
  id                      uuid primary key default gen_random_uuid(),
  recipient_email         text not null
                          check (char_length(recipient_email) between 3 and 254
                                 and recipient_email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  recipient_user_id       uuid references auth.users (id) on delete set null,
  email_type              text not null
                          check (email_type in (
                            'signup_otp', 'welcome', 'password_reset',
                            'security_alert', 'booking_request_received',
                            'booking_received', 'booking_confirmed',
                            'booking_updated', 'booking_cancelled',
                            'enquiry_received', 'enquiry_reply', 'invoice',
                            'trip_reminder', 'admin_new_user',
                            'admin_new_booking', 'admin_new_enquiry'
                          )),
  subject                 text not null check (char_length(subject) between 1 and 300),
  related_booking_id      uuid references public.bookings (id) on delete set null,
  related_trip_booking_id uuid references public.trip_bookings (id) on delete set null,
  related_enquiry_id      uuid references public.enquiries (id) on delete set null,
  provider_message_id     text check (char_length(provider_message_id) <= 200),
  status                  public.email_delivery_status not null default 'queued',
  error_message           text check (error_message is null or char_length(error_message) <= 1000),
  dedupe_key              text check (dedupe_key is null or char_length(dedupe_key) <= 200),
  metadata                jsonb not null default '{}'::jsonb,
  created_at              timestamptz not null default now(),
  sent_at                 timestamptz,
  constraint email_log_no_sensitive_metadata check (
    not (metadata ?| array[
      'otp', 'code', 'password', 'token', 'access_token', 'refresh_token',
      'api_key', 'secret', 'authorization', 'payment_secret', 'razorpay_signature'
    ])
  )
);

create index if not exists idx_email_logs_recipient
  on public.email_delivery_logs (recipient_email, created_at desc);
create index if not exists idx_email_logs_user
  on public.email_delivery_logs (recipient_user_id, created_at desc);
create index if not exists idx_email_logs_type_status
  on public.email_delivery_logs (email_type, status, created_at desc);
create index if not exists idx_email_logs_booking
  on public.email_delivery_logs (related_booking_id, created_at desc);
create index if not exists idx_email_logs_trip_booking
  on public.email_delivery_logs (related_trip_booking_id, created_at desc);
create index if not exists idx_email_logs_enquiry
  on public.email_delivery_logs (related_enquiry_id, created_at desc);
create index if not exists idx_email_logs_provider_message
  on public.email_delivery_logs (provider_message_id)
  where provider_message_id is not null;
create unique index if not exists email_delivery_logs_dedupe_key_active
  on public.email_delivery_logs (dedupe_key)
  where dedupe_key is not null and status in ('queued', 'sent');

alter table public.email_delivery_logs enable row level security;
alter table public.email_delivery_logs force row level security;
revoke all on public.email_delivery_logs from anon, authenticated;
grant select on public.email_delivery_logs to authenticated;
grant all on public.email_delivery_logs to service_role;

drop policy if exists email_logs_select_own_or_admin on public.email_delivery_logs;
create policy email_logs_select_own_or_admin
  on public.email_delivery_logs for select to authenticated
  using (
    recipient_user_id = auth.uid()
    or public.is_admin()
  );

-- ---------------------------------------------------------------------------
-- 3. User activity timeline
-- ---------------------------------------------------------------------------
create table if not exists public.user_activity (
  id                      uuid primary key default gen_random_uuid(),
  user_id                 uuid not null references auth.users (id) on delete cascade,
  event_type              public.user_activity_event not null,
  title                   text not null check (char_length(title) between 3 and 160),
  description             text check (description is null or char_length(description) <= 1000),
  related_booking_id      uuid references public.bookings (id) on delete set null,
  related_trip_booking_id uuid references public.trip_bookings (id) on delete set null,
  related_enquiry_id      uuid references public.enquiries (id) on delete set null,
  metadata                jsonb not null default '{}'::jsonb,
  created_at              timestamptz not null default now(),
  constraint user_activity_no_sensitive_metadata check (
    not (metadata ?| array[
      'otp', 'code', 'password', 'token', 'access_token', 'refresh_token',
      'api_key', 'secret', 'authorization', 'payment_secret', 'razorpay_signature'
    ])
  )
);

create index if not exists idx_user_activity_user_created
  on public.user_activity (user_id, created_at desc);
create index if not exists idx_user_activity_event
  on public.user_activity (event_type, created_at desc);
create index if not exists idx_user_activity_booking
  on public.user_activity (related_booking_id, created_at desc);
create index if not exists idx_user_activity_trip_booking
  on public.user_activity (related_trip_booking_id, created_at desc);
create index if not exists idx_user_activity_enquiry
  on public.user_activity (related_enquiry_id, created_at desc);

alter table public.user_activity enable row level security;
alter table public.user_activity force row level security;
revoke all on public.user_activity from anon, authenticated;
grant select on public.user_activity to authenticated;
grant all on public.user_activity to service_role;

drop policy if exists user_activity_select_own_or_admin on public.user_activity;
create policy user_activity_select_own_or_admin
  on public.user_activity for select to authenticated
  using (
    user_id = auth.uid()
    or public.is_admin()
  );

-- Inserts are performed only through the RPC below (service or self), never
-- through arbitrary PostgREST writes.
drop policy if exists user_activity_insert_own on public.user_activity;
create policy user_activity_insert_own
  on public.user_activity for insert to authenticated
  with check (user_id = auth.uid());

-- ---------------------------------------------------------------------------
-- 4. Enquiry email + reply history
-- ---------------------------------------------------------------------------
alter table public.enquiries add column if not exists email text;
alter table public.enquiries add column if not exists user_id uuid;
alter table public.enquiries add column if not exists reply_text text;
alter table public.enquiries add column if not exists replied_at timestamptz;
alter table public.enquiries add column if not exists replied_by uuid;
alter table public.enquiries add column if not exists status text not null default 'new';

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'enquiries_email_valid' and conrelid = 'public.enquiries'::regclass
  ) then
    alter table public.enquiries add constraint enquiries_email_valid
      check (email is null or (char_length(email) between 3 and 254 and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'));
  end if;
  if not exists (
    select 1 from pg_constraint
    where conname = 'enquiries_reply_length' and conrelid = 'public.enquiries'::regclass
  ) then
    alter table public.enquiries add constraint enquiries_reply_length
      check (reply_text is null or char_length(reply_text) between 1 and 2000);
  end if;
  if not exists (
    select 1 from pg_constraint
    where conname = 'enquiries_status_valid' and conrelid = 'public.enquiries'::regclass
  ) then
    alter table public.enquiries add constraint enquiries_status_valid
      check (status in ('new', 'replied', 'handled', 'closed'));
  end if;
  if not exists (
    select 1 from pg_constraint
    where conname = 'enquiries_reply_timestamp' and conrelid = 'public.enquiries'::regclass
  ) then
    alter table public.enquiries add constraint enquiries_reply_timestamp
      check ((reply_text is null and replied_at is null) or (reply_text is not null and replied_at is not null));
  end if;
  if not exists (
    select 1 from pg_constraint
    where conname = 'enquiries_user_fk' and conrelid = 'public.enquiries'::regclass
  ) then
    alter table public.enquiries add constraint enquiries_user_fk
      foreign key (user_id) references auth.users (id) on delete set null;
  end if;
  if not exists (
    select 1 from pg_constraint
    where conname = 'enquiries_replied_by_fk' and conrelid = 'public.enquiries'::regclass
  ) then
    alter table public.enquiries add constraint enquiries_replied_by_fk
      foreign key (replied_by) references auth.users (id) on delete set null;
  end if;
end
$$;

create index if not exists idx_enquiries_email on public.enquiries (email);
create index if not exists idx_enquiries_user on public.enquiries (user_id, created_at desc);
create index if not exists idx_enquiries_status_created on public.enquiries (status, created_at desc);

-- ---------------------------------------------------------------------------
-- 5. Secure activity write RPC
-- ---------------------------------------------------------------------------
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
  if coalesce(p_metadata, '{}'::jsonb) ?| array[
    'otp', 'code', 'password', 'token', 'access_token', 'refresh_token',
    'api_key', 'secret', 'authorization', 'payment_secret', 'razorpay_signature'
  ] then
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
    user_id,
    event_type,
    title,
    description,
    related_booking_id,
    related_trip_booking_id,
    related_enquiry_id,
    metadata
  )
  values (
    p_user_id,
    p_event_type,
    trim(p_title),
    left(nullif(trim(coalesce(p_description, '')), ''), 1000),
    p_related_booking_id,
    p_related_trip_booking_id,
    p_related_enquiry_id,
    coalesce(p_metadata, '{}'::jsonb)
  )
  returning id into v_id;

  return v_id;
end;
$$;

revoke all on function public.log_user_activity(uuid, public.user_activity_event, text, text, uuid, uuid, uuid, jsonb) from public, anon;
grant execute on function public.log_user_activity(uuid, public.user_activity_event, text, text, uuid, uuid, uuid, jsonb) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 6. Trusted auth lifecycle activity
-- ---------------------------------------------------------------------------
create or replace function public.log_auth_signup_activity()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  insert into public.user_activity (
    user_id,
    event_type,
    title,
    description,
    metadata
  )
  values (
    new.id,
    'signup_started',
    'Signup started',
    'Account created and awaiting email verification.',
    jsonb_build_object('provider', coalesce(new.app_metadata ->> 'provider', 'email'))
  );
  return new;
end;
$$;

create or replace function public.log_auth_verification_activity()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if old.email_confirmed_at is null and new.email_confirmed_at is not null then
    insert into public.user_activity (
      user_id,
      event_type,
      title,
      description,
      metadata
    )
    values (
      new.id,
      'email_verified',
      'Email verified',
      'Email address verified with a one-time code.',
      '{}'::jsonb
    );

    insert into public.user_activity (
      user_id,
      event_type,
      title,
      description,
      metadata
    )
    values (
      new.id,
      'account_activated',
      'Account activated',
      'Account is active and ready to use.',
      '{}'::jsonb
    );
  end if;
  return new;
end;
$$;

drop trigger if exists log_auth_signup_activity on auth.users;
create trigger log_auth_signup_activity
  after insert on auth.users
  for each row execute function public.log_auth_signup_activity();

drop trigger if exists log_auth_verification_activity on auth.users;
create trigger log_auth_verification_activity
  after update on auth.users
  for each row execute function public.log_auth_verification_activity();

-- ---------------------------------------------------------------------------
-- 7. Booking / enquiry / invoice activity triggers
-- ---------------------------------------------------------------------------
create or replace function public.log_package_booking_activity()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_event public.user_activity_event;
  v_title text;
  v_description text;
begin
  if tg_op = 'INSERT' then
    insert into public.user_activity (
      user_id, event_type, title, description, related_booking_id, metadata
    )
    values (
      new.user_id,
      'booking_created',
      'Booking request submitted',
      'Booking ' || new.booking_ref || ' was submitted and is awaiting payment.',
      new.id,
      jsonb_build_object('booking_ref', new.booking_ref)
    );
    return new;
  end if;

  if new.status is distinct from old.status then
    if new.status = 'confirmed' then
      v_event := 'booking_confirmed';
      v_title := 'Booking confirmed';
      v_description := 'Booking ' || new.booking_ref || ' was confirmed.';
    elsif new.status = 'cancelled' then
      v_event := 'booking_cancelled';
      v_title := 'Booking cancelled';
      v_description := 'Booking ' || new.booking_ref || ' was cancelled.';
    else
      v_event := 'booking_updated';
      v_title := 'Booking updated';
      v_description := 'Booking ' || new.booking_ref || ' status changed to ' || new.status::text || '.';
    end if;

    insert into public.user_activity (
      user_id, event_type, title, description, related_booking_id, metadata
    )
    values (
      new.user_id,
      v_event,
      v_title,
      v_description,
      new.id,
      jsonb_build_object('booking_ref', new.booking_ref, 'status', new.status::text)
    );
  end if;

  return new;
end;
$$;

create or replace function public.log_trip_booking_activity()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_event public.user_activity_event;
  v_title text;
  v_description text;
begin
  if tg_op = 'INSERT' then
    if new.user_id is not null then
      insert into public.user_activity (
        user_id, event_type, title, description, related_trip_booking_id, metadata
      )
      values (
        new.user_id,
        'booking_created',
        'Trip request submitted',
        'Trip ' || new.booking_ref || ' was submitted and is awaiting review.',
        new.id,
        jsonb_build_object('booking_ref', new.booking_ref)
      );
    end if;
    return new;
  end if;

  if new.status is distinct from old.status and new.user_id is not null then
    if new.status = 'confirmed' then
      v_event := 'booking_confirmed';
      v_title := 'Trip confirmed';
      v_description := 'Trip ' || new.booking_ref || ' was confirmed.';
    elsif new.status = 'cancelled' then
      v_event := 'booking_cancelled';
      v_title := 'Trip cancelled';
      v_description := 'Trip ' || new.booking_ref || ' was cancelled.';
    else
      v_event := 'booking_updated';
      v_title := 'Trip updated';
      v_description := 'Trip ' || new.booking_ref || ' status changed to ' || new.status::text || '.';
    end if;

    insert into public.user_activity (
      user_id, event_type, title, description, related_trip_booking_id, metadata
    )
    values (
      new.user_id,
      v_event,
      v_title,
      v_description,
      new.id,
      jsonb_build_object('booking_ref', new.booking_ref, 'status', new.status::text)
    );
  end if;

  return new;
end;
$$;

create or replace function public.log_enquiry_activity()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if new.user_id is not null then
    insert into public.user_activity (
      user_id, event_type, title, description, related_enquiry_id, metadata
    )
    values (
      new.user_id,
      'enquiry_submitted',
      'Enquiry submitted',
      'Your enquiry has been received by the Riddhi Tour & Travels team.',
      new.id,
      '{}'::jsonb
    );
  end if;
  return new;
end;
$$;

create or replace function public.log_invoice_activity()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid;
begin
  select user_id into v_user_id
  from public.trip_bookings
  where id = new.booking_id;

  if v_user_id is not null then
    insert into public.user_activity (
      user_id, event_type, title, description, related_trip_booking_id, metadata
    )
    values (
      v_user_id,
      'invoice_generated',
      'Invoice generated',
      'Invoice ' || new.invoice_no || ' is now available.',
      new.booking_id,
      jsonb_build_object('invoice_no', new.invoice_no)
    );
  end if;
  return new;
end;
$$;

drop trigger if exists log_package_booking_activity on public.bookings;
create trigger log_package_booking_activity
  after insert or update on public.bookings
  for each row execute function public.log_package_booking_activity();

drop trigger if exists log_trip_booking_activity on public.trip_bookings;
create trigger log_trip_booking_activity
  after insert or update on public.trip_bookings
  for each row execute function public.log_trip_booking_activity();

drop trigger if exists log_enquiry_activity on public.enquiries;
create trigger log_enquiry_activity
  after insert on public.enquiries
  for each row execute function public.log_enquiry_activity();

drop trigger if exists log_invoice_activity on public.invoices;
create trigger log_invoice_activity
  after insert on public.invoices
  for each row execute function public.log_invoice_activity();

notify pgrst, 'reload schema';
