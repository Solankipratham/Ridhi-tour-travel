// ---------------------------------------------------------------------------
// admin-manage-package — CRUD for tour packages, admin-only.
//
// Security:
//   * JWT verified, role read from the database
//   * strict Zod schema (.strict() rejects unknown fields — no mass assignment)
//   * slug uniqueness enforced by the DB
//   * delete is refused when bookings reference the package (soft delete
//     via `active = false` is the recommended path)
//   * all mutations are audit-logged
// ---------------------------------------------------------------------------

import { handleCors, errorResponse, jsonResponse } from '../_shared/cors.ts';
import { requireAdmin, AuthError, serviceClient } from '../_shared/auth.ts';
import { parseOrThrow, packagePayloadSchema, ValidationError } from '../_shared/validation.ts';
import { logger } from '../_shared/log.ts';

const SCOPE = 'admin-manage-package';

/** DB column mapping — never pass client keys straight to PostgREST. */
const COLUMN_MAP: Record<string, string> = {
  slug: 'slug',
  title: 'title',
  subtitle: 'subtitle',
  description: 'description',
  category: 'category',
  destinationId: 'destination_id',
  priceInr: 'price_inr',
  discountedPrice: 'discounted_price',
  durationDays: 'duration_days',
  durationNights: 'duration_nights',
  minTravellers: 'min_travellers',
  maxTravellers: 'max_travellers',
  departureCities: 'departure_cities',
  inclusions: 'inclusions',
  exclusions: 'exclusions',
  itinerary: 'itinerary',
  imageUrl: 'image_url',
  gallery: 'gallery',
  featured: 'featured',
  active: 'active',
  sortOrder: 'sort_order',
  metaTitle: 'meta_title',
  metaDescription: 'meta_description',
};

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
    const input = parseOrThrow(packagePayloadSchema, body);

    const svc = serviceClient();

    // --- build a whitelisted row from the mapped columns only ---
    const row: Record<string, unknown> = {};
    for (const [clientKey, column] of Object.entries(COLUMN_MAP)) {
      const value = (input as Record<string, unknown>)[clientKey];
      if (value !== undefined) row[column] = value;
    }

    if (input.action === 'create') {
      if (!input.slug || input.title === undefined || input.priceInr === undefined ||
          input.durationDays === undefined || input.category === undefined) {
        return errorResponse('slug, title, priceInr, durationDays and category are required for create', 400, origin, 'missing_fields');
      }
      if (input.discountedPrice !== undefined && input.discountedPrice !== null &&
          input.priceInr !== undefined && input.discountedPrice > input.priceInr) {
        return errorResponse('Discounted price cannot exceed the base price', 400, origin, 'invalid_price');
      }

      const { data, error } = await svc
        .from('packages')
        .insert(row)
        .select('id, slug, title')
        .single();

      if (error) {
        if (error.code === '23505') return errorResponse('That slug already exists', 409, origin, 'duplicate_slug');
        logger.error(SCOPE, 'create failed', { err: error.message });
        return errorResponse('Unable to create package', 500, origin, 'create_failed');
      }

      await audit(svc, ctx.user.id, ctx.role, 'package.created', data.id, { slug: data.slug });
      return jsonResponse({ ok: true, action: 'create', package: data }, 201, origin);
    }

    if (!input.packageId) {
      return errorResponse('packageId is required', 400, origin, 'missing_package_id');
    }

    if (input.action === 'update') {
      if (input.discountedPrice !== null && input.discountedPrice !== undefined &&
          input.priceInr !== undefined && input.discountedPrice > input.priceInr) {
        return errorResponse('Discounted price cannot exceed the base price', 400, origin, 'invalid_price');
      }

      const { data, error } = await svc
        .from('packages')
        .update(row)
        .eq('id', input.packageId)
        .select('id, slug, title, active')
        .maybeSingle();

      if (error) {
        if (error.code === '23505') return errorResponse('That slug already exists', 409, origin, 'duplicate_slug');
        logger.error(SCOPE, 'update failed', { err: error.message });
        return errorResponse('Unable to update package', 500, origin, 'update_failed');
      }
      if (!data) return errorResponse('Package not found', 404, origin, 'not_found');

      await audit(svc, ctx.user.id, ctx.role, 'package.updated', data.id, { fields: Object.keys(row) });
      return jsonResponse({ ok: true, action: 'update', package: data }, 200, origin);
    }

    if (input.action === 'deactivate') {
      // Soft delete — always safe, keeps booking FKs intact.
      const { data, error } = await svc
        .from('packages')
        .update({ active: false, featured: false })
        .eq('id', input.packageId)
        .select('id, slug, active')
        .maybeSingle();

      if (error || !data) return errorResponse('Package not found', 404, origin, 'not_found');

      await audit(svc, ctx.user.id, ctx.role, 'package.deactivated', data.id, { slug: data.slug });
      return jsonResponse({ ok: true, action: 'deactivate', package: data }, 200, origin);
    }

    // action === 'delete' — refuse if any booking references it.
    const { count } = await svc
      .from('bookings')
      .select('id', { count: 'exact', head: true })
      .eq('package_id', input.packageId);

    if ((count ?? 0) > 0) {
      return errorResponse(
        'This package has bookings and cannot be deleted. Deactivate it instead.',
        409,
        origin,
        'has_bookings',
      );
    }

    const { error: delError } = await svc.from('packages').delete().eq('id', input.packageId);
    if (delError) {
      logger.error(SCOPE, 'delete failed', { err: delError.message });
      return errorResponse('Unable to delete package', 500, origin, 'delete_failed');
    }

    await audit(svc, ctx.user.id, ctx.role, 'package.deleted', input.packageId, {});
    return jsonResponse({ ok: true, action: 'delete' }, 200, origin);
  } catch (err) {
    if (err instanceof ValidationError) {
      return errorResponse(err.issues[0] ?? 'Validation failed', 400, origin, 'validation_failed');
    }
    if (err instanceof AuthError) {
      return errorResponse(err.message, err.status, origin, 'unauthorized');
    }
    logger.error(SCOPE, 'unhandled error', { err: (err as Error).message });
    return errorResponse('Something went wrong', 500, origin, 'internal_error');
  }
});

async function audit(
  svc: ReturnType<typeof serviceClient>,
  actorId: string,
  role: string,
  action: string,
  entityId: string,
  metadata: Record<string, unknown>,
): Promise<void> {
  await svc.from('audit_logs').insert({
    actor_id: actorId,
    actor_role: role,
    action,
    entity_type: 'package',
    entity_id: entityId,
    metadata,
  });
}
