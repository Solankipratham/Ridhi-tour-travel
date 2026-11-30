// ---------------------------------------------------------------------------
// Customer account data layer.
//
// Critical properties:
//  - package + trip bookings are normalised into ONE shape
//  - every ownership query carries an explicit user_id filter (RLS is the
//    real boundary; the filter is defence in depth)
//  - the activity feed is derived ONLY from database rows, never mock data
// ---------------------------------------------------------------------------
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { fakeSupabase } from '../helpers';

vi.mock('@supabase/supabase-js', () => ({
  createClient: () => fakeSupabase.createClient(),
}));

import {
  bookingGroup,
  normalisePackageBooking,
  normaliseTripBooking,
  loadAccountData,
  loadAccountBookingDetail,
  type TripBookingRow,
} from '@/lib/account';
import { bookingTypeLabel } from '@/lib/booking';
import type { Booking, Payment } from '@/types';

const USER = 'user-1';

function packageRow(overrides: Partial<Booking> = {}): Booking {
  return {
    id: 'pkg-1',
    booking_ref: 'PKG001',
    user_id: USER,
    package_id: 'package-1',
    destination_id: null,
    customer_name: 'Asha Patel',
    phone: '+919876543210',
    email: 'asha@example.com',
    travel_date: '2030-04-10',
    return_date: '2030-04-14',
    travellers: 2,
    pickup_location: 'Ahmedabad',
    special_requirements: '',
    notes: '',
    amount: 24000,
    currency: 'INR',
    status: 'confirmed',
    status_reason: '',
    cancel_policy_tier: '',
    cancelled_at: null,
    confirmed_at: null,
    completed_at: null,
    created_at: '2026-01-01T10:00:00Z',
    updated_at: '2026-01-01T10:00:00Z',
    packages: {
      id: 'package-1',
      slug: 'golden-triangle',
      title: 'Golden Triangle',
      image_url: null,
      duration_days: 4,
    },
    destinations: { name: 'Delhi', slug: 'delhi' },
    ...overrides,
  };
}

function tripRow(overrides: Partial<TripBookingRow> = {}): TripBookingRow {
  return {
    id: 'trip-1',
    booking_ref: 'TRIP001',
    booking_type: 'airport_pickup',
    status: 'new_enquiry',
    user_id: USER,
    customer_name: 'Asha Patel',
    phone: '+919876543210',
    email: 'asha@example.com',
    pickup_location: 'Ahmedabad',
    drop_location: 'Sardar Patel International Airport',
    airport: 'AMD',
    travel_date: '2030-05-01',
    travel_time: '10:00',
    return_date: null,
    passengers: 3,
    luggage: '2 bags',
    additional_stops: '',
    estimated_amount: 1500,
    final_quotation: null,
    advance_amount: 0,
    balance_amount: 0,
    payment_status: 'unpaid',
    customer_notes: '',
    admin_notes: '',
    cancelled_at: null,
    created_at: '2026-01-02T10:00:00Z',
    updated_at: '2026-01-02T10:00:00Z',
    vehicles: null,
    vehicle_categories: null,
    packages: null,
    ...overrides,
  };
}

function paymentRow(overrides: Partial<Payment> = {}): Payment {
  return {
    id: 'pay-1',
    booking_id: 'pkg-1',
    razorpay_order_id: 'order_1',
    razorpay_payment_id: 'pay_1',
    amount: 24000,
    currency: 'INR',
    status: 'captured',
    method: 'upi',
    failure_reason: null,
    refunded_amount: 0,
    captured_at: '2026-01-03T10:00:00Z',
    refunded_at: null,
    created_at: '2026-01-03T10:00:00Z',
    bookings: { booking_ref: 'PKG001', status: 'confirmed' },
    ...overrides,
  };
}

function installBaseHandlers(): void {
  fakeSupabase.on('bookings', () => ({ data: [packageRow()], error: null }));
  fakeSupabase.on('trip_bookings', () => ({ data: [tripRow()], error: null }));
  fakeSupabase.on('payments', () => ({ data: [paymentRow()], error: null }));
  fakeSupabase.on('profiles', () => ({
    data: { created_at: '2026-01-01T00:00:00Z', updated_at: '2026-01-04T00:00:00Z' },
    error: null,
  }));
  fakeSupabase.on('booking_status_history', () => ({
    data: [
      {
        id: 'bh-1',
        booking_id: 'pkg-1',
        old_status: 'awaiting_payment',
        new_status: 'confirmed',
        reason: 'payment captured',
        created_at: '2026-01-03T09:00:00Z',
      },
    ],
    error: null,
  }));
  fakeSupabase.on('trip_booking_status_history', () => ({
    data: [
      {
        id: 'th-1',
        booking_id: 'trip-1',
        old_status: null,
        new_status: 'quoted',
        reason: '',
        created_at: '2026-01-02T12:00:00Z',
      },
    ],
    error: null,
  }));
}

describe('bookingGroup', () => {
  it('classifies terminal states before date logic', () => {
    expect(bookingGroup({ status: 'cancelled', travelDate: '2999-01-01' })).toBe('cancelled');
    expect(bookingGroup({ status: 'refunded', travelDate: '2999-01-01' })).toBe('cancelled');
    expect(bookingGroup({ status: 'completed', travelDate: '2999-01-01' })).toBe('completed');
  });

  it('classifies every pending state regardless of travel date', () => {
    for (const status of [
      'awaiting_payment',
      'payment_failed',
      'new_enquiry',
      'pending',
      'pending_quotation',
      'quoted',
    ]) {
      expect(bookingGroup({ status, travelDate: '2999-01-01' })).toBe('pending');
    }
  });

  it('uses the travel date for confirmed bookings', () => {
    expect(bookingGroup({ status: 'confirmed', travelDate: '2999-01-01' })).toBe('upcoming');
    expect(bookingGroup({ status: 'confirmed', travelDate: '2000-01-01' })).toBe('completed');
  });
});

