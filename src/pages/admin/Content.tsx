import { useState } from 'react';
import { CrudManager, type ColumnDef, type FieldDef } from '@/components/admin/CrudManager';

type Tab = 'settings' | 'sections';

const SETTINGS_FIELDS: FieldDef[] = [
  { key: 'key', label: 'Setting key', required: true, half: true, placeholder: 'phone' },
  { key: 'value', label: 'Value', type: 'textarea', required: true },
  { key: 'is_public', label: 'Visible on website', type: 'checkbox', half: true },
];

const SECTION_FIELDS: FieldDef[] = [
  { key: 'section_key', label: 'Section key', required: true, half: true, placeholder: 'faqs' },
  { key: 'data', label: 'Content (JSON)', type: 'json', required: true },
  { key: 'active', label: 'Active', type: 'checkbox', half: true },
];

const SETTINGS_COLUMNS: ColumnDef[] = [
  { key: 'key', label: 'Key', render: (r) => <span className="font-mono text-xs font-semibold text-navy-950">{String(r.key ?? '—')}</span> },
  { key: 'value', label: 'Value' },
  { key: 'is_public', label: 'Public', render: (r) => (r.is_public ? <span className="text-emerald-600">Yes</span> : <span className="text-navy-500">Admin only</span>) },
];

const SECTION_COLUMNS: ColumnDef[] = [
  { key: 'section_key', label: 'Section', render: (r) => <span className="font-mono text-xs font-semibold text-navy-950">{String(r.section_key ?? '—')}</span> },
  { key: 'data', label: 'Content', render: (r) => <span className="line-clamp-1 text-xs text-navy-600">{JSON.stringify(r.data ?? {})}</span> },
  { key: 'active', label: 'Active', render: (r) => (r.active ? <span className="text-emerald-600">Yes</span> : <span className="text-navy-500">No</span>) },
];

export default function AdminContent() {
  const [tab, setTab] = useState<Tab>('settings');
  return (
    <>
      <div className="tab-strip" role="tablist" aria-label="Content sections">
        {([['settings', 'Business settings'], ['sections', 'Website content']] as const).map(([value, label]) => (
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

      {tab === 'settings' ? (
        <CrudManager
          title="Business settings"
          table="business_settings"
          fields={SETTINGS_FIELDS}
          columns={SETTINGS_COLUMNS}
          idKey="key"
          searchKeys={['key', 'value']}
          orderBy={{ column: 'key', ascending: true }}
          notice={
            'Core keys: phone, email, address, hours, business_name. '
            + 'Set whatsapp_business_number to the real WhatsApp Business number '
            + '(10-digit Indian mobile or with +91). Leave it blank to keep enquiry buttons disabled with '
            + '“WhatsApp enquiries coming soon”. whatsapp_floating_enabled (true/false) controls the floating button. '
            + 'The published personal call numbers are tel: links only on the Contact page and in the footer; '
            + 'they are intentionally blocked as WhatsApp destinations.'
          }
          validate={(v) => (String(v.key ?? '').trim().length >= 2 ? null : 'Key is required.')}
        />
      ) : (
        <CrudManager
          title="Website content"
          table="site_content"
          fields={SECTION_FIELDS}
          columns={SECTION_COLUMNS}
          searchKeys={['section_key']}
          orderBy={{ column: 'section_key', ascending: true }}
          notice={
            'Live section keys: hero, fleet-section, reviews-section, services-section, how-it-works, booking-section, faqs, gallery-section, contact-cta, seo-home. ' +
            'Edit the JSON and the public site updates immediately. For FAQs, prefer Admin → FAQs for the structured editor; its shape is {"faqs":[{"question":"…","answer":"…"}]}. ' +
            'Every other section accepts the same keys shown in its public copy (title, description, CTAs, badges, steps, etc.). ' +
            'Section keys may contain lowercase letters, numbers and hyphens.'
          }
          defaultForm={{ data: '{}' }}
          validate={(v) => (/^[a-z0-9-]+$/.test(String(v.section_key ?? '')) ? null : 'Section key may contain lowercase letters, numbers and hyphens.')}
        />
      )}
    </>
  );
}
