/**
 * Central WhatsApp configuration, URL builder and message templates.
 *
 * All public, account, admin and auth WhatsApp CTAs open the premium contact
 * popup. The popup offers the two published team members as chat destinations
 * through `teamContactLink()` and prefills the caller's message. Those numbers
 * are published as tel: links as well, but are never used by a generic CTA to
 * jump straight to a wa.me URL. A WhatsApp Business number may still be stored
 * for other integrations; it is no longer required for a CTA to work.
 */

export const WHATSAPP_SETTINGS_KEYS = {
  businessNumber: 'whatsapp_business_number',
  legacyNumber: 'whatsapp',
  floatingButton: 'whatsapp_floating_enabled',
} as const;

/**
 * Legacy copy retained for admin guidance and older tests. It is deliberately
 * no longer used to disable WhatsApp CTAs: every CTA now opens the popup.
 */
export const WHATSAPP_UNAVAILABLE_LABEL = 'WhatsApp enquiries coming soon';

/**
 * Personal numbers published for direct calls only. Even if an admin enters
 * one of these into the WhatsApp setting, no wa.me link will be generated.
 */
const PERSONAL_CALL_DIGITS = new Set(['919685380100', '919106453735']);

type SettingsLike = Record<string, string | undefined> | {
  get?: (key: string) => string | undefined;
  [key: string]: unknown;
};

function settingValue(settings: SettingsLike | undefined, key: string): string | undefined {
  if (!settings) return undefined;
  if (key in settings) {
    const value = (settings as Record<string, unknown>)[key];
    if (typeof value === 'string') return value;
  }
  const get = (settings as { get?: (key: string) => string | undefined }).get;
  return typeof get === 'function' ? get(key) : undefined;
}

/**
 * Normalises an Indian mobile to the `91XXXXXXXXXX` digits wa.me expects.
 * Invalid values return an empty string so no fabricated link is produced.
 */
export function whatsappDigits(value: string | undefined | null): string {
  const digits = String(value ?? '').replace(/\D/g, '');
  if (/^[6-9]\d{9}$/.test(digits)) return `91${digits}`;
  if (/^0[6-9]\d{9}$/.test(digits)) return `91${digits.slice(1)}`;
  if (/^91[6-9]\d{9}$/.test(digits)) return digits;
  return '';
}

function businessWhatsappDigits(value: string | undefined | null): string {
  const digits = whatsappDigits(value);
  return digits && !PERSONAL_CALL_DIGITS.has(digits) ? digits : '';
}

/**
 * Resolves the one WhatsApp Business number from CMS settings or the optional
 * VITE_WHATSAPP_BUSINESS_NUMBER fallback. Blank means "not configured yet".
 */
export function resolveWhatsappNumber(settings?: SettingsLike, fallback?: string): string {
  return businessWhatsappDigits(settingValue(settings, WHATSAPP_SETTINGS_KEYS.businessNumber))
    || businessWhatsappDigits(settingValue(settings, WHATSAPP_SETTINGS_KEYS.legacyNumber))
    || businessWhatsappDigits(fallback);
}

/**
 * Builds a prefilled wa.me link for an explicitly supplied business number.
 * Returns an empty string for invalid or personal call numbers. WhatsApp CTAs
 * no longer call this directly; they open the popup, which uses
 * `teamContactLink()` with the centrally configured team contacts.
 */
export function whatsappLink(message: string, number?: string | null): string {
  const digits = businessWhatsappDigits(number);
  if (!digits) return '';
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}

export function isWhatsappLink(href: string): boolean {
  return href.startsWith('https://wa.me/');
}

/**
 * Default pre-filled text for the team contact popup.
 * Kept verbatim so every contact card starts the same conversation.
 */
export const TEAM_WHATSAPP_MESSAGE =
  'Hello, I would like to enquire about travel services from Riddhi Tour & Travels.';

/**
 * Builds a wa.me link for one of the CENTRALLY CONFIGURED team contacts
 * (`CONTACTS` in `src/lib/constants.ts`).
 *
 * Deliberately separate from `whatsappLink()`: that builder guards the single
 * WhatsApp Business CTA and refuses the published personal call numbers, while
 * the contact popup intentionally offers those two team members as chat
 * destinations. Never pass an arbitrary/user-supplied number here — callers
 * must source the number from `CONTACTS`.
 */
export function teamContactLink(message: string, number: string | null | undefined): string {
  const digits = whatsappDigits(number);
  if (!digits) return '';
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}

