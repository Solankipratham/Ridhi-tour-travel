# Temporary Admin Access + Admin Panel Testing Report

Generated: 29 November 2026  
Git state: no commit made; all work remains uncommitted/untracked.

## Summary

Supabase connectivity, schema, RLS and the core admin authentication flow are
now live against the exact project `oqcuvyytcgwkhzwbdcbd`. The consolidated
`supabase/setup_database.sql` was applied successfully in the Supabase SQL
Editor with **No limit** selected; its only output row was
`user_roles_rows_after_setup = 0`.

Verified live state:

- All 32 required application tables exist and are reachable.
- `public.grant_admin_role(text)` is callable and the temporary admin has the
  database role `admin`.
- `fleet-media` Storage bucket exists.
- All 9 live RLS smoke checks pass, including anon denial on all three enquiry
  tables.
- A server-only `TEMP_ADMIN_PASSWORD` was set on the existing temporary admin.
  Supabase accepted it via `signInWithPassword` (API check PASS).
- Browser sign-in redirected to `/admin`; refresh kept the session; sign out
  returned to `/admin/login`; direct `/admin` access while signed out was
  redirected to login.
- One real bug was found and fixed during browser testing: the admin gate read
  the default `customer` role before the database role finished loading, so a
  refresh bounced admins to login. Both route guards now wait for
  `profileLoading` as well as `loading`.

Admin UI/UX responsive QA and the site-wide transparent-logo audit are now
complete (see below). Still outstanding: live CRUD across every admin module,
Storage uploads, public synchronization, email/SMS/WhatsApp/payment integrations
and secret rotation.

---

## Working

### Implemented and statically verified

- Existing architecture inspected: Supabase Auth, `AuthContext`, `/admin/login`,
  `RequireAdmin`, `public.user_roles`, `public.is_admin()` and Edge
  `requireAdmin()`.
- All 21 admin routes declared in `src/App.tsx` were enumerated. Every nested
  `/admin/*` route inherits `RequireAdmin`.
- `npm run typecheck` passed.
- `npm test` passed: 123/123 tests, including deterministic Edge role ordering.
- `npm run build` passed.
- `npm run check:secrets` passed after gitignored env files were excluded.
- Temporary admin create/remove scripts fail safely when config or confirmation
  is missing.
- No `VITE_*` service/secret key is used; the helper actively rejects one.
- `supabase/setup_database.sql` was generated from canonical migrations and
  statically verified:
  - 32/32 required tables present.
  - 0 `DROP TABLE`, `TRUNCATE` or data `DELETE` statements.
  - 0 `CREATE POLICY` / `CREATE TRIGGER` statements without a replay-safe drop.
  - no client role-write path and no secrets embedded.
- `npm run check:secrets` passed again after generating the setup file
  (158 files checked).

### Live Supabase checks — passed

`npm run supabase:verify`:

- Auth endpoint accepts the publishable key.
- JWKS endpoint is reachable and returned 1 key.
- Public REST read of `site_content` succeeds (1 sample row).
- Service REST read of `user_roles` succeeds with the secret key.
- Auth Admin API is reachable with the secret key.
- Anonymous users cannot read `user_roles`.

`npm run supabase:verify:schema`:

- All 32 required tables are reachable.
- `public.grant_admin_role(text)` exists and is service-role callable.
- `fleet-media` Storage bucket exists.

`node scripts/verify-rls.mjs` — **9/9 PASS**:

- anon can read active destinations.
- anon cannot read `user_roles`, `bookings`, `enquiries`, `business_settings`.
- anon cannot update `vehicles`.
- anon cannot insert into `user_roles`.
- service_role can read `bookings` and `enquiries`.

`npm run typecheck`, `npm test` (123/123), `npm run build` and
`npm run check:secrets` (158 files) all passed again after the
session-persistence fix.

### Live browser checks — passed

Run against `http://127.0.0.1:5173` in the in-app browser:

