import { supabase } from '@/lib/supabase';
import { bookingTypeLabel, type BookingType } from '@/lib/booking';
import type { Booking, BookingStatusHistory, Payment } from '@/types';

export type BookingSource = 'package' | 'trip';
export type BookingGroup = 'all' | 'upcoming' | 'completed' | 'cancelled' | 'pending';

export interface TripBookingRow {
  id: string;
  booking_ref: string;
  booking_type: BookingType;
  status: string;
  user_id: string | null;
  customer_name: string;
  phone: string;
  email: string | null;
  pickup_location: string;
  drop_location: string;
  airport: string;
  travel_date: string;
  travel_time: string;
  return_date: string | null;
  passengers: number;
  luggage: string;
  additional_stops: string;
  estimated_amount: number | null;
  final_quotation: number | null;
  advance_amount: number;
  balance_amount: number;
  payment_status: string;
  customer_notes: string;
  admin_notes: string;
  cancelled_at: string | null;
  created_at: string;
  updated_at: string;
  vehicles?: { name: string } | null;
  vehicle_categories?: { name: string } | null;
  packages?: { title: string } | null;
}

export interface TripStatusEvent {
  id: string;
  booking_id: string;
  old_status: string | null;
  new_status: string;
  reason: string;
  created_at: string;
}

export interface AccountBooking {
  id: string;
  ref: string;
  source: BookingSource;
  title: string;
  tripType: string;
  vehicle: string;
  pickup: string;
  destination: string;
  travelDate: string;
  returnDate: string | null;
  passengers: number;
  status: string;
  price: number | null;
  createdAt: string;
  updatedAt: string;
  cancelledAt: string | null;
  raw: Booking | TripBookingRow;
}

export interface AccountActivity {
  id: string;
  kind: 'booking_created' | 'status_changed' | 'payment_received' | 'profile_updated';
  title: string;
  detail: string;
  at: string;
  href?: string;
}

export interface AccountData {
  bookings: AccountBooking[];
  activities: AccountActivity[];
  payments: Payment[];
}

/**
 * trip_bookings has two foreign keys to vehicles (preferred and assigned), so
 * PostgREST needs an explicit constraint hint. The assigned vehicle is the one
 * customers should see once an operator confirms the booking.
 */
const TRIP_BOOKING_SELECT =
  '*, vehicles!trip_bookings_assigned_vehicle_id_fkey(name), vehicle_categories(name), packages(title)';

const PENDING_STATUSES = new Set([
  'awaiting_payment',
  'payment_failed',
  'new_enquiry',
  'pending',
  'pending_quotation',
  'quoted',
]);
const CANCELLED_STATUSES = new Set(['cancelled', 'refunded']);

export function bookingGroup(booking: Pick<AccountBooking, 'status' | 'travelDate'>): Exclude<BookingGroup, 'all'> {
  if (CANCELLED_STATUSES.has(booking.status)) return 'cancelled';
  if (booking.status === 'completed') return 'completed';
  if (PENDING_STATUSES.has(booking.status)) return 'pending';

  const endOfTravel = new Date(`${booking.travelDate}T23:59:59`);
  if (!Number.isNaN(endOfTravel.getTime()) && endOfTravel.getTime() >= Date.now()) return 'upcoming';

  // A past trip whose admin has not marked complete is still history, not pending.
  return 'completed';
}

export function normalisePackageBooking(row: Booking): AccountBooking {
  return {
    id: row.id,
    ref: row.booking_ref,
    source: 'package',
    title: row.packages?.title ?? 'Tour package',
    tripType: 'Tour package',
    vehicle: '—',
    pickup: row.pickup_location,
    destination: row.destinations?.name ?? '',
    travelDate: row.travel_date,
    returnDate: row.return_date,
    passengers: row.travellers,
    status: row.status,
    price: Number(row.amount),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    cancelledAt: row.cancelled_at,
    raw: row,
  };
}

export function normaliseTripBooking(row: TripBookingRow): AccountBooking {
  const vehicle = row.vehicles?.name ?? row.vehicle_categories?.name ?? 'To be assigned';
  return {
    id: row.id,
    ref: row.booking_ref,
    source: 'trip',
    title: row.packages?.title ?? bookingTypeLabel(row.booking_type),
    tripType: bookingTypeLabel(row.booking_type),
    vehicle,
    pickup: row.pickup_location || row.airport || '—',
    destination: row.drop_location || row.airport || '',
    travelDate: row.travel_date,
    returnDate: row.return_date,
    passengers: row.passengers,
    status: row.status,
    price: row.final_quotation !== null ? Number(row.final_quotation) : row.estimated_amount !== null ? Number(row.estimated_amount) : null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    cancelledAt: row.cancelled_at,
    raw: row,
  };
}

/**
 * Loads all customer-owned booking domains from Supabase. RLS restricts every
 * row to the signed-in user; the explicit user_id filters are defence in depth.
 */
