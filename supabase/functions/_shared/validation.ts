// ---------------------------------------------------------------------------
// _shared/validation.ts — Zod schemas for every Edge Function input.
// Nothing is trusted until it parses. Parsed output is the ONLY shape used
// downstream (prevents mass assignment / unexpected field injection).
// ---------------------------------------------------------------------------

import { z } from 'npm:zod@3';

export const indianPhone = z
  .string()
  .trim()
  .regex(/^\+91[6-9]\d{9}$/, 'Enter a valid Indian mobile number');

export const emailSchema = z.string().trim().toLowerCase().email().max(254);

export const bookingRefSchema = z
  .string()
  .regex(/^RT-\d{4}-\d{5,6}$/, 'Invalid booking reference');

export const uuidSchema = z.string().uuid();

// ---------------------------------------------------------------------------
// create-booking-order
// ---------------------------------------------------------------------------
export const createOrderSchema = z
  .object({
    packageId: uuidSchema,
    travelDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Invalid date'),
    returnDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Invalid date'),
    travellers: z.number().int().min(1).max(50),
    customerName: z.string().trim().min(2).max(120),
    phone: indianPhone,
    email: emailSchema,
    pickupLocation: z.string().trim().min(2).max(200),
    specialRequirements: z.string().max(1000).optional().default(''),
    notes: z.string().max(2000).optional().default(''),
    // NOTE: intentionally NO amount/currency/price fields. Amount is computed
    // server-side from public.packages. Any attempt to send one is stripped.
  })
  .strict();

export type CreateOrderInput = z.infer<typeof createOrderSchema>;

// ---------------------------------------------------------------------------
// verify-payment (checkout callback — never sufficient on its own)
// ---------------------------------------------------------------------------
export const verifyPaymentSchema = z
  .object({
    bookingId: uuidSchema,
    razorpay_order_id: z.string().regex(/^order_[A-Za-z0-9]+$/),
    razorpay_payment_id: z.string().regex(/^pay_[A-Za-z0-9]+$/),
    razorpay_signature: z.string().min(32).max(256).regex(/^[0-9a-fA-F]+$/),
  })
  .strict();

export type VerifyPaymentInput = z.infer<typeof verifyPaymentSchema>;

// ---------------------------------------------------------------------------
// admin-update-booking
// ---------------------------------------------------------------------------
export const allowedStatuses = [
  'awaiting_payment',
  'payment_failed',
  'paid',
  'confirmed',
  'cancelled',
  'completed',
  'refunded',
] as const;

export const adminUpdateBookingSchema = z
  .object({
    bookingId: uuidSchema,
    status: z.enum(allowedStatuses),
    reason: z.string().max(500).optional().default(''),
    /** Required for refund transitions; must reference an existing payment. */
    refundPaymentId: z.string().regex(/^pay_[A-Za-z0-9]+$/).optional(),
  })
  .strict();

export type AdminUpdateBookingInput = z.infer<typeof adminUpdateBookingSchema>;

// ---------------------------------------------------------------------------
// admin-manage-package
// ---------------------------------------------------------------------------
export const itineraryDaySchema = z
  .object({
    day: z.number().int().min(1).max(60),
    title: z.string().trim().min(1).max(120),
    details: z.string().trim().max(600),
  })
  .strict();

export const packagePayloadSchema = z
  .object({
    action: z.enum(['create', 'update', 'deactivate', 'delete']),
    packageId: uuidSchema.optional(),
    slug: z
      .string()
      .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Invalid slug')
      .optional(),
    title: z.string().trim().min(3).max(160).optional(),
    subtitle: z.string().max(200).optional().default(''),
    description: z.string().max(5000).optional().default(''),
    category: z.enum(['domestic', 'international']).optional(),
    destinationId: uuidSchema.optional().nullable(),
    priceInr: z.number().min(0).max(10_000_000).optional(),
    discountedPrice: z.number().min(0).max(10_000_000).nullable().optional(),
    durationDays: z.number().int().min(1).max(60).optional(),
    durationNights: z.number().int().min(0).max(59).optional(),
    minTravellers: z.number().int().min(1).optional(),
    maxTravellers: z.number().int().min(1).max(200).optional(),
    departureCities: z.array(z.string().max(80)).max(20).optional(),
    inclusions: z.array(z.string().max(200)).max(60).optional(),
    exclusions: z.array(z.string().max(200)).max(60).optional(),
    itinerary: z.array(itineraryDaySchema).max(60).optional(),
    imageUrl: z.string().url().max(500).nullable().optional(),
    gallery: z.array(z.string().url().max(500)).max(20).optional(),
    featured: z.boolean().optional(),
    active: z.boolean().optional(),
    sortOrder: z.number().int().min(0).max(100_000).optional(),
    metaTitle: z.string().max(70).nullable().optional(),
    metaDescription: z.string().max(160).nullable().optional(),
  })
  .strict();

export type PackagePayload = z.infer<typeof packagePayloadSchema>;

// ---------------------------------------------------------------------------
// send-booking-notification / retry-notification
// ---------------------------------------------------------------------------
export const notifySchema = z
  .object({
    bookingId: uuidSchema,
    type: z.enum([
      'booking_received',
      'payment_successful',
      'booking_confirmed',
      'booking_cancelled',
      'payment_receipt',
      'refund_update',
      'booking_update',
    ]),
    /** Force resend even if a log row already exists (admin only). */
    force: z.boolean().optional().default(false),
  })
  .strict();

export type NotifyInput = z.infer<typeof notifySchema>;

export const retrySchema = z
  .object({
    notificationId: uuidSchema,
  })
  .strict();

export type RetryInput = z.infer<typeof retrySchema>;

// ---------------------------------------------------------------------------
// Generic parse helper: returns typed data or throws a 400-safe error.
// ---------------------------------------------------------------------------
export class ValidationError extends Error {
  issues: string[];
  constructor(issues: string[]) {
    super('Validation failed');
    this.name = 'ValidationError';
    this.issues = issues;
  }
}

export function parseOrThrow<T extends z.ZodTypeAny>(schema: T, data: unknown): z.infer<T> {
  const result = schema.safeParse(data);
  if (!result.success) {
    const issues = result.error.issues.map((i) => `${i.path.join('.') || 'payload'}: ${i.message}`);
    throw new ValidationError(issues);
  }
  return result.data;
}

/** Strip unknown keys — second line of defense against mass assignment. */
export function pickAllowed<T extends object>(input: T, allowed: Array<keyof T>): Partial<T> {
  const out: Partial<T> = {};
  for (const key of allowed) {
    // Own-property check only: a polluted prototype must never contribute
    // values to a row we are about to write.
    if (Object.prototype.hasOwnProperty.call(input, key) && input[key] !== undefined) out[key] = input[key];
  }
  return out;
}
