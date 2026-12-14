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
// Transactional email functions
// ---------------------------------------------------------------------------
export const emailTypeSchema = z.enum([
  'signup_otp',
  'welcome',
  'password_reset',
  'security_alert',
  'booking_request_received',
  'booking_received',
  'booking_confirmed',
  'booking_updated',
  'booking_cancelled',
  'enquiry_received',
  'enquiry_reply',
  'invoice',
  'trip_reminder',
  'admin_new_user',
  'admin_new_booking',
  'admin_new_enquiry',
]);

export const authEmailActionSchema = z.enum([
  'signup',
  'invite',
  'magiclink',
  'recovery',
  'email',
  'email_change',
  'reauthentication',
  'password_changed_notification',
  'email_changed_notification',
  'phone_changed_notification',
  'identity_linked_notification',
  'identity_unlinked_notification',
  // MFA security notifications (Supabase Auth sends these when enabled).
  'mfa_factor_enrolled_notification',
  'mfa_factor_unenrolled_notification',
]);

// ---------------------------------------------------------------------------
// customer-registration (unauthenticated OTP-first signup)
// ---------------------------------------------------------------------------
export const customerRegistrationRequestSchema = z
  .object({
    action: z.literal('request'),
    fullName: z.string().trim().min(2).max(120),
    email: emailSchema,
    phone: indianPhone,
    notificationPref: z.enum(['sms', 'email', 'both']).default('email'),
  })
  .strict();

export const customerRegistrationVerifySchema = z
  .object({
    action: z.literal('verify'),
    email: emailSchema,
    token: z.string().trim().regex(/^\d{6}$/, 'Enter the 6-digit code'),
    /** Submitted only after the OTP is verified; never persisted server-side. */
    password: z.string().min(8).max(72),
  })
  .strict();

export const customerRegistrationSchema = z.discriminatedUnion('action', [
  customerRegistrationRequestSchema,
  customerRegistrationVerifySchema,
]);

export type CustomerRegistrationRequestInput = z.infer<typeof customerRegistrationRequestSchema>;
export type CustomerRegistrationVerifyInput = z.infer<typeof customerRegistrationVerifySchema>;

// ---------------------------------------------------------------------------
// admin-invite-user
// ---------------------------------------------------------------------------
export const adminInviteUserSchema = z
  .object({
    email: emailSchema,
    /**
     * Optional display name carried into auth metadata + profile seed.
     * Blank (or omitted) is allowed — the admin UI sends '' when no name is
     * typed — but a non-blank name must be 2–120 chars.
     */
    fullName: z
      .string()
      .trim()
      .max(120)
      .refine((v) => v.length === 0 || v.length >= 2, {
        message: 'fullName must be at least 2 characters when provided',
      })
      .optional()
      .default(''),
    /** Optional personal note included in the invite email copy. */
    message: z.string().trim().max(500).optional().default(''),
  })
  .strict();

export type AdminInviteUserInput = z.infer<typeof adminInviteUserSchema>;

// ---------------------------------------------------------------------------
// admin-delete-customer (permanent account + Auth identity removal)
// ---------------------------------------------------------------------------
export const adminDeleteCustomerSchema = z
  .object({
    userId: uuidSchema,
  })
  .strict();

export type AdminDeleteCustomerInput = z.infer<typeof adminDeleteCustomerSchema>;

export const sendWelcomeEmailSchema = z
  .object({
    /** Display name is optional: the profile/auth name is the trusted source. */
    name: z.string().trim().min(2).max(120).optional(),
  })
  .strict();

export const sendBookingEmailSchema = z
  .object({
    bookingId: uuidSchema,
    /** Package bookings are the default; ground bookings use `trip`. */
    bookingSource: z.enum(['package', 'trip']).optional().default('package'),
    eventType: z.enum([
      'booking_request_received',
      'booking_confirmed',
      'booking_updated',
      'booking_cancelled',
      'invoice',
    ]),
    /** Stable idempotency id supplied by the caller for repeated updates. */
    eventId: uuidSchema.optional(),
    force: z.boolean().optional().default(false),
  })
  .strict();

export const sendTripBookingEmailSchema = z
  .object({
    bookingId: uuidSchema,
    eventType: z.enum([
      'booking_request_received',
      'booking_confirmed',
      'booking_updated',
      'booking_cancelled',
      'trip_reminder',
      'invoice',
    ]),
    eventId: uuidSchema.optional(),
    message: z.string().trim().max(1000).optional(),
    force: z.boolean().optional().default(false),
  })
  .strict();

export const sendQueryEmailSchema = z
  .object({
    enquiryId: uuidSchema,
    eventType: z.enum(['enquiry_received', 'enquiry_reply']),
    /** Admin reply body; required only for enquiry_reply. */
    reply: z.string().trim().min(1).max(2000).optional(),
    force: z.boolean().optional().default(false),
  })
  .strict()
  .refine((data) => data.eventType !== 'enquiry_reply' || Boolean(data.reply), {
    path: ['reply'],
    message: 'reply is required for enquiry_reply',
  });

export const sendAdminNotificationSchema = z
  .object({
    eventType: z.enum(['admin_new_user', 'admin_new_booking', 'admin_new_enquiry', 'admin_new_review']),
    userId: uuidSchema.optional(),
    bookingId: uuidSchema.optional(),
    tripBookingId: uuidSchema.optional(),
    enquiryId: uuidSchema.optional(),
    reviewId: uuidSchema.optional(),
    eventId: uuidSchema.optional(),
    force: z.boolean().optional().default(false),
  })
  .strict()
  .refine(
    (data) => Boolean(data.userId || data.bookingId || data.tripBookingId || data.enquiryId || data.reviewId),
    { path: ['userId'], message: 'at least one related id is required' },
  );

export const sendReviewNotificationSchema = z
  .object({
    reviewId: uuidSchema,
    force: z.boolean().optional().default(false),
  })
  .strict();

export const sendTripReminderSchema = z
  .object({
    bookingId: uuidSchema,
    eventId: uuidSchema.optional(),
    message: z.string().trim().max(1000).optional(),
    force: z.boolean().optional().default(false),
  })
  .strict();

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