export async function loadAccountData(userId: string): Promise<AccountData> {
  const [packageResult, tripResult, paymentResult, profileResult] = await Promise.all([
    supabase
      .from('bookings')
      .select('*, packages(id, slug, title, image_url, duration_days), destinations(name, slug)')
      .eq('user_id', userId)
      .order('created_at', { ascending: false }),
    supabase
      .from('trip_bookings')
      .select(TRIP_BOOKING_SELECT)
      .eq('user_id', userId)
      .order('created_at', { ascending: false }),
    supabase
      .from('payments')
      .select('*, bookings(booking_ref, status)')
      .order('created_at', { ascending: false }),
    supabase.from('profiles').select('created_at, updated_at').eq('id', userId).maybeSingle(),
  ]);

  if (packageResult.error) throw new Error(packageResult.error.message);
  if (tripResult.error) throw new Error(tripResult.error.message);
  if (paymentResult.error) throw new Error(paymentResult.error.message);

  const packageRows = (packageResult.data ?? []) as Booking[];
  const tripRows = (tripResult.data ?? []) as TripBookingRow[];
  const payments = (paymentResult.data ?? []) as Payment[];

  const bookings: AccountBooking[] = [
    ...packageRows.map(normalisePackageBooking),
    ...tripRows.map(normaliseTripBooking),
  ].sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  const packageIds = packageRows.map((b) => b.id);
  const tripIds = tripRows.map((b) => b.id);

  const [packageHistory, tripHistory] = await Promise.all([
    packageIds.length
      ? supabase.from('booking_status_history').select('*').in('booking_id', packageIds).order('created_at', { ascending: false })
      : Promise.resolve({ data: [] as BookingStatusHistory[], error: null }),
    tripIds.length
      ? supabase.from('trip_booking_status_history').select('*').in('booking_id', tripIds).order('created_at', { ascending: false })
      : Promise.resolve({ data: [] as TripStatusEvent[], error: null }),
  ]);

  if (packageHistory.error) throw new Error(packageHistory.error.message);
  if (tripHistory.error) throw new Error(tripHistory.error.message);

  const activities: AccountActivity[] = [];

  for (const b of bookings) {
    activities.push({
      id: `created-${b.source}-${b.id}`,
      kind: 'booking_created',
      title: `${b.ref} created`,
      detail: `${b.tripType} · ${b.title}`,
      at: b.createdAt,
      href: `/account/bookings/${b.id}`,
    });
  }

  for (const h of (packageHistory.data ?? []) as BookingStatusHistory[]) {
    const booking = bookings.find((b) => b.source === 'package' && b.id === h.booking_id);
    activities.push({
      id: `status-package-${h.id}`,
      kind: 'status_changed',
      title: `${booking?.ref ?? 'Booking'} status changed`,
      detail: `${String(h.old_status ?? 'created').replaceAll('_', ' ')} → ${h.new_status.replaceAll('_', ' ')}`,
      at: h.created_at,
      href: `/account/bookings/${h.booking_id}`,
    });
  }

  for (const h of (tripHistory.data ?? []) as TripStatusEvent[]) {
    const booking = bookings.find((b) => b.source === 'trip' && b.id === h.booking_id);
    activities.push({
      id: `status-trip-${h.id}`,
      kind: 'status_changed',
      title: `${booking?.ref ?? 'Booking'} status changed`,
      detail: `${String(h.old_status ?? 'new').replaceAll('_', ' ')} → ${h.new_status.replaceAll('_', ' ')}`,
      at: h.created_at,
      href: `/account/bookings/${h.booking_id}`,
    });
  }

  for (const p of payments) {
    if (p.status !== 'captured') continue;
    activities.push({
      id: `payment-${p.id}`,
      kind: 'payment_received',
      title: `Payment received for ${p.bookings?.booking_ref ?? 'booking'}`,
      detail: `₹${Number(p.amount).toLocaleString('en-IN')} captured successfully`,
      at: p.captured_at ?? p.created_at,
      href: `/account/bookings/${p.booking_id}`,
    });
  }

  const profile = profileResult.data as { created_at: string; updated_at: string } | null;
  if (profile && profile.updated_at > profile.created_at) {
    activities.push({
      id: 'profile-updated',
      kind: 'profile_updated',
      title: 'Profile updated',
      detail: 'Your account details were changed',
      at: profile.updated_at,
      href: '/account/profile',
    });
  }

  activities.sort((a, b) => b.at.localeCompare(a.at));
  return { bookings, activities, payments };
}

/** Single-row detail fetch. Both queries enforce ownership in SQL + RLS. */
export async function loadAccountBookingDetail(userId: string, id: string) {
  const [{ data: packageRow }, { data: tripRow }] = await Promise.all([
    supabase
      .from('bookings')
      .select('*, packages(id, slug, title, image_url, duration_days), destinations(name, slug)')
      .eq('id', id)
      .eq('user_id', userId)
      .maybeSingle(),
    supabase
      .from('trip_bookings')
      .select(TRIP_BOOKING_SELECT)
      .eq('id', id)
      .eq('user_id', userId)
      .maybeSingle(),
  ]);

  if (packageRow) {
    const booking = normalisePackageBooking(packageRow as unknown as Booking);
    const { data: history } = await supabase
      .from('booking_status_history')
      .select('*')
      .eq('booking_id', id)
      .order('created_at', { ascending: true })
      .limit(50);
    const { data: payments } = await supabase
      .from('payments')
      .select('*')
      .eq('booking_id', id)
      .order('created_at', { ascending: false });
    return { booking, history: history ?? [], payments: payments ?? [] };
  }

  if (tripRow) {
    const booking = normaliseTripBooking(tripRow as unknown as TripBookingRow);
    const { data: history } = await supabase
      .from('trip_booking_status_history')
      .select('*')
      .eq('booking_id', id)
      .order('created_at', { ascending: true })
      .limit(50);
    return { booking, history: history ?? [], payments: [] as Payment[] };
  }

  return null;
}
