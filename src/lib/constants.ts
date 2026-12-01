/**
 * Public site constants.
 *
 * The published call numbers are centralised in `CONTACTS` below and appear
 * only in the Contact section and the footer. The WhatsApp Business number is
 * a separate setting that is blank until the business supplies it; no personal
 * mobile number is ever used as a WhatsApp enquiry destination.
 */
export interface ContactEntry {
  name: string;
  phone: string;
}

/** Verified contact numbers shown wherever a customer can reach the business. */
const PRIMARY_CONTACT: ContactEntry = { name: 'Anshul Tiwari', phone: '9106453735' };

export const CONTACTS: readonly ContactEntry[] = [
  PRIMARY_CONTACT,
  { name: 'Dhirendra Solanki', phone: '9685380100' },
];

export const SITE = {
  name: 'Riddhi Tour & Travels',
  shortName: 'Riddhi Travels',
  url: (import.meta.env.VITE_SITE_URL as string | undefined) ?? 'https://riddhitravels.in',
  domain: 'riddhitravels.in',
  // Optional separate business phone. Blank by default: the two published
  // personal numbers are tel: links only on the Contact page and in the footer.
  phone: (import.meta.env.VITE_BUSINESS_PHONE as string | undefined) || '',
  email: (import.meta.env.VITE_BUSINESS_EMAIL as string | undefined) ?? '',
  // Single WhatsApp Business destination. Intentionally blank until configured.
  // The legacy env name is still accepted so a future rollout needs no code edit.
  whatsapp: (import.meta.env.VITE_WHATSAPP_BUSINESS_NUMBER as string | undefined)
    || (import.meta.env.VITE_WHATSAPP_NUMBER as string | undefined)
    || '',
  address: 'New Ranip, Ahmedabad, Gujarat, India',
  hours: 'Mon – Sat · 9:00 AM – 8:00 PM IST',
} as const;

/** WhatsApp URL/message helpers live in `src/lib/whatsapp.ts`. */

/* -------------------------------------------------------------------------- */
/* Centralised configuration — replace these to go live                        */
/* -------------------------------------------------------------------------- */

/**
 * TEMPORARY administrator allowlist while testing.
 *
 * Only these addresses may REQUEST an admin sign-in code from `/admin/login`.
 * This is a public client-side convenience check that stops the login screen
 * mailing arbitrary addresses — it is NOT the security boundary. Authorisation
 * is enforced server-side by the `user_roles` RLS policies and re-checked by
 * every admin Edge Function after the session exists.
 *
 * To go live: change the address below (and/or set `VITE_ADMIN_EMAILS`), and
 * make sure the matching account is the one granted `admin` in `user_roles`.
 */
const BUILTIN_ADMIN_EMAILS = 'riddhitourandtravels1807@gmail.com';
const ENV_ADMIN_EMAILS = (import.meta.env.VITE_ADMIN_EMAILS as string | undefined) ?? '';

function normaliseEmailList(raw: string): string[] {
  return [
    ...new Set(
      raw
        .split(/[;,]/)
        .map((value) => value.trim().toLowerCase())
        .filter((value) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(value)),
    ),
  ];
}

export const ADMIN_EMAILS: readonly string[] = normaliseEmailList(
  `${BUILTIN_ADMIN_EMAILS},${ENV_ADMIN_EMAILS}`,
);

/** True when an address is allowed to request an administrator sign-in code. */
export function isAdminEmail(value: string | null | undefined): boolean {
  const email = String(value ?? '').trim().toLowerCase();
  return email !== '' && ADMIN_EMAILS.includes(email);
}

/** Builds a tel: link from any display format. */
export function telHref(phone: string): string {
  return `tel:${phone.replace(/\D/g, '')}`;
}

/**
 * The two published call numbers only. Used exclusively by the Contact
 * section and the footer so no other section repeats them unnecessarily.
 */
export function contactNumbers(): ContactEntry[] {
  return CONTACTS.map((contact) => ({ ...contact }));
}

export const NAV_LINKS = [
  { label: 'Home', to: '/' },
  { label: 'Fleet', to: '/fleet' },
  { label: 'Book a Ride', to: '/book' },
  { label: 'Tour Packages', to: '/packages' },
  { label: 'Destinations', to: '/destinations' },
  { label: 'Corporate', to: '/corporate' },
  { label: 'About', to: '/about' },
  { label: 'Contact', to: '/contact' },
] as const;

export const FOOTER_LINKS = {
  services: [
    { label: 'One-Way Taxi', to: '/book?type=one_way' },
    { label: 'Round Trip', to: '/book?type=round_trip' },
    { label: 'Airport Transfers', to: '/book?type=airport_pickup' },
    { label: 'Local Rental', to: '/book?type=local_rental' },
    { label: 'Corporate Travel', to: '/corporate' },
  ],
  company: [
    { label: 'About Us', to: '/about' },
    { label: 'Our Fleet', to: '/fleet' },
    { label: 'Gallery', to: '/gallery' },
    { label: 'Reviews', to: '/reviews' },
    { label: 'Track Booking', to: '/track' },
    { label: 'Contact Us', to: '/contact' },
  ],
  explore: [
    { label: 'Tour Packages', to: '/packages' },
    { label: 'Domestic Tours', to: '/domestic-tours' },
    { label: 'International Tours', to: '/international-tours' },
    { label: 'Destinations', to: '/destinations' },
    { label: 'FAQ', to: '/faq' },
  ],
  legal: [
    { label: 'Privacy Policy', to: '/privacy-policy' },
    { label: 'Terms & Conditions', to: '/terms-and-conditions' },
    { label: 'Cancellation & Refund Policy', to: '/cancellation-refund-policy' },
  ],
} as const;

export const BOOKING_STATUSES = [
  'awaiting_payment',
  'payment_failed',
  'paid',
  'confirmed',
  'cancelled',
  'completed',
  'refunded',
] as const;

export type BookingStatus = (typeof BOOKING_STATUSES)[number];

export const TRIP_BOOKING_STATUSES = [
  'new_enquiry',
  'pending',
  'pending_quotation',
  'quoted',
  'confirmed',
  'driver_assigned',
  'vehicle_assigned',
  'in_progress',
  'completed',
  'cancelled',
] as const;
