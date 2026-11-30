# Temporary Admin Access — Safe Development Setup

This project has **no default admin credentials** and no frontend bypass. The
temporary account is a real Supabase Auth user with a real database-assigned
`admin` role. It is created and removed by Node-only scripts using the
service-role key outside the React bundle.

## Important: login method

`/admin/login` now implements **real Supabase email/password login** with an
email-code fallback. No fake credentials or frontend bypass exist.

To use password login, set `TEMP_ADMIN_PASSWORD` in `.env.server.local` or the
shell before running the create script. The password is sent only to the
server-side Supabase Auth Admin API; it is never printed, generated in source
code or exposed to the browser.

If no password is supplied, the account can still sign in through the Email
code tab. That requires email OTP delivery through Supabase SMTP/Resend.

## 1. Apply the database setup

Open this exact SQL Editor URL:

```text
https://supabase.com/dashboard/project/oqcuvyytcgwkhzwbdcbd/sql/new
```

Copy the full contents of `supabase/setup_database.sql`, select **No limit** in
the SQL Editor row-limit control, verify the project ref is
`oqcuvyytcgwkhzwbdcbd`, then click **Run**.

`supabase/setup_database.sql` is the consolidated replay-safe setup file for
the current website and Admin Panel. It contains the needed parts of migrations
`0001`–`0015`, including:

- `0007_admin_bootstrap.sql` — the service-role-only `public.grant_admin_role(text)`.
- `0015_deterministic_admin_role.sql` — highest-role resolution when a user has both `customer` and `admin` rows.

It excludes the optional SMS OTP hook and the destructive legacy WhatsApp
cleanup. It uses `CREATE TABLE IF NOT EXISTS`, additive columns, replay-safe
policies/triggers and seed-only inserts; it does not drop tables, truncate or
delete data.

Do not use `scripts/sql/apply-all-migrations.sql`; that raw concatenation is
superseded by `supabase/setup_database.sql`.

## 2. Configure server-only values

Browser values go in gitignored `.env.local`:

```dotenv
VITE_SUPABASE_URL=https://your-project-ref.supabase.co
VITE_SUPABASE_ANON_KEY=your-publishable-key
```

New Supabase projects issue `sb_publishable_...` and `sb_secret_...` keys. Put
the publishable key in `VITE_SUPABASE_ANON_KEY` because that is the variable
name the existing client reads.

Server values go in the shell, or in a gitignored `.env.server.local` file:

```dotenv
SUPABASE_URL=https://your-project-ref.supabase.co
SUPABASE_SERVICE_ROLE_KEY=your-secret-key
TEMP_ADMIN_EMAIL=temporary-admin+testing@example.com
TEMP_ADMIN_FULL_NAME=Temporary Admin
TEMP_ADMIN_PASSWORD=choose-a-long-unique-password
```

Never use `VITE_SUPABASE_SERVICE_ROLE_KEY` or put a secret key in `.env.local`,
React source, Vercel client env vars or public configuration.

Run the read-only connectivity check first:

```bash
npm run supabase:verify
```

## 3. Create the temporary admin

```bash
npm run admin:temp:create
# or
npm run admin:temp:create -- --email temporary-admin+testing@example.com
```

The script:

1. Creates (or reuses) a real Supabase Auth user with confirmed email.
2. Calls the existing `public.grant_admin_role()` RPC as `service_role`.
3. Removes the trigger-created `customer`/`support` rows for that user so the
   account has one clear `admin` role.
4. Verifies the role from `public.user_roles`.
5. Prints the email and user ID only. It never prints a password or secret.

It refuses to modify an existing privileged/permanent admin account.

## 4. Sign in

Open `/admin/login`. Choose **Password** and enter the temporary email plus the
password from `TEMP_ADMIN_PASSWORD`. If no password was set, choose **Email
code** and complete the six-digit OTP.

After a real Supabase session is created, `RequireAdmin` reads
`public.user_roles`; `admin` and `super_admin` are accepted. `support` is not
accepted. Password reset is available at `/admin/reset-password`.

## 5. Remove after explicit confirmation

Do not run this until testing is complete and you explicitly want deletion:

```bash
npm run admin:temp:remove -- --email temporary-admin+testing@example.com --confirm-remove
```

The removal script:

- requires explicit `--confirm-remove`;
- refuses users not marked `temporary_admin` by the setup script;
- refuses users that own bookings;
- deletes the auth user; `profiles` and `user_roles` cascade via existing FKs.

## Security properties

- RLS policies are unchanged.
- No `INSERT/UPDATE/DELETE` policy for `user_roles` was added for clients.
- The service-role key is used only in Node scripts and Edge Functions.
- No credentials are hardcoded in React components or committed files.
- Role reads prefer `super_admin → admin → support → customer` in the client,
  Edge authorization and `public.current_role_name()`.
