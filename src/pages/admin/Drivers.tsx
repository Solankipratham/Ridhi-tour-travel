import { useEffect, useState } from 'react';
import { CrudManager, type ColumnDef, type FieldDef } from '@/components/admin/CrudManager';
import { vehicleOptions, type Option } from '@/lib/adminOptions';
import { StatusBadge } from '@/components/ui';

const FIELDS: FieldDef[] = [
  { key: 'name', label: 'Driver name', required: true, half: true },
  { key: 'phone', label: 'Mobile (+91...)', required: true, half: true, placeholder: '+919876543210' },
  { key: 'email', label: 'Email', type: 'email', half: true },
  { key: 'license_number', label: 'License number', required: true, half: true },
  { key: 'license_expiry', label: 'License expiry', type: 'date', required: true, half: true },
  { key: 'status', label: 'Status', type: 'select', half: true, options: ['available', 'assigned', 'on_trip', 'inactive'].map((v) => ({ value: v, label: v.replace(/_/g, ' ') })) },
  { key: 'assigned_vehicle_id', label: 'Assigned vehicle', type: 'select', half: true },
  { key: 'profile_image', label: 'Profile image URL (https)', type: 'url' },
  { key: 'address', label: 'Address', type: 'textarea' },
  { key: 'notes', label: 'Internal notes', type: 'textarea' },
  { key: 'active', label: 'Active', type: 'checkbox', half: true },
];

const COLUMNS: ColumnDef[] = [
  { key: 'name', label: 'Driver', render: (r) => <span className="font-semibold text-navy-950">{String(r.name ?? '—')}</span> },
  { key: 'phone', label: 'Phone' },
  { key: 'license_number', label: 'License', hideOnMobile: true },
  { key: 'status', label: 'Status', render: (r) => <StatusBadge status={String(r.status ?? '')} /> },
  { key: 'license_expiry', label: 'License expiry', hideOnMobile: true },
];

export default function AdminDrivers() {
  const [vehicles, setVehicles] = useState<Option[]>([]);
  useEffect(() => {
    void vehicleOptions().then(setVehicles);
  }, []);

  return (
    <CrudManager
      title="Drivers"
      description="Driver records, availability and assignments."
      table="drivers"
      fields={FIELDS.map((f) => f.key === 'assigned_vehicle_id' ? { ...f, options: vehicles } : f)}
      columns={COLUMNS}
      searchKeys={['name', 'phone', 'license_number']}
      filters={[{ key: 'status', label: 'Status', options: ['available', 'assigned', 'on_trip', 'inactive'].map((v) => ({ value: v, label: v.replace(/_/g, ' ') })) }]}
      orderBy={{ column: 'created_at', ascending: false }}
      notice="Phone numbers must be in +91 E.164 format, e.g. +919876543210."
      validate={(v) => {
        if (String(v.name ?? '').trim().length < 2) return 'Driver name is required.';
        if (!/^\+91[6-9]\d{9}$/.test(String(v.phone ?? ''))) return 'Enter phone in +91 format.';
        return null;
      }}
    />
  );
}
