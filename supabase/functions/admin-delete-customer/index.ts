// ---------------------------------------------------------------------------
// admin-delete-customer — permanent customer account deletion.
//
// Deletes the Supabase Auth identity, which cascades public.profiles,
// public.user_roles and public.user_activity. Booking/enquiry history is kept
// and detached (bookings.user_id -> NULL, see 0026_customer_deletion.sql), so
// the same email address and phone number become available for a brand-new
// registration.
//
// Security:
//   * JWT verified and role read from the database (requireAdmin)
//   * strict Zod schema rejects unknown fields
//   * self-deletion and admin/support accounts are blocked
//   * the service-role key never leaves the server
//   * the action is written to audit_logs
// ---------------------------------------------------------------------------

import { handleCors, errorResponse, jsonResponse } from '../_shared/cors.ts';
import { requireAdmin, AuthError, serviceClient } from '../_shared/auth.ts';
import {
  parseOrThrow,
  adminDeleteCustomerSchema,
  ValidationError,
} from '../_shared/validation.ts';
import { logger } from '../_shared/log.ts';

const SCOPE = 'admin-delete-customer';

const PROTECTED_ROLES = new Set(['support', 'admin', 'super_admin']);

function normalisePhone(value: unknown): string | null {
  const digits = String(value ?? '').replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) return `+${digits}`;
  if (digits.length === 10 && /^[6-9]\d{9}$/.test(digits)) return `+91${digits}`;
  return null;
}

async function countForUser(
  svc: ReturnType<typeof serviceClient>,
  table: 'bookings' | 'trip_bookings' | 'enquiries',
  userId: string,
): Promise<number | null> {
  const { count, error } = await svc
    .from(table)
    .select('id', { count: 'exact', head: true })
    .eq('user_id', userId);
  if (error) return null;
  return count ?? 0;
}

Deno.serve(async (req: Request) => {
  const cors = handleCors(req);
  if (cors) return cors;
  const origin = req.headers.get('Origin');

  if (req.method !== 'POST') return errorResponse('Method not allowed', 405, origin);

  try {
    const ctx = await requireAdmin(req, { allow: ['admin', 'super_admin'] });

    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return errorResponse('Malformed JSON', 400, origin, 'malformed_json');
    }

    const { userId } = parseOrThrow(adminDeleteCustomerSchema, body);

    if (userId === ctx.user.id) {
      return errorResponse(
        'You cannot permanently delete the account you are signed in with.',
        400,
        origin,
        'self_delete_blocked',
      );
    }

    const svc = serviceClient();

    const { data: target, error: targetError } = await svc.auth.admin.getUserById(userId);
    if (targetError || !target.user) {
      const notFound =
        targetError?.status === 404 ||
        /not found|user not found/i.test(String(targetError?.message ?? ''));
      if (!notFound && targetError) {
        logger.error(SCOPE, 'target lookup failed', { code: targetError.code ?? null });
        return errorResponse('Could not load that customer. Please try again.', 502, origin, 'lookup_failed');
      }
      return errorResponse('That customer account no longer exists.', 404, origin, 'not_found');
    }

    const targetEmail = (target.user.email ?? '').trim().toLowerCase();
    const metadataPhone =
      target.user.user_metadata && typeof target.user.user_metadata.phone === 'string'
        ? target.user.user_metadata.phone
        : '';
    const targetPhone = normalisePhone(target.user.phone ?? metadataPhone);

    // Admin/support accounts must never be removed through the customer screen.
    const { data: roleRows, error: roleError } = await svc
      .from('user_roles')
      .select('role')
      .eq('user_id', userId);
    if (roleError) {
      logger.error(SCOPE, 'role lookup failed', { code: roleError.code ?? null });
      return errorResponse('Could not verify this account. Please try again.', 500, origin, 'role_lookup_failed');
    }

    const roles = (roleRows ?? []).map((row) => String(row.role));
    const configuredAdminEmail = (Deno.env.get('ADMIN_EMAIL') ?? '').trim().toLowerCase();
    const isConfiguredAdmin =
      configuredAdminEmail.length > 0 && targetEmail.length > 0 && targetEmail === configuredAdminEmail;

    if (isConfiguredAdmin || roles.some((role) => PROTECTED_ROLES.has(role))) {
      return errorResponse(
        'Administrator and support accounts cannot be deleted from the customer screen.',
        403,
        origin,
        'protected_account',
      );
    }

    const [bookings, tripBookings, enquiries] = await Promise.all([
      countForUser(svc, 'bookings', userId),
      countForUser(svc, 'trip_bookings', userId),
      countForUser(svc, 'enquiries', userId),
    ]);

    // Any pending registration using this identity must not hold the email or
    // its resend cooldown after the account is gone.
    if (targetEmail) {
      const { error } = await svc
        .from('customer_registration_otps')
        .delete()
        .eq('email', targetEmail);
      if (error) logger.warn(SCOPE, 'pending otp cleanup failed', { code: error.code ?? null });
    }
    if (targetPhone) {
      const { error } = await svc
        .from('customer_registration_otps')
        .delete()
        .eq('phone', targetPhone);
      if (error) logger.warn(SCOPE, 'pending otp phone cleanup failed', { code: error.code ?? null });
    }

    // Deleting the Auth identity is the operation that actually frees the
    // email/phone. Cascades remove profiles, roles and user activity; the
    // 0026 migration detaches bookings instead of blocking the delete.
    const { error: deleteError } = await svc.auth.admin.deleteUser(userId);
    if (deleteError) {
      const code = String(deleteError.code ?? '');
      logger.error(SCOPE, 'auth user deletion failed', { code: code || null });
      if (code === '23503') {
        return errorResponse(
          'This customer still has linked records that block deletion. Apply the latest database migration and try again.',
          409,
          origin,
          'dependent_records',
        );
      }
      return errorResponse(
        'The customer could not be deleted. Please try again or contact support.',
        502,
        origin,
        'delete_failed',
      );
    }

    const { error: auditError } = await svc.from('audit_logs').insert({
      actor_id: ctx.user.id,
      actor_role: ctx.role,
      action: 'customer.deleted',
      entity_type: 'user',
      entity_id: userId,
      metadata: {
        email: targetEmail || null,
        phone: targetPhone,
        bookings,
        tripBookings,
        enquiries,
      },
    });
    if (auditError) logger.warn(SCOPE, 'audit write failed', { code: auditError.code ?? null });

    logger.info(SCOPE, 'customer deleted', { userId });
    return jsonResponse({ ok: true, userId }, 200, origin);
  } catch (err) {
    if (err instanceof ValidationError) {
      return errorResponse(err.issues[0] ?? 'Validation failed', 400, origin, 'validation_failed');
    }
    if (err instanceof AuthError) {
      return errorResponse(err.message, err.status, origin, 'unauthorized');
    }
    logger.error(SCOPE, 'unhandled error', { err: (err as Error).name });
    return errorResponse('Something went wrong', 500, origin, 'internal_error');
  }
});
