import { z } from 'zod';
import { normaliseIndianMobile } from './utils';

// ---------------------------------------------------------------------------
// Shared refinements
// ---------------------------------------------------------------------------

export const phoneSchema = z
  .string()
  .trim()
  .min(1, 'Mobile number is required')
  .refine((v) => normaliseIndianMobile(v) !== null, 'Enter a valid Indian mobile number');

export const emailSchema = z.string().trim().toLowerCase().email('Enter a valid email address').max(254);

// ---------------------------------------------------------------------------
// Auth
// ---------------------------------------------------------------------------

export const loginPhoneSchema = z.object({ phone: phoneSchema });

export const loginEmailSchema = z.object({ email: emailSchema });

export const otpSchema = z
  .object({
    otp: z
      .string()
      .trim()
      // Supabase projects may use 6 or 8 digits. The dashboard setting should
      // be 6 for the branded UI, but verification must also accept existing
      // 8-digit codes until that setting is changed.
      .regex(/^\d{6,8}$/, 'Enter the 6- to 8-digit code'),
  })
  .strict();

export const registerSchema = z
  .object({
    fullName: z.string().trim().min(2, 'Enter your full name').max(120),
    phone: phoneSchema,
    email: emailSchema.optional().or(z.literal('')),
    password: z.string().min(8, 'Minimum 8 characters').max(72),
    notificationPref: z.enum(['sms', 'email', 'both']).default('both'),
    acceptTerms: z.literal(true, { errorMap: () => ({ message: 'You must accept the terms' }) }),
  })
  .strict();

// ---------------------------------------------------------------------------
// Booking
// ---------------------------------------------------------------------------

export const bookingFormSchema = z
  .object({
    customerName: z.string().trim().min(2, 'Enter the traveller name').max(120),
    phone: phoneSchema,
    email: emailSchema,
    packageId: z.string().uuid('Select a package'),
    travelDate: z
      .string()
      .min(1, 'Select a travel date')
      .refine((v) => new Date(`${v}T00:00:00`) >= new Date(new Date().toDateString()), 'Travel date cannot be in the past'),
    returnDate: z.string().min(1, 'Select a return date'),
    travellers: z
      .number({ invalid_type_error: 'Enter number of travellers' })
      .int()
      .min(1, 'At least 1 traveller')
      .max(50, 'Maximum 50 travellers'),
    pickupLocation: z.string().trim().min(2, 'Enter pickup location').max(200),
    specialRequirements: z.string().max(1000).optional(),
    notes: z.string().max(2000).optional(),
  })
  .strict()
  .refine((d) => new Date(d.returnDate) >= new Date(d.travelDate), {
    message: 'Return date must be on or after travel date',
    path: ['returnDate'],
  });

export type BookingFormValues = z.infer<typeof bookingFormSchema>;

// ---------------------------------------------------------------------------
// Contact / enquiry
// ---------------------------------------------------------------------------

export const enquirySchema = z
  .object({
    name: z.string().trim().min(2, 'Enter your name').max(120),
    phone: phoneSchema,
    email: emailSchema.optional().or(z.literal('')),
    destination: z.string().max(120).optional(),
    message: z.string().trim().min(10, 'Tell us a little more (min 10 characters)').max(2000),
  })
  .strict();

// ---------------------------------------------------------------------------
// Profile / settings
// ---------------------------------------------------------------------------

export const profileSchema = z
  .object({
    fullName: z.string().trim().min(2, 'Enter your full name').max(120),
    notificationPref: z.enum(['sms', 'email', 'both']),
  })
  .strict();

export const passwordSchema = z
  .object({
    password: z.string().min(8, 'Minimum 8 characters').max(72),
    confirm: z.string(),
  })
  .strict()
  .refine((d) => d.password === d.confirm, { message: 'Passwords do not match', path: ['confirm'] });
