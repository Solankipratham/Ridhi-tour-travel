import { supabase } from '@/lib/supabase';
import { isUuid } from '@/lib/fleet';
import { normaliseIndianMobile } from '@/lib/utils';
import { normalizeDurationHours } from '@/lib/duration';

export const BOOKING_TYPES = [
  { value: 'one_way', label: 'One Way', short: 'One Way' },
  { value: 'round_trip', label: 'Round Trip', short: 'Round Trip' },
  { value: 'airport_pickup', label: 'Airport Pickup', short: 'Pickup' },
  { value: 'airport_drop', label: 'Airport Drop', short: 'Drop' },
  { value: 'local_rental', label: 'Local Rental', short: 'Local' },
  { value: 'tour_package', label: 'Tour Package', short: 'Package' },
  { value: 'corporate', label: 'Corporate', short: 'Corporate' },
] as const;

export type BookingType = (typeof BOOKING_TYPES)[number]['value'];

export function bookingTypeLabel(type: BookingType): string {
  return BOOKING_TYPES.find((t) => t.value === type)?.label ?? type;
}

/** Fields collected by the shared booking widget. */
export interface TripBookingInput {
  bookingType: BookingType;
  customerName: string;
  phone: string;
  email: string;
  pickupLocation: string;
  dropLocation: string;
  airport: string;
  flightNumber: string;
  airline: string;
  travelDate: string;
  travelTime: string;
  returnDate: string;
  returnTime: string;
  durationHours: string;
  passengers: string;
  luggage: string;
  vehicleCategoryId: string;
  /** Human-readable label for demo/slug categories; never sent as a UUID. */
  vehicleCategoryLabel?: string;
  preferredVehicleId: string;
  /** Human-readable label for demo/slug vehicles; never sent as a UUID. */
  preferredVehicleLabel?: string;
  packageId: string;
  companyName: string;
  gstin: string;
  notes: string;
}

export interface TripBookingReceipt {
  bookingRef: string;
  bookingType: BookingType;
  customerName: string;
  phone: string;
  pickupLocation: string;
  dropLocation: string;
  travelDate: string;
  travelTime: string;
  passengers: string;
  notes: string;
}

export type SubmitResult =
  | { ok: true; receipt: TripBookingReceipt }
  | { ok: false; error: string };

/** Client-side validation shared by the widget and the confirmation flow. */
export function validateTripBooking(input: TripBookingInput): string | null {
  if (input.customerName.trim().length < 2) return 'Please enter your full name.';
  if (!normaliseIndianMobile(input.phone)) return 'Please enter a valid Indian mobile number.';
  if (input.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(input.email.trim())) {
    return 'Please enter a valid email address.';
  }
  if (!input.travelDate) return 'Please select a travel date.';
  if (new Date(`${input.travelDate}T00:00:00`) < new Date(new Date().toDateString())) {
    return 'Travel date cannot be in the past.';
  }

  const needsPickup = input.bookingType !== 'corporate';
  if (needsPickup && input.pickupLocation.trim().length < 2) return 'Please enter a pickup location.';

  if (input.bookingType === 'one_way' || input.bookingType === 'round_trip') {
    if (input.dropLocation.trim().length < 2) return 'Please enter a destination.';
  }
  if (input.bookingType === 'round_trip') {
    if (!input.returnDate) return 'Please select a return date.';
    if (input.returnDate < input.travelDate) return 'Return date must be on or after the pickup date.';
  }
  if (input.bookingType === 'airport_pickup' || input.bookingType === 'airport_drop') {
    if (!input.airport.trim()) return 'Please select or enter the airport.';
    if (input.bookingType === 'airport_drop' && input.dropLocation.trim().length < 2) {
      return 'Please enter the drop destination.';
    }
  }
  if (input.bookingType === 'local_rental') {
    const duration = Number(normalizeDurationHours(input.durationHours));
    if (!Number.isInteger(duration) || duration < 1 || duration > 720) {
      return 'Please choose a rental duration between 1 and 720 hours.';
    }
  }
  if (input.bookingType === 'tour_package') {
    if (!input.packageId) return 'Please choose a tour package.';
  }
  if (input.bookingType === 'corporate') {
    if (input.companyName.trim().length < 2) return 'Please enter your company name.';
  }

  const passengers = Number(input.passengers || 1);
  if (!Number.isInteger(passengers) || passengers < 1 || passengers > 60) {
    return 'Passenger count must be between 1 and 60.';
  }
  return null;
}

/**
 * Persists the enquiry through a SECURITY DEFINER RPC and returns the
 * server-generated booking ID. Anonymous callers have no SELECT policy on
 * trip_bookings, so a direct `insert().select()` cannot read the reference.
 * Status is always forced to `new_enquiry` by the database trigger — the
 * client can never confirm or price its own booking.
 */
