# Riddhi Tour & Travels — Operations Report

Generated: 27 November 2026  
Status: **frontend, Reviews overhaul and Home fares section complete and locally verified; Supabase application/verification still deferred pending live project credentials**  
Git: **no commit made** — all work remains uncommitted/untracked as requested.

---

## 1. What was delivered

### Public website
- The former `FeaturedPackages` section on Home was replaced by `HomeFaresSection`; no other Home section was redesigned.
- **Home fares** use the exact required copy: eyebrow `OUR FARES`, heading `Tempo Traveller & Cab Rental Prices in Ahmedabad`, the requested Ahmedabad description, and the approximate-fare confirmation note.
- Twelve premium fare cards cover SUV / Ertiga, Toyota Innova Crysta, Premium 7-Seater SUV, 9/12/16-Seater Urbania, 12/16/20-Seater Tempo Traveller, Mini Bus, Luxury Coach and Sleeper Bus. Cards show distinct vehicle images, category badges, seats, AC, luggage, feature chips, short descriptions, dynamic starting fares and both CTAs.
- All demo prices live only in `src/data/homeFares.ts` and are reused from the existing demo fleet values. No React component hardcodes a fare. Pricing supports per kilometre, per hour, per day, local rental package, airport transfer, outstation and custom quotation units; quote-only vehicles show `Get Custom Quote` instead of an invented price.
- Seven working fares filters: `All Vehicles`, `SUV`, `Urbania`, `Tempo Traveller`, `Mini Bus`, `Luxury Bus`, `Sleeper Bus`. Six cards show initially; `Explore More Vehicles` reveals the remaining six with a truthful count.
- `Get Quote` uses the existing `/book` route and preselects category, vehicle and seats. `WhatsApp Enquiry` uses the exact requested message template and the configured business WhatsApp number only; it falls back to `/contact` when no number is configured.
- **Reviews** use the exact required copy:
  - Label: `REVIEWS`
  - Heading: `What our travellers say`
  - Description: `Hear from travellers who have experienced comfortable journeys, reliable drivers and convenient travel services with Riddhi Tour & Travels.`
- Seven working review filters on both Home and `/reviews`:
  `All Reviews`, `Round Trip`, `Airport Pickup`, `Airport Drop`, `Local Rental`, `Tour Packages`, `Corporate Travel`.
- Six full-name, Ahmedabad-area presentation reviews are centralised in `src/data/demoReviews.ts`: Aman Upadhyay, Priya Patel, Neha Shah, Rohan Mehta, Kavita Joshi and Arjun Solanki. They use varied decimal ratings (3.6–4.8), natural mixed-length writing and all six service categories.
- Public cards never show `Sample`, `Demo`, `Fake`, `Testimonial Example` or unverified/verified claims. The internal `source = 'demo'` flag exists only in code/Admin. No fake Google links or Google verification badges were added.
- A shared premium card (`src/components/ReviewCard.tsx`) shows full name, fractional stars plus the numeric rating, review text, service category, vehicle category, location and review date. `src/components/RatingStars.tsx` renders true partial fills for ratings such as 3.5, 3.6, 4.1, 4.5 and 4.8.
- Approved database reviews take precedence over centralised demo content. Public reads only `status = 'approved'` and normalises ratings to one decimal place via `src/lib/rating.ts`.
- Fleet cards, vehicle details, homepage copy, FAQ copy, gallery header, booking copy, booking service tabs and homepage SEO read from Supabase CMS tables with local defaults for offline/fallback rendering.
- `/book` remains the only booking route. The hardcoded “Seven ways…” sentence was removed; tabs and descriptions come from `booking_services`.
- The shared `BookingWidget` remains embedded on Vehicle Details, Corporate and Booking Confirmation.
- Local rental durations are normalised through `src/lib/duration.ts`. Bare `custom` no longer becomes `NaN`/`null`; custom hours are validated and submitted as a number.
- BookingWidget shows loading/error states while live options load and disables the package select until options are ready.
- Contact and enquiry forms read business details from `business_settings`. Unconfigured phone/email/WhatsApp values are hidden rather than fabricated; WhatsApp falls back to `/contact`.
- Shared FAQ content lives in `src/data/faqContent.ts`. The public FAQ page and homepage FAQ section use the same CMS row, with stale Razorpay/OTP/instant-confirmation/refund claims removed.
- Public image fallbacks are local (`public/images/travel-fallback.svg`) instead of hardcoded Unsplash URLs. The OG/Twitter image points to the existing `RIddhi-tour-travel.png`.
- Home no longer renders `PopularDestinations`.
- Canonical luxury bus slug is `luxury-bus`; `/fleet/luxury-coaches` remains an alias.
- Gallery, Admin Customers, Admin Packages, Reviews page and review fallback logging now have explicit loading/error/empty states.
- Misleading fabricated claims in About, Social, Sections, Packages and Cancellation/Refund copy were softened to enquiry-first, factual wording.

