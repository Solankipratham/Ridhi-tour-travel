-- ===========================================================================
-- 0008_enquiries_and_storage.sql
-- Public travel-enquiry form table + private storage buckets for
-- profile images and booking documents (receipts, ID proofs).
-- ===========================================================================

create table if not exists public.enquiries (
  id           uuid primary key default gen_random_uuid(),
  name         text not null check (char_length(name) between 2 and 120),
  phone        text not null check (phone ~ '^\+91[6-9]\d{9}$'),
  destination  text check (destination is null or char_length(destination) <= 120),
  message      text not null check (char_length(message) between 10 and 2000),
  handled      boolean not null default false,
  handled_by   uuid references auth.users (id) on delete set null,
  created_at   timestamptz not null default now()
);

create index if not exists idx_enquiries_created on public.enquiries (created_at desc);
create index if not exists idx_enquiries_handled on public.enquiries (handled) where handled = false;

alter table public.enquiries enable row level security;
alter table public.enquiries force row level security;

-- Anyone (incl. anonymous) may SUBMIT an enquiry; only admins may read them.
-- Insert rate limiting is handled client-side + Supabase API rate limits;
-- privileged reads are admin-only.
create policy "enquiries_insert_public"
  on public.enquiries for insert
  to anon, authenticated
  with check (char_length(name) between 2 and 120);

create policy "enquiries_admin_read"
  on public.enquiries for select
  to authenticated
  using (public.is_admin());

create policy "enquiries_admin_update"
  on public.enquiries for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

grant insert on public.enquiries to anon;
grant select, insert on public.enquiries to authenticated;
grant select, insert, update on public.enquiries to service_role;

-- ---------------------------------------------------------------------------
-- Storage buckets
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('avatars', 'avatars', true, 2097152, array['image/png', 'image/jpeg', 'image/webp']),
  ('package-media', 'package-media', true, 10485760, array['image/png', 'image/jpeg', 'image/webp', 'image/avif']),
  ('booking-documents', 'booking-documents', false, 5242880, array['image/png', 'image/jpeg', 'image/webp', 'application/pdf'])
on conflict (id) do nothing;

-- avatars: owner may read/write own folder; public read.
drop policy if exists avatars_public_read on storage.objects;
create policy "avatars_public_read"
  on storage.objects for select
  to public
  using (bucket_id = 'avatars');

drop policy if exists avatars_owner_insert on storage.objects;
create policy "avatars_owner_insert"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists avatars_owner_update on storage.objects;
create policy "avatars_owner_update"
  on storage.objects for update
  to authenticated
  using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists avatars_owner_delete on storage.objects;
create policy "avatars_owner_delete"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- booking-documents: PRIVATE bucket, owner + admin only.
drop policy if exists booking_docs_owner_read on storage.objects;
create policy "booking_docs_owner_read"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'booking-documents'
    and (
      (storage.foldername(name))[1] = auth.uid()::text
      or public.is_admin()
    )
  );

drop policy if exists booking_docs_owner_insert on storage.objects;
create policy "booking_docs_owner_insert"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'booking-documents'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists booking_docs_owner_delete on storage.objects;
create policy "booking_docs_owner_delete"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'booking-documents'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- package-media: public read, admin write (service role for writes).
drop policy if exists package_media_public_read on storage.objects;
create policy "package_media_public_read"
  on storage.objects for select
  to public
  using (bucket_id = 'package-media');
