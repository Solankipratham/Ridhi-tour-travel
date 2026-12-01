import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}

const inr = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
});

export function formatINR(amount: number): string {
  return inr.format(Number.isFinite(amount) ? amount : 0);
}

/** `DD MMM YYYY` in Indian format (zero-padded day). */
export function formatDate(dateStr: string): string {
  const d = new Date(dateStr.length === 10 ? `${dateStr}T00:00:00` : dateStr);
  if (Number.isNaN(d.getTime())) return dateStr;
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${String(d.getDate()).padStart(2, '0')} ${months[d.getMonth()]} ${d.getFullYear()}`;
}

/** `DD MMM YYYY, hh:mm AM/PM` in Indian format (Asia/Kolkata). */
export function formatDateTime(dateStr: string): string {
  if (!dateStr) return '—';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return dateStr;
  const ist = new Date(d.toLocaleString('en-US', { timeZone: 'Asia/Kolkata' }));
  if (Number.isNaN(ist.getTime())) return dateStr;
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const day = String(ist.getDate()).padStart(2, '0');
  const month = months[ist.getMonth()];
  const year = ist.getFullYear();
  let hours = ist.getHours();
  const ampm = hours >= 12 ? 'PM' : 'AM';
  hours = hours % 12 || 12;
  const hh = String(hours).padStart(2, '0');
  const mm = String(ist.getMinutes()).padStart(2, '0');
  return `${day} ${month} ${year}, ${hh}:${mm} ${ampm}`;
}

export function daysBetween(from: string, to: string): number {
  const a = new Date(`${from}T00:00:00Z`).getTime();
  const b = new Date(`${to}T00:00:00Z`).getTime();
  if (Number.isNaN(a) || Number.isNaN(b)) return 0;
  return Math.max(0, Math.round((b - a) / 86_400_000));
}

/** Indian mobile validation used across forms (mirrors server rules). */
export function isValidIndianMobile(value: string): boolean {
  return /^\+91[6-9]\d{9}$/.test(value);
}

/** Normalises user input ("98765 43210", "+919876543210") to E.164. */
export function normaliseIndianMobile(value: string): string | null {
  const digits = value.replace(/\D/g, '');
  if (/^91[6-9]\d{9}$/.test(digits)) return `+${digits}`;
  if (/^[6-9]\d{9}$/.test(digits)) return `+91${digits}`;
  if (/^0[6-9]\d{9}$/.test(digits)) return `+91${digits.slice(1)}`;
  return null;
}

export function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60_000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 30) return `${days}d ago`;
  return formatDate(iso);
}

export const STATUS_STYLES: Record<string, string> = {
  awaiting_payment: 'bg-amber-50 text-amber-700 border border-amber-200',
  payment_failed: 'bg-red-50 text-red-700 border border-red-200',
  paid: 'bg-blue-50 text-blue-700 border border-blue-200',
  confirmed: 'bg-emerald-50 text-emerald-700 border border-emerald-200',
  cancelled: 'bg-slate-100 text-slate-600 border border-slate-200',
  completed: 'bg-navy-50 text-navy-700 border border-navy-200',
  refunded: 'bg-purple-50 text-purple-700 border border-purple-200',
  sent: 'bg-emerald-50 text-emerald-700 border border-emerald-200',
  failed: 'bg-red-50 text-red-700 border border-red-200',
  pending: 'bg-amber-50 text-amber-700 border border-amber-200',
  skipped: 'bg-slate-100 text-slate-600 border border-slate-200',
  created: 'bg-slate-100 text-slate-600 border border-slate-200',
  captured: 'bg-emerald-50 text-emerald-700 border border-emerald-200',
  refunded_payment: 'bg-purple-50 text-purple-700 border border-purple-200',
  duplicate: 'bg-slate-100 text-slate-600 border border-slate-200',
  processed: 'bg-emerald-50 text-emerald-700 border border-emerald-200',
  received: 'bg-blue-50 text-blue-700 border border-blue-200',
  new_enquiry: 'bg-amber-50 text-amber-700 border border-amber-200',
  pending_quotation: 'bg-orange-50 text-orange-700 border border-orange-200',
  quoted: 'bg-blue-50 text-blue-700 border border-blue-200',
  driver_assigned: 'bg-purple-50 text-purple-700 border border-purple-200',
  vehicle_assigned: 'bg-indigo-50 text-indigo-700 border border-indigo-200',
  in_progress: 'bg-sky-50 text-sky-700 border border-sky-200',
  unpaid: 'bg-slate-100 text-slate-600 border border-slate-200',
  partial: 'bg-amber-50 text-amber-700 border border-amber-200',
};

export function statusLabel(status: string): string {
  return status.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}
