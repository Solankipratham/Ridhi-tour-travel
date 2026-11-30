import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle, CheckCircle2, Download, IndianRupee, Luggage, MessageSquare,
  RefreshCw, Users,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { AdminHeader } from './AdminLayout';
import { Alert, EmptyState, PageLoader, StatusBadge } from '@/components/ui';
import { bookingTypeLabel, type BookingType } from '@/lib/booking';
import { cn, formatDate, formatINR } from '@/lib/utils';

interface TripReportRow {
  id: string;
  booking_ref: string;
  booking_type: string;
  status: string;
  customer_name: string;
  phone: string;
  travel_date: string;
  passengers: number;
  payment_status: string;
  final_quotation: number | null;
  created_at: string;
}

interface PaymentReportRow {
  id: string;
  amount: number;
  status: string;
  created_at: string;
}

interface EnquiryReportRow {
  id: string;
  handled: boolean;
  created_at: string;
}

interface Filters {
  from: string;
  to: string;
  type: string;
  status: string;
}

const EMPTY_FILTERS: Filters = { from: '', to: '', type: 'all', status: 'all' };

const STATUS_OPTIONS = [
  'new_enquiry', 'pending', 'pending_quotation', 'quoted', 'confirmed',
  'driver_assigned', 'vehicle_assigned', 'in_progress', 'completed', 'cancelled',
];

function withinDateRange(value: string, from: string, to: string): boolean {
  if (!value) return false;
  const day = value.slice(0, 10);
  if (from && day < from) return false;
  if (to && day > to) return false;
  return true;
}