- **PASS** `/admin/login` loaded with Password/Email-code tabs.
- **PASS** Password sign-in with `temporary-admin+test@example.com` redirected
  to `/admin`.
- **PASS** Dashboard rendered live Supabase metrics with no application console
  errors (only benign React DevTools / React Router future-flag warnings).
- **PASS** Refresh on `/admin` stayed on `/admin` after the guard fix.
- **PASS** Sign out redirected to `/admin/login`.
- **PASS** Direct navigation to `/admin` while signed out redirected to login.
- **PASS** Re-sign-in after sign-out returned to `/admin`.

---

## Admin UI/UX + responsive QA — passed

Run against `http://127.0.0.1:5173` after the admin shell redesign:

- **PASS** Admin shell uses a full-height flex viewport (`100vh` with `100dvh`
  fallback). Header and sidebar stay stationary; only the main region scrolls.
  `html`/`body` overflow is locked while the admin shell is mounted.
- **PASS** All 21 authenticated `/admin/*` routes loaded at 1112x718 with no
  horizontal document overflow and no application console errors.
- **PASS** The same 21 routes were checked at 1440, 1024, 768, 390 and 320 px.
  Representative routes were also checked at 1366, 1023 and 767 px.
- **PASS** Dashboard KPI columns: 3 at 1440, 2 at 1024 and 768, 1 at 390 and
  320.
- **PASS** Wide admin tables scroll inside their own container. Example:
  `/admin/booking-services` measured `scrollWidth 640` against `clientWidth 346`
  at 390 px and `clientWidth 276` at 320 px, with no document overflow.
- **PASS** Sidebar collapse/expand works and persists via
  `riddhi-admin-nav-collapsed`: expanded 272 px, collapsed 80 px.
- **PASS** Mobile drawer closes on Escape, outside click and navigation.
- **PASS** `/admin/customers` live 400 error was fixed by replacing the invalid
  `profiles → bookings` embed with separate fetches and in-memory grouping by
  `user_id`; console errors returned to 0.
- **PASS** Re-authentication with `temporary-admin+test@example.com` and a
  refresh on `/admin` kept the session and rendered the shell.

The admin header intentionally contains breadcrumbs only; no second logo was
added there, so branding remains centralized in the sidebar/drawer and login
screens.

---

## Logo audit + transparent rendering — passed

### Audit

- Only `BrandLogo` call sites use the logo. No direct hardcoded logo `<img>`,
  background-image logo, or duplicate Logo component was found elsewhere.
- No logo is rendered on loading screens.
- Both local PNGs are RGBA and transparent:
  - `/RIddhi-tour-travel.png` — 1536x1024, used first (higher resolution).
  - `/RIddhi-tour-travel-removebg-preview.png` — 612x408, lighter fallback.
  - Both have 0 near-white opaque pixels, so the white rectangles came from
    caller wrappers (`bg-white`, `rounded-*`, `p-*`, `shadow-sm`), not the files.

### Centralized component

`src/components/BrandLogo.tsx` now owns sizing and tone:

- `size`: `sm` / `md` / `lg` / `xl`, with responsive overrides at `sm`/`lg`.
- `tone`: `light` / `dark` for accessible fallback text only.
- No wrapper background, padding, border radius, shadow or filter.
- Image uses `h-full w-auto max-w-full object-contain object-center`, so the
  natural 1.5 aspect ratio is preserved without stretching or cropping.
- Fallback chain: primary PNG → remove-bg PNG → `images/brand/*` →
  `/favicon.svg` → accessible text "R".
- All call sites use the same path list in `src/lib/brandAssets.ts`. Updated
  call sites: public Navbar (desktop/mobile), Footer, public Login/Register
  (brand panel and mobile), AdminLayout (sidebar/collapsed/drawer), AdminLogin
  and AdminResetPassword.

### Responsive QA

Signed-out QA at 320, 375, 425, 768, 1024, 1366 and 1920 px covered `/`,
`/login`, `/register`, `/admin/login` and `/admin/reset-password`:

- **PASS** Every rendered logo used `/RIddhi-tour-travel.png`.
- **PASS** Wrapper `background-color: rgba(0, 0, 0, 0)`, padding `0px`, radius
  `0px`, shadow `none`, image `filter: none`, `opacity: 1`,
  `object-fit: contain`.
- **PASS** Rendered/natural ratio 1.5 at every width; no clipping, stretching
  or horizontal overflow; no navbar/menu overlap.
- **PASS** Admin desktop sidebar at 1024, 1366 and 1920: logo 54x36 inside both
  the 272 px expanded and 80 px collapsed sidebar.
- **PASS** Admin mobile drawer at 320, 375, 425 and 768: logo 54x36, inside the
  drawer and viewport. The QA harness forced the drawer transform to avoid
  background-iframe animation throttling; drawer interactions were verified
  separately.
- **PASS** Browser refresh and final console check: 0 console errors.

---

## Issues Found

1. **Application database setup was initially missing — resolved.** The SQL
   Editor initially reported `relation "public.user_roles" does not exist` and
   the role grant failed. The consolidated setup file was later applied
   successfully; a fresh schema preflight now confirms 32/32 tables. The
   historical SQL errors below were fixed along the way.
   - A second occurrence of that error came from the setup script itself:
     `is_admin()`, `is_admin_or_staff()` and `current_role_name()` were defined
     as `LANGUAGE sql` before `public.user_roles` was created. PostgreSQL
     validates SQL function bodies at creation time. Fixed by converting those
     three helpers to `LANGUAGE plpgsql`, whose bodies are resolved at call
     time. The consolidated file was then parsed with `pglast` (468 statements,
     0 syntax errors) and checked for forward foreign-key references (0).
   - A third SQL Editor error, `42601: syntax error at or near "~"` at line 532,
     came from `v_phone not ~ '...'` inside a PL/pgSQL body. PostgreSQL uses
     `!~` for negated regex matching. Fixed in `setup_database.sql`, the
     canonical `0003_functions_and_triggers.sql` and the superseded
     `apply-all-migrations.sql`. All 23 PL/pgSQL bodies in the setup file now
     pass `pglast.parse_plpgsql()` with 0 errors.
   - A fourth error, `42804: column "featured" is of type boolean but expression
     is of type text` at line 1313, was a column-ordering bug in the packages
     seed data: the `VALUES` rows put `featured` after `image_url`, but the
     `AS p(...)` alias list put it last. Fixed in `setup_database.sql`,
     `0006_seed_data.sql` and `apply-all-migrations.sql`.
   - A fifth error, `42703: column "content" does not exist`, came from two
     Storage RLS policies calling `octet_length(content)`. `storage.objects`
     has no `content` column — Supabase stores file bytes outside that table.
     Removed both checks in `setup_database.sql`, `0008_enquiries_and_storage.sql`
     and `apply-all-migrations.sql`; the `avatars` (2 MB) and `booking-documents`
     (5 MB) buckets already enforce those exact limits via `file_size_limit`.
2. **`scripts/sql/apply-all-migrations.sql` is superseded.** It contains the
   full raw migration sequence, including the destructive legacy WhatsApp
   cleanup and optional SMS-hook migration. Use `supabase/setup_database.sql`
   instead.
3. **Earlier verifier used HEAD requests and gave false positives.** Fixed to
   use real GET requests; the corrected output now accurately lists all missing
   tables.
4. **Temporary admin email OTP has not been sent or verified.**
5. **Secret key was shared in chat.** Rotate it after this testing session.
6. **Live admin CRUD, Storage upload, Edge and integration status is unknown.**

---

## Fixed During This Session

- Connected browser and server env through gitignored `.env.local` and
  `.env.server.local`; no secrets were added to tracked source.
- Added `scripts/verify-supabase.mjs` and `npm run supabase:verify`.
- Added `scripts/verify-admin-schema.mjs` and `npm run supabase:verify:schema`.
- Corrected both verifiers to use GET instead of HEAD and to print real Supabase
  error messages instead of `[object Object]`.