### Admin CMS
Existing admin routes and CRUD were reused; new structured pages were added for FAQs and Reports.

Visible management flows:
- Overview: Dashboard, Reports
- Operations: Ground bookings, Fleet, Drivers, Package bookings
- Commercial: Tour Packages, Destinations, Pricing, Payments, Customers, Corporate Clients
- Content & system: Gallery, Reviews, Booking Services, Website Content, FAQs, Home Fares, Notifications, Settings

Additional details:
- `Admin → FAQs` (`/admin/faqs`) provides a structured editor for the `faqs` `site_content` row: section copy, add/remove/reorder questions, validation, save/reload, and loading/error/success states.
- `Admin → Reports` (`/admin/reports`) provides read-only KPIs, status/service breakdowns, filters, a booking table and CSV export from `trip_bookings`, `payments` and `enquiries`.
- Fleet includes an Images tab for ordered `https://` URLs or Storage uploads, with alt text, featured flag, reordering and removal.
- Reviews support full customer name, review text, rating (1.0–5.0 with `step="0.1"`), service category, location, vehicle category, review date, avatar URL, published status, featured status, display order and the internal demo/real flag.
- Review integrity: Admin distinguishes `Real Customer Review` from `Demo Content (internal)`; demo reviews cannot be marked verified; public visitors cannot self-verify, feature or prioritise reviews. Admin can replace demo content with real reviews without a deploy.
- `Admin → Home Fares` (`/admin/home-fares`) provides a structured copy editor and a CRUD manager for `home_fare_vehicles`. Admin can edit the eyebrow, heading, description, supporting text, both CTA labels, the Load More label, the demo-fare fallback switch, vehicle selection, image URL, name, category/badge, seats, AC, luggage, features, description, pricing type, starting fare, pricing unit, custom price label, card order, featured and published states. Live rows override the local demo list without a code change or redeploy.

### Security posture
- Supabase Auth, protected routes and role-based admin access are preserved.
- RLS admin-only writes are preserved; no default credentials and no frontend service-role keys were introduced.
- `booking_services` is presentation-only; `trip_bookings.booking_type` remains enum-backed.
- Real vehicles use UUIDs; demo vehicles use stable slugs prefixed `demo:`. Home fare bookings reuse the same stable demo slugs or real UUIDs through the existing booking URL helper.
- WhatsApp enquiries use one optional business destination from `whatsapp_business_number` / `VITE_WHATSAPP_BUSINESS_NUMBER`; the published personal numbers are call-only `tel:` links on Contact and in the footer and are blocked as WhatsApp recipients. While the destination is blank, enquiry buttons stay visible but disabled with “WhatsApp enquiries coming soon”.
- Review authenticity: presentation reviews are not represented as verified customers; no invented contact details, Google review URLs or verification badges were introduced.

---

## 2. Supabase work — deferred, not applied

No Supabase migration was applied or live-validated. This was an explicit sequencing decision: finish the frontend first, then resume Supabase only after the user asks.

Migrations awaiting application/verification:
- `supabase/migrations/0009_ground_transport.sql`
- `supabase/migrations/0010_fleet_display_fields_and_categories.sql`
- `supabase/migrations/0011_admin_cms_and_fleet_images.sql`
- `supabase/migrations/0012_home_fares.sql`
- `supabase/migrations/0013_requested_fleet_pricing_services.sql`
- `supabase/migrations/0014_whatsapp_settings.sql`
- `supabase/migrations/0015_deterministic_admin_role.sql`

Migration `0009` now creates `public.reviews.rating` as `numeric(2, 1)` with a 1–5 check. Migration `0011` replay-safely converts older integer columns, drops the old unnamed rating check and adds `reviews_rating_decimal_check`; no review rows are dropped. Migration `0012` creates `public.home_fare_vehicles` with admin-only writes, published-only public reads, ordered indexes, an updated-at trigger and the `home-fares` CMS copy row. It seeds no demo prices.

Migration `0011` was statically hardened and reviewed against earlier migrations. It adds:
- review metadata columns and a hardened public review insert policy
- `vehicle_images` with RLS and forced RLS
- `booking_services` with RLS and forced RLS
- pricing-rule columns
- blank contact setting keys (`phone`, `email`, `whatsapp`)
- corrected customer-note ownership policy
- `fleet-media` UPDATE policy for admins
- required EXECUTE/table grants lost or omitted by earlier migrations

Suggested application order when resumed:
1. Back up the current database.
2. Apply all migrations through `0010` if the project does not already have them.
3. Apply `0011`.
4. Run the verification queries below.

---