describe('booking normalisation', () => {
  it('maps a package booking into the unified shape', () => {
    const b = normalisePackageBooking(packageRow());
    expect(b).toMatchObject({
      id: 'pkg-1',
      ref: 'PKG001',
      source: 'package',
      title: 'Golden Triangle',
      tripType: 'Tour package',
      destination: 'Delhi',
      passengers: 2,
      status: 'confirmed',
      price: 24000,
    });
  });

  it('prefers a final quotation over an estimate, and falls back to the estimate', () => {
    const quoted = normaliseTripBooking(tripRow({ final_quotation: 2750 }));
    expect(quoted.price).toBe(2750);
    expect(quoted.tripType).toBe(bookingTypeLabel('airport_pickup'));

    const estimated = normaliseTripBooking(tripRow());
    expect(estimated.price).toBe(1500);
  });

  it('falls back to a readable vehicle and trip type when relations are missing', () => {
    const b = normaliseTripBooking(
      tripRow({
        final_quotation: null,
        estimated_amount: null,
        vehicle_categories: { name: 'Sedan' },
      }),
    );
    expect(b.vehicle).toBe('Sedan');
    expect(b.price).toBeNull();
    expect(normaliseTripBooking(tripRow()).vehicle).toBe('To be assigned');
  });
});

describe('loadAccountData', () => {
  beforeEach(() => {
    fakeSupabase.reset();
    installBaseHandlers();
  });

  it('filters both booking domains by the signed-in user id', async () => {
    await loadAccountData(USER);
    expect(fakeSupabase.opsFor('bookings')[0]?.filters).toContainEqual(['user_id', USER]);
    expect(fakeSupabase.opsFor('trip_bookings')[0]?.filters).toContainEqual(['user_id', USER]);
  });

  it('uses an explicit vehicle FK hint because trip_bookings has two vehicle relations', async () => {
    await loadAccountData(USER);
    expect(fakeSupabase.opsFor('trip_bookings')[0]?.columns).toBe(
      '*, vehicles!trip_bookings_assigned_vehicle_id_fkey(name), vehicle_categories(name), packages(title)',
    );
  });

  it('merges and sorts package + trip bookings newest first', async () => {
    const data = await loadAccountData(USER);
    expect(data.bookings.map((b) => b.id)).toEqual(['trip-1', 'pkg-1']);
    expect(data.bookings.map((b) => b.source)).toEqual(['trip', 'package']);
  });

  it('builds activity only from real booking, history and payment rows', async () => {
    const data = await loadAccountData(USER);
    const byKind = (kind: string) => data.activities.filter((a) => a.kind === kind);

    expect(byKind('booking_created')).toHaveLength(2);
    expect(byKind('status_changed')).toHaveLength(2);
    expect(byKind('payment_received')).toHaveLength(1);
    expect(byKind('profile_updated')).toHaveLength(1);
    expect(data.activities.some((a) => a.title.includes('PKG001'))).toBe(true);
    expect(data.activities.every((a) => a.href?.startsWith('/account/'))).toBe(true);
  });

  it('does not invent a profile-updated event when the profile never changed', async () => {
    fakeSupabase.on('profiles', () => ({
      data: { created_at: '2026-01-01T00:00:00Z', updated_at: '2026-01-01T00:00:00Z' },
      error: null,
    }));
    const data = await loadAccountData(USER);
    expect(data.activities.some((a) => a.kind === 'profile_updated')).toBe(false);
  });

  it('propagates a booking query error instead of showing stale data', async () => {
    fakeSupabase.on('bookings', () => ({ data: null, error: { message: 'rls denied' } }));
    await expect(loadAccountData(USER)).rejects.toThrow('rls denied');
  });
});

describe('loadAccountBookingDetail', () => {
  beforeEach(() => {
    fakeSupabase.reset();
    installBaseHandlers();
  });

  it('returns null for a booking the user does not own', async () => {
    fakeSupabase.on('bookings', () => ({ data: null, error: null }));
    fakeSupabase.on('trip_bookings', () => ({ data: null, error: null }));
    expect(await loadAccountBookingDetail(USER, 'someone-elses-id')).toBeNull();
  });

  it('enforces user_id AND id for the detail lookup', async () => {
    await loadAccountBookingDetail(USER, 'pkg-1');
    const op = fakeSupabase.opsFor('bookings').find((o) => o.filters.some((f) => f[0] === 'id'));
    expect(op?.filters).toContainEqual(['id', 'pkg-1']);
    expect(op?.filters).toContainEqual(['user_id', USER]);
  });

  it('returns package status history and payments together', async () => {
    const detail = await loadAccountBookingDetail(USER, 'pkg-1');
    expect(detail?.booking.source).toBe('package');
    expect(detail?.history).toHaveLength(1);
    expect(detail?.payments).toHaveLength(1);
  });

  it('returns trip status history with no fabricated payments', async () => {
    fakeSupabase.on('bookings', () => ({ data: null, error: null }));
    const detail = await loadAccountBookingDetail(USER, 'trip-1');
    expect(detail?.booking.source).toBe('trip');
    expect(detail?.history).toHaveLength(1);
    expect(detail?.payments).toEqual([]);
  });
});
