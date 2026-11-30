import { CrudManager, type ColumnDef, type FieldDef } from '@/components/admin/CrudManager';
import { formatDate } from '@/lib/utils';

const FIELDS: FieldDef[] = [
  { key: 'name', label: 'Name', required: true },
  { key: 'phone', label: 'Phone', required: true },
  { key: 'destination', label: 'Destination', half: true },
  { key: 'handled', label: 'Handled', type: 'checkbox', half: true },
  { key: 'message', label: 'Message', type: 'textarea', required: true },
];

const COLUMNS: ColumnDef[] = [
  { key: 'name', label: 'Customer' },
  { key: 'phone', label: 'Phone' },
  { key: 'destination', label: 'Destination', hideOnMobile: true },
  {
    key: 'handled',
    label: 'Status',
    render: (row) => (
      <span className={`rounded-full px-2 py-1 text-[11px] font-bold ${row.handled ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}`}>
        {row.handled ? 'Handled' : 'Pending'}
      </span>
    ),
  },
  {
    key: 'created_at',
    label: 'Received',
    hideOnMobile: true,
    render: (row) => formatDate(String(row.created_at ?? '')),
  },
];

/**
 * Website enquiry inbox. Enquiries are created only by the public forms;
 * admins may read, search, filter and mark them handled. RLS blocks deletes.
 */
export default function AdminEnquiries() {
  return (
    <CrudManager
      title="Enquiries"
      description="Travel enquiries submitted from the website. Mark each one handled after follow-up."
      table="enquiries"
      fields={FIELDS}
      columns={COLUMNS}
      orderBy={{ column: 'created_at', ascending: false }}
      searchKeys={['name', 'phone', 'destination', 'message']}
      filters={[{ key: 'handled', label: 'Status', options: [{ value: 'false', label: 'Pending' }, { value: 'true', label: 'Handled' }] }]}
      defaultForm={{ handled: false }}
      canCreate={false}
      canDelete={false}
      notice="Enquiries are created by website visitors. This screen updates follow-up status only."
    />
  );
}