function csvCell(value: string | number | null | undefined): string {
  const raw = String(value ?? '');
  // Prevent spreadsheet formula execution from user-supplied booking fields.
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

function downloadCsv(filename: string, rows: (string | number | null | undefined)[][]) {
  const csv = rows.map((row) => row.map(csvCell).join(',')).join('\r\n');
  const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

export default function AdminReports() {
  const [trips, setTrips] = useState<TripReportRow[] | null>(null);
  const [payments, setPayments] = useState<PaymentReportRow[]>([]);
  const [enquiries, setEnquiries] = useState<EnquiryReportRow[]>([]);
  const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS);
  const [failedSources, setFailedSources] = useState<string[]>([]);
  const [reloading, setReloading] = useState(false);

  const load = async () => {
    setReloading(true);
    setFailedSources([]);
    const [tripRes, paymentRes, enquiryRes] = await Promise.all([
      supabase
        .from('trip_bookings')
        .select('id, booking_ref, booking_type, status, customer_name, phone, travel_date, passengers, payment_status, final_quotation, created_at')
        .order('created_at', { ascending: false })
        .limit(5000),
      supabase
        .from('payments')
        .select('id, amount, status, created_at')
        .order('created_at', { ascending: false })
        .limit(5000),
      supabase
        .from('enquiries')
        .select('id, handled, created_at')
        .order('created_at', { ascending: false })
        .limit(5000),
    ]);

    const failed: string[] = [];
    if (tripRes.error) failed.push('ground bookings');
    if (paymentRes.error) failed.push('package payments');
    if (enquiryRes.error) failed.push('website enquiries');
    if (!tripRes.error) setTrips((tripRes.data as TripReportRow[] | null) ?? []);
    if (!paymentRes.error) setPayments((paymentRes.data as PaymentReportRow[] | null) ?? []);
    if (!enquiryRes.error) setEnquiries((enquiryRes.data as EnquiryReportRow[] | null) ?? []);
    setFailedSources(failed);
    setReloading(false);
  };

  useEffect(() => {
    void load();
  }, []);

  const inRange = (date: string) => withinDateRange(date, filters.from, filters.to);

  const visibleTrips = useMemo(
    () => (trips ?? []).filter((row) => (
      inRange(row.created_at)
      && (filters.type === 'all' || row.booking_type === filters.type)
      && (filters.status === 'all' || row.status === filters.status)
    )),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [trips, filters],
  );

  const visiblePayments = useMemo(
    () => payments.filter((row) => inRange(row.created_at)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [payments, filters.from, filters.to],
  );

  const visibleEnquiries = useMemo(
    () => enquiries.filter((row) => inRange(row.created_at)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [enquiries, filters.from, filters.to],
  );

  const captured = visiblePayments.filter((row) => row.status === 'captured');
  const revenue = captured.reduce((sum, row) => sum + Number(row.amount || 0), 0);
  const confirmed = visibleTrips.filter((row) => ['confirmed', 'driver_assigned', 'vehicle_assigned', 'in_progress', 'completed'].includes(row.status)).length;
  const cancelled = visibleTrips.filter((row) => row.status === 'cancelled').length;
  const travellers = visibleTrips.reduce((sum, row) => sum + Number(row.passengers || 0), 0);

  const typeBreakdown = Object.entries(
    visibleTrips.reduce<Record<string, number>>((acc, row) => {
      acc[row.booking_type] = (acc[row.booking_type] ?? 0) + 1;
      return acc;
    }, {}),
  ).sort((a, b) => b[1] - a[1]);

  const statusBreakdown = Object.entries(
    visibleTrips.reduce<Record<string, number>>((acc, row) => {
      acc[row.status] = (acc[row.status] ?? 0) + 1;
      return acc;
    }, {}),
  ).sort((a, b) => b[1] - a[1]);

  const exportRows = () => {
    downloadCsv(`riddhi-report-${new Date().toISOString().slice(0, 10)}.csv`, [
      ['Booking ID', 'Type', 'Status', 'Customer', 'Phone', 'Travel date', 'Passengers', 'Payment status', 'Final quotation', 'Created at'],
      ...visibleTrips.map((row) => [
        row.booking_ref,
        bookingTypeLabel(row.booking_type as BookingType),
        row.status,
        row.customer_name,
        row.phone,
        row.travel_date,
        row.passengers,
        row.payment_status,
        row.final_quotation,
        row.created_at,
      ]),
    ]);
  };

  if (trips === null && !failedSources.length) return <PageLoader label="Loading reports" />;

  return (
    <div className="space-y-6">
      <AdminHeader
        title="Reports"
        description="Read-only performance summaries from bookings, payments and enquiries."
        action={
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn-outline !py-2 !text-sm" onClick={() => void load()} disabled={reloading}>
              <RefreshCw size={15} className={reloading ? 'animate-spin' : undefined} aria-hidden /> Refresh
            </button>
            <button type="button" className="btn-primary !py-2 !text-sm" onClick={exportRows} disabled={visibleTrips.length === 0}>
              <Download size={15} aria-hidden /> Export CSV
            </button>
          </div>
        }
      />

      {failedSources.length > 0 && (
        <Alert type="error">
          Some report sources could not be loaded: {failedSources.join(', ')}. Figures below cover the remaining sources only.
        </Alert>
      )}

      <section className="card p-5" aria-label="Report filters">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="label" htmlFor="report-from">Created from</label>
            <input id="report-from" type="date" className="input" value={filters.from} onChange={(e) => setFilters((f) => ({ ...f, from: e.target.value }))} />
          </div>
          <div>
            <label className="label" htmlFor="report-to">Created to</label>
            <input id="report-to" type="date" className="input" value={filters.to} onChange={(e) => setFilters((f) => ({ ...f, to: e.target.value }))} />
          </div>
          <div>
            <label className="label" htmlFor="report-type">Service</label>
            <select id="report-type" className="input" value={filters.type} onChange={(e) => setFilters((f) => ({ ...f, type: e.target.value }))}>
              <option value="all">All services</option>
              {[
                'one_way', 'round_trip', 'airport_pickup', 'airport_drop',
                'local_rental', 'tour_package', 'corporate',
              ].map((type) => (
                <option key={type} value={type}>{bookingTypeLabel(type as BookingType)}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="report-status">Status</label>
            <select id="report-status" className="input" value={filters.status} onChange={(e) => setFilters((f) => ({ ...f, status: e.target.value }))}>
              <option value="all">All statuses</option>
              {STATUS_OPTIONS.map((status) => <option key={status} value={status}>{status.replace(/_/g, ' ')}</option>)}
            </select>
          </div>
        </div>
        <button type="button" className="btn-ghost mt-3 !py-1 !text-xs" onClick={() => setFilters(EMPTY_FILTERS)}>
          Clear filters
        </button>
      </section>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi icon={Luggage} label="Ground bookings" value={visibleTrips.length} tint="bg-navy-50 text-navy-700" />
        <Kpi icon={CheckCircle2} label="Confirmed / in progress" value={confirmed} tint="bg-emerald-50 text-emerald-700" />
        <Kpi icon={Users} label="Travellers enquired" value={travellers} tint="bg-sky-50 text-sky-700" />
        <Kpi icon={IndianRupee} label="Captured package revenue" value={formatINR(revenue)} tint="bg-gold-50 text-gold-700" />
        <Kpi icon={AlertCircle} label="Cancelled trips" value={cancelled} tint="bg-red-50 text-red-700" />
        <Kpi icon={MessageSquare} label="Website enquiries" value={visibleEnquiries.length} tint="bg-purple-50 text-purple-700" />
        <Kpi icon={CheckCircle2} label="Enquiries handled" value={visibleEnquiries.filter((row) => row.handled).length} tint="bg-emerald-50 text-emerald-700" />
        <Kpi icon={IndianRupee} label="Captured payments" value={captured.length} tint="bg-gold-50 text-gold-700" />
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Breakdown title="Enquiries by service" rows={typeBreakdown.map(([key, count]) => [bookingTypeLabel(key as BookingType), count])} />
        <Breakdown title="Ground bookings by status" rows={statusBreakdown.map(([key, count]) => [key.replace(/_/g, ' '), count])} />
      </div>

      <section className="card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-6 py-4">
          <div>
            <h2 className="font-display text-lg font-semibold text-navy-950">Ground booking report</h2>
            <p className="text-xs text-navy-500">{visibleTrips.length} records in the selected range</p>
          </div>
        </div>
        {visibleTrips.length === 0 ? (
          <div className="p-5">
            <EmptyState
              icon={<Luggage size={32} aria-hidden />}
              title="No bookings match these filters"
              description="Adjust the date range, service or status to see more records."
            />
          </div>
        ) : (
          <div className="admin-table-wrap">
            <table className="admin-table min-w-[980px]">
              <thead>
                <tr>
                  <th>Booking ID</th>
                  <th>Customer</th>
                  <th>Service</th>
                  <th>Travel date</th>
                  <th>Travellers</th>
                  <th>Payment</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {visibleTrips.slice(0, 200).map((row) => (
                  <tr key={row.id}>
                    <td className="font-mono text-xs font-semibold text-navy-950">{row.booking_ref}</td>
                    <td>
                      <span className="block font-semibold text-navy-800">{row.customer_name}</span>
                      <span className="text-xs text-navy-500">{row.phone}</span>
                    </td>
                    <td>{bookingTypeLabel(row.booking_type as BookingType)}</td>
                    <td>{formatDate(row.travel_date)}</td>
                    <td>{row.passengers}</td>
                    <td>{row.payment_status}</td>
                    <td><StatusBadge status={row.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
            {visibleTrips.length > 200 && (
              <p className="border-t border-line px-6 py-3 text-xs text-navy-500">
                Showing the 200 most recent records. Export CSV for the full filtered set.
              </p>
            )}
          </div>
        )}
      </section>
    </div>
  );
}

function Kpi({ icon: Icon, label, value, tint }: {
  icon: typeof Luggage;
  label: string;
  value: string | number;
  tint: string;
}) {
  return (
    <div className="admin-kpi group">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-[11px] font-bold uppercase tracking-[0.12em] text-navy-500">{label}</p>
          <p className="mt-3 truncate font-display text-[28px] font-semibold leading-none tracking-tight text-navy-950">{value}</p>
        </div>
        <span className={cn('admin-icon-tile', tint)}><Icon size={19} aria-hidden /></span>
      </div>
    </div>
  );
}

function Breakdown({ title, rows }: { title: string; rows: [string, number][] }) {
  const max = Math.max(1, ...rows.map(([, count]) => count));
  return (
    <div className="card p-6">
      <h2 className="mb-4 font-display text-lg font-semibold text-navy-950">{title}</h2>
      {rows.length === 0 ? (
        <EmptyState title="No data in range" description="Try widening the date range or clearing filters." />
      ) : (
        <div className="space-y-3">
          {rows.map(([label, count]) => (
            <div key={label}>
              <div className="mb-1 flex items-center justify-between gap-3 text-xs">
                <span className="truncate font-semibold capitalize text-navy-700">{label}</span>
                <span className="text-navy-500">{count}</span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-navy-50">
                <div className="h-full rounded-full bg-gold-400" style={{ width: `${(count / max) * 100}%` }} />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