- Created the missing `fleet-media` Storage bucket through the Storage API.
- Added `scripts/sql/ensure-admin-functions.sql` and restored
  `public.grant_admin_role(text)`.
- Added `scripts/sql/apply-all-migrations.sql`: all 15 migration files in order,
  with `notify pgrst, 'reload schema';` at the end.
- Updated `scripts/check-secrets.mjs` to skip gitignored local env files.
- Added deterministic role ordering in `0015_deterministic_admin_role.sql` and
  client/Edge role reads.
- Added the temporary admin create/remove scripts and documentation.
- Created `supabase/setup_database.sql`: a replay-safe consolidated setup file
  containing only the objects needed by the current website and Admin Panel.
  It excludes the optional SMS hook and the destructive legacy WhatsApp cleanup.
- Fixed the `42P01` failure in `supabase/setup_database.sql` by moving the
  three early authorization helpers from `LANGUAGE sql` to `LANGUAGE plpgsql`;
  the script can now be replayed on an empty database.
- Fixed the `42601` failure by replacing invalid `not ~` with `!~` in all SQL
  files. Added PL/pgSQL body validation with `pglast.parse_plpgsql()` for all
  migrations and the setup script.
- Fixed the `42804` failure by correcting the packages seed `VALUES` alias
  order. Built a static validation battery for `setup_database.sql` using
  `pglast`: SQL parse (468 statements), PL/pgSQL bodies (23), VALUES/alias
  widths, INSERT expression types (82), table/index/policy column references
  (including `storage.objects`) and enum casts. All checks report 0 problems.
- Replaced the Admin Panel OTP-only screen with real Supabase email/password
  sign-in, an email-code fallback, and `/admin/reset-password` recovery.
- Added optional server-only `TEMP_ADMIN_PASSWORD` bootstrap support; no
  password is hardcoded, printed or exposed to the browser.
- Added a real enquiry-management page at `/admin/enquiries` (read, search,
  filter, mark handled) and surfaced it in the admin sidebar.
- Extended the Dashboard with live total/pending enquiries and completed-trips
  metrics, all sourced from Supabase.

- Applied `supabase/setup_database.sql` live in project `oqcuvyytcgwkhzwbdcbd`
  with **No limit**; final output was `user_roles_rows_after_setup = 0`.
- Fixed an anon read exposure: revoked anon `SELECT` on `enquiries`,
  `corporate_enquiries` and `package_enquiries` in both live SQL and the SQL
  files. All 9 live RLS smoke checks now pass.
- Fixed the admin-guard refresh race: `RequireAuth` and `RequireAdmin` now wait
  for `profileLoading` before deciding, so a database-verified admin role is
  loaded before route protection runs.
- Redesigned the Admin Panel shell into a stationary sidebar/header with one
  scrolling main region, and verified all 21 admin routes at five widths.
- Fixed the Customers live 400 by replacing the invalid `profiles → bookings`
  embed with separate fetches and in-memory grouping.
- Centralized all branding in `BrandLogo` and removed `bg-white`, padding,
  radius and shadow wrappers from every call site; added sizing/tone presets,
  transparent rendering and graceful fallbacks.
- Added the logo to `/admin/login` and `/admin/reset-password` while keeping the
  shield as a small admin badge instead of a duplicate logo.

Still pending: live CRUD/Storage/public-sync testing and external integrations.

---

## Needs Configuration

| Item | Where | Status |
|---|---|---|
| `VITE_SUPABASE_URL` / publishable key | `.env.local` | Configured |
| `SUPABASE_URL` / secret key | `.env.server.local` | Configured |
| JWKS URL | `.env.server.local` | Configured and reachable |
| Application tables | Supabase SQL Editor | Configured — 32/32 tables live |
| `public.grant_admin_role(text)` | Supabase SQL Editor | Configured and callable |
| Temporary admin auth user | Supabase Auth | Configured and confirmed |
| Admin role row | `public.user_roles` | Configured — role `admin` |
| Admin password login | `TEMP_ADMIN_PASSWORD` / Supabase Auth | Configured — API + browser PASS |
| Admin password reset | Supabase SMTP / Resend secrets | Not proven |
| Email OTP delivery | Supabase SMTP / Resend secrets | Not proven |
| Phone OTP delivery | Fast2SMS + auth SMS hook secret | Not configured |
| WhatsApp business number | Business settings / env | Blank |
| Razorpay keys + webhook | Edge secrets | Not configured |
| Edge Function secrets | `supabase secrets set` | Not configured |

