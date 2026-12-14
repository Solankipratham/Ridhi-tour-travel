// ---------------------------------------------------------------------------
// Zod schemas for Edge Function inputs. The critical property: every schema
// is `.strict()` so unknown fields (amount, status, role, user_id …) are
// rejected rather than passed through to PostgREST (mass-assignment defence).
// ---------------------------------------------------------------------------
import { describe, it, expect } from 'vitest';
import {
  createOrderSchema,
  verifyPaymentSchema,
  adminUpdateBookingSchema,
  packagePayloadSchema,
  notifySchema,
  retrySchema,
  parseOrThrow,
  pickAllowed,
  ValidationError,
  indianPhone,
  bookingRefSchema,
  emailSchema,
  adminInviteUserSchema,
  adminDeleteCustomerSchema,
  sendAdminNotificationSchema,
  sendReviewNotificationSchema,
} from '../../supabase/functions/_shared/validation.ts';

const UUID = '3f1a5b7c-9d2e-4f6a-8b1c-2d3e4f5a6b7c';

const validOrder = {
  packageId: UUID,
  travelDate: '2026-04-10',
  returnDate: '2026-04-14',
  travellers: 2,
  customerName: 'Asha Patel',
  phone: '+919876543210',
  email: 'asha@example.com',
  pickupLocation: 'Ahmedabad',
};

describe('createOrderSchema', () => {
  it('accepts a valid payload', () => {
    expect(createOrderSchema.safeParse(validOrder).success).toBe(true);
  });

  it('REJECTS client-supplied amount/currency/status (mass assignment)', () => {
    const tampered = { ...validOrder, amount: 1, currency: 'USD', status: 'confirmed' };
    const result = createOrderSchema.safeParse(tampered);
    expect(result.success).toBe(false);
    if (!result.success) {
      // Zod reports `.strict()` rejections as an `unrecognized_keys` issue
      // whose `keys` list must name the injected fields.
      const issue = result.error.issues.find((i) => i.code === 'unrecognized_keys');
      expect(issue).toBeDefined();
      expect((issue as { keys?: string[] }).keys ?? []).toEqual(
        expect.arrayContaining(['amount', 'currency', 'status']),
      );
    }
  });

  it('rejects malformed phone numbers', () => {
    expect(createOrderSchema.safeParse({ ...validOrder, phone: '12345' }).success).toBe(false);
    expect(createOrderSchema.safeParse({ ...validOrder, phone: '+911234567890' }).success).toBe(false);
  });

  it('rejects travellers outside 1..50', () => {
    expect(createOrderSchema.safeParse({ ...validOrder, travellers: 0 }).success).toBe(false);
    expect(createOrderSchema.safeParse({ ...validOrder, travellers: 51 }).success).toBe(false);
  });

  it('rejects non-UUID package ids', () => {
    expect(createOrderSchema.safeParse({ ...validOrder, packageId: 'pkg-1' }).success).toBe(false);
  });

  it('rejects bad date formats', () => {
    expect(createOrderSchema.safeParse({ ...validOrder, travelDate: '10/04/2026' }).success).toBe(false);
  });
});

describe('verifyPaymentSchema', () => {
  const valid = {
    bookingId: UUID,
    razorpay_order_id: 'order_NxTq8Y2kLp9vR',
    razorpay_payment_id: 'pay_NxTq8Y2kLp9vR',
    razorpay_signature: 'a'.repeat(64),
  };

  it('accepts a well-formed callback', () => {
    expect(verifyPaymentSchema.safeParse(valid).success).toBe(true);
  });

  it('rejects non-hex signatures and bad id prefixes', () => {
    expect(verifyPaymentSchema.safeParse({ ...valid, razorpay_signature: 'z'.repeat(64) }).success).toBe(false);
    expect(verifyPaymentSchema.safeParse({ ...valid, razorpay_order_id: 'ord_x' }).success).toBe(false);
    expect(verifyPaymentSchema.safeParse({ ...valid, razorpay_payment_id: 'payment_x' }).success).toBe(false);
  });

  it('rejects extra fields (e.g. a forged status)', () => {
    expect(verifyPaymentSchema.safeParse({ ...valid, status: 'paid' }).success).toBe(false);
  });
});

