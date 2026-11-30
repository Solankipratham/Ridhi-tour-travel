# Email OTP fix — Supabase dashboard steps

## What the live audit found

1. The project currently generates an **8-digit** email OTP, while the website verification UI only accepted 6 digits.
   - Verified by generating a real Supabase Auth link with the service-role key and inspecting only the token length. The token value was never printed.
   - The frontend has been updated to accept **6–8 digit** codes. Set the dashboard OTP length to **6** if you want the UI to show exactly six boxes.

2. New-user verification fails at the database layer with:

   ```text
   profile identity fields are immutable
   ```

   Supabase Auth updates `auth.users.email_confirmed_at` during OTP verification. `on_auth_user_updated` calls `sync_profile_verification()`, which updates `public.profiles`. `protect_profile_fields()` rejects that update because the SECURITY DEFINER function runs as the function owner, not `service_role`, so the auth update rolls back and no session is created.

   Fixed in `supabase/migrations/0017_fix_auth_otp_verification.sql` using a transaction-local trusted-sync flag. Client profile updates remain blocked.

3. The email template is dashboard-managed and cannot be read from this repository. Set the templates below so the actual token is visible in the email.

---

## Dashboard settings

Open: `https://supabase.com/dashboard/project/oqcuvyytcgwkhzwbdcbd/auth/providers`

### Authentication → Providers → Email

- **Enable Email provider:** ON
- **Confirm email:** ON
- **OTP length (`mailer_otp_length`):** set to **6** digits. The frontend accepts 6–8 digits so existing 8-digit codes keep working until this is changed.
- **OTP expiry (`mailer_otp_exp`):** 300–600 seconds is recommended.
- **Secure email change:** ON (the app now handles the second code sent to the old address).
- **Allow unverified email sign-ins:** OFF
- **Magic links:** enabled.
- **Allow new users to sign up:** ON
- **Send Email hook:** OFF unless intentionally configured. A custom hook can bypass native templates/SMTP and is a common reason the token never appears in the email.
- Do not disable rate limits or email confirmation to work around this issue.

### Authentication → URL Configuration

- **Site URL:** `http://localhost:5173` for local development; `https://riddhitravels.in` in production.
- Add these to **Redirect URLs** (wildcards are fine, but the exact URLs are required by `resetPasswordForEmail()`):

  ```text
  http://localhost:5173/verify-otp
  http://localhost:5173/admin/reset-password
  https://riddhitravels.in/verify-otp
  https://riddhitravels.in/admin/reset-password
  https://www.riddhitravels.in/verify-otp
  https://www.riddhitravels.in/admin/reset-password
  ```

  Optionally also add `http://localhost:5173/**`, `https://riddhitravels.in/**`, and `https://www.riddhitravels.in/**`.

### Authentication → Email / SMTP

- Use a verified SMTP provider (for example Resend) or Supabase's built-in SMTP.
- From address should be a verified sender such as:

  ```text
  Riddhi Tour & Travels <bookings@riddhitravels.in>
  ```

- Confirm the domain is verified in the email provider; otherwise Supabase may send but the message may be spam-filtered.
- `RESEND_API_KEY` in `.env.example` is for booking notification Edge Functions, **not** Supabase Auth SMTP. Auth SMTP must be configured separately in the dashboard.
- The local CLI key `[auth.external.smtp]` is legacy/documentary only; the hosted project must be checked in the dashboard.

---

## Email templates

Open: `https://supabase.com/dashboard/project/oqcuvyytcgwkhzwbdcbd/auth/templates`

The website now uses `signUp()` for new accounts (type `signup`), `signInWithOtp()` for existing email OTP login (type `email`), `resetPasswordForEmail()` for recovery, and `updateUser()` for identity linking. Configure these templates so each email contains the real `{{ .Token }}`.

### 1. Confirmation template (new account registration, type `signup`)

Subject:

```text
Your Riddhi Tour & Travels verification code
```

Body:

