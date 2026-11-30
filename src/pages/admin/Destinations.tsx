import { useCallback, useEffect, useState } from 'react';
import { Plus, Pencil, Power, Search, X } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import type { Destination } from '@/types';
import { PageLoader, EmptyState, Alert, Spinner } from '@/components/ui';
import { cn } from '@/lib/utils';
import { AdminHeader } from './AdminLayout';

interface DestForm {
  slug: string;
  name: string;
  region: string;
  country: string;
  category: 'domestic' | 'international';
  summary: string;
  description: string;
  imageUrl: string;
  attractions: string;
  featured: boolean;
}

const EMPTY: DestForm = {
  slug: '', name: '', region: '', country: 'India', category: 'domestic',
  summary: '', description: '', imageUrl: '', attractions: '', featured: false,
};

export default function AdminDestinations() {
  const [items, setItems] = useState<Destination[] | null>(null);
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<'create' | Destination | null>(null);
  const [form, setForm] = useState<DestForm>(EMPTY);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const { data } = await supabase.from('destinations').select('*').order('sort_order', { ascending: true });
    setItems((data as Destination[]) ?? []);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const openCreate = () => { setForm(EMPTY); setEditing('create'); setError(''); };

  const openEdit = (d: Destination) => {
    setForm({
      slug: d.slug, name: d.name, region: d.region, country: d.country,
      category: d.category, summary: d.summary, description: d.description,
      imageUrl: d.image_url ?? '', attractions: d.attractions.join(', '), featured: d.featured,
    });
    setEditing(d);
    setError('');
  };

  const save = async () => {
    setError('');
    if (form.name.trim().length < 2) return setError('Name is required.');
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(form.slug)) return setError('Slug must be lowercase letters, numbers and hyphens.');
    if (form.summary.length > 500) return setError('Summary must be under 500 characters.');

    setBusy(true);
    try {
      const row = {
        slug: form.slug,
        name: form.name.trim(),
        region: form.region,
        country: form.country,
        category: form.category,
        summary: form.summary,
        description: form.description,
        image_url: form.imageUrl || null,
        attractions: form.attractions.split(',').map((a) => a.trim()).filter(Boolean),
        featured: form.featured,
      };

      const isCreate = editing === 'create';
      const query = isCreate
        ? supabase.from('destinations').insert(row)
        : supabase.from('destinations').update(row).eq('id', (editing as Destination).id);

      const { error: err } = await query;
      if (err) {
        if (err.code === '23505') setError('That slug already exists.');
        else setError('Save failed — check your admin permissions.');
        return;
      }

      setNotice(isCreate ? 'Destination created.' : 'Destination updated.');
      setEditing(null);
      await load();
    } finally {
      setBusy(false);
    }
  };

  const toggle = async (d: Destination) => {
    const { error: err } = await supabase
      .from('destinations')
      .update({ active: !d.active })
      .eq('id', d.id);
    if (err) setError('Toggle failed.');
    else await load();
  };

  if (items === null) return <PageLoader label="Loading destinations" />;

  const q = search.trim().toLowerCase();
  const filtered = items.filter((d) => q.length === 0 || d.name.toLowerCase().includes(q) || d.slug.includes(q));

  return (
    <div className="space-y-5">
      <AdminHeader
        title="Destinations"
        description={`${items.length} destinations`}
        action={
          <button type="button" onClick={openCreate} className="btn-primary !py-2">
            <Plus size={15} aria-hidden /> New destination
          </button>
        }
      />

      {error && <Alert type="error">{error}</Alert>}
      {notice && <Alert type="success">{notice}</Alert>}

      {editing && (
        <div className="rounded-2xl border border-gold-200 bg-gold-50/50 p-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-display text-lg font-semibold text-navy-950">
              {editing === 'create' ? 'Create destination' : `Edit: ${(editing as Destination).name}`}
            </h2>
            <button type="button" onClick={() => setEditing(null)} aria-label="Close editor" className="text-navy-500 hover:text-navy-800">
              <X size={18} />
            </button>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="d-name">Name *</label>
              <input id="d-name" className="input" maxLength={120} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </div>
            <div>
              <label className="label" htmlFor="d-slug">Slug *</label>
              <input id="d-slug" className="input" maxLength={120} value={form.slug} onChange={(e) => setForm({ ...form, slug: e.target.value.toLowerCase() })} />
            </div>
            <div>
              <label className="label" htmlFor="d-region">Region</label>
              <input id="d-region" className="input" maxLength={120} value={form.region} onChange={(e) => setForm({ ...form, region: e.target.value })} />
            </div>
            <div>
              <label className="label" htmlFor="d-country">Country</label>
              <input id="d-country" className="input" maxLength={80} value={form.country} onChange={(e) => setForm({ ...form, country: e.target.value })} />
            </div>
            <div>
              <label className="label" htmlFor="d-cat">Category</label>
              <select id="d-cat" className="input" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value as 'domestic' | 'international' })}>
                <option value="domestic">Domestic</option>
                <option value="international">International</option>
              </select>
            </div>
            <div>
              <label className="label" htmlFor="d-img">Image URL</label>
              <input id="d-img" className="input" maxLength={500} placeholder="https://…" value={form.imageUrl} onChange={(e) => setForm({ ...form, imageUrl: e.target.value })} />
            </div>
            <div className="sm:col-span-2">
              <label className="label" htmlFor="d-summary">Summary (max 500)</label>
              <textarea id="d-summary" rows={2} className="input resize-y" maxLength={500} value={form.summary} onChange={(e) => setForm({ ...form, summary: e.target.value })} />
            </div>
            <div className="sm:col-span-2">
              <label className="label" htmlFor="d-desc">Description</label>
              <textarea id="d-desc" rows={4} className="input resize-y" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
            </div>
            <div className="sm:col-span-2">
              <label className="label" htmlFor="d-attr">Attractions (comma separated)</label>
              <input id="d-attr" className="input" placeholder="Baga Beach, Fort Aguada" value={form.attractions} onChange={(e) => setForm({ ...form, attractions: e.target.value })} />
            </div>
            <label className="flex cursor-pointer items-center gap-2 text-sm font-medium text-navy-700">
              <input type="checkbox" checked={form.featured} onChange={(e) => setForm({ ...form, featured: e.target.checked })} className="h-4 w-4 rounded accent-gold-500" />
              Featured on homepage
            </label>
          </div>

          <div className="mt-4 flex gap-2">
            <button type="button" onClick={() => void save()} disabled={busy} className="btn-primary">
              {busy ? <Spinner className="!h-4 !w-4" /> : null} Save
            </button>
            <button type="button" onClick={() => setEditing(null)} className="btn-ghost">Cancel</button>
          </div>
        </div>
      )}

      <div className="flex items-center gap-2 rounded-lg border border-navy-200 bg-white px-3 py-2.5">
        <Search size={16} className="text-navy-500" aria-hidden />
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search destinations"
          aria-label="Search destinations"
          className="w-full bg-transparent text-sm placeholder:text-navy-500 focus:outline-none"
        />
      </div>

      {filtered.length === 0 ? (
        <EmptyState title="No destinations found" description="Add your first destination to get started." />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-navy-100 bg-white">
          {filtered.map((d) => (
            <div key={d.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-navy-50 px-4 py-3.5 last:border-0 hover:bg-navy-50/50">
              <div className="flex min-w-0 items-center gap-3">
                {d.image_url ? (
                  <img src={d.image_url} alt="" loading="lazy" className="h-11 w-16 shrink-0 rounded-lg object-cover" />
                ) : (
                  <div className="h-11 w-16 shrink-0 rounded-lg bg-navy-100" />
                )}
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-navy-900">{d.name}</p>
                  <p className="truncate text-xs text-navy-500">
                    {d.slug} · {d.region || d.country} · {d.category}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-3">
                {d.featured && <span className="badge bg-gold-100 text-gold-700 border border-gold-200">Featured</span>}
                <span className={cn('badge', d.active ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-slate-100 text-slate-600 border border-slate-200')}>
                  {d.active ? 'Active' : 'Hidden'}
                </span>
                <div className="flex gap-1.5">
                  <button type="button" onClick={() => openEdit(d)} className="btn-ghost !px-2 !py-1.5" aria-label={`Edit ${d.name}`}>
                    <Pencil size={14} aria-hidden />
                  </button>
                  <button type="button" onClick={() => void toggle(d)} className="btn-ghost !px-2 !py-1.5" aria-label={`Toggle ${d.name}`}>
                    <Power size={14} aria-hidden />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
