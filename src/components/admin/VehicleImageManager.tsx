import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowDown, ArrowUp, ImagePlus, Loader2, Star, Trash2, UploadCloud,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { VehicleImage } from '@/components/VehicleImage';
import { AdminHeader } from '@/pages/admin/AdminLayout';
import { Alert, EmptyState } from '@/components/ui';

interface VehicleOption { id: string; name: string; brand: string | null }
interface ImageRow {
  id: string;
  vehicle_id: string;
  url: string;
  kind: string;
  alt_text: string;
  is_featured: boolean;
  sort_order: number;
}

const KINDS = ['main', 'exterior', 'interior', 'gallery'];
const EMPTY = { url: '', kind: 'gallery', alt_text: '', is_featured: false, sort_order: 0 };

export function VehicleImageManager() {
  const [vehicles, setVehicles] = useState<VehicleOption[]>([]);
  const [images, setImages] = useState<ImageRow[]>([]);
  const [selected, setSelected] = useState('');
  const [draft, setDraft] = useState(EMPTY);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    const [vehicleResult, imageResult] = await Promise.all([
      supabase.from('vehicles').select('id, name, brand').eq('active', true).order('sort_order'),
      supabase.from('vehicle_images').select('id, vehicle_id, url, kind, alt_text, is_featured, sort_order').order('sort_order'),
    ]);
    if (vehicleResult.error || imageResult.error) {
      setError(vehicleResult.error?.message ?? imageResult.error?.message ?? 'Could not load vehicle images.');
    } else {
      const options = (vehicleResult.data as VehicleOption[] | null) ?? [];
      setVehicles(options);
      setImages((imageResult.data as ImageRow[] | null) ?? []);
      setSelected((current) => current || options[0]?.id || '');
    }
    setLoading(false);
  }, []);

  useEffect(() => { void load(); }, [load]);

  const rows = useMemo(
    () => images
      .filter((image) => image.vehicle_id === selected)
      .sort((a, b) => a.sort_order - b.sort_order),
    [images, selected],
  );

  const addImage = async () => {
    if (!selected) return;
    if (!/^https:\/\//i.test(draft.url.trim())) {
      setError('Enter a full https:// image URL or upload a file.');
      return;
    }
    setBusy(true);
    setError('');
    const { error: err } = await supabase.from('vehicle_images').insert({
      vehicle_id: selected,
      url: draft.url.trim(),
      kind: draft.kind,
      alt_text: draft.alt_text.trim(),
      is_featured: draft.is_featured,
      sort_order: Number(draft.sort_order) || rows.length,
    });
    setBusy(false);
    if (err) { setError(err.message); return; }
    setDraft(EMPTY);
    setSuccess('Image added.');
    await load();
  };

  const upload = async (files: FileList | null) => {
    if (!selected || !files?.length) return;
    setBusy(true);
    setError('');
    try {
      for (const file of Array.from(files)) {
        if (!file.type.startsWith('image/')) throw new Error('Only image files can be uploaded.');
        if (file.size > 10 * 1024 * 1024) throw new Error('Each image must be 10 MB or smaller.');
        const safe = file.name.replace(/[^a-zA-Z0-9._-]/g, '-');
        const path = `vehicle-${selected}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}-${safe}`;
        const { error: err } = await supabase.storage.from('fleet-media').upload(path, file, { cacheControl: '3600' });
        if (err) throw new Error(err.message);
        const { data } = supabase.storage.from('fleet-media').getPublicUrl(path);
        const { error: insertErr } = await supabase.from('vehicle_images').insert({
          vehicle_id: selected,
          url: data.publicUrl,
          kind: draft.kind,
          alt_text: draft.alt_text.trim() || file.name,
          sort_order: rows.length,
        });
        if (insertErr) throw new Error(insertErr.message);
      }
      setSuccess('Images uploaded.');
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not upload images.');
    } finally {
      setBusy(false);
    }
  };

  const update = async (row: ImageRow, values: Partial<ImageRow>) => {
    setBusy(true);
    setError('');
    const { error: err } = await supabase.from('vehicle_images').update(values).eq('id', row.id);
    setBusy(false);
    if (err) { setError(err.message); return; }
    await load();
  };

  const setFeatured = async (row: ImageRow) => {
    setBusy(true);
    const next = !row.is_featured;
    const updates = rows.map((item) => ({
      id: item.id,
      is_featured: item.id === row.id ? next : false,
    }));
    const results = await Promise.all(updates.map((item) =>
      supabase.from('vehicle_images').update({ is_featured: item.is_featured }).eq('id', item.id),
    ));
    setBusy(false);
    const failed = results.find((result) => result.error);
    if (failed?.error) { setError(failed.error.message); return; }
    setSuccess(next ? 'Featured image updated.' : 'Featured image cleared.');
    await load();
  };

  const move = async (row: ImageRow, direction: -1 | 1) => {
    const target = rows[row.sort_order + direction];
    if (!target) return;
    await Promise.all([
      update(row, { sort_order: target.sort_order }),
      update(target, { sort_order: row.sort_order }),
    ]);
  };

  const remove = async (row: ImageRow) => {
    if (!window.confirm('Remove this image from the vehicle gallery?')) return;
    setBusy(true);
    const { error: err } = await supabase.from('vehicle_images').delete().eq('id', row.id);
    setBusy(false);
    if (err) { setError(err.message); return; }
    setSuccess('Image removed.');
    await load();
  };

  return (
    <>
      <AdminHeader title="Vehicle images" description="Manage main photos, exterior, interior and gallery images for each vehicle." />
      <div className="space-y-5">
        {error && <Alert type="error">{error}</Alert>}
        {success && <Alert type="success">{success}</Alert>}
        <Alert type="info">Paste a full https:// image URL or upload to the public fleet-media bucket. The featured image appears first on the public fleet card.</Alert>

        <div className="card space-y-4 p-5">
          <label className="block">
            <span className="label">Vehicle</span>
            <select className="input" value={selected} onChange={(e) => { setSelected(e.target.value); setDraft(EMPTY); }}>
              <option value="">— Select a vehicle —</option>
              {vehicles.map((vehicle) => (
                <option key={vehicle.id} value={vehicle.id}>
                  {[vehicle.brand, vehicle.name].filter(Boolean).join(' ')}
                </option>
              ))}
            </select>
          </label>

          {!loading && vehicles.length === 0 && (
            <EmptyState title="No vehicles yet" description="Add a vehicle in the Vehicles tab before managing its images." />
          )}

          {selected && (
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block sm:col-span-2">
                <span className="label">Image URL</span>
                <input className="input" value={draft.url} onChange={(e) => setDraft({ ...draft, url: e.target.value })} placeholder="https://…" />
                {/^https:\/\//i.test(draft.url.trim()) && (
                  <VehicleImage
                    src={draft.url.trim()}
                    alt="Vehicle image preview"
                    aspect="aspect-[16/6]"
                    className="mt-3 w-full rounded-xl border border-line"
                  />
                )}
              </label>
              <label className="block">
                <span className="label">Image type</span>
                <select className="input" value={draft.kind} onChange={(e) => setDraft({ ...draft, kind: e.target.value })}>
                  {KINDS.map((kind) => <option key={kind} value={kind}>{kind}</option>)}
                </select>
              </label>
              <label className="block">
                <span className="label">Sort order</span>
                <input className="input" type="number" value={draft.sort_order} onChange={(e) => setDraft({ ...draft, sort_order: Number(e.target.value) })} />
              </label>
              <label className="block sm:col-span-2">
                <span className="label">Alt text</span>
                <input className="input" value={draft.alt_text} onChange={(e) => setDraft({ ...draft, alt_text: e.target.value })} placeholder="e.g. Toyota Innova Crysta exterior" />
              </label>
              <div className="flex flex-wrap items-end gap-2 sm:col-span-2">
                <button type="button" onClick={() => void addImage()} disabled={busy} className="btn-primary !min-h-0 !px-4 !py-2.5 !text-xs">
                  {busy ? <Loader2 size={14} className="animate-spin" aria-hidden /> : <ImagePlus size={14} aria-hidden />} Add image URL
                </button>
                <label className="btn-outline !min-h-0 !cursor-pointer !px-4 !py-2.5 !text-xs">
                  <UploadCloud size={14} aria-hidden /> Upload files
                  <input type="file" accept="image/*" multiple className="sr-only" onChange={(e) => { const files = e.target.files; e.target.value = ''; void upload(files); }} />
                </label>
              </div>
            </div>
          )}
        </div>

        {selected && (
          <div className="card overflow-hidden">
            <div className="border-b border-line p-4 text-sm font-semibold text-navy-950">{rows.length} image{rows.length === 1 ? '' : 's'}</div>
            {rows.length === 0 ? (
              <div className="p-5"><EmptyState title="No images yet" description="Add a URL or upload a photo above." /></div>
            ) : (
              <div className="divide-y divide-line">
                {rows.map((row, index) => (
                  <div key={row.id} className="grid gap-4 p-4 sm:grid-cols-[140px_1fr]">
                    <VehicleImage
                      src={row.url}
                      alt={row.alt_text || 'Vehicle image'}
                      aspect="aspect-[4/3]"
                      className="w-full rounded-xl border border-line"
                    />
                    <div className="grid gap-3 sm:grid-cols-2">
                      <label className="block sm:col-span-2">
                        <span className="label">Image URL</span>
                        <input className="input !py-2 !text-xs" value={row.url} onChange={(e) => setImages((all) => all.map((item) => item.id === row.id ? { ...item, url: e.target.value } : item))} onBlur={() => void update(row, { url: row.url })} />
                      </label>
                      <label className="block">
                        <span className="label">Type</span>
                        <select className="input !py-2 !text-xs" value={row.kind} onChange={(e) => void update(row, { kind: e.target.value })}>
                          {KINDS.map((kind) => <option key={kind} value={kind}>{kind}</option>)}
                        </select>
                      </label>
                      <label className="block">
                        <span className="label">Alt text</span>
                        <input className="input !py-2 !text-xs" value={row.alt_text} onChange={(e) => setImages((all) => all.map((item) => item.id === row.id ? { ...item, alt_text: e.target.value } : item))} onBlur={() => void update(row, { alt_text: row.alt_text })} />
                      </label>
                      <div className="flex flex-wrap items-center gap-2 sm:col-span-2">
                        <button type="button" onClick={() => void setFeatured(row)} disabled={busy} className={`btn-outline !min-h-0 !px-3 !py-2 !text-xs ${row.is_featured ? '!border-gold-400 !text-gold-700' : ''}`}>
                          <Star size={13} className={row.is_featured ? 'fill-gold-400' : ''} aria-hidden /> {row.is_featured ? 'Featured' : 'Set featured'}
                        </button>
                        <button type="button" onClick={() => void move(row, -1)} disabled={index === 0 || busy} className="btn-outline !min-h-0 !px-3 !py-2 !text-xs"><ArrowUp size={13} aria-hidden /> Up</button>
                        <button type="button" onClick={() => void move(row, 1)} disabled={index === rows.length - 1 || busy} className="btn-outline !min-h-0 !px-3 !py-2 !text-xs"><ArrowDown size={13} aria-hidden /> Down</button>
                        <button type="button" onClick={() => void remove(row)} disabled={busy} className="btn-outline !min-h-0 !px-3 !py-2 !text-xs !text-red-600"><Trash2 size={13} aria-hidden /> Remove</button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </>
  );
}
