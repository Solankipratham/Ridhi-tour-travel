import { CrudManager, type ColumnDef, type FieldDef } from '@/components/admin/CrudManager';

const FIELDS: FieldDef[] = [
  { key: 'title', label: 'Caption', half: true, placeholder: 'Airport pickup · Ahmedabad' },
  { key: 'category', label: 'Category', half: true, placeholder: 'general' },
  { key: 'image_url', label: 'Image URL (https)', type: 'url', required: true },
  { key: 'sort_order', label: 'Sort order', type: 'number', half: true },
  { key: 'active', label: 'Visible on website', type: 'checkbox', half: true },
];

const COLUMNS: ColumnDef[] = [
  { key: 'title', label: 'Caption', render: (r) => <span className="font-semibold text-navy-950">{String(r.title || '—')}</span> },
  { key: 'category', label: 'Category' },
  { key: 'image_url', label: 'Image URL', hideOnMobile: true },
  { key: 'active', label: 'Live', render: (r) => (r.active ? <span className="text-emerald-600">Yes</span> : <span className="text-navy-500">No</span>) },
];

export default function AdminGallery() {
  return (
    <CrudManager
      title="Gallery"
      description="Images shown on the public gallery and homepage."
      table="gallery"
      fields={FIELDS}
      columns={COLUMNS}
      searchKeys={['title', 'category']}
      orderBy={{ column: 'sort_order', ascending: true }}
      notice="Only absolute https image URLs are accepted. Upload files to Supabase Storage first."
      validate={(v) => (/^https:\/\//.test(String(v.image_url ?? '')) ? null : 'Image URL must start with https://')}
    />
  );
}
