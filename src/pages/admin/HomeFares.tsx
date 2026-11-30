import { useCallback, useEffect, useState } from 'react';
import { RotateCcw, Save } from 'lucide-react';
import { CrudManager, type ColumnDef, type FieldDef } from '@/components/admin/CrudManager';
import { AdminHeader } from '@/pages/admin/AdminLayout';
import { Alert, PageLoader } from '@/components/ui';
import { supabase } from '@/lib/supabase';
import { formatHomeFarePrice, normalizeHomeFareVehicle } from '@/lib/homeFares';
import {
  DEFAULT_HOME_FARES_COPY,
  HOME_FARE_CATEGORY_OPTIONS,
  HOME_FARE_PRICING_TYPE_OPTIONS,
  type HomeFaresCopy,
} from '@/data/homeFares';

type Tab = 'vehicles' | 'copy';

const VEHICLE_FIELDS: FieldDef[] = [
  { key: 'name', label: 'Vehicle name', required: true, half: true, placeholder: '12-Seater Urbania' },
  { key: 'slug', label: 'Row slug', half: true, placeholder: 'fare-12-seater-urbania', help: 'Lowercase letters and hyphens only.' },
  { key: 'booking_slug', label: 'Booking preselect slug', half: true, placeholder: 'demo-dzire', help: 'Use the slug of an existing fleet vehicle so the booking form preselects it. No new vehicle record is created here.' },
  { key: 'category_slug', label: 'Category', type: 'select', half: true, options: HOME_FARE_CATEGORY_OPTIONS },
  { key: 'category_label', label: 'Category badge', half: true, placeholder: 'Urbania', help: 'Leave blank to use the category name.' },
  { key: 'seats', label: 'Seats', type: 'number', half: true, min: 1, max: 60, required: true },
  { key: 'ac', label: 'Air conditioned', type: 'checkbox', half: true },
  { key: 'luggage', label: 'Luggage', half: true, placeholder: '2–3 medium bags' },
  { key: 'features', label: 'Feature chips', type: 'tags', help: 'Comma or newline separated, e.g. Family travel, Automatic AC' },
  { key: 'description', label: 'Short description', type: 'textarea' },
  { key: 'image_url', label: 'Image URL', type: 'url', help: 'Paste an https:// image URL. Leave blank to use the local category image.' },
  { key: 'pricing_type', label: 'Pricing type', type: 'select', half: true, options: HOME_FARE_PRICING_TYPE_OPTIONS.map(({ value, label }) => ({ value, label })) },
  { key: 'starting_fare', label: 'Starting fare (₹)', type: 'number', half: true, min: 0, step: 0.01, help: 'Leave blank for a custom quotation.' },
  { key: 'pricing_unit', label: 'Pricing unit', half: true, placeholder: '/km, /hour, /day' },
  { key: 'custom_price_label', label: 'Custom price label', half: true, placeholder: 'Get Custom Quote' },
  { key: 'sort_order', label: 'Card order', type: 'number', half: true },
  { key: 'featured', label: 'Featured', type: 'checkbox', half: true },
  { key: 'published', label: 'Published on Home', type: 'checkbox', half: true },
];

const VEHICLE_COLUMNS: ColumnDef[] = [
  { key: 'name', label: 'Vehicle', render: (r) => <span className="font-semibold text-navy-950">{String(r.name ?? '—')}</span> },
  { key: 'category_label', label: 'Category', render: (r) => String(r.category_label ?? normalizeHomeFareVehicle(r).categoryLabel) },
  { key: 'seats', label: 'Seats' },
  {
    key: 'starting_fare',
    label: 'Starting fare',
    render: (r) => {
      const price = formatHomeFarePrice(normalizeHomeFareVehicle(r));
      return <span>{price.amount}{price.unit ? ` ${price.unit}` : ''}</span>;
    },
  },
  { key: 'sort_order', label: 'Order', hideOnMobile: true },
  { key: 'published', label: 'Live', render: (r) => (r.published ? <span className="text-emerald-600">Yes</span> : <span className="text-navy-500">No</span>) },
];