/** `9106453735` → `+91 91064 53735` for display next to a contact card. */
export function formatWhatsAppNumber(value: string | null | undefined): string {
  const digits = String(value ?? '').replace(/\D/g, '');
  if (/^91\d{10}$/.test(digits)) return `+91 ${digits.slice(2, 7)} ${digits.slice(7)}`;
  if (/^[6-9]\d{9}$/.test(digits)) return `+91 ${digits.slice(0, 5)} ${digits.slice(5)}`;
  return digits || '—';
}

/** True for stored CMS values such as `true`, `1`, `yes` and `on`. */
export function whatsappSettingEnabled(value: string | undefined, fallback: boolean): boolean {
  if (value === undefined || value === null || String(value).trim() === '') return fallback;
  return /^(true|1|yes|on|enabled)$/i.test(String(value).trim());
}

export function resolveFloatingButton(settings?: SettingsLike): boolean {
  return whatsappSettingEnabled(settingValue(settings, WHATSAPP_SETTINGS_KEYS.floatingButton), true);
}

/* -------------------------------------------------------------------------- */
/* Message builders                                                           */
/* -------------------------------------------------------------------------- */

export interface VehicleEnquiryDetails {
  vehicle: string;
  tripType?: string;
  pickupLocation?: string;
  destination?: string;
  travelDate?: string;
  passengers?: string | number;
}

/**
 * The exact vehicle enquiry template. Unknown trip details are left as the
 * prompts shown in the supplied example; the vehicle name is always populated
 * from the clicked card or selected form value.
 */
export function vehicleEnquiryMessage(details: VehicleEnquiryDetails): string {
  return [
    'Hello Riddhi Tour & Travels,',
    '',
    'I would like to enquire about booking the following vehicle:',
    '',
    `Vehicle: ${details.vehicle.trim() || '[Vehicle]'}`,
    `Trip Type: ${details.tripType?.trim() || 'Outstation'}`,
    `Pickup Location: ${details.pickupLocation?.trim() || '[Pickup location]'}`,
    `Destination: ${details.destination?.trim() || '[Destination]'}`,
    `Travel Date: ${details.travelDate?.trim() || '[Date]'}`,
    `Passengers: ${String(details.passengers ?? '').trim() || '[Number]'}`,
    '',
    'Please share availability and the final quotation.',
    '',
    'Thank you.',
  ].join('\n');
}

const SERVICE_MESSAGES = {
  corporate: 'Hello, I would like to enquire about corporate travel services. Please share your packages and pricing.',
  round_trip: 'Hello, I am planning an outstation trip. Please help me with vehicle availability, pricing and booking.',
  airport_pickup: 'Hello, I need airport pickup/drop service. Please contact me regarding availability and pricing.',
  airport_drop: 'Hello, I need airport pickup/drop service. Please contact me regarding availability and pricing.',
  local_rental: 'Hello, I am interested in booking a city tour. Please share available options and pricing.',
} as const;

export const SERVICE_WHATSAPP_MESSAGES: Readonly<Record<string, string>> = SERVICE_MESSAGES;

/** Returns the exact copy for the four published services, with a safe fallback. */
export function serviceEnquiryMessage(codeOrTitle: string): string {
  const code = codeOrTitle.trim().toLowerCase();
  if (code === 'corporate') return SERVICE_MESSAGES.corporate;
  if (code === 'round_trip') return SERVICE_MESSAGES.round_trip;
  if (code === 'airport_pickup' || code === 'airport_drop') return SERVICE_MESSAGES.airport_pickup;
  if (code === 'local_rental') return SERVICE_MESSAGES.local_rental;

  if (/corporate|business travel/.test(code)) return SERVICE_MESSAGES.corporate;
  if (/outstation|round trip/.test(code)) return SERVICE_MESSAGES.round_trip;
  if (/airport|pickup.*drop|transfer/.test(code)) return SERVICE_MESSAGES.airport_pickup;
  if (/city tour|local|sightseeing/.test(code)) return SERVICE_MESSAGES.local_rental;

  return `Hello Riddhi Tour & Travels, I would like to enquire about ${codeOrTitle.trim() || 'your services'}. Please share availability and pricing.`;
}

export function packageEnquiryMessage(title: string): string {
  return `Hello Riddhi Tour & Travels, I'm interested in the package: ${title}. Could you share more details?`;
}

export function destinationEnquiryMessage(name: string): string {
  return `Hello Riddhi Tour & Travels, I would like to enquire about trips to ${name}. Please share available packages, vehicle options and pricing.`;
}

