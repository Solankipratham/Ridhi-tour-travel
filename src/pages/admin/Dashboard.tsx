import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Luggage, IndianRupee, Clock, CheckCircle2, XCircle, Users, CarFront,
  UserRound, ArrowRight, AlertCircle, TrendingUp, Inbox, ListChecks,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import type { Payment } from '@/types';
import { AdminHeader } from './AdminLayout';
import { StatusBadge, PageLoader, Alert, EmptyState } from '@/components/ui';
import { cn, formatINR, formatDate } from '@/lib/utils';
import { bookingTypeLabel, type BookingType } from '@/lib/booking';
import { staggerContainer, staggerItem } from '@/lib/motionVariants';

type TripRow = {
  id: string; booking_ref: string; booking_type: string; status: string;
  customer_name: string; phone: string; travel_date: string; created_at: string;
};

type RecentBooking = {
  id: string; booking_ref: string; customer_name: string; status: string;
};

interface Stats {
  totalTrips: number;
  newEnquiries: number;
  totalEnquiries: number;
  pendingEnquiries: number;
  confirmedTrips: number;
  completedTrips: number;
  todayEnquiries: number;
  totalVehicles: number;
  activeVehicles: number;
  vehiclesOnTrip: number;
  availableDrivers: number;
  packageRevenue: number;
  pendingPayments: number;
  totalCustomers: number;
  cancelledTrips: number;
}