## 3. Supabase verification checklist — for later

Run in the Supabase SQL editor after applying migrations.

### RLS and object checks
```sql
select tablename, policyname, cmd, roles
from pg_policies
where tablename in (
  'reviews', 'vehicle_images', 'booking_services', 'trip_booking_notes'
)
order by tablename, policyname;

select has_table_privilege('anon', 'public.vehicle_images', 'SELECT') as anon_images_read,
       has_table_privilege('authenticated', 'public.vehicle_images', 'INSERT') as auth_images_insert,
       has_table_privilege('anon', 'public.booking_services', 'SELECT') as anon_services_read;

select has_function_privilege('authenticated', 'public.is_admin()', 'EXECUTE') as auth_can_call_is_admin,
       has_function_privilege('anon', 'public.create_trip_booking(jsonb)', 'EXECUTE') as anon_can_call_booking_rpc;
```

Expected:
- anonymous users can read active/public rows only
- image and service writes require `public.is_admin()`
- no `anon` write privileges
- `authenticated` can execute the documented RPCs

### Review integrity checks
```sql
select conname, pg_get_constraintdef(oid)
from pg_constraint
where conname = 'reviews_verified_real_check';

select policyname, with_check
from pg_policies
where tablename = 'reviews' and cmd = 'INSERT';
```

Expected:
- `not verified or source = 'real'`
- public insert requires `pending`, `real`, `verified = false`, `featured = false`, `display_order = 0`
- admin insert policy still exists and can create curated rows

---

## 4. Admin access — secure setup

There are **no default credentials** in code or documentation.

### Temporary testing administrator

See `TEMP_ADMIN_SETUP.md` for the full procedure. In short:

1. Apply migrations through `0015`. `0007` provides the service-role-only
   `public.grant_admin_role(text)`; `0015` resolves the highest role when a user
   has both `customer` and `admin` role rows.
2. Set `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` and `TEMP_ADMIN_EMAIL` in the
   shell or a gitignored `.env.server.local` — never as `VITE_*` values.
3. Run `npm run admin:temp:create`. This creates a real Supabase Auth user and
   grants `admin` through the existing secure RPC. No password is written to
   source, committed or bundled; the existing admin UI signs in with email OTP.
4. Sign in at `/admin/login` with the temporary email OTP.
5. After explicit confirmation that testing is complete, run
   `npm run admin:temp:remove -- --email … --confirm-remove`. The script refuses
   to delete a non-temporary user or one that owns bookings.

### Permanent administrator

1. Create the permanent user in Supabase Dashboard → Authentication → Users (or
   through a server-side provisioning script) and configure OTP delivery.
2. In a service-role context, grant the role:
   ```sql
   select public.grant_admin_role('REAL-ADMIN-EMAIL@example.com');
   ```
3. Sign in at `/admin/login`. Roles come from `public.user_roles`; `admin` and
   `super_admin` pass `RequireAdmin`.
4. Never insert into `public.user_roles` from frontend code and never expose a
   service-role key to the browser.

---

## 5. Live content setup after Supabase is resumed

### Vehicle images
Admin → Fleet → Images:
1. Select a real vehicle (UUID-backed).
2. Add an `https://` URL or upload files.
3. Set one image as featured, then reorder the rest.
4. Confirm featured/reordered images appear on Fleet cards and vehicle detail pages.

### Home fares
Admin → Home Fares:
1. In **Section copy**, confirm the eyebrow, heading, description, note and CTA labels. Turn off the local demo-fare fallback after real cards are published.
2. In **Vehicles**, add one row per vehicle with a unique slug, existing booking slug, category, badge, seats, AC, luggage, feature chips, short description, image URL, pricing type, starting fare/unit, order, featured and published states.
3. Use `Custom quotation` for vehicles whose fare is not fixed; leave the starting fare blank instead of guessing a number.
4. Confirm the Home page updates without a deploy and that `Get Quote` preselects the vehicle on `/book`.

### Reviews
Admin → Reviews:
1. Add or edit a real customer review with a full name, one-decimal rating (1.0–5.0), review text, service category, location, vehicle category, date, optional avatar, featured/display-order settings, and `status = Approved (published)`.
2. Use `source = Demo Content (internal)` for presentation placeholders and `source = Real Customer Review` for genuine feedback. Replace or unpublish demo rows when real reviews arrive.
3. Mark `Verified` **only after actually verifying** the customer/journey; demo content cannot be verified.
4. Confirm the public Home/Reviews pages update without a deploy and that no demo labels appear publicly.

No real vehicle image URLs or verified customer details were supplied, so none were invented.

### Website content
Admin → Website Content → Sections. Live keys:
`hero`, `fleet-section`, `reviews-section`, `services-section`, `how-it-works`, `booking-section`, `faqs`, `gallery-section`, `contact-cta`, `seo-home`, `home-fares` (prefer the structured `Admin → Home Fares → Section copy` editor).

