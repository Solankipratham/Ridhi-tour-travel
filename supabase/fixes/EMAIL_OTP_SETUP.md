# Email OTP + branded auth email setup — Supabase dashboard steps

## What the live audit found

1. The project originally generated an **8-digit** email OTP, while the website verification UI only accepted 6 digits.
   - Verified by generating a real Supabase Auth link with the service-role key and inspecting only the token length. The token value was never printed.
   - The frontend accepts **6–8 digit** codes. Set the dashboard OTP length to **6** to match the UI exactly.

2. New-user verification used to fail at the database layer with:

   ```text
   profile identity fields are immutable
   ```

   Supabase Auth updates `auth.users.email_confirmed_at` during OTP verification. `on_auth_user_updated` calls `sync_profile_verification()`, which updates `public.profiles`. `protect_profile_fields()` rejected that update because the SECURITY DEFINER function ran as the function owner, not `service_role`, so the auth update rolled back and no session was created.

   Fixed in `supabase/migrations/0017_fix_auth_otp_verification.sql` using a transaction-local trusted-sync flag. Client profile updates remain blocked.

3. The email templates are dashboard-managed and cannot be read from this repository — they are now **defined in code** and pushed with a script (see [Email templates](#email-templates) below).

---

## Which sending path is active (read this first)

Riddhi has **two** ways to deliver auth email. Only one may be active:

| Path | What it does | State |
| --- | --- | --- |
| **A. Native Supabase Auth SMTP + dashboard templates** | Supabase Auth generates the OTP/link and sends it through the project's SMTP (Resend) using the 13 branded templates below. | **Primary — keep this ON.** |
| **B. `send-auth-email` HTTP hook** | Supabase Auth POSTs the OTP/link to the Edge Function, which sends it via Resend with the shared `renderEmail()` system and writes `email_delivery_logs` rows. | **OFF by default** (dashboard → Authentication → Providers → Email → *Send Email hook*). |

Rules:

- If the hook is **OFF** (default), path A is used and the dashboard templates below are what customers actually receive.
- If the hook is **ON**, Supabase Auth does **not** send its own mail — path B replaces it entirely for auth actions. The dashboard templates then apply only to flows the hook does not cover. Never enable the hook expecting "both" to send.
- Path B supports every action type (`signup`, `invite`, `magiclink`, `recovery`, `email`, `email_change`, `reauthentication`, all 7 `*_notification` security mails, and both MFA notifications), renders them token-less where required, and logs them — so switching later is a one-toggle change, not a rewrite.
- Booking/enquiry/invoice/trip-reminder emails are unrelated to this toggle: they always go through their own Edge Functions.

---

## Dashboard settings

Open: `https://supabase.com/dashboard/project/oqcuvyytcgwkhzwbdcbd/auth/providers`

### Authentication → Providers → Email

- **Enable Email provider:** ON
- **Confirm email:** ON
- **OTP length (`mailer_otp_length`):** **6** digits.
- **OTP expiry (`mailer_otp_exp`):** 300–600 seconds recommended.
- **Secure email change:** ON (the app handles the second code sent to the old address).
- **Allow unverified email sign-ins:** OFF
- **Magic links:** enabled.
- **Allow new users to sign up:** ON
- **Send Email hook:** **OFF** (see [Which sending path is active](#which-sending-path-is-active-read-this-first)).
- Do not disable rate limits or email confirmation to work around issues.

### Authentication → URL Configuration

- **Site URL:** `http://localhost:5173` for local development; `https://riddhitravels.in` in production.
- Add these to **Redirect URLs** (they mirror `supabase/config.toml`):

  ```text
  http://localhost:5173/verify-otp
  http://localhost:5173/admin/reset-password
  http://localhost:5173/forgot-password
  http://localhost:5173/reset-password
  http://localhost:5173/accept-invitation
  https://riddhitravels.in/verify-otp
  https://riddhitravels.in/admin/reset-password
  https://riddhitravels.in/forgot-password
  https://riddhitravels.in/reset-password
  https://riddhitravels.in/accept-invitation
  https://www.riddhitravels.in/verify-otp
  https://www.riddhitravels.in/admin/reset-password
  https://www.riddhitravels.in/forgot-password
  https://www.riddhitravels.in/reset-password
  https://www.riddhitravels.in/accept-invitation
  ```

  Optionally also add `http://localhost:5173/**`, `https://riddhitravels.in/**`, and `https://www.riddhitravels.in/**`.

  Route purpose:

  - `/verify-otp` — signup, login and recovery OTP entry (existing flow).
  - `/forgot-password` → `/reset-password` — dedicated customer password-reset flow.
  - `/accept-invitation` — landing page for admin invitation links (invitee sets their own password; no role is ever assigned from the link).

### Authentication → Email / SMTP

- SMTP is already configured with Resend for this project (user-managed). The sending domain is **temporary** — when the final domain is verified, update SMTP in the dashboard only; no code changes are needed (templates reference `riddhitravels.in` links, not the SMTP envelope sender).
- From address should be a verified sender such as:

  ```text
  Riddhi Tour & Travels <bookings@riddhitravels.in>
  ```

- `RESEND_API_KEY` in `.env.example` is for booking/admin notification Edge Functions, **not** Supabase Auth SMTP. Auth SMTP is configured separately in the dashboard.
- No secret (SMTP password, Resend key, service-role key) lives in this repository.

---

## Email templates

The 13 branded templates (6 authentication + 7 security notifications) live in code:

```text
scripts/auth-email-templates.mjs    # single shared brand shell + all 13 bodies/subjects
scripts/apply-auth-email-templates.mjs  # Management API applier
```

Design: navy `#0a1729` header with the real site logo (`https://riddhitravels.in/RIddhi-tour-travel.png`, public HTTPS) on a white chip, gold `#c9962f` accents, white card on `#f3f6fb`, inline-styled table layout — the same design system the Edge Function emails use.

### Applying them

```bash
# Preview (no token required, no network calls)
npm run auth:templates:dry

# Apply — token is read from the environment at runtime and never printed/committed
export SUPABASE_ACCESS_TOKEN="your-personal-access-token"   # https://supabase.com/dashboard/account/tokens
npm run auth:templates
```

PowerShell:

```powershell
$env:SUPABASE_ACCESS_TOKEN = "your-personal-access-token"
npm run auth:templates
```

The script PATCHes `https://api.supabase.com/v1/projects/oqcuvyytcgwkhzwbdcbd/config/auth` with 33 keys (13 subjects + 13 bodies + 7 notification-enable flags). Use `PROJECT_REF=...` to target another project.

### What gets configured

**Authentication emails (6):**

1. **Confirm signup** — 6-digit `{{ .Token }}` (type `signup`). A link alone is not enough: the UI shows code boxes.
2. **Magic link / OTP** — 6-digit `{{ .Token }}` (type `email`). Same reason as above.
3. **Invite user** — `{{ .ConfirmationURL }}` button landing on `/accept-invitation`.
4. **Change email address** — `{{ .Token }}` + `{{ .NewEmail }}`; secure email change sends a second code to the old address (same template).
5. **Reset password (recovery)** — `{{ .Token }}` for the customer OTP screen **and** the `{{ .ConfirmationURL }}` link (used by `/reset-password` and the admin panel reset page).
6. **Reauthentication** — `{{ .Token }}` (type `reauthentication`), requested from the Security centre.

**Security notifications (7, token-less):**

7. Password changed 8. Email address changed (`{{ .OldEmail }}` → `{{ .Email }}`)
9. Phone number changed (`{{ .OldPhone }}` → `{{ .Phone }}`)
10. Sign-in method linked (`{{ .Provider }}`)
11. Sign-in method removed (`{{ .Provider }}`)
12. Verification method added (`{{ .FactorType }}`)
13. Verification method removed (`{{ .FactorType }}`)

All seven are **enabled** by the script (`mailer_notifications_*_enabled: true`). Supabase only sends them when enabled.

Manual edits in the dashboard are still possible, but the script is the source of truth — re-running it overwrites manual changes.

---

## SQL to apply

Paste this file into the Supabase SQL Editor with **No limit** selected:

```text
supabase/fixes/apply-email-otp-fix.sql
```

It contains migrations 0016 and 0017. 0016 adds the missing `auth_identity_exists()` RPC; 0017 fixes the OTP verification rollback.

This delivery also applies (in order, via `supabase db push` or the SQL Editor):

```text
supabase/migrations/0022_invite_security_activity.sql        # invite/security activity events + email types
supabase/migrations/0023_reviews_public_insert_grant.sql     # public review submissions for logged-out visitors
```

SQL Editor:

```text
https://supabase.com/dashboard/project/oqcuvyytcgwkhzwbdcbd/sql/new
```

After applying, run:

```bash
npm run check:otp
```

Set `VITE_SUPABASE_ANON_KEY` in the shell first. The check creates a temporary real Auth user, verifies a real Supabase OTP, and deletes the user. It never prints the OTP or access token.

---

## End-to-end test checklist

1. **Signup OTP** — register a new address; the email arrives branded with a 6-digit code; `/verify-otp` accepts it; a `signup_otp` row appears in Admin → Email logs (when the hook is on) or Supabase Auth logs (native path).
2. **Login OTP** — request a sign-in code; entering it signs the user in (never creates an account).
3. **Forgot password** — `/forgot-password` → code → `/verify-otp` → new password; then sign in with it.
4. **Invite** — Admin → Users → *Invite user*; the invitee opens `/accept-invitation`, sets their own password, and an `invite_sent` / `invitation_accepted` activity pair appears.
5. **Change email** — Account → Change email; codes go to both addresses (secure email change ON).
6. **Reauthentication** — Account → Security centre → send code → verify → change password.
7. **Security notifications** — change a password from the Security centre; the "password changed" mail arrives with no code in it.
8. **Booking/enquiry/review automation** — submit a booking, an enquiry and a review; customer + admin mails arrive and appear in Admin → Email logs with Indian timestamps (`DD MMM YYYY, hh:mm AM/PM`).
