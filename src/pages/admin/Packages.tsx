import { useCallback, useEffect, useState } from 'react';
import { Plus, Pencil, PowerOff, Trash2, Search, X } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import type { Package, Destination } from '@/types';
import { PageLoader, EmptyState, Alert, Spinner } from '@/components/ui';
import { formatINR, cn } from '@/lib/utils';
import { AdminHeader } from './AdminLayout';

interface PackageForm {
  slug: string;
  title: string;
  subtitle: string;
  description: string;
  category: 'domestic' | 'international';
  destinationId: string;
  priceInr: number;
  discountedPrice: number | '';
  durationDays: number;
  durationNights: number;
  maxTravellers: number;
  imageUrl: string;
  featured: boolean;
}

const EMPTY: PackageForm = {
  slug: '', title: '', subtitle: '', description: '', category: 'domestic',
  destinationId: '', priceInr: 0, discountedPrice: '', durationDays: 3,
  durationNights: 2, maxTravellers: 25, imageUrl: '', featured: false,
};

export default function AdminPackages() {
  const [items, setItems] = useState<Package[] | null>(null);
  const [destinations, setDestinations] = useState<Destination[]>([]);
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<'create' | Package | null>(null);
  const [form, setForm] = useState<PackageForm>(EMPTY);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const [{ data: pkgs, error: packageError }, { data: dests, error: destinationError }] = await Promise.all([
      supabase.from('packages').select('*, destinations(name)').order('sort_order', { ascending: true }),
      supabase.from('destinations').select('*').eq('active', true).order('name'),
    ]);
    if (packageError || destinationError) {
      console.error('[admin:packages]', packageError?.message ?? destinationError?.message);
      setError('Some package data could not be loaded. Refresh to try again.');
    }
    setItems((pkgs as Package[]) ?? []);
    setDestinations((dests as Destination[]) ?? []);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const openCreate = () => {
    setForm(EMPTY);
    setEditing('create');
    setError('');
  };

  const openEdit = (pkg: Package) => {
    setForm({
      slug: pkg.slug,
      title: pkg.title,
      subtitle: pkg.subtitle,
      description: pkg.description,
      category: pkg.category,
      destinationId: pkg.destination_id ?? '',
      priceInr: pkg.price_inr,
      discountedPrice: pkg.discounted_price ?? '',
      durationDays: pkg.duration_days,
      durationNights: pkg.duration_nights,
      maxTravellers: pkg.max_travellers,
      imageUrl: pkg.image_url ?? '',
      featured: pkg.featured,
    });
    setEditing(pkg);
    setError('');
  };

  const save = async () => {
    setError('');
    // Client-side sanity checks (the Edge Function re-validates with Zod).
    if (form.title.trim().length < 3) return setError('Title is required (min 3 characters).');
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(form.slug)) return setError('Slug must be lowercase letters, numbers and hyphens.');
    if (form.priceInr <= 0) return setError('Price must be greater than 0.');
    if (form.discountedPrice !== '' && Number(form.discountedPrice) > form.priceInr) {
      return setError('Discounted price cannot exceed base price.');
    }
    if (form.durationNights >= form.durationDays) return setError('Nights must be fewer than days.');

    setBusy(true);
    try {
      const { data: session } = await supabase.auth.getSession();
      const token = session?.session?.access_token;
      if (!token) return setError('Session expired — sign in again.');

      const isCreate = editing === 'create';
      const res = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/admin-manage-package`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
          apikey: import.meta.env.VITE_SUPABASE_ANON_KEY,
        },
        body: JSON.stringify({
          action: isCreate ? 'create' : 'update',
          ...(isCreate ? {} : { packageId: (editing as Package).id }),
          slug: form.slug,
          title: form.title.trim(),
          subtitle: form.subtitle,
          description: form.description,
          category: form.category,
          destinationId: form.destinationId || null,
          priceInr: form.priceInr,
          discountedPrice: form.discountedPrice === '' ? null : Number(form.discountedPrice),
          durationDays: form.durationDays,
          durationNights: form.durationNights,
          maxTravellers: form.maxTravellers,
          imageUrl: form.imageUrl || null,
          featured: form.featured,
        }),
      });

      const payload = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (!res.ok) {
        setError(String(payload.error ?? 'Save failed.'));
        return;
      }

      setNotice(isCreate ? 'Package created.' : 'Package updated.');
      setEditing(null);
      await load();
    } catch {
      setError('Save failed — please try again.');
    } finally {
      setBusy(false);
    }
  };

  const deactivate = async (pkg: Package) => {
    if (!window.confirm(`Deactivate "${pkg.title}"? It will disappear from the website but existing bookings stay intact.`)) return;
    setBusy(true);
    try {
      const { data: session } = await supabase.auth.getSession();
      const token = session?.session?.access_token;
      if (!token) return setError('Session expired.');

      const res = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/admin-manage-package`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
          apikey: import.meta.env.VITE_SUPABASE_ANON_KEY,
        },
        body: JSON.stringify({ action: 'deactivate', packageId: pkg.id }),
      });
      const payload = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (!res.ok) return setError(String(payload.error ?? 'Action failed.'));
      setNotice('Package deactivated.');
      await load();
    } finally {
      setBusy(false);
    }
  };

  const remove = async (pkg: Package) => {
    if (!window.confirm(`Permanently delete "${pkg.title}"? This only works if it has no bookings.`)) return;
    setBusy(true);
    try {
      const { data: session } = await supabase.auth.getSession();
      const token = session?.session?.access_token;
      if (!token) return setError('Session expired.');

      const res = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/admin-manage-package`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
          apikey: import.meta.env.VITE_SUPABASE_ANON_KEY,
        },
        body: JSON.stringify({ action: 'delete', packageId: pkg.id }),
      });
      const payload = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (!res.ok) return setError(String(payload.error ?? 'Delete failed.'));
      setNotice('Package deleted.');
      await load();
    } finally {
      setBusy(false);
    }
  };

  if (items === null) return <PageLoader label="Loading packages" />;

  const q = search.trim().toLowerCase();
  const filtered = items.filter(
    (p) => q.length === 0 || p.title.toLowerCase().includes(q) || p.slug.includes(q),
  );

  return (
    <div className="space-y-5">
      <AdminHeader
        title="Packages"
        description={`${items.length} packages · ${items.filter((p) => p.active).length} active`}
        action={
          <button type="button" onClick={openCreate} className="btn-primary !py-2">
            <Plus size={15} aria-hidden /> New package
          </button>
        }
      />

      {error && <Alert type="error">{error}</Alert>}
      {notice && <Alert type="success">{notice}</Alert>}

      {/* Editor */}
      {editing && (
        <div className="rounded-2xl border border-gold-200 bg-gold-50/50 p-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-display text-lg font-semibold text-navy-950">
              {editing === 'create' ? 'Create package' : `Edit: ${(editing as Package).title}`}
            </h2>
            <button type="button" onClick={() => setEditing(null)} aria-label="Close editor" className="text-navy-500 hover:text-navy-800">
              <X size={18} />
            </button>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="p-title">Title *</label>
              <input id="p-title" className="input" maxLength={160} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
            </div>
            <div>
              <label className="label" htmlFor="p-slug">Slug *</label>
              <input id="p-slug" className="input" maxLength={160} placeholder="goa-beach-bliss-4d" value={form.slug} onChange={(e) => setForm({ ...form, slug: e.target.value.toLowerCase() })} />
            </div>
            <div className="sm:col-span-2">
              <label className="label" htmlFor="p-subtitle">Subtitle</label>
              <input id="p-subtitle" className="input" maxLength={200} value={form.subtitle} onChange={(e) => setForm({ ...form, subtitle: e.target.value })} />
            </div>
            <div className="sm:col-span-2">
              <label className="label" htmlFor="p-desc">Description</label>
              <textarea id="p-desc" rows={4} className="input resize-y" maxLength={5000} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
            </div>
            <div>
              <label className="label" htmlFor="p-cat">Category</label>
              <select id="p-cat" className="input" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value as 'domestic' | 'international' })}>
                <option value="domestic">Domestic</option>
                <option value="international">International</option>
              </select>
            </div>
            <div>
              <label className="label" htmlFor="p-dest">Destination</label>
              <select id="p-dest" className="input" value={form.destinationId} onChange={(e) => setForm({ ...form, destinationId: e.target.value })}>
                <option value="">— None —</option>
                {destinations.map((d) => (
                  <option key={d.id} value={d.id}>{d.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="label" htmlFor="p-price">Base price (₹) *</label>
              <input id="p-price" type="number" min={0} className="input" value={form.priceInr} onChange={(e) => setForm({ ...form, priceInr: Number(e.target.value) })} />
            </div>
            <div>
              <label className="label" htmlFor="p-disc">Discounted price (₹)</label>
              <input id="p-disc" type="number" min={0} className="input" value={form.discountedPrice} onChange={(e) => setForm({ ...form, discountedPrice: e.target.value === '' ? '' : Number(e.target.value) })} />
            </div>
            <div>
              <label className="label" htmlFor="p-days">Duration days *</label>
              <input id="p-days" type="number" min={1} max={60} className="input" value={form.durationDays} onChange={(e) => setForm({ ...form, durationDays: Number(e.target.value) })} />
            </div>
            <div>
              <label className="label" htmlFor="p-nights">Duration nights *</label>
              <input id="p-nights" type="number" min={0} max={59} className="input" value={form.durationNights} onChange={(e) => setForm({ ...form, durationNights: Number(e.target.value) })} />
            </div>
            <div>
              <label className="label" htmlFor="p-max">Max travellers</label>
              <input id="p-max" type="number" min={1} max={200} className="input" value={form.maxTravellers} onChange={(e) => setForm({ ...form, maxTravellers: Number(e.target.value) })} />
            </div>
            <div>
              <label className="label" htmlFor="p-img">Image URL</label>
              <input id="p-img" className="input" maxLength={500} placeholder="https://…" value={form.imageUrl} onChange={(e) => setForm({ ...form, imageUrl: e.target.value })} />
            </div>
            <label className="flex cursor-pointer items-center gap-2 text-sm font-medium text-navy-700 sm:col-span-2">
              <input type="checkbox" checked={form.featured} onChange={(e) => setForm({ ...form, featured: e.target.checked })} className="h-4 w-4 rounded accent-gold-500" />
              Feature this package on the homepage
            </label>
          </div>

          <div className="mt-4 flex gap-2">
            <button type="button" onClick={() => void save()} disabled={busy} className="btn-primary">
              {busy ? <Spinner className="!h-4 !w-4" /> : null} {editing === 'create' ? 'Create package' : 'Save changes'}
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
          placeholder="Search packages"
          aria-label="Search packages"
          className="w-full bg-transparent text-sm placeholder:text-navy-500 focus:outline-none"
        />
      </div>

      {filtered.length === 0 ? (
        <EmptyState title="No packages found" description="Create your first package to get started." />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-navy-100 bg-white">
          {filtered.map((p) => (
            <div key={p.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-navy-50 px-4 py-3.5 last:border-0 hover:bg-navy-50/50">
              <div className="flex min-w-0 items-center gap-3">
                {p.image_url ? (
                  <img src={p.image_url} alt="" loading="lazy" className="h-11 w-16 shrink-0 rounded-lg object-cover" />
                ) : (
                  <div className="h-11 w-16 shrink-0 rounded-lg bg-navy-100" />
                )}
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-navy-900">{p.title}</p>
                  <p className="truncate text-xs text-navy-500">
                    {p.slug} · {p.duration_days}D/{p.duration_nights}N · {p.destinations?.name ?? 'No destination'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <span className="text-sm font-semibold text-navy-950">{formatINR(p.discounted_price ?? p.price_inr)}</span>
                <span className={cn('badge', p.active ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-slate-100 text-slate-600 border border-slate-200')}>
                  {p.active ? 'Active' : 'Inactive'}
                </span>
                {p.featured && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-gold-200 bg-gold-100 px-2 py-0.5 text-xs font-medium text-gold-700">
                    Featured
                  </span>
                )}

                <div className="flex gap-1.5">
                  <button type="button" onClick={() => openEdit(p)} className="btn-ghost !px-2 !py-1.5" aria-label={`Edit ${p.title}`}>
                    <Pencil size={14} aria-hidden />
                  </button>
                  {p.active && (
                    <button type="button" onClick={() => void deactivate(p)} className="btn-ghost !px-2 !py-1.5" aria-label={`Deactivate ${p.title}`}>
                      <PowerOff size={14} aria-hidden />
                    </button>
                  )}
                  <button type="button" onClick={() => void remove(p)} className="btn-ghost !px-2 !py-1.5 !text-red-500 hover:!bg-red-50" aria-label={`Delete ${p.title}`}>
                    <Trash2 size={14} aria-hidden />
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
