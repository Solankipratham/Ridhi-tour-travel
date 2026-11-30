-- Admin user summary fields and last-login tracking.
-- Additive and replay-safe.

alter table public.profiles add column if not exists last_login_at timestamptz;

create or replace function public.sync_profile_last_login()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if old.last_sign_in_at is distinct from new.last_sign_in_at
     and new.last_sign_in_at is not null then
    update public.profiles
    set last_login_at = new.last_sign_in_at
    where id = new.id;
  end if;
  return new;
end;
$$;

drop trigger if exists sync_profile_last_login on auth.users;
create trigger sync_profile_last_login
  after update on auth.users
  for each row execute function public.sync_profile_last_login();

notify pgrst, 'reload schema';