export default function Dashboard() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [trips, setTrips] = useState<TripRow[]>([]);
  const [recent, setRecent] = useState<RecentBooking[]>([]);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [tripRes, vehicleRes, driverRes, paymentRes, bookingsRes, profilesRes, enquiriesRes] = await Promise.all([
        supabase.from('trip_bookings').select('id, booking_ref, booking_type, status, customer_name, phone, travel_date, created_at').order('created_at', { ascending: false }).limit(500),
        supabase.from('vehicles').select('id, status, active'),
        supabase.from('drivers').select('id, status, active'),
        supabase.from('payments').select('amount, status'),
        supabase.from('bookings').select('id, booking_ref, customer_name, status').order('created_at', { ascending: false }).limit(6),
        supabase.from('profiles').select('id', { count: 'exact', head: true }),
        supabase.from('enquiries').select('id, handled'),
      ]);

      if (cancelled) return;
      const failed = [tripRes, vehicleRes, driverRes, paymentRes, bookingsRes, profilesRes, enquiriesRes].find((r) => r.error);
      if (failed?.error) {
        console.error('[admin:dashboard]', failed.error.message);
        setError('Some dashboard figures could not be loaded. Please refresh.');
      }

      const tripRows = (tripRes.data ?? []) as TripRow[];
      const vehicles = (vehicleRes.data ?? []) as { id: string; status: string; active: boolean }[];
      const drivers = (driverRes.data ?? []) as { id: string; status: string; active: boolean }[];
      const payments = (paymentRes.data ?? []) as Payment[];
      const enquiries = (enquiriesRes.data ?? []) as { id: string; handled: boolean }[];
      const today = new Date().toISOString().slice(0, 10);

      setStats({
        totalTrips: tripRows.length,
        newEnquiries: tripRows.filter((t) => t.status === 'new_enquiry').length,
        totalEnquiries: enquiries.length,
        pendingEnquiries: enquiries.filter((e) => !e.handled).length,
        confirmedTrips: tripRows.filter((t) => ['confirmed', 'driver_assigned', 'vehicle_assigned', 'in_progress'].includes(t.status)).length,
        completedTrips: tripRows.filter((t) => t.status === 'completed').length,
        todayEnquiries: tripRows.filter((t) => t.created_at.slice(0, 10) === today).length,
        totalVehicles: vehicles.length,
        activeVehicles: vehicles.filter((v) => v.active).length,
        vehiclesOnTrip: vehicles.filter((v) => v.status === 'on_trip' || v.status === 'booked').length,
        availableDrivers: drivers.filter((d) => d.active && d.status === 'available').length,
        packageRevenue: payments.filter((p) => p.status === 'captured').reduce((sum, p) => sum + Number(p.amount || 0), 0),
        pendingPayments: payments.filter((p) => p.status === 'created' || p.status === 'authorized').length,
        totalCustomers: profilesRes.count ?? 0,
        cancelledTrips: tripRows.filter((t) => t.status === 'cancelled').length,
      });
      setTrips(tripRows);
      setRecent((bookingsRes.data ?? []) as RecentBooking[]);
    })();
    return () => { cancelled = true; };
  }, []);

  const typeBreakdown = Object.entries(
    trips.reduce<Record<string, number>>((acc, t) => {
      acc[t.booking_type] = (acc[t.booking_type] ?? 0) + 1;
      return acc;
    }, {}),
  ).sort((a, b) => b[1] - a[1]);

  const monthTrend = (() => {
    const months: { key: string; label: string; count: number }[] = [];
    const now = new Date();
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      months.push({
        key,
        label: d.toLocaleDateString('en-IN', { month: 'short' }),
        count: trips.filter((t) => t.created_at.slice(0, 7) === key).length,
      });
    }
    return months;
  })();
  const maxMonth = Math.max(1, ...monthTrend.map((m) => m.count));
  const maxType = Math.max(1, ...typeBreakdown.map(([, n]) => n));

  return (
    <>
      <AdminHeader title="Dashboard" description="A live view of enquiries, fleet and payments." />

      {error && <div className="mb-5"><Alert type="error">{error}</Alert></div>}
      {!stats ? <PageLoader label="Loading dashboard" /> : (
        <div className="space-y-6">
          <motion.div
            className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4"
            variants={staggerContainer()}
            initial="hidden"
            animate="show"
          >
            <Kpi icon={AlertCircle} label="New enquiries" value={stats.newEnquiries} tint="bg-amber-50 text-amber-700" to="/admin/trip-bookings" />
            <Kpi icon={Inbox} label="Total enquiries" value={stats.totalEnquiries} tint="bg-gold-50 text-gold-700" to="/admin/enquiries" />
            <Kpi icon={ListChecks} label="Pending enquiries" value={stats.pendingEnquiries} tint="bg-amber-50 text-amber-700" to="/admin/enquiries" />
            <Kpi icon={Clock} label="Enquiries today" value={stats.todayEnquiries} tint="bg-navy-50 text-navy-700" to="/admin/trip-bookings" />
            <Kpi icon={Luggage} label="Total ground bookings" value={stats.totalTrips} tint="bg-navy-50 text-navy-700" to="/admin/trip-bookings" />
            <Kpi icon={CheckCircle2} label="Confirmed / in progress" value={stats.confirmedTrips} tint="bg-emerald-50 text-emerald-700" to="/admin/trip-bookings" />
            <Kpi icon={CheckCircle2} label="Completed trips" value={stats.completedTrips} tint="bg-emerald-50 text-emerald-700" to="/admin/trip-bookings" />
            <Kpi icon={XCircle} label="Cancelled trips" value={stats.cancelledTrips} tint="bg-red-50 text-red-600" to="/admin/trip-bookings" />
            <Kpi icon={CarFront} label="Total vehicles" value={stats.totalVehicles} tint="bg-navy-50 text-navy-700" to="/admin/fleet" />
            <Kpi icon={TrendingUp} label="Vehicles on trip" value={stats.vehiclesOnTrip} tint="bg-sky-50 text-sky-700" to="/admin/fleet" />
            <Kpi icon={UserRound} label="Available drivers" value={stats.availableDrivers} tint="bg-purple-50 text-purple-700" to="/admin/drivers" />
            <Kpi icon={Users} label="Registered customers" value={stats.totalCustomers} tint="bg-indigo-50 text-indigo-700" to="/admin/customers" />
            <Kpi icon={IndianRupee} label="Package revenue (captured)" value={formatINR(stats.packageRevenue)} tint="bg-emerald-50 text-emerald-700" to="/admin/payments" />
            <Kpi icon={Clock} label="Pending payments" value={stats.pendingPayments} tint="bg-amber-50 text-amber-700" to="/admin/payments" />
          </motion.div>

          <div className="grid gap-5 lg:grid-cols-2">
            <div className="card p-6">
              <div className="mb-5 flex items-start gap-3">
                <span className="admin-icon-tile bg-navy-50 text-navy-700"><ListChecks size={19} aria-hidden /></span>
                <div>
                  <h2 className="font-display text-lg font-semibold text-navy-950">Enquiries by service</h2>
                  <p className="mt-0.5 text-xs text-navy-500">Based on all ground bookings on record.</p>
                </div>
              </div>
              {typeBreakdown.length === 0 ? (
                <EmptyState title="No enquiries yet" description="Booking enquiries will be broken down here once they arrive." />
              ) : (
                <div className="space-y-3">
                  {typeBreakdown.map(([type, count]) => (
                    <div key={type}>
                      <div className="mb-1 flex items-center justify-between text-xs">
                        <span className="font-semibold text-navy-700">{bookingTypeLabel(type as BookingType)}</span>
                        <span className="text-navy-500">{count}</span>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-navy-50">
                        <div className="h-full rounded-full bg-gold-400" style={{ width: `${(count / maxType) * 100}%` }} />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="card p-6">
              <div className="mb-5 flex items-start gap-3">
                <span className="admin-icon-tile bg-gold-50 text-gold-700"><TrendingUp size={19} aria-hidden /></span>
                <div>
                  <h2 className="font-display text-lg font-semibold text-navy-950">Enquiry trend</h2>
                  <p className="mt-0.5 text-xs text-navy-500">Last six months of booking enquiries.</p>
                </div>
              </div>
              <div className="flex h-44 items-end gap-3">
                {monthTrend.map((m) => (
                  <div key={m.key} className="flex flex-1 flex-col items-center gap-2">
                    <span className="text-[11px] font-semibold text-navy-600">{m.count}</span>
                    <div className="flex w-full flex-1 items-end">
                      <div className="w-full rounded-t-lg bg-navy-900/85 transition-all" style={{ height: `${Math.max(4, (m.count / maxMonth) * 100)}%` }} title={`${m.label}: ${m.count}`} />
                    </div>
                    <span className="text-[11px] text-navy-500">{m.label}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="card overflow-hidden">
            <div className="flex items-center justify-between border-b border-line px-6 py-4">
              <h2 className="font-display text-lg font-semibold text-navy-950">Recent ground enquiries</h2>
              <Link to="/admin/trip-bookings" className="inline-flex items-center gap-1 text-sm font-semibold text-gold-700 hover:underline">
                View all <ArrowRight size={15} aria-hidden />
              </Link>
            </div>
            {trips.length === 0 ? (
              <div className="p-5"><EmptyState title="No enquiries yet" description="Enquiries submitted through the website appear here in real time." /></div>
            ) : (
              <div className="admin-table-wrap">
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th>Booking ID</th>
                      <th>Customer</th>
                      <th>Service</th>
                      <th>Travel date</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {trips.slice(0, 6).map((t) => (
                      <tr key={t.id}>
                        <td className="font-mono text-xs font-semibold text-navy-950">{t.booking_ref}</td>
                        <td><span className="font-semibold text-navy-800">{t.customer_name}</span><span className="ml-2 text-xs text-navy-500">{t.phone}</span></td>
                        <td>{bookingTypeLabel(t.booking_type as BookingType)}</td>
                        <td>{formatDate(t.travel_date)}</td>
                        <td><StatusBadge status={t.status} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="grid gap-5 lg:grid-cols-3">
            <div className="card flex items-start gap-4 p-6">
              <span className="admin-icon-tile bg-red-50 text-red-600"><XCircle size={18} aria-hidden /></span>
              <div>
                <h2 className="font-display text-base font-semibold text-navy-950">Cancelled trips</h2>
                <p className="mt-2 font-display text-3xl font-semibold text-navy-950">{stats.cancelledTrips}</p>
              </div>
            </div>
            <div className="card flex items-start gap-4 p-6">
              <span className="admin-icon-tile bg-amber-50 text-amber-700"><Clock size={18} aria-hidden /></span>
              <div>
                <h2 className="font-display text-base font-semibold text-navy-950">Pending payments</h2>
                <p className="mt-2 font-display text-3xl font-semibold text-navy-950">{stats.pendingPayments}</p>
                <p className="mt-1 text-xs text-navy-500">Package bookings awaiting verification.</p>
              </div>
            </div>
            <div className="card flex items-start gap-4 p-6">
              <span className="admin-icon-tile bg-indigo-50 text-indigo-700"><Users size={18} aria-hidden /></span>
              <div>
                <h2 className="font-display text-base font-semibold text-navy-950">Registered customers</h2>
                <p className="mt-2 font-display text-3xl font-semibold text-navy-950">{stats.totalCustomers}</p>
                <p className="mt-1 text-xs text-navy-500">Profiles with a Supabase account.</p>
              </div>
            </div>
          </div>

          {recent.length > 0 && (
            <div className="card p-6">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="font-display text-lg font-semibold text-navy-950">Recent package bookings</h2>
                <Link to="/admin/bookings" className="text-sm font-semibold text-gold-700 hover:underline">View all</Link>
              </div>
              <div className="flex flex-wrap gap-3">
                {recent.map((b) => (
                  <div key={b.id} className="flex items-center gap-3 rounded-xl border border-line bg-navy-50/40 px-4 py-3">
                    <span className="font-mono text-xs font-semibold text-navy-950">{b.booking_ref}</span>
                    <span className="text-xs text-navy-600">{b.customer_name}</span>
                    <StatusBadge status={b.status} />
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </>
  );
}

function Kpi({ icon: Icon, label, value, tint, to }: {
  icon: typeof Luggage; label: string; value: string | number; tint: string; to: string;
}) {
  return (
    <motion.div variants={staggerItem} className="h-full">
      <Link to={to} className="admin-kpi group h-full">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="truncate text-[11px] font-bold uppercase tracking-[0.12em] text-navy-500">{label}</p>
            <p className="mt-3 truncate font-display text-[28px] font-semibold leading-none tracking-tight text-navy-950">{value}</p>
          </div>
          <span className={cn('admin-icon-tile', tint)}><Icon size={19} aria-hidden /></span>
        </div>
        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-navy-400 transition-colors group-hover:text-gold-700">
          Open <ArrowRight size={13} aria-hidden />
        </span>
      </Link>
    </motion.div>
  );
}
