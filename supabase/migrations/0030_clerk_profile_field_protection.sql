-- ===========================================================================
-- 0030_clerk_profile_field_protection.sql
-- Extend profile field protection to cover Clerk mapping and account metadata.
-- Additive/replay-safe: replaces the trigger function only.
-- ===========================================================================

create or replace function public.protect_profile_fields()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if current_user = 'service_role' then
    return new;
  end if;

  -- Identity and system-managed fields are immutable from client roles.
  if new.id is distinct from old.id
     or new.phone is distinct from old.phone
     or new.email is distinct from old.email
     or new.phone_verified is distinct from old.phone_verified
     or new.email_verified is distinct from old.email_verified
     or new.created_at is distinct from old.created_at
     or new.clerk_user_id is distinct from old.clerk_user_id
     or new.account_status is distinct from old.account_status
     or new.last_login_at is distinct from old.last_login_at
     or new.auth_provider is distinct from old.auth_provider then
    raise exception 'profile identity fields are immutable';
  end if;

  if new.notification_pref not in ('sms', 'email', 'both') then
    raise exception 'invalid notification preference';
  end if;

  return new;
end;
$$;

notify pgrst, 'reload schema';
