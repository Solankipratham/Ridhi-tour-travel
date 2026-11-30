import { useEffect, useState } from 'react';
import { CrudManager, type ColumnDef, type FieldDef } from '@/components/admin/CrudManager';
import { VehicleImage } from '@/components/VehicleImage';
import { vehicleCategoryOptions, type Option } from '@/lib/adminOptions';
import { StatusBadge } from '@/components/ui';
import { VehicleImageManager } from '@/components/admin/VehicleImageManager';

type Tab = 'vehicles' | 'categories' | 'images';

const VEHICLE_FIELDS: FieldDef[] = [
  { key: 'name', label: 'Vehicle name', required: true, half: true, placeholder: 'e.g. Swift Dzire' },
  { key: 'slug', label: 'URL slug', half: true, placeholder: 'swift-dzire', help: 'Lowercase letters and hyphens only.' },
  { key: 'brand', label: 'Brand', half: true, placeholder: 'Maruti' },
  { key: 'model', label: 'Model', half: true, placeholder: 'Dzire' },
  { key: 'category_id', label: 'Category', type: 'select', half: true },
  { key: 'registration_number', label: 'Registration number', half: true, placeholder: 'GJ01 AB 1234' },
  { key: 'seating_capacity', label: 'Seating capacity', type: 'number', half: true, required: true },
  { key: 'fuel_type', label: 'Fuel type', type: 'select', half: true, options: ['petrol', 'diesel', 'cng', 'electric', 'hybrid'].map((v) => ({ value: v, label: v })) },
  { key: 'transmission', label: 'Transmission', type: 'select', half: true, options: [{ value: 'automatic', label: 'Automatic' }, { value: 'manual', label: 'Manual' }] },
  { key: 'status', label: 'Status', type: 'select', half: true, options: ['available', 'booked', 'on_trip', 'maintenance', 'inactive'].map((v) => ({ value: v, label: v.replace(/_/g, ' ') })) },
  { key: 'luggage_capacity', label: 'Luggage capacity', half: true, placeholder: 'e.g. 2 large bags' },
  { key: 'suitable_usage', label: 'Suitable usage', half: true, placeholder: 'e.g. Family outstation trips' },
  { key: 'images', label: 'Images', type: 'images', help: 'Upload images or paste one https image URL per line. Uploads go to the public fleet-media bucket.' },
  { key: 'features', label: 'Features', type: 'tags', help: 'Comma or newline separated, e.g. USB charging, Music system' },
  { key: 'description', label: 'Description', type: 'textarea' },
  { key: 'rate_per_km', label: 'Rate per km (₹)', type: 'number', half: true },
  { key: 'local_rental_price', label: 'Local rental base price (₹)', type: 'number', half: true },
  { key: 'airport_price', label: 'Airport transfer base price (₹)', type: 'number', half: true },
  { key: 'extra_km_rate', label: 'Extra km rate (₹)', type: 'number', half: true },
  { key: 'extra_hour_rate', label: 'Extra hour rate (₹)', type: 'number', half: true },
  { key: 'min_km_per_day', label: 'Minimum km per day', type: 'number', half: true },
  { key: 'driver_allowance', label: 'Driver allowance (₹)', type: 'number', half: true },
  { key: 'night_charge', label: 'Night charge (₹)', type: 'number', half: true },
  { key: 'sort_order', label: 'Sort order', type: 'number', half: true },
  { key: 'maintenance_notes', label: 'Maintenance notes', type: 'textarea' },
  { key: 'meta_title', label: 'SEO title', half: true },
  { key: 'meta_description', label: 'SEO description', half: true },
  { key: 'ac', label: 'Air conditioned', type: 'checkbox', half: true },
  { key: 'featured', label: 'Featured on homepage', type: 'checkbox', half: true },
  { key: 'active', label: 'Visible on website', type: 'checkbox', half: true },
];