export function genericEnquiryMessage(topic?: string): string {
  return topic
    ? `Hello Riddhi Tour & Travels, I would like to enquire about ${topic}.`
    : 'Hello Riddhi Tour & Travels, I have a travel enquiry.';
}

/** Structured enquiry form fields shared by the contact and booking forms. */
export interface EnquiryFormDetails {
  name: string;
  phone: string;
  email?: string;
  pickupLocation?: string;
  destination?: string;
  travelDate?: string;
  returnDate?: string;
  passengers?: string | number;
  vehiclePreference?: string;
  tripType?: string;
  additionalMessage?: string;
}

function present(value: string | number | undefined | null, fallback = '—'): string {
  const text = String(value ?? '').trim();
  return text || fallback;
}

export function enquiryFormMessage(details: EnquiryFormDetails): string {
  const lines = [
    'Hello Riddhi Tour & Travels,',
    '',
    'I would like to make an enquiry.',
    '',
    `Name: ${present(details.name)}`,
    `Phone: ${present(details.phone)}`,
  ];
  if (details.email?.trim()) lines.push(`Email: ${details.email.trim()}`);
  lines.push(
    `Pickup Location: ${present(details.pickupLocation)}`,
    `Destination: ${present(details.destination)}`,
    `Travel Date: ${present(details.travelDate)}`,
  );
  if (details.returnDate?.trim()) lines.push(`Return Date: ${details.returnDate.trim()}`);
  lines.push(
    `Passengers: ${present(details.passengers)}`,
    `Vehicle Preference: ${present(details.vehiclePreference)}`,
    `Trip Type: ${present(details.tripType)}`,
  );
  if (details.additionalMessage?.trim()) lines.push(`Additional Message: ${details.additionalMessage.trim()}`);
  lines.push('', 'Please share availability and the final quotation.', '', 'Thank you.');
  return lines.join('\n');
}

/**
 * Post-submission summary that only lists the fields the customer actually
 * filled in — no placeholder rows for details the form never collected.
 * Used for the optional "continue on WhatsApp" hand-off after an enquiry.
 */
export interface EnquirySummaryDetails {
  name: string;
  phone: string;
  email?: string;
  destination?: string;
  message?: string;
}

export function enquirySummaryMessage(details: EnquirySummaryDetails): string {
  const lines = [
    'Hello Riddhi Tour & Travels,',
    '',
    'I have submitted an enquiry on your website.',
    '',
    `Name: ${present(details.name)}`,
    `Phone: ${present(details.phone)}`,
  ];
  if (details.email?.trim()) lines.push(`Email: ${details.email.trim()}`);
  if (details.destination?.trim()) lines.push(`Destination: ${details.destination.trim()}`);
  if (details.message?.trim()) lines.push(`Message: ${details.message.trim()}`);
  lines.push('', 'Please get in touch with the details.', '', 'Thank you.');
  return lines.join('\n');
}

/** Booking-widget submission mapped into the structured enquiry format. */
export interface BookingEnquiryDetails extends EnquiryFormDetails {
  bookingType: string;
  airport?: string;
  companyName?: string;
  gstin?: string;
  notes?: string;
}

const BOOKING_TYPE_LABELS: Record<string, string> = {
  one_way: 'One Way',
  round_trip: 'Outstation / Round Trip',
  airport_pickup: 'Airport Pickup',
  airport_drop: 'Airport Drop',
  local_rental: 'City Tour / Local Rental',
  tour_package: 'Tour Package',
  corporate: 'Corporate Travel',
};

export function bookingEnquiryMessage(details: BookingEnquiryDetails): string {
  const isAirportPickup = details.bookingType === 'airport_pickup';
  const message = enquiryFormMessage({
    name: details.name,
    phone: details.phone,
    email: details.email,
    pickupLocation: isAirportPickup ? details.airport : details.pickupLocation || details.companyName,
    destination: details.destination,
    travelDate: details.travelDate,
    returnDate: details.bookingType === 'round_trip' ? details.returnDate : undefined,
    passengers: details.passengers,
    vehiclePreference: details.vehiclePreference,
    tripType: BOOKING_TYPE_LABELS[details.bookingType] || details.tripType || details.bookingType,
    additionalMessage: details.additionalMessage || details.notes,
  });

  const extra = [
    details.companyName?.trim() ? `Company: ${details.companyName.trim()}` : '',
    details.gstin?.trim() ? `GSTIN: ${details.gstin.trim()}` : '',
  ].filter(Boolean);
  return extra.length ? message.replace('\n\nPlease share availability', `\n${extra.join('\n')}\n\nPlease share availability`) : message;
}
