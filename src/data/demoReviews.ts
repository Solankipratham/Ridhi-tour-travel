/**
 * Centralised demo content for client presentations and local development.
 * The internal `source: 'demo'` flag is for Admin/DB only: public pages never
 * display demo labels or claim these people are verified customers. Approved
 * admin-managed reviews always take precedence over this fallback content.
 */
export type ReviewSource = 'demo' | 'real';
export type ReviewService =
  | 'round_trip'
  | 'airport_pickup'
  | 'airport_drop'
  | 'local_rental'
  | 'tour_package'
  | 'corporate';

export interface ReviewDisplay {
  id: string;
  name: string;
  initials: string;
  location?: string | null;
  rating: number;
  text: string;
  avatarUrl?: string | null;
  service?: ReviewService | null;
  journeyType?: string | null;
  vehicleCategory?: string | null;
  destination?: string | null;
  date?: string | null;
  source: ReviewSource;
  verified: boolean;
  featured?: boolean;
  displayOrder?: number;
}

export const REVIEW_SERVICE_OPTIONS: { value: ReviewService | 'all'; label: string }[] = [
  { value: 'all', label: 'All Reviews' },
  { value: 'round_trip', label: 'Round Trip' },
  { value: 'airport_pickup', label: 'Airport Pickup' },
  { value: 'airport_drop', label: 'Airport Drop' },
  { value: 'local_rental', label: 'Local Rental' },
  { value: 'tour_package', label: 'Tour Packages' },
  { value: 'corporate', label: 'Corporate Travel' },
];

export const REVIEW_SERVICE_LABELS: Record<ReviewService, string> = {
  round_trip: 'Round Trip',
  airport_pickup: 'Airport Pickup',
  airport_drop: 'Airport Drop',
  local_rental: 'Local Rental',
  tour_package: 'Tour Package',
  corporate: 'Corporate Travel',
};

export function normalizeReviewService(value: unknown): ReviewService | null {
  if (!value) return null;
  const normalized = String(value).trim().toLowerCase().replace(/[\s-]+/g, '_');
  if (normalized in REVIEW_SERVICE_LABELS) return normalized as ReviewService;
  if (normalized.includes('round')) return 'round_trip';
  if (normalized.includes('pickup') || normalized.includes('pick_up')) return 'airport_pickup';
  if (normalized.includes('drop')) return 'airport_drop';
  if (normalized.includes('local')) return 'local_rental';
  if (normalized.includes('tour') || normalized.includes('package')) return 'tour_package';
  if (normalized.includes('corporate') || normalized.includes('business')) return 'corporate';
  return null;
}

export function initialsFor(name: string): string {
  const initials = name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase() ?? '').join('');
  return initials || 'R';
}

export const DEMO_REVIEWS: ReviewDisplay[] = [
  {
    id: 'demo-review-round-trip',
    name: 'Aman Upadhyay',
    initials: 'AU',
    location: 'New Ranip, Ahmedabad',
    rating: 4.3,
    text: 'Booked a vehicle for a round trip from Ahmedabad. The driver was helpful and the journey was comfortable. Pickup took a little longer than expected, but the overall experience was good.',
    service: 'round_trip',
    journeyType: 'Round Trip',
    vehicleCategory: 'SUV',
    date: '2026-10-18',
    source: 'demo',
    verified: false,
    featured: true,
    displayOrder: 1,
  },
  {
    id: 'demo-review-airport-pickup',
    name: 'Priya Patel',
    initials: 'PP',
    location: 'Gota, Ahmedabad',
    rating: 4.8,
    text: 'Our airport pickup was easy to arrange and the driver was waiting when we came out. The car was clean and there was enough space for our luggage. A stress-free start to the trip.',
    service: 'airport_pickup',
    journeyType: 'Airport Pickup',
    vehicleCategory: 'Premium SUV',
    date: '2026-10-12',
    source: 'demo',
    verified: false,
    featured: true,
    displayOrder: 2,
  },
  {
    id: 'demo-review-airport-drop',
    name: 'Neha Shah',
    initials: 'NS',
    location: 'Sabarmati, Ahmedabad',
    rating: 3.6,
    text: 'Good experience for our family trip to the airport. The vehicle was comfortable and the driver was helpful. Pickup coordination could have been a little smoother, but the trip itself was nice.',
    service: 'airport_drop',
    journeyType: 'Airport Drop',
    vehicleCategory: 'Sedan',
    date: '2026-10-05',
    source: 'demo',
    verified: false,
    featured: true,
    displayOrder: 3,
  },
  {
    id: 'demo-review-local-rental',
    name: 'Rohan Mehta',
    initials: 'RM',
    location: 'Chandkheda, Ahmedabad',
    rating: 4.1,
    text: 'Booked the car for local travel around Ahmedabad. It was convenient, the driver knew the area well and the vehicle was comfortable. There was a short wait at pickup, but the day went smoothly.',
    service: 'local_rental',
    journeyType: 'Local Rental',
    vehicleCategory: 'Ertiga',
    date: '2026-09-28',
    source: 'demo',
    verified: false,
    featured: true,
    displayOrder: 4,
  },
  {
    id: 'demo-review-tour-package',
    name: 'Kavita Joshi',
    initials: 'KJ',
    location: 'Gandhinagar',
    rating: 4.5,
    text: 'We travelled as a small group for a weekend trip from Gandhinagar. The Tempo Traveller was clean and comfortable, and the driver was patient with our schedule. Booking was simple too.',
    service: 'tour_package',
    journeyType: 'Tour Package',
    vehicleCategory: 'Tempo Traveller',
    date: '2026-09-20',
    source: 'demo',
    verified: false,
    featured: false,
    displayOrder: 5,
  },
  {
    id: 'demo-review-corporate',
    name: 'Arjun Solanki',
    initials: 'AS',
    location: 'Motera, Ahmedabad',
    rating: 4,
    text: 'We arranged transportation for our team from Motera. The coordination was easy, the vehicle was comfortable and the pickup worked well for everyone. Would use it again for office travel.',
    service: 'corporate',
    journeyType: 'Corporate Travel',
    vehicleCategory: 'Mini Bus',
    date: '2026-09-14',
    source: 'demo',
    verified: false,
    featured: false,
    displayOrder: 6,
  },
];