```html
<div style="font-family: Arial, sans-serif; color: #17324d; max-width: 560px; margin: auto;">
  <h2 style="color: #b8860b; margin-bottom: 8px;">Riddhi Tour & Travels</h2>
  <p>Hello,</p>
  <p>Use this one-time code to continue to your account:</p>
  <p style="margin: 24px 0;">
    <span style="display: inline-block; padding: 14px 22px; border-radius: 8px; background: #f5f1e8; font-size: 28px; font-weight: 700; letter-spacing: 6px;">
      {{ .Token }}
    </span>
  </p>
  <p>Enter this code on the website to verify your email.</p>
  <p>If you did not request this code, you can safely ignore this email.</p>
  <p style="color: #667085; font-size: 12px; margin-top: 28px;">
    Riddhi Tour & Travels — Ahmedabad, India
  </p>
</div>
```

Do **not** replace `{{ .Token }}` with `{{ .ConfirmationURL }}`; a link alone does not show the code in the email.

### 2. Magic Link template (existing email OTP login, type `email`)

Subject:

```text
Your Riddhi Tour & Travels sign-in code
```

Body:

```html
<div style="font-family: Arial, sans-serif; color: #17324d; max-width: 560px; margin: auto;">
  <h2 style="color: #b8860b; margin-bottom: 8px;">Riddhi Tour & Travels</h2>
  <p>Hello,</p>
  <p>Use this one-time code to sign in to your account:</p>
  <p style="margin: 24px 0;">
    <span style="display: inline-block; padding: 14px 22px; border-radius: 8px; background: #f5f1e8; font-size: 28px; font-weight: 700; letter-spacing: 6px;">
      {{ .Token }}
    </span>
  </p>
  <p>Enter this code on the website to continue.</p>
  <p>If you did not request this code, you can safely ignore this email.</p>
  <p style="color: #667085; font-size: 12px; margin-top: 28px;">
    Riddhi Tour & Travels — Ahmedabad, India
  </p>
</div>
```

### 3. Recovery template (forgot password)

Subject:

```text
Reset your Riddhi Tour & Travels password
```

Body:

```html
<div style="font-family: Arial, sans-serif; color: #17324d; max-width: 560px; margin: auto;">
  <h2 style="color: #b8860b; margin-bottom: 8px;">Riddhi Tour & Travels</h2>
  <p>Hello,</p>
  <p>Use this one-time code to reset your password:</p>
  <p style="margin: 24px 0;">
    <span style="display: inline-block; padding: 14px 22px; border-radius: 8px; background: #f5f1e8; font-size: 28px; font-weight: 700; letter-spacing: 6px;">
      {{ .Token }}
    </span>
  </p>
  <p>Enter the code on the website after requesting it, then choose a new password.</p>
  <p>Alternatively, <a href="{{ .ConfirmationURL }}">continue with the secure reset link</a>.</p>
  <p>The link is used by the Admin Panel reset page; the code is used by the customer OTP screen.</p>
  <p>If you did not request this code, you can safely ignore this email.</p>
  <p style="color: #667085; font-size: 12px; margin-top: 28px;">
    Riddhi Tour & Travels — Ahmedabad, India
  </p>
</div>
```

### 4. Email change template (Settings → link email)

With **Secure email change** ON, Supabase sends this code first to the new address and then to the current address. The app handles both steps; the same template is used for each.

Subject:

```text
Confirm your new Riddhi Tour & Travels email
```

Body:

```html
<div style="font-family: Arial, sans-serif; color: #17324d; max-width: 560px; margin: auto;">
  <h2 style="color: #b8860b; margin-bottom: 8px;">Riddhi Tour & Travels</h2>
  <p>Hello,</p>
  <p>Use this one-time code to confirm your new email address:</p>
  <p style="margin: 24px 0;">
    <span style="display: inline-block; padding: 14px 22px; border-radius: 8px; background: #f5f1e8; font-size: 28px; font-weight: 700; letter-spacing: 6px;">
      {{ .Token }}
    </span>
  </p>
  <p>If you did not request this change, secure your account immediately.</p>
</div>
```

---

## SQL to apply

Paste this file into the Supabase SQL Editor with **No limit** selected:

```text
supabase/fixes/apply-email-otp-fix.sql
```

It contains migrations 0016 and 0017. 0016 adds the missing `auth_identity_exists()` RPC; 0017 fixes the OTP verification rollback.

SQL Editor:

```text
https://supabase.com/dashboard/project/oqcuvyytcgwkhzwbdcbd/sql/new
```

After applying, run:

```bash
npm run check:otp
```

Set `VITE_SUPABASE_ANON_KEY` in the shell first. The check creates a temporary real Auth user, verifies a real Supabase OTP, and deletes the user. It never prints the OTP or access token.
