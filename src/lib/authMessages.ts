/**
 * Exact customer-facing auth copy.
 *
 * These strings are shared by the login screen and the auth context so the
 * "account missing" state can never drift between the two layers. A missing
 * account is reported explicitly — login never silently creates one.
 */
export const NO_ACCOUNT_EMAIL_MESSAGE =
  'No account found with this email. Please create an account first.';
export const NO_ACCOUNT_PHONE_MESSAGE =
  'No account found with this mobile number. Please create an account first.';