const VEHICLE_COLUMNS: ColumnDef[] = [
  {
    key: 'name',
    label: 'Vehicle',
    render: (r) => <span className="font-semibold text-navy-950">{[r.brand, r.name].filter(Boolean).join(' ') || '—'}</span>,
  },
  {
    key: 'photo',
    label: 'Photo',
    hideOnMobile: true,
    render: (r) => {
      const urls = Array.isArray(r.images)
        ? r.images.map((url) => String(url).trim())
        : String(r.images ?? '').split(/[\n,]+/).map((url) => url.trim());
      const name = [r.brand, r.name].filter(Boolean).join(' ') || 'Vehicle';
      return (
        <VehicleImage
          src={urls.find(Boolean) ?? ''}
          alt={`${name} photo`}
          aspect="aspect-[4/3]"
          className="h-10 w-14 rounded-lg border border-line"
        />
      );
    },
  },
  { key: 'category', label: 'Category' },
  { key: 'seating_capacity', label: 'Seats' },
  { key: 'status', label: 'Status', render: (r) => <StatusBadge status={String(r.status ?? '')} /> },
  { key: 'rate_per_km', label: '₹/km', render: (r) => r.rate_per_km ? `₹${Number(r.rate_per_km).toLocaleString('en-IN')}` : '—' },
  { key: 'active', label: 'Live', render: (r) => (r.active ? <span className="text-emerald-600">Yes</span> : <span className="text-navy-500">No</span>), hideOnMobile: true },
];

const CATEGORY_FIELDS: FieldDef[] = [
  { key: 'name', label: 'Category name', required: true, half: true },
  { key: 'slug', label: 'Slug', required: true, half: true, placeholder: 'sedan' },
  { key: 'description', label: 'Description', type: 'textarea' },
  { key: 'image_url', label: 'Image URL (https)', type: 'url' },
  { key: 'capacity_min', label: 'Minimum seats', type: 'number', half: true },
  { key: 'capacity_max', label: 'Maximum seats', type: 'number', half: true },
  { key: 'sort_order', label: 'Sort order', type: 'number', half: true },
  { key: 'featured', label: 'Featured', type: 'checkbox', half: true },
  { key: 'active', label: 'Visible', type: 'checkbox', half: true },
];

const CATEGORY_COLUMNS: ColumnDef[] = [
  { key: 'name', label: 'Category', render: (r) => <span className="font-semibold text-navy-950">{String(r.name ?? '—')}</span> },
  { key: 'slug', label: 'Slug' },
  { key: 'capacity_min', label: 'Min seats' },
  { key: 'capacity_max', label: 'Max seats' },
  { key: 'active', label: 'Live', render: (r) => (r.active ? <span className="text-emerald-600">Yes</span> : <span className="text-navy-500">No</span>) },
];

export default function AdminFleet() {
  const [tab, setTab] = useState<Tab>('vehicles');
  const [categories, setCategories] = useState<Option[]>([]);

  useEffect(() => {
    void vehicleCategoryOptions().then(setCategories);
  }, []);

  const fields = VEHICLE_FIELDS.map((f) => f.key === 'category_id' ? { ...f, options: categories } : f);

  return (
    <>
      <div className="tab-strip" role="tablist" aria-label="Fleet sections">
        {([['vehicles', 'Vehicles'], ['images', 'Images'], ['categories', 'Categories']] as const).map(([value, label]) => (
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

      {tab === 'images' ? (
        <VehicleImageManager />
      ) : tab === 'vehicles' ? (
        <CrudManager
          title="Vehicles"
          table="vehicles"
          select="*, vehicle_categories(name)"
          fields={fields}
          columns={VEHICLE_COLUMNS.map((c) => c.key === 'category' ? { ...c, render: (r) => String((r.vehicle_categories as { name?: string } | null)?.name ?? '—') } : c)}
          searchKeys={['name', 'brand', 'model', 'registration_number']}
          orderBy={{ column: 'sort_order', ascending: true }}
          uploadBucket="fleet-media"
          notice="Edit vehicle details and confirmed per-km rates here. Vehicles with no confirmed rate are shown as Price on Request. Inactive vehicles are hidden from the public fleet."
          validate={(v) => (String(v.name ?? '').trim().length < 2 ? 'Vehicle name is required.' : null)}
        />
      ) : (
        <CrudManager
          title="Vehicle categories"
          table="vehicle_categories"
          fields={CATEGORY_FIELDS}
          columns={CATEGORY_COLUMNS}
          searchKeys={['name', 'slug']}
          orderBy={{ column: 'sort_order', ascending: true }}
          notice="Categories are used by the public booking form."
        />
      )}
    </>
  );
}
