import { useState } from 'react';
import { CrudManager, type ColumnDef, type FieldDef } from '@/components/admin/CrudManager';
import { bookingServiceOptions, vehicleCategoryOptions, type Option } from '@/lib/adminOptions';
import { useEffect } from 'react';

type Tab = 'rules' | 'rentals' | 'coupons';

const RULE_FIELDS: FieldDef[] = [
  { key: 'name', label: 'Rule name', required: true, half: true },
  { key: 'booking_type', label: 'Booking type', type: 'select', required: true, half: true, options: ['one_way', 'round_trip', 'airport_pickup', 'airport_drop', 'local_rental', 'tour_package', 'corporate'].map((v) => ({ value: v, label: v.replace(/_/g, ' ') })) },
  { key: 'vehicle_category_id', label: 'Vehicle category', type: 'select', half: true },
  { key: 'rate_per_km', label: 'Rate per km (₹)', type: 'number', half: true },
  { key: 'rate_per_hour', label: 'Rate per hour (₹)', type: 'number', half: true },
  { key: 'rate_per_day', label: 'Rate per day (₹)', type: 'number', half: true },
  { key: 'route_from', label: 'Fixed route from', half: true },
  { key: 'route_to', label: 'Fixed route to', half: true },
  { key: 'package_name', label: 'Tour package name', half: true },
  { key: 'min_km', label: 'Minimum km', type: 'number', half: true },
  { key: 'driver_allowance', label: 'Driver allowance (₹)', type: 'number', half: true },
  { key: 'night_charge', label: 'Night charge (₹)', type: 'number', half: true },
  { key: 'extra_hour_rate', label: 'Extra hour rate (₹)', type: 'number', half: true },
  { key: 'extra_km_rate', label: 'Extra km rate (₹)', type: 'number', half: true },
  { key: 'toll_charge', label: 'Toll charge (₹)', type: 'number', half: true },
  { key: 'parking_charge', label: 'Parking charge (₹)', type: 'number', half: true },
  { key: 'tax_percent', label: 'Tax (%)', type: 'number', half: true },
  { key: 'toll_included', label: 'Toll included', type: 'checkbox', half: true },
  { key: 'parking_included', label: 'Parking included', type: 'checkbox', half: true },
  { key: 'active', label: 'Active', type: 'checkbox', half: true },
];

const RENTAL_FIELDS: FieldDef[] = [
  { key: 'name', label: 'Package name', required: true, half: true, placeholder: '8-hour city rental' },
  { key: 'duration_hours', label: 'Duration (hours)', type: 'number', required: true, half: true },
  { key: 'km_limit', label: 'KM limit', type: 'number', required: true, half: true },
  { key: 'price', label: 'Price (₹)', type: 'number', required: true, half: true },
  { key: 'extra_km_rate', label: 'Extra km rate (₹)', type: 'number', half: true },
  { key: 'extra_hour_rate', label: 'Extra hour rate (₹)', type: 'number', half: true },
  { key: 'sort_order', label: 'Sort order', type: 'number', half: true },
  { key: 'description', label: 'Description', type: 'textarea' },
  { key: 'active', label: 'Active', type: 'checkbox', half: true },
];

const COUPON_FIELDS: FieldDef[] = [
  { key: 'code', label: 'Coupon code', required: true, half: true, placeholder: 'WELCOME10' },
  { key: 'discount_type', label: 'Discount type', type: 'select', required: true, half: true, options: [{ value: 'flat', label: 'Flat amount' }, { value: 'percent', label: 'Percentage' }] },
  { key: 'discount_value', label: 'Discount value', type: 'number', required: true, half: true },
  { key: 'max_discount', label: 'Maximum discount (₹)', type: 'number', half: true },
  { key: 'min_amount', label: 'Minimum booking amount (₹)', type: 'number', half: true },
  { key: 'usage_limit', label: 'Usage limit', type: 'number', half: true },
  { key: 'valid_from', label: 'Valid from', type: 'date', half: true },
  { key: 'valid_until', label: 'Valid until', type: 'date', required: true, half: true },
  { key: 'active', label: 'Active', type: 'checkbox', half: true },
];

const COLUMNS: ColumnDef[] = [
  { key: 'name', label: 'Name', render: (r) => <span className="font-semibold text-navy-950">{String(r.name ?? r.code ?? '—')}</span> },
  { key: 'booking_type', label: 'Type', hideOnMobile: true },
  { key: 'rate_per_km', label: '₹/km', hideOnMobile: true },
  { key: 'price', label: 'Price (₹)' },
  { key: 'active', label: 'Active', render: (r) => (r.active ? <span className="text-emerald-600">Yes</span> : <span className="text-navy-500">No</span>) },
];

export default function AdminPricing() {
  const [tab, setTab] = useState<Tab>('rules');
  const [categories, setCategories] = useState<Option[]>([]);
  const [services, setServices] = useState<Option[]>([]);
  useEffect(() => {
    void vehicleCategoryOptions().then(setCategories);
    void bookingServiceOptions().then(setServices);
  }, []);
  const ruleFields = RULE_FIELDS.map((field) => {
    if (field.key === 'vehicle_category_id') return { ...field, options: categories };
    if (field.key === 'booking_type' && services.length) return { ...field, options: services };
    return field;
  });

  return (
    <>
      <div className="tab-strip" role="tablist" aria-label="Pricing sections">
        {([['rules', 'Trip rates'], ['rentals', 'Local rentals'], ['coupons', 'Coupons']] as const).map(([value, label]) => (
          <button
            key={value}
            type="button"
            role="tab"
            aria-selected={tab === value}
            onClick={() => setTab(value)}
            className={`tab-btn ${tab === value ? 'border-gold-500 text-navy-950' : 'border-transparent text-navy-500 hover:text-navy-800'}`}
          >
            {label}
          </button>
        ))}
      </div>
      {tab === 'rules' && (
        <CrudManager
          title="Pricing rules"
          table="pricing_rules"
          fields={ruleFields}
          columns={COLUMNS}
          searchKeys={['name', 'booking_type']}
          orderBy={{ column: 'created_at', ascending: false }}
          notice="Rules are reference rates for your team. Final quotations are set per booking."
        />
      )}
      {tab === 'rentals' && (
        <CrudManager
          title="Local rental packages"
          table="rental_packages"
          fields={RENTAL_FIELDS}
          columns={COLUMNS.map((c) => c.key === 'booking_type' ? { ...c, label: 'Duration', render: (r) => `${r.duration_hours ?? '—'}h / ${r.km_limit ?? '—'}km` } : c)}
          searchKeys={['name']}
          orderBy={{ column: 'sort_order', ascending: true }}
        />
      )}
      {tab === 'coupons' && (
        <CrudManager
          title="Coupons"
          table="coupons"
          fields={COUPON_FIELDS}
          columns={COLUMNS.map((c) => c.key === 'booking_type' ? { key: 'code', label: 'Code', render: (r) => <span className="font-semibold text-navy-950">{String(r.code ?? '—')}</span> } : c)}
          defaultForm={{ valid_from: new Date().toISOString().slice(0, 10) }}
          searchKeys={['code']}
          orderBy={{ column: 'created_at', ascending: false }}
          validate={(v) => (String(v.discount_value ?? '') === '' ? 'Discount value is required.' : null)}
        />
      )}
    </>
  );
}
