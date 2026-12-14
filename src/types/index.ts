export type UserRole = 'customer' | 'support' | 'admin' | 'super_admin';
export type BookingStatus =
  | 'awaiting_payment'
  | 'payment_failed'
  | 'paid'
  | 'confirmed'
  | 'cancelled'
  | 'completed'
  | 'refunded';
export type PaymentStatus =
  | 'created'
  | 'authorized'
  | 'captured'
  | 'failed'
  | 'refunded'
  | 'partially_refunded';
export type NotificationPref = 'sms' | 'email' | 'both';
export type PackageCategory = 'domestic' | 'international';

export interface Profile {
  id: string;
  full_name: string;
  phone: string | null;
  email: string | null;
  avatar_url: string | null;
  phone_verified: boolean;
  email_verified: boolean;
  notification_pref: NotificationPref;
  marketing_opt_in: boolean;
  created_at: string;
  updated_at: string;
  clerk_user_id?: string | null;
  auth_provider?: string | null;
  account_status?: string | null;
  last_login_at?: string | null;
}

export interface Destination {
  id: string;
  slug: string;
  name: string;
  region: string;
  country: string;
  category: PackageCategory;
  summary: string;
  description: string;
  image_url: string | null;
  attractions: string[];
  featured: boolean;
  active: boolean;
  sort_order: number;
  meta_title: string | null;
  meta_description: string | null;
}

export interface ItineraryDay {
  day: number;
  title: string;
  details: string;
}

export interface Package {
  id: string;
  slug: string;
  title: string;
  subtitle: string;
  description: string;
  category: PackageCategory;
  destination_id: string | null;
  price_inr: number;
  discounted_price: number | null;
  duration_days: number;
  duration_nights: number;
  min_travellers: number;
  max_travellers: number;
  departure_cities: string[];
  inclusions: string[];
  exclusions: string[];
  itinerary: ItineraryDay[];
  image_url: string | null;
  gallery: string[];
  rating: number;
  review_count: number;
  featured: boolean;
  active: boolean;
  sort_order: number;
  meta_title: string | null;
  meta_description: string | null;
  destinations?: Pick<Destination, 'slug' | 'name' | 'region' | 'country' | 'image_url'> | null;
}

export interface Booking {
  id: string;
  booking_ref: string;
  user_id: string | null;
  package_id: string;
  destination_id: string | null;
  customer_name: string;
  phone: string;
  email: string;
  travel_date: string;
  return_date: string;
  travellers: number;
  pickup_location: string;
  special_requirements: string;
  notes: string;
  amount: number;
  currency: string;
  status: BookingStatus;
  status_reason: string;
  cancel_policy_tier: string;
  cancelled_at: string | null;
  confirmed_at: string | null;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
  packages?: Pick<Package, 'id' | 'slug' | 'title' | 'image_url' | 'duration_days'> | null;
  destinations?: Pick<Destination, 'name' | 'slug'> | null;
}

export interface Payment {
  id: string;
  booking_id: string;
  razorpay_order_id: string;
  razorpay_payment_id: string | null;
  amount: number;
  currency: string;
  status: PaymentStatus;
  method: string | null;
  failure_reason: string | null;
  refunded_amount: number;
  captured_at: string | null;
  refunded_at: string | null;
  created_at: string;
  bookings?: Pick<Booking, 'booking_ref' | 'status'> | null;
}

export interface BookingStatusHistory {
  id: string;
  booking_id: string;
  old_status: BookingStatus | null;
  new_status: BookingStatus;
  changed_by_role: string;
  reason: string;
  created_at: string;
}

export interface NotificationLog {
  id: string;
  user_id: string | null;
  booking_id: string | null;
  channel: 'sms' | 'email';
  type: string;
  recipient: string;
  status: 'pending' | 'sent' | 'failed' | 'skipped';
  provider: string;
  provider_message_id: string | null;
  error_message: string | null;
  attempts: number;
  last_attempt_at: string | null;
  sent_at: string | null;
  created_at: string;
  bookings?: Pick<Booking, 'booking_ref'> | null;
}

export interface AuditLog {
  id: string;
  actor_id: string | null;
  actor_role: string;
  action: string;
  entity_type: string;
  entity_id: string;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface DashboardStats {
  totalBookings: number;
  totalRevenue: number;
  pendingPayments: number;
  confirmedBookings: number;
  cancelledBookings: number;
  totalCustomers: number;
  recentActivity: Booking[];
}