const COPY_TEXT_FIELDS: { key: Exclude<keyof HomeFaresCopy, 'showDemoFares'>; label: string; max: number }[] = [
  { key: 'eyebrow', label: 'Eyebrow', max: 80 },
  { key: 'title', label: 'Main heading', max: 180 },
  { key: 'description', label: 'Description', max: 500 },
  { key: 'supportingText', label: 'Supporting text', max: 500 },
  { key: 'bookLabel', label: 'Book CTA text', max: 60 },
  { key: 'quoteLabel', label: 'Quote CTA text', max: 60 },
  { key: 'whatsappLabel', label: 'WhatsApp CTA text', max: 60 },
  { key: 'loadMoreLabel', label: 'Load More label', max: 80 },
];

function mergeCopy(stored: unknown): HomeFaresCopy {
  const raw = stored && typeof stored === 'object' && !Array.isArray(stored)
    ? stored as Record<string, unknown>
    : {};
  const merged = { ...DEFAULT_HOME_FARES_COPY };
  for (const { key } of COPY_TEXT_FIELDS) {
    merged[key] = typeof raw[key] === 'string' ? raw[key] as string : DEFAULT_HOME_FARES_COPY[key];
  }
  merged.showDemoFares = typeof raw.showDemoFares === 'boolean'
    ? raw.showDemoFares
    : DEFAULT_HOME_FARES_COPY.showDemoFares;
  return merged;
}

