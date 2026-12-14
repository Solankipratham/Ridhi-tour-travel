
-- ============================================================================
-- 0027_split_public_admin_read_policies.sql
-- Separate anonymous public reads from authenticated admin reads.
-- Anonymous users must not need EXECUTE permission on public.is_admin().
-- ============================================================================

-- 1. Booking services
DROP POLICY IF EXISTS booking_services_public_read ON public.booking_services;

CREATE POLICY booking_services_anon_read
ON public.booking_services FOR SELECT TO anon
USING (enabled);

CREATE POLICY booking_services_authenticated_read
ON public.booking_services FOR SELECT TO authenticated
USING (enabled OR public.is_admin());


-- 2. Business settings
DROP POLICY IF EXISTS business_settings_public_read ON public.business_settings;

CREATE POLICY business_settings_anon_read
ON public.business_settings FOR SELECT TO anon
USING (is_public);

CREATE POLICY business_settings_authenticated_read
ON public.business_settings FOR SELECT TO authenticated
USING (is_public OR public.is_admin());


-- 3. Destinations
DROP POLICY IF EXISTS destinations_public_read ON public.destinations;

CREATE POLICY destinations_anon_read
ON public.destinations FOR SELECT TO anon
USING (active = true);

CREATE POLICY destinations_authenticated_read
ON public.destinations FOR SELECT TO authenticated
USING (active = true OR public.is_admin());


-- 4. Gallery
DROP POLICY IF EXISTS gallery_public_read ON public.gallery;

CREATE POLICY gallery_anon_read
ON public.gallery FOR SELECT TO anon
USING (active = true);

CREATE POLICY gallery_authenticated_read
ON public.gallery FOR SELECT TO authenticated
USING (active = true OR public.is_admin());


-- 5. Home fare vehicles
DROP POLICY IF EXISTS home_fare_vehicles_public_read ON public.home_fare_vehicles;

CREATE POLICY home_fare_vehicles_anon_read
ON public.home_fare_vehicles FOR SELECT TO anon
USING (published);

CREATE POLICY home_fare_vehicles_authenticated_read
ON public.home_fare_vehicles FOR SELECT TO authenticated
USING (published OR public.is_admin());


-- 6. Packages
DROP POLICY IF EXISTS packages_public_read ON public.packages;

CREATE POLICY packages_anon_read
ON public.packages FOR SELECT TO anon
USING (active = true);

CREATE POLICY packages_authenticated_read
ON public.packages FOR SELECT TO authenticated
USING (active = true OR public.is_admin());


-- 7. Pricing rules
DROP POLICY IF EXISTS pricing_rules_public_read ON public.pricing_rules;

CREATE POLICY pricing_rules_anon_read
ON public.pricing_rules FOR SELECT TO anon
USING (active = true);

CREATE POLICY pricing_rules_authenticated_read
ON public.pricing_rules FOR SELECT TO authenticated
USING (active = true OR public.is_admin());


-- 8. Rental packages
DROP POLICY IF EXISTS rental_packages_public_read ON public.rental_packages;

CREATE POLICY rental_packages_anon_read
ON public.rental_packages FOR SELECT TO anon
USING (active = true);

CREATE POLICY rental_packages_authenticated_read
ON public.rental_packages FOR SELECT TO authenticated
USING (active = true OR public.is_admin());


-- 9. Reviews
DROP POLICY IF EXISTS reviews_public_read ON public.reviews;

CREATE POLICY reviews_anon_read
ON public.reviews FOR SELECT TO anon
USING (status = 'approved');

CREATE POLICY reviews_authenticated_read
ON public.reviews FOR SELECT TO authenticated
USING (status = 'approved' OR public.is_admin());


-- 10. Site content
DROP POLICY IF EXISTS site_content_public_read ON public.site_content;

CREATE POLICY site_content_anon_read
ON public.site_content FOR SELECT TO anon
USING (active);

CREATE POLICY site_content_authenticated_read
ON public.site_content FOR SELECT TO authenticated
USING (active OR public.is_admin());


-- 11. Vehicle categories
DROP POLICY IF EXISTS vehicle_categories_public_read ON public.vehicle_categories;

CREATE POLICY vehicle_categories_anon_read
ON public.vehicle_categories FOR SELECT TO anon
USING (active = true);

CREATE POLICY vehicle_categories_authenticated_read
ON public.vehicle_categories FOR SELECT TO authenticated
USING (active = true OR public.is_admin());


-- 12. Vehicle images
DROP POLICY IF EXISTS vehicle_images_public_read ON public.vehicle_images;

CREATE POLICY vehicle_images_anon_read
ON public.vehicle_images FOR SELECT TO anon
USING (
    EXISTS (
        SELECT 1
        FROM public.vehicles v
        WHERE v.id = vehicle_images.vehicle_id
          AND v.active = true
    )
);

CREATE POLICY vehicle_images_authenticated_read
ON public.vehicle_images FOR SELECT TO authenticated
USING (
    EXISTS (
        SELECT 1
        FROM public.vehicles v
        WHERE v.id = vehicle_images.vehicle_id
          AND v.active = true
    )
    OR public.is_admin()
);


-- 13. Vehicles
DROP POLICY IF EXISTS vehicles_public_read ON public.vehicles;

CREATE POLICY vehicles_anon_read
ON public.vehicles FOR SELECT TO anon
USING (active = true);

CREATE POLICY vehicles_authenticated_read
ON public.vehicles FOR SELECT TO authenticated
USING (active = true OR public.is_admin());

-- ============================================================================
-- End migration 0027
-- ============================================================================