describe('adminUpdateBookingSchema', () => {
  const valid = { bookingId: UUID, status: 'confirmed' };

  it('accepts known statuses only', () => {
    expect(adminUpdateBookingSchema.safeParse(valid).success).toBe(true);
    expect(adminUpdateBookingSchema.safeParse({ ...valid, status: 'hacked' }).success).toBe(false);
  });

  it('rejects a client-chosen user_id', () => {
    expect(adminUpdateBookingSchema.safeParse({ ...valid, user_id: 'someone' }).success).toBe(false);
  });
});

describe('packagePayloadSchema', () => {
  it('rejects unknown columns (no direct PostgREST passthrough)', () => {
    const result = packagePayloadSchema.safeParse({ action: 'create', id: UUID, created_by: 'x' });
    expect(result.success).toBe(false);
  });

  it('enforces slug format', () => {
    expect(packagePayloadSchema.safeParse({ action: 'create', slug: 'Goa Beach!' }).success).toBe(false);
    expect(packagePayloadSchema.safeParse({ action: 'create', slug: 'goa-beach' }).success).toBe(true);
  });

  it('rejects negative prices', () => {
    expect(packagePayloadSchema.safeParse({ action: 'create', priceInr: -1 }).success).toBe(false);
  });
});

describe('notifySchema / retrySchema', () => {
  it('accepts the documented notification types', () => {
    expect(notifySchema.safeParse({ bookingId: UUID, type: 'payment_successful' }).success).toBe(true);
  });

  it('rejects arbitrary types', () => {
    expect(notifySchema.safeParse({ bookingId: UUID, type: 'otp' }).success).toBe(false);
  });

  it('rejects extra fields on retry', () => {
    expect(retrySchema.safeParse({ notificationId: UUID, force: true }).success).toBe(false);
  });
});

describe('parseOrThrow', () => {
  it('returns parsed data on success', () => {
    expect(parseOrThrow(notifySchema, { bookingId: UUID, type: 'booking_confirmed' }).type).toBe(
      'booking_confirmed',
    );
  });

  it('throws ValidationError carrying readable issues', () => {
    try {
      parseOrThrow(notifySchema, { bookingId: 'nope', type: 'otp' });
      expect.unreachable('should have thrown');
    } catch (err) {
      expect(err).toBeInstanceOf(ValidationError);
      expect((err as ValidationError).issues.length).toBeGreaterThan(0);
      expect((err as ValidationError).issues.join(' ')).toContain('bookingId');
    }
  });
});

describe('pickAllowed', () => {
  it('drops keys that are not explicitly allowed', () => {
    const input = { title: 'Goa', price_inr: 100, role: 'admin', user_id: 'x' };
    expect(pickAllowed(input, ['title', 'price_inr'])).toEqual({ title: 'Goa', price_inr: 100 });
  });

  it('never copies prototype-inherited keys', () => {
    const input = Object.create({ role: 'admin' }) as Record<string, unknown>;
    input.title = 'Goa';
    expect(pickAllowed(input, ['title', 'role'])).toEqual({ title: 'Goa' });
  });
});

describe('primitive formats', () => {
  it('indianPhone only accepts +91 [6-9]xxxxxxxxx', () => {
    expect(indianPhone.safeParse('+919876543210').success).toBe(true);
    expect(indianPhone.safeParse('+915876543210').success).toBe(false); // starts with 5
    expect(indianPhone.safeParse('9876543210').success).toBe(false); // no country code
  });

  it('bookingRefSchema matches RT-YYYY-NNNNN', () => {
    expect(bookingRefSchema.safeParse('RT-2026-00123').success).toBe(true);
    expect(bookingRefSchema.safeParse('RT-2026-123').success).toBe(false);
    expect(bookingRefSchema.safeParse('BK-2026-00123').success).toBe(false);
  });

  it('emailSchema lowercases and validates', () => {
    const parsed = emailSchema.parse('  ASHA@Example.COM ');
    expect(parsed).toBe('asha@example.com');
    expect(emailSchema.safeParse('not-an-email').success).toBe(false);
  });
});