Not implemented in the project (do not treat as working integrations):

- maps/geolocation
- hCaptcha
- `ADMIN_EMAILS` allowlist
- browser upload for `package-media` / `booking-documents`

---

## Not Tested

- Invalid password rejection, rate-limit handling and password-reset delivery.
- Admin email-code fallback, invalid code rejection and resend.
- Expired-session handling and back/forward navigation.
- Normal-customer and non-admin authenticated access attempts to `/admin/*`.
- RLS behaviour under a real authenticated admin JWT (anon and service_role
  paths are covered by the 9 live smoke checks).
- All live CREATE / READ / UPDATE / DELETE flows.
- Form validation, success messages, loading/error/empty states in live data.
- Storage upload, preview, replace, delete and public image reflection.
- Edge Functions: booking create/update, notifications, retries, package admin.
- Booking workflow, payment integration and webhook handling.
- Enquiry workflow and notification delivery.
- Website data synchronization: Fleet, Home fares, Pricing, Booking selection,
  Vehicle Details, Gallery, Reviews, FAQs, Content.
- `/admin/reset-password` end-to-end (Supabase email delivery not proven).

---

## Admin Route Checklist

Authentication-gated routes are now reachable and were loaded in the browser at
1112x718 and at 1440/1024/768/390/320 px. The **Loads** column reflects UI
rendering only; CRUD and integration testing remains outstanding for the data
modules.

| Admin Page/Route | Login Required | Loads | CRUD Tested | Database Connected | Status |
|---|---|---|---|---|---|
| `/admin/login` | No — password + email-code sign-in | PASS (browser) | N/A | N/A | PASS |
| `/admin/reset-password` | No — recovery page | PASS (rendered) | N/A | N/A | NEEDS CONFIGURATION |
| `/admin` | Yes | PASS (browser) | N/A (dashboard) | PASS (live metrics) | PASS |
| `/admin/bookings` | Yes | PASS (browser) | NOT TESTED | NEEDS CONFIGURATION | NEEDS CONFIGURATION |
| `/admin/packages` | Yes | PASS (browser) | NOT TESTED | NEEDS CONFIGURATION | NEEDS CONFIGURATION |
| `/admin/destinations` | Yes | PASS (browser) | NOT TESTED | NEEDS CONFIGURATION | NEEDS CONFIGURATION |
| `/admin/customers` | Yes | PASS (browser) | NOT TESTED | NEEDS CONFIGURATION | NEEDS CONFIGURATION |
| `/admin/enquiries` | Yes | PASS (browser) | NOT TESTED | NEEDS CONFIGURATION | NEEDS CONFIGURATION |
| `/admin/payments` | Yes | PASS (browser) | NOT TESTED | NEEDS CONFIGURATION | NEEDS CONFIGURATION |
| `/admin/notifications` | Yes | PASS (browser) | NOT TESTED | NEEDS CONFIGURATION | NEEDS CONFIGURATION |
| `/admin/settings` | Yes | PASS (browser) | NOT TESTED | NEEDS CONFIGURATION | NEEDS CONFIGURATION |
| `/admin/trip-bookings` | Yes | PASS (browser) | NOT TESTED | NEEDS CONFIGURATION | NEEDS CONFIGURATION |
| `/admin/fleet` | Yes | PASS (browser) | NOT TESTED | NEEDS CONFIGURATION | NEEDS CONFIGURATION |
| `/admin/drivers` | Yes | PASS (browser) | NOT TESTED | NEEDS CONFIGURATION | NEEDS CONFIGURATION |
| `/admin/corporate` | Yes | PASS (browser) | NOT TESTED | NEEDS CONFIGURATION | NEEDS CONFIGURATION |
| `/admin/pricing` | Yes | PASS (browser) | NOT TESTED | NEEDS CONFIGURATION | NEEDS CONFIGURATION |
| `/admin/gallery` | Yes | PASS (browser) | NOT TESTED | NEEDS CONFIGURATION | NEEDS CONFIGURATION |
| `/admin/reviews` | Yes | PASS (browser) | NOT TESTED | NEEDS CONFIGURATION | NEEDS CONFIGURATION |
| `/admin/booking-services` | Yes | PASS (browser) | NOT TESTED | NEEDS CONFIGURATION | NEEDS CONFIGURATION |
| `/admin/content` | Yes | PASS (browser) | NOT TESTED | NEEDS CONFIGURATION | NEEDS CONFIGURATION |
| `/admin/faqs` | Yes | PASS (browser) | NOT TESTED | NEEDS CONFIGURATION | NEEDS CONFIGURATION |
| `/admin/home-fares` | Yes | PASS (browser) | NOT TESTED | NEEDS CONFIGURATION | NEEDS CONFIGURATION |
| `/admin/reports` | Yes | PASS (browser) | N/A (read-only) | NEEDS CONFIGURATION | NEEDS CONFIGURATION |

