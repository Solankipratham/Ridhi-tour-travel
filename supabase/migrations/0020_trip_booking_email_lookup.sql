-- ===========================================================================
-- 0020_trip_booking_email_lookup.sql
-- Lets the public booking form resolve the server-generated trip booking UUID
-- from its own reference + email so the acknowledgement function can derive
-- the recipient from the stored row. No booking details are exposed.
-- ===========================================================================

create or replace function public.trip_booking_id_for_email(p_ref text, p_email text)
returns uuid
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select tb.id
  from public.trip_bookings tb
  where upper(trim(tb.booking_ref)) = upper(trim(p_ref))
    and lower(trim(coalesce(tb.email, ''))) = lower(trim(coalesce(p_email, '')))
  limit 1;
$$;

revoke all on function public.trip_booking_id_for_email(text, text) from public;
grant execute on function public.trip_booking_id_for_email(text, text) to anon, authenticated, service_role;

notify pgrst, 'reload schema';
