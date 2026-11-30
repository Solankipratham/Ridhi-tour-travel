import { useState } from 'react';
import { CrudManager, type ColumnDef, type FieldDef } from '@/components/admin/CrudManager';

type Tab = 'enquiries' | 'clients';

const ENQUIRY_FIELDS: FieldDef[] = [
  { key: 'company_name', label: 'Company name', required: true, half: true },
  { key: 'contact_person', label: 'Contact person', required: true, half: true },
  { key: 'phone', label: 'Mobile (+91...)', required: true, half: true },
  { key: 'email', label: 'Email', type: 'email', half: true },
  { key: 'gstin', label: 'GSTIN', half: true },
  { key: 'employees', label: 'Number of employees', type: 'number', half: true },
  { key: 'vehicles_needed', label: 'Vehicles needed', type: 'number', half: true },
  { key: 'service_type', label: 'Service type', half: true, placeholder: 'Daily employee transport' },
  { key: 'contract_duration', label: 'Contract duration', half: true, placeholder: '12 months' },
  { key: 'requirements', label: 'Requirements', type: 'textarea' },
  { key: 'handled', label: 'Handled', type: 'checkbox', half: true },
];

const CLIENT_FIELDS: FieldDef[] = [
  { key: 'company_name', label: 'Company name', required: true, half: true },
  { key: 'contact_person', label: 'Contact person', half: true },
  { key: 'phone', label: 'Mobile (+91...)', required: true, half: true },
  { key: 'email', label: 'Email', type: 'email', half: true },
  { key: 'gstin', label: 'GSTIN', half: true },
  { key: 'service_type', label: 'Service type', half: true },
  { key: 'contract_start', label: 'Contract start', type: 'date', half: true },
  { key: 'contract_end', label: 'Contract end', type: 'date', half: true },
  { key: 'contract_value', label: 'Contract value (₹)', type: 'number', half: true },
  { key: 'notes', label: 'Internal notes', type: 'textarea' },
  { key: 'active', label: 'Active', type: 'checkbox', half: true },
];

const COLUMNS: ColumnDef[] = [
  { key: 'company_name', label: 'Company', render: (r) => <span className="font-semibold text-navy-950">{String(r.company_name ?? '—')}</span> },
  { key: 'contact_person', label: 'Contact' },
  { key: 'phone', label: 'Phone' },
  { key: 'service_type', label: 'Service', hideOnMobile: true },
  { key: 'handled', label: 'Handled', render: (r) => (r.handled ? <span className="text-emerald-600">Yes</span> : <span className="badge bg-amber-50 text-amber-700">Pending</span>) },
];

export default function AdminCorporate() {
  const [tab, setTab] = useState<Tab>('enquiries');
  return (
    <>
      <div className="tab-strip" role="tablist" aria-label="Corporate sections">
        {([['enquiries', 'Enquiries'], ['clients', 'Client records']] as const).map(([value, label]) => (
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
      {tab === 'enquiries' ? (
        <CrudManager
          title="Corporate enquiries"
          table="corporate_enquiries"
          fields={ENQUIRY_FIELDS}
          columns={COLUMNS}
          searchKeys={['company_name', 'contact_person', 'phone']}
          orderBy={{ column: 'created_at', ascending: false }}
          canCreate={false}
          notice="Enquiries arrive from the public corporate booking form. Mark them handled as you work through them."
          validate={(v) => (/^\+91[6-9]\d{9}$/.test(String(v.phone ?? '')) ? null : 'Enter phone in +91 format.')}
        />
      ) : (
        <CrudManager
          title="Corporate clients"
          table="corporate_clients"
          fields={CLIENT_FIELDS}
          columns={COLUMNS.map((c) => c.key === 'handled' ? { key: 'active', label: 'Active', render: (r) => (r.active ? <span className="text-emerald-600">Yes</span> : <span className="text-navy-500">No</span>) } : c)}
          searchKeys={['company_name', 'contact_person', 'phone']}
          orderBy={{ column: 'created_at', ascending: false }}
          validate={(v) => {
            if (String(v.company_name ?? '').trim().length < 2) return 'Company name is required.';
            return /^\+91[6-9]\d{9}$/.test(String(v.phone ?? '')) ? null : 'Enter phone in +91 format.';
          }}
        />
      )}
    </>
  );
}
