-- Public review submissions are RLS-guarded by reviews_public_insert
-- (status='pending', source='real', verified=false, featured=false,
-- display_order=0), but 0009 revoked every table privilege from anon and only
-- re-granted SELECT — so logged-out visitors hit "permission denied for table
-- reviews" when submitting through the public Reviews page.
-- Restore exactly the INSERT the policy was written for; nothing else changes.

grant insert on public.reviews to anon;

notify pgrst, 'reload schema';
