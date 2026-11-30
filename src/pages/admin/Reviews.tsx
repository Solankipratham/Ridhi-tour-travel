import { CrudManager, type ColumnDef, type FieldDef } from '@/components/admin/CrudManager';
import { RatingStars } from '@/components/RatingStars';
import { REVIEW_SERVICE_OPTIONS } from '@/data/demoReviews';
import { parseRating } from '@/lib/rating';

const serviceOptions = REVIEW_SERVICE_OPTIONS.filter((o) => o.value !== 'all').map((o) => ({ value: String(o.value), label: o.label }));

const FIELDS: FieldDef[] = [
  { key: 'customer_name', label: 'Customer name', required: true, half: true },
  { key: 'customer_location', label: 'Customer location', half: true, placeholder: 'New Ranip, Ahmedabad' },
  { key: 'avatar_url', label: 'Avatar URL (https)', type: 'url', half: true },
  {
    key: 'rating',
    label: 'Rating (1.0–5.0)',
    type: 'number',
    required: true,
    half: true,
    min: 1,
    max: 5,
    step: 0.1,
    help: 'Use one decimal, for example 3.6, 4.3 or 5.0.',
  },
  { key: 'service_category', label: 'Service category', type: 'select', options: serviceOptions, half: true },
  { key: 'trip_type', label: 'Trip type / title', half: true, placeholder: 'Airport transfer' },
  { key: 'vehicle_category', label: 'Vehicle category', half: true, placeholder: 'SUV' },
  { key: 'destination', label: 'Trip destination', half: true, placeholder: 'Ahmedabad' },
  { key: 'review_date', label: 'Review date', type: 'date', half: true },
  {
    key: 'source',
    label: 'Review type',
    type: 'select',
    half: true,
    options: [
      { value: 'real', label: 'Real Customer Review' },
      { value: 'demo', label: 'Demo Content (internal)' },
    ],
  },
  { key: 'verified', label: 'Verified review', type: 'checkbox', half: true, help: 'Only enable after actually verifying a real customer review.' },
  { key: 'status', label: 'Status', type: 'select', options: [{ value: 'pending', label: 'Pending' }, { value: 'approved', label: 'Approved (published)' }, { value: 'rejected', label: 'Rejected' }], half: true },
  { key: 'featured', label: 'Featured', type: 'checkbox', half: true },
  { key: 'display_order', label: 'Display order', type: 'number', half: true },
  { key: 'text', label: 'Review text', type: 'textarea', required: true },
];

const COLUMNS: ColumnDef[] = [
  { key: 'customer_name', label: 'Customer', render: (r) => <span className="font-semibold text-navy-950">{String(r.customer_name ?? '—')}</span> },
  { key: 'service_category', label: 'Service', hideOnMobile: true },
  {
    key: 'rating',
    label: 'Rating',
    render: (r) => {
      const rating = parseRating(r.rating);
      return rating === null ? <span className="text-navy-500">—</span> : <RatingStars rating={rating} size={12} />;
    },
  },
  { key: 'source', label: 'Type', render: (r) => <span className={`badge ${r.source === 'demo' ? 'bg-gold-50 text-gold-800' : 'bg-navy-50 text-navy-700'}`}>{r.source === 'demo' ? 'Demo' : 'Real'}</span> },
  { key: 'verified', label: 'Verified', render: (r) => (r.verified ? <span className="badge bg-emerald-50 text-emerald-700">Verified</span> : <span className="text-navy-500">—</span>), hideOnMobile: true },
  { key: 'status', label: 'Status', render: (r) => {
    const status = String(r.status ?? '');
    const cls = status === 'approved' ? 'bg-emerald-50 text-emerald-700' : status === 'rejected' ? 'bg-red-50 text-red-700' : 'bg-amber-50 text-amber-700';
    return <span className={`badge ${cls}`}>{status}</span>;
  } },
];

export default function AdminReviews() {
  return (
    <CrudManager
      title="Reviews"
      description="Add, edit, publish and categorise customer feedback with decimal ratings."
      table="reviews"
      fields={FIELDS}
      columns={COLUMNS}
      searchKeys={['customer_name', 'customer_location', 'trip_type', 'text']}
      filters={[
        { key: 'status', label: 'Status', options: [{ value: 'pending', label: 'Pending' }, { value: 'approved', label: 'Approved' }, { value: 'rejected', label: 'Rejected' }] },
        { key: 'source', label: 'Type', options: [{ value: 'real', label: 'Real' }, { value: 'demo', label: 'Demo' }] },
        { key: 'service_category', label: 'Service', options: serviceOptions },
      ]}
      orderBy={{ column: 'display_order', ascending: true }}
      notice="Only approved reviews appear publicly. Demo content is marked internally and can be replaced with real reviews at any time; never mark a review verified unless verification was actually performed."
      defaultForm={{ status: 'pending', source: 'real', verified: false, rating: 4.5, display_order: 0 }}
      validate={(v) => {
        if (parseRating(v.rating) === null) return 'Rating must be between 1.0 and 5.0, using one decimal place.';
        if (String(v.text ?? '').trim().length < 10) return 'Review text must be at least 10 characters.';
        if (!String(v.customer_name ?? '').trim()) return 'Customer name is required.';
        if (v.verified && v.source !== 'real') return 'Only real customer reviews can be marked verified.';
        return null;
      }}
    />
  );
}