For FAQs, prefer `Admin → FAQs` for the structured editor. Its JSON shape is:
```json
{ "faqs": [{ "question": "…", "answer": "…" }] }
```

Other sections accept the same keys as their public copy: `title`, `description`, `eyebrow`, CTAs, badges, steps, etc.

Contact settings keys: `phone`, `email`, `whatsapp`, `address`, `hours`, `business_name`. Leave unknown values blank rather than inventing them.

### Booking services and pricing
Admin → Booking Services controls public tabs/descriptions/order/enabled state. Codes must match `public.trip_booking_type`; `trip_bookings.booking_type` remains enum-backed.

Admin → Pricing controls rule-based display. Existing vehicle-rate columns remain intact.

---

## 6. Verification performed locally

| Check | Result |
|---|---|
| `npm run build` | Passed (TypeScript + Vite production build) |
| `npm test` | 98/98 passed, including new fares data, pricing, WhatsApp, booking and component/CMS override tests |
| `npm run check:secrets` | Passed — 145 files scanned |
| `npm run sitemap` | 24 URLs written |
| Reviews copy/filters | Exact copy, seven tabs, six full-name decimal-rating cards, fractional stars, no public demo/verified labels, no stale abbreviated names, working filters on Home and `/reviews` |
| Home fares | Exact copy, 12 cards, seven filters, truthful Load More (6 → 12), 1/2/3-column responsive grid, all 12 distinct local images load, Book Now preselection, exact WhatsApp template, admin copy/data override simulated with the fake Supabase client |
| `/book` | Seven service tabs, no hardcoded “Seven ways”, Local Rental duration and custom-hours input, no rendered `NaN` |
| Contact/Enquiry | Unconfigured channels hidden, no fabricated direct links, fallback to `/contact` |
| FAQ content | Enquiry-first copy; no stale Razorpay/OTP/`RT-2026` claims |
| Admin protection | `/admin/faqs` and `/admin/reports` redirect to `/admin/login` without a session |
| Browser functional suite | 26/26 checks passed |
| Responsive layout | 88/88 route/width combinations passed |
| Console/network | No new app-originated errors beyond expected missing-env/invalid Supabase requests |

Responsive matrix: 11 routes × 8 widths = 88 cases.

Routes:
`/`, `/reviews`, `/fleet`, `/book`, `/faq`, `/contact`, `/gallery`, `/packages`, `/admin/login`, `/admin/faqs`, `/admin/reports`.

Widths: **1920, 1440, 1280, 1024, 768, 430, 390, 360 px**.

Checks included horizontal overflow, off-viewport elements, broken images, clipped text, undersized real controls, and console errors. Decorative mock-device preview links were excluded because they are intentionally scaled illustrations, not interactive site controls.

A follow-up Home fares browser pass at 390/768/1440 px confirmed 1/2/3 grid columns, no document horizontal overflow, all category tabs present, functional category filtering, Load More 6 → 12, and all 12 local vehicle images loading. The mobile filter strip scrolls horizontally by design and does not overflow the document.

---

## 7. Known local limitations

- No `.env.local` exists in this workspace. `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `SUPABASE_ACCESS_TOKEN`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_DB_PASSWORD` and `DATABASE_URL` are unset, so live reads/writes, Auth, RLS, RPC submission, Storage uploads and DB content propagation could not be exercised.
- Supabase CLI `3.4.0` is available via `npx`, but no project ref or database password was supplied.
- Migrations `0009`, `0010`, `0011` and `0012` have not been applied or syntax-tested against a live Supabase Postgres instance.
- Browser console errors from `https://invalid.supabase.co` and the missing-env warning are expected in this offline state.
- No real WhatsApp business number, vehicle image URLs or verified review details were supplied. Realistic demo photo generation was attempted but failed with `Insufficient balance` credits, so the fares section uses the existing distinct local vehicle SVGs as demo fallbacks; Admin image URLs override them.
- Admin save/propagation for the new fares rows could only be simulated with a scripted Supabase client because no live admin session or database was available.
- Admin CRUD pages requiring an authenticated admin session could not be visually tested end-to-end locally; the protected-route redirect and admin login page were verified.
- No local Postgres/psql/docker was available for migration execution.

---

## 8. Final state

Frontend implementation, the Reviews overhaul, the Home fares replacement and local verification are complete. No commit was created.

Supabase application and live validation remain deferred until live credentials/project access are supplied. When resuming: create `.env.local`, apply migrations in order (including `0012`), create the first admin securely, replace demo reviews and fares with real content, add real vehicle image URLs in Admin, and run the SQL verification checklist against the live project.