export async function submitTripBooking(input: TripBookingInput): Promise<SubmitResult> {
  const validationError = validateTripBooking(input);
  if (validationError) return { ok: false, error: validationError };

  const phone = normaliseIndianMobile(input.phone);
  if (!phone) return { ok: false, error: 'Please enter a valid Indian mobile number.' };

  const isAirport = input.bookingType === 'airport_pickup' || input.bookingType === 'airport_drop';

  // Demo selections use slugs, not database IDs. Keep them as readable notes
  // so the UUID columns never receive an invalid cast value.
  const categoryId = isUuid(input.vehicleCategoryId) ? input.vehicleCategoryId.trim() : null;
  const vehicleId = isUuid(input.preferredVehicleId) ? input.preferredVehicleId.trim() : null;
  const preferenceNotes = [
    !categoryId && input.vehicleCategoryLabel?.trim() ? `Vehicle category: ${input.vehicleCategoryLabel.trim()}` : '',
    !vehicleId && input.preferredVehicleLabel?.trim() ? `Preferred vehicle: ${input.preferredVehicleLabel.trim()} (demo/illustrative)` : '',
  ].filter(Boolean);
  const combinedNotes = [input.notes.trim(), ...preferenceNotes].filter(Boolean).join('\n');

  const payload = {
    booking_type: input.bookingType,
    customer_name: input.customerName.trim(),
    phone,
    email: input.email.trim() || null,
    company_name: input.companyName.trim() || null,
    gstin: input.gstin.trim() || null,
    pickup_location: isAirport && input.bookingType === 'airport_pickup'
      ? input.airport.trim()
      : input.pickupLocation.trim(),
    drop_location: isAirport && input.bookingType === 'airport_pickup'
      ? input.dropLocation.trim()
      : input.dropLocation.trim() || input.airport.trim(),
    airport: isAirport ? input.airport.trim() : '',
    flight_number: isAirport ? input.flightNumber.trim() : '',
    airline: isAirport ? input.airline.trim() : '',
    travel_date: input.travelDate,
    travel_time: input.travelTime || '00:00',
    return_date: input.bookingType === 'round_trip' ? input.returnDate : null,
    return_time: input.bookingType === 'round_trip' ? input.returnTime || '00:00' : '',
    duration_hours: input.bookingType === 'local_rental'
      ? Number(normalizeDurationHours(input.durationHours))
      : null,
    passengers: Number(input.passengers || 1),
    luggage: input.luggage.trim(),
    vehicle_category_id: categoryId,
    preferred_vehicle_id: vehicleId,
    package_id: input.bookingType === 'tour_package' ? input.packageId : null,
    corporate_requirements: input.bookingType === 'corporate' ? combinedNotes : '',
    customer_notes: input.bookingType !== 'corporate' ? combinedNotes : '',
    booking_source: 'website',
  };

  const { data, error } = await supabase
    .rpc('create_trip_booking', { p_payload: payload });

  if (error) {
    console.error('[booking] insert failed', error.code, error.message);
    return {
      ok: false,
      error: 'We could not save your enquiry. Please try again or contact us directly.',
    };
  }

  return {
    ok: true,
    receipt: {
      bookingRef: String(data),
      bookingType: input.bookingType,
      customerName: input.customerName.trim(),
      phone,
      pickupLocation: payload.pickup_location,
      dropLocation: payload.drop_location,
      travelDate: input.travelDate,
      travelTime: payload.travel_time,
      passengers: String(payload.passengers),
      notes: combinedNotes,
    },
  };
}

/** Formatted WhatsApp message containing the saved booking ID. */
export function bookingWhatsappMessage(receipt: TripBookingReceipt, business?: string): string {
  const lines = [
    business
      ? `New booking enquiry for ${business} — ${receipt.bookingRef}`
      : `New booking enquiry — ${receipt.bookingRef}`,
    '',
    `Service: ${bookingTypeLabel(receipt.bookingType)}`,
    `Name: ${receipt.customerName}`,
    `Phone: ${receipt.phone}`,
    `Pickup: ${receipt.pickupLocation || '—'}`,
    `Drop: ${receipt.dropLocation || '—'}`,
    `Date: ${receipt.travelDate}${receipt.travelTime && receipt.travelTime !== '00:00' ? ` at ${receipt.travelTime}` : ''}`,
    `Passengers: ${receipt.passengers}`,
  ];
  if (receipt.notes) lines.push(`Notes: ${receipt.notes}`);
  lines.push('', 'Please confirm availability and the final fare.');
  return lines.join('\n');
}

const RECEIPT_KEY = 'riddhi:last-trip-booking';

export function saveReceipt(receipt: TripBookingReceipt): void {
  try {
    sessionStorage.setItem(RECEIPT_KEY, JSON.stringify(receipt));
  } catch {
    // Storage may be unavailable in private browsing; page state still holds it.
  }
}

export function loadReceipt(): TripBookingReceipt | null {
  try {
    const raw = sessionStorage.getItem(RECEIPT_KEY);
    return raw ? (JSON.parse(raw) as TripBookingReceipt) : null;
  } catch {
    return null;
  }
}

export function todayISO(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