export default function AdminHomeFares() {
  const [tab, setTab] = useState<Tab>('vehicles');
  const [form, setForm] = useState<HomeFaresCopy>(DEFAULT_HOME_FARES_COPY);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    const { data, error: loadError } = await supabase
      .from('site_content')
      .select('data')
      .eq('section_key', 'home-fares')
      .maybeSingle();

    if (loadError) {
      console.error('[admin:home-fares] load failed', loadError.message);
      setError('The fares section copy could not be loaded. Please refresh and try again.');
    } else {
      setForm(mergeCopy(data?.data));
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const save = async () => {
    setError('');
    setNotice('');
    const payload: HomeFaresCopy = {
      ...form,
      eyebrow: form.eyebrow.trim(),
      title: form.title.trim(),
      description: form.description.trim(),
      supportingText: form.supportingText.trim(),
      quoteLabel: form.quoteLabel.trim(),
      whatsappLabel: form.whatsappLabel.trim(),
      loadMoreLabel: form.loadMoreLabel.trim(),
    };
    if (!payload.title.trim()) {
      setError('The main heading is required.');
      return;
    }

    setSaving(true);
    const { error: saveError } = await supabase
      .from('site_content')
      .upsert(
        {
          section_key: 'home-fares',
          data: payload as unknown as Record<string, unknown>,
          active: true,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'section_key' },
      );
    setSaving(false);

    if (saveError) {
      console.error('[admin:home-fares] save failed', saveError.message);
      setError('The fares section copy could not be saved. Please try again.');
      return;
    }
    setForm(payload);
    setNotice('Fares section copy saved. The Home page updates immediately.');
  };

  return (
    <>
      <div className="tab-strip" role="tablist" aria-label="Home fares sections">
        {([['vehicles', 'Vehicles'], ['copy', 'Section copy']] as const).map(([value, label]) => (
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

      {tab === 'vehicles' ? (
        <CrudManager
          title="Home fare vehicles"
          description="Manage the vehicle pricing cards shown on the Home page."
          table="home_fare_vehicles"
          fields={VEHICLE_FIELDS}
          columns={VEHICLE_COLUMNS}
          searchKeys={['name', 'category_label', 'slug', 'booking_slug']}
          filters={[{ key: 'published', label: 'Published', options: [{ value: 'true', label: 'Published' }, { value: 'false', label: 'Draft' }] }]}
          orderBy={{ column: 'sort_order', ascending: true }}
          defaultForm={{
            ac: true,
            published: true,
            featured: false,
            pricing_type: 'custom_quote',
            custom_price_label: 'Price on Request',
            pricing_unit: '',
            sort_order: 0,
          }}
          notice="Publishing a vehicle replaces the local illustrative demo fares. Starting fares are approximate; the final fare is confirmed on enquiry."
          validate={(v) => {
            if (String(v.name ?? '').trim().length < 2) return 'Vehicle name is required.';
            if (!String(v.category_slug ?? '').trim()) return 'Choose a category.';
            if (!(Number(v.seats) > 0)) return 'Enter a valid seating capacity.';
            const image = String(v.image_url ?? '').trim();
            if (image && !/^https:\/\//i.test(image)) return 'Image URL must start with https://.';
            if (String(v.pricing_type ?? '') !== 'custom_quote' && !(Number(v.starting_fare) > 0)) {
              return 'Enter a starting fare, or choose Custom quotation.';
            }
            return null;
          }}
        />
      ) : loading ? (
        <PageLoader label="Loading fares section copy" />
      ) : (
        <>
          <AdminHeader
            title="Home fares — section copy"
            description="Edit the headline, explanation and button labels for the Home fares section."
            action={
              <div className="flex flex-wrap gap-2">
                <button type="button" className="btn-outline !py-2 !text-sm" onClick={() => void load()} disabled={saving}>
                  <RotateCcw size={15} aria-hidden /> Reload
                </button>
                <button type="button" className="btn-primary !py-2 !text-sm" onClick={() => void save()} disabled={saving}>
                  <Save size={15} aria-hidden /> {saving ? 'Saving…' : 'Save section copy'}
                </button>
              </div>
            }
          />

          {error && <Alert type="error">{error}</Alert>}
          {notice && <Alert type="success">{notice}</Alert>}

          <section className="card p-5 sm:p-6">
            <h2 className="font-display text-lg font-semibold text-navy-950">Public copy</h2>
            <p className="mt-1 text-xs text-navy-500">These fields are read by the Home page on every visit.</p>
            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              {COPY_TEXT_FIELDS.map(({ key, label, max }) => (
                <div key={key} className={key === 'description' || key === 'supportingText' ? 'sm:col-span-2' : undefined}>
                  <label className="label" htmlFor={`home-fares-${key}`}>{label}</label>
                  {key === 'description' || key === 'supportingText' ? (
                    <textarea
                      id={`home-fares-${key}`}
                      className="input min-h-[84px] resize-y"
                      maxLength={max}
                      value={form[key]}
                      onChange={(e) => { setForm((current) => ({ ...current, [key]: e.target.value })); setNotice(''); }}
                    />
                  ) : (
                    <input
                      id={`home-fares-${key}`}
                      className="input"
                      maxLength={max}
                      value={form[key]}
                      onChange={(e) => { setForm((current) => ({ ...current, [key]: e.target.value })); setNotice(''); }}
                    />
                  )}
                </div>
              ))}
            </div>

            <label className="mt-5 flex items-start gap-3 rounded-lg border border-line bg-navy-50/50 p-4">
              <input
                type="checkbox"
                checked={form.showDemoFares}
                onChange={(e) => { setForm((current) => ({ ...current, showDemoFares: e.target.checked })); setNotice(''); }}
                className="mt-0.5 h-4 w-4 rounded accent-gold-500"
              />
              <span>
                <span className="block text-sm font-semibold text-navy-900">Show local demo fares when no vehicle is published</span>
                <span className="mt-0.5 block text-xs text-navy-500">Turn this off after publishing your real vehicles.</span>
              </span>
            </label>
          </section>
        </>
      )}
    </>
  );
}
