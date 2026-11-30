import { CrudManager, type ColumnDef, type FieldDef } from '@/components/admin/CrudManager';
import { BOOKING_TYPES } from '@/lib/booking';

const FIELDS: FieldDef[] = [
  {
    key: 'code',
    label: 'Booking type',
    type: 'select',
    required: true,
    half: true,
    options: BOOKING_TYPES.map((item) => ({ value: item.value, label: item.label })),
    help: 'This value is stored in bookings. Use the same code in the public booking URL.',
  },
  { key: 'title', label: 'Title', required: true, half: true, placeholder: 'Airport Pickup' },
  { key: 'short_description', label: 'Short label / card text', half: true, help: 'Used on mobile tabs and service cards.' },
  { key: 'description', label: 'Description', type: 'textarea', help: 'Shown on the service card and booking form.' },
  {
    key: 'icon',
    label: 'Icon',
    type: 'select',
    half: true,
    options: ['ArrowRight', 'ArrowLeftRight', 'Plane', 'PlaneLanding', 'Clock', 'PackageOpen', 'BriefcaseBusiness', 'Repeat2', 'MapPin'].map((v) => ({ value: v, label: v })),
  },
  { key: 'sort_order', label: 'Display order', type: 'number', half: true },
  { key: 'enabled', label: 'Enabled on website', type: 'checkbox', half: true },
  { key: 'show_on_home', label: 'Show on homepage', type: 'checkbox', half: true },
  { key: 'fields', label: 'Field configuration (JSON)', type: 'json', help: 'Reserved for supported per-service fields; {} uses the standard booking fields.' },
];

const COLUMNS: ColumnDef[] = [
  { key: 'title', label: 'Service', render: (r) => <span className="font-semibold text-navy-950">{String(r.title ?? r.code ?? '—')}</span> },
  { key: 'code', label: 'Code', hideOnMobile: true },
  { key: 'sort_order', label: 'Order' },
  { key: 'enabled', label: 'Live', render: (r) => (r.enabled ? <span className="text-emerald-600">Yes</span> : <span className="text-navy-500">No</span>) },
  { key: 'show_on_home', label: 'Home', render: (r) => (r.show_on_home ? <span className="text-emerald-600">Yes</span> : <span className="text-navy-500">No</span>), hideOnMobile: true },
];

export default function AdminBookingServices() {
  return (
    <CrudManager
      title="Booking services"
      description="Control which journey types customers can select and how they are presented."
      table="booking_services"
      idKey="code"
      fields={FIELDS}
      columns={COLUMNS}
      searchKeys={['code', 'title', 'description']}
      orderBy={{ column: 'sort_order', ascending: true }}
      notice="Disabling a service removes its tab from the public booking form and homepage. Existing bookings remain unchanged."
      defaultForm={{ enabled: true, show_on_home: true, sort_order: 0, fields: {} }}
      validate={(v) => (BOOKING_TYPES.some((item) => item.value === v.code) ? null : 'Choose a valid booking type code.')}
    />
  );
}