describe('adminInviteUserSchema', () => {
  it('accepts a minimal invite', () => {
    const result = adminInviteUserSchema.safeParse({ email: 'newstaff@example.com' });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.fullName).toBe('');
      expect(result.data.message).toBe('');
    }
  });

  it('accepts the blank strings the admin UI sends when fields are left empty', () => {
    // Users.tsx posts `fullName: inviteName.trim()` which is '' when blank.
    const result = adminInviteUserSchema.safeParse({
      email: 'newstaff@example.com',
      fullName: '',
      message: '',
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.fullName).toBe('');
      expect(result.data.message).toBe('');
    }
  });

  it('accepts an optional name and personal note', () => {
    const result = adminInviteUserSchema.safeParse({
      email: 'newstaff@example.com',
      fullName: 'Asha Patel',
      message: 'Welcome aboard!',
    });
    expect(result.success).toBe(true);
  });

  it('REJECTS role/redirect injection (mass assignment)', () => {
    const result = adminInviteUserSchema.safeParse({
      email: 'newstaff@example.com',
      role: 'admin',
      redirect_to: 'https://evil.example',
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      const issue = result.error.issues.find((i) => i.code === 'unrecognized_keys');
      expect(issue).toBeDefined();
      expect((issue as { keys?: string[] }).keys ?? []).toEqual(
        expect.arrayContaining(['role', 'redirect_to']),
      );
    }
  });

  it('rejects malformed or over-long input', () => {
    expect(adminInviteUserSchema.safeParse({ email: 'not-an-email' }).success).toBe(false);
    expect(
      adminInviteUserSchema.safeParse({ email: 'newstaff@example.com', fullName: 'x' }).success,
    ).toBe(false);
    expect(
      adminInviteUserSchema.safeParse({ email: 'newstaff@example.com', message: 'm'.repeat(501) })
        .success,
    ).toBe(false);
  });
});

describe('adminDeleteCustomerSchema', () => {
  it('accepts a valid user id', () => {
    const result = adminDeleteCustomerSchema.safeParse({ userId: UUID });
    expect(result.success).toBe(true);
  });

  it('rejects missing, malformed and extra fields', () => {
    expect(adminDeleteCustomerSchema.safeParse({}).success).toBe(false);
    expect(adminDeleteCustomerSchema.safeParse({ userId: 'not-a-uuid' }).success).toBe(false);
    expect(
      adminDeleteCustomerSchema.safeParse({ userId: UUID, email: 'victim@example.com' }).success,
    ).toBe(false);
  });
});

describe('sendAdminNotificationSchema', () => {
  it('accepts each documented event type with its related id', () => {
    expect(
      sendAdminNotificationSchema.safeParse({ eventType: 'admin_new_user', userId: UUID }).success,
    ).toBe(true);
    expect(
      sendAdminNotificationSchema.safeParse({ eventType: 'admin_new_booking', bookingId: UUID })
        .success,
    ).toBe(true);
    expect(
      sendAdminNotificationSchema.safeParse({ eventType: 'admin_new_enquiry', enquiryId: UUID })
        .success,
    ).toBe(true);
    expect(
      sendAdminNotificationSchema.safeParse({ eventType: 'admin_new_review', reviewId: UUID })
        .success,
    ).toBe(true);
  });

  it('requires at least one related id', () => {
    expect(sendAdminNotificationSchema.safeParse({ eventType: 'admin_new_review' }).success).toBe(
      false,
    );
  });

  it('rejects unknown event types and extra fields', () => {
    expect(
      sendAdminNotificationSchema.safeParse({ eventType: 'admin_nuke', userId: UUID }).success,
    ).toBe(false);
    expect(
      sendAdminNotificationSchema.safeParse({
        eventType: 'admin_new_user',
        userId: UUID,
        recipientEmail: 'x@example.com',
      }).success,
    ).toBe(false);
  });
});

describe('sendReviewNotificationSchema', () => {
  it('accepts a review id', () => {
    expect(sendReviewNotificationSchema.safeParse({ reviewId: UUID }).success).toBe(true);
    expect(sendReviewNotificationSchema.safeParse({ reviewId: UUID, force: true }).success).toBe(
      true,
    );
  });

  it('REJECTS arbitrary recipient/status fields (mass assignment)', () => {
    const result = sendReviewNotificationSchema.safeParse({
      reviewId: UUID,
      status: 'approved',
      recipientEmail: 'x@example.com',
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      const issue = result.error.issues.find((i) => i.code === 'unrecognized_keys');
      expect(issue).toBeDefined();
      expect((issue as { keys?: string[] }).keys ?? []).toEqual(
        expect.arrayContaining(['status', 'recipientEmail']),
      );
    }
  });

  it('rejects a non-UUID review id', () => {
    expect(sendReviewNotificationSchema.safeParse({ reviewId: 'review-1' }).success).toBe(false);
  });
});