---

## Exact SQL Editor instructions

1. Open this exact URL:

   ```text
   https://supabase.com/dashboard/project/oqcuvyytcgwkhzwbdcbd/sql/new
   ```

2. Confirm the project ref shown in the dashboard is
   `oqcuvyytcgwkhzwbdcbd`. Do not use another project.

3. Open this file locally:

   ```text
   supabase/setup_database.sql
   ```

   Full local path:

   ```text
   C:\Users\Pratham Solanki\OneDrive\Desktop\Codes\Riddhi-travels\supabase\setup_database.sql
   ```

4. Select all content in that file and copy it.

5. In the Supabase SQL Editor, create a new query, paste the SQL, and set the
   query row-limit selector to **No limit**. A 100-row limit can cause DDL
   syntax failures.

6. Check before clicking **Run**:

   - The project ref is `oqcuvyytcgwkhzwbdcbd`.
   - The selector says **No limit**.
   - The pasted script starts with `-- setup_database.sql` and ends with
     `select count(*) as user_roles_rows_after_setup from public.user_roles;`.
   - Do **not** paste `scripts/sql/apply-all-migrations.sql`; it is superseded.
   - No service-role key, password or secret is present in the script.

7. Click **Run**. Expected final result is a single row:
   `user_roles_rows_after_setup = 0` on an empty new database. On a replay,
   existing rows are preserved, so the count may be higher.

8. What the script creates/updates:

   - Creates the 32 tables required by the website, booking flows and Admin
     Panel.
   - Creates required enums, helper functions, triggers, indexes, RLS policies,
     table grants, Storage bucket policies and starter configuration rows.
   - Replaces only project-named policies/triggers on replay; it does not drop
     tables, truncate tables or delete data.
   - It does not apply the optional SMS OTP hook or the destructive legacy
     WhatsApp cleanup.

9. Verify from the project root:

   ```bash
   npm run supabase:verify:schema
   ```

   All 32 tables, `public.grant_admin_role(text)` and the `fleet-media` bucket
   must PASS before admin testing.

10. Grant the temporary admin role:

    ```bash
    npm run admin:temp:create -- --email temporary-admin+test@example.com
    ```

11. Start the app and sign in at `/admin/login` using the real Supabase
    **email/password** form. If no password was configured, use the Email code
    fallback. Password reset is at `/admin/reset-password`.

12. After testing, remove the temporary account only with explicit confirmation:

    ```bash
    npm run admin:temp:remove -- --email temporary-admin+test@example.com --confirm-remove
    ```

13. Rotate the secret key that was shared in chat before using this project in
    production.
