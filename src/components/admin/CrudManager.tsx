/* eslint-disable react-refresh/only-export-components */
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Plus, Pencil, Trash2, Search, Download, X, ChevronLeft, ChevronRight,
  Loader2, AlertTriangle, CheckCircle2, Filter, UploadCloud,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { VehicleImage } from '@/components/VehicleImage';
import { AdminHeader } from '@/pages/admin/AdminLayout';
import { Alert, EmptyState } from '@/components/ui';
import { cn, formatDate } from '@/lib/utils';

type Row = Record<string, unknown>;
type FieldType = 'text' | 'number' | 'textarea' | 'select' | 'date' | 'checkbox' | 'tags' | 'images' | 'json' | 'email' | 'url';

export interface FieldDef {
  key: string;
  label: string;
  type?: FieldType;
  options?: { value: string; label: string }[];
  placeholder?: string;
  help?: string;
  required?: boolean;
  half?: boolean;
  hiddenOnCreate?: boolean;
  min?: number;
  max?: number;
  step?: number;
}

export interface ColumnDef {
  key: string;
  label: string;
  render?: (row: Row) => ReactNode;
  hideOnMobile?: boolean;
}

interface Props {
  title: string;
  description?: string;
  table: string;
  fields: FieldDef[];
  columns: ColumnDef[];
  select?: string;
  orderBy?: { column: string; ascending?: boolean };
  idKey?: string;
  searchKeys?: string[];
  filters?: { key: string; label: string; options: { value: string; label: string }[] }[];
  defaultForm?: Row;
  transform?: (values: Row) => Row;
  canCreate?: boolean;
  canDelete?: boolean;
  /** When set, `images` fields get a multiple-file uploader for this bucket. */
  uploadBucket?: string;
  notice?: string;
  validate?: (values: Row) => string | null;
}

const PAGE_SIZE = 10;

function display(value: unknown): string {
  if (value === null || value === undefined || value === '') return '—';
  if (Array.isArray(value)) return value.length ? value.join(', ') : '—';
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
}

function imageUrls(value: unknown): string[] {
  const list = typeof value === 'string'
    ? value.split(/[\n,]+/).map((s) => s.trim())
    : Array.isArray(value) ? value.map((s) => String(s).trim()) : [];
  return list.filter((url) => /^https:\/\//i.test(url));
}

function initialForm(fields: FieldDef[], defaults: Row): Row {
  const form: Row = { ...defaults };
  for (const f of fields) {
    if (form[f.key] === undefined) {
      form[f.key] = f.type === 'checkbox' ? false
        : f.type === 'tags' || f.type === 'images' ? ''
          : f.type === 'json' ? '{}' : '';
    }
  }
  return form;
}

function toPayload(fields: FieldDef[], form: Row): Row {
  const payload: Row = {};
  for (const f of fields) {
    const raw = form[f.key];
    switch (f.type) {
      case 'number':
        payload[f.key] = raw === '' || raw === null ? null : Number(raw);
        break;
      case 'checkbox':
        payload[f.key] = Boolean(raw);
        break;
      case 'tags':
      case 'images':
        payload[f.key] = typeof raw === 'string'
          ? raw.split(/[\n,]+/).map((s) => s.trim()).filter(Boolean)
          : (raw as string[] | null) ?? [];
        break;
      case 'json':
        try {
          payload[f.key] = JSON.parse(String(raw || '{}'));
        } catch {
          throw new Error(`${f.label} must be valid JSON.`);
        }
        break;
      case 'date':
        payload[f.key] = raw || null;
        break;
      default:
        payload[f.key] = typeof raw === 'string' ? raw.trim() : raw;
    }
  }
  return payload;
}

export function CrudManager({
  title, description, table, fields, columns, select = '*', orderBy,
  idKey = 'id', searchKeys = [], filters = [], defaultForm = {},
  transform, canCreate = true, canDelete = true, uploadBucket, notice, validate,
}: Props) {
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [filterValues, setFilterValues] = useState<Record<string, string>>({});
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<Row | 'new' | null>(null);
  const [form, setForm] = useState<Row>({});
  const [saving, setSaving] = useState(false);
  const [uploadingKey, setUploadingKey] = useState('');
  const [formError, setFormError] = useState('');
  const [success, setSuccess] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    let query: any = supabase.from(table).select(select);
    if (orderBy) query = query.order(orderBy.column, { ascending: orderBy.ascending ?? false });
    const { data, error: err } = await query;
    if (err) {
      console.error(`[admin:${table}]`, err.message);
      setError(`Could not load records: ${err.message}`);
      setRows([]);
    } else {
      setRows((data ?? []) as Row[]);
    }
    setLoading(false);
  }, [table, select, orderBy?.column, orderBy?.ascending]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    setPage(1);
  }, [search, filterValues]);

  useEffect(() => {
    if (!success) return;
    const timer = window.setTimeout(() => setSuccess(''), 4000);
    return () => window.clearTimeout(timer);
  }, [success]);

  useEffect(() => {
    if (!editing) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setEditing(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [editing]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((row) => {
      const matchesSearch = !q || searchKeys.some((key) => String(row[key] ?? '').toLowerCase().includes(q));
      const matchesFilters = filters.every((f) => !filterValues[f.key] || String(row[f.key] ?? '') === filterValues[f.key]);
      return matchesSearch && matchesFilters;
    });
  }, [rows, search, searchKeys, filters, filterValues]);

  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const visible = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const openCreate = () => {
    setForm(initialForm(fields, defaultForm));
    setFormError('');
    setEditing('new');
  };

  const openEdit = (row: Row) => {
    const prepared = initialForm(fields, {});
    for (const f of fields) {
      const value = row[f.key];
      prepared[f.key] = f.type === 'tags' || f.type === 'images'
        ? (Array.isArray(value) ? value.join(', ') : '')
        : f.type === 'json' ? JSON.stringify(value ?? {}, null, 2)
          : value ?? (f.type === 'checkbox' ? false : '');
    }
    setForm(prepared);
    setFormError('');
    setEditing(row);
  };

  const uploadImages = async (key: string, files: FileList | null) => {
    if (!uploadBucket || !files?.length) return;
    setFormError('');
    setUploadingKey(key);
    try {
      const uploaded: string[] = [];
      for (const file of Array.from(files)) {
        if (!file.type.startsWith('image/')) throw new Error('Only image files can be uploaded.');
        if (file.size > 10 * 1024 * 1024) throw new Error('Each image must be 10 MB or smaller.');
        const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '-');
        const path = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}-${safeName}`;
        const { error: err } = await supabase.storage
          .from(uploadBucket)
          .upload(path, file, { cacheControl: '3600', upsert: false });
        if (err) throw new Error(err.message);
        const { data } = supabase.storage.from(uploadBucket).getPublicUrl(path);
        if (data.publicUrl) uploaded.push(data.publicUrl);
      }
      setForm((v) => {
        const current = String(v[key] ?? '').trim();
        return { ...v, [key]: [current, ...uploaded].filter(Boolean).join('\n') };
      });
    } catch (e) {
      setFormError(e instanceof Error ? e.message : 'Could not upload images.');
    } finally {
      setUploadingKey('');
    }
  };

  const save = async () => {
    setFormError('');
    setSuccess('');
    const validation = validate?.(form);
    if (validation) {
      setFormError(validation);
      return;
    }
    setSaving(true);
    try {
      let payload = toPayload(fields, form);
      if (transform) payload = transform(payload);
      let err;
      if (editing === 'new') {
        ({ error: err } = await supabase.from(table).insert(payload));
      } else if (editing) {
        ({ error: err } = await supabase.from(table).update(payload).eq(idKey, editing[idKey]));
      }
      if (err) throw new Error(err.message);
      setEditing(null);
      setSuccess('Changes saved.');
      await load();
    } catch (e) {
      setFormError(e instanceof Error ? e.message : 'Could not save changes.');
    } finally {
      setSaving(false);
    }
  };

  const remove = async (row: Row) => {
    const label = String(row.name ?? row.title ?? row.key ?? row.id ?? 'record');
    if (!window.confirm(`Delete “${label}”? This cannot be undone.`)) return;
    setError('');
    const { error: err } = await supabase.from(table).delete().eq(idKey, row[idKey]);
    if (err) {
      setError(`Could not delete: ${err.message}`);
      return;
    }
    setSuccess('Record deleted.');
    await load();
  };

  const exportCsv = () => {
    const keys = columns.map((c) => c.key);
    const escape = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const csv = [keys.join(','), ...filtered.map((r) => keys.map((k) => escape(r[k])).join(','))].join('\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `${table}-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <>
      <AdminHeader title={title} description={description} />
      <div className="space-y-5">
        {notice && <Alert type="info">{notice}</Alert>}
        {error && <Alert type="error">{error}</Alert>}
        {success && <Alert type="success">{success}</Alert>}

        <div className="card overflow-hidden">
          <div className="admin-toolbar">
            <div className="flex flex-1 flex-col gap-3 sm:flex-row sm:items-center">
              <div className="relative w-full sm:max-w-xs">
                <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-navy-500" aria-hidden />
                <input className="input !py-2 !pl-9 !text-xs" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search records…" aria-label={`Search ${title}`} />
              </div>
              {filters.map((f) => (
                <label key={f.key} className="relative">
                  <span className="sr-only">{f.label}</span>
                  <Filter size={13} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-navy-500" aria-hidden />
                  <select
                    className="input !py-2 !pl-8 !pr-3 !text-xs"
                    value={filterValues[f.key] ?? ''}
                    onChange={(e) => setFilterValues((v) => ({ ...v, [f.key]: e.target.value }))}
                  >
                    <option value="">All {f.label.toLowerCase()}</option>
                    {f.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                  </select>
                </label>
              ))}
            </div>
            <div className="flex gap-2">
              <button type="button" onClick={exportCsv} className="btn-outline !min-h-0 !px-3 !py-2 !text-xs" disabled={filtered.length === 0}>
                <Download size={14} aria-hidden /> Export
              </button>
              {canCreate && (
                <button type="button" onClick={openCreate} className="btn-primary !min-h-0 !px-3 !py-2 !text-xs">
                  <Plus size={14} aria-hidden /> Add new
                </button>
              )}
            </div>
          </div>

          {loading ? (
            <div className="flex items-center justify-center gap-2 py-14 text-sm text-navy-500">
              <Loader2 size={17} className="animate-spin" aria-hidden /> Loading records…
            </div>
          ) : visible.length === 0 ? (
            <div className="p-5">
              <EmptyState
                title="No records found"
                description={rows.length === 0 ? `Add your first record to start managing ${title.toLowerCase()}.` : 'Try changing your search or filters.'}
              />
            </div>
          ) : (
            <div className="admin-table-wrap">
              <table className="admin-table">
                <thead>
                  <tr>
                    {columns.map((c) => <th key={c.key} className={cn(c.hideOnMobile && 'hidden md:table-cell')}>{c.label}</th>)}
                    <th className="text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {visible.map((row, i) => (
                    <tr key={String(row[idKey] ?? i)}>
                      {columns.map((c) => (
                        <td key={c.key} className={cn(c.hideOnMobile && 'hidden md:table-cell')}>
                          {c.render ? c.render(row) : display(row[c.key])}
                        </td>
                      ))}
                      <td className="text-right">
                        <div className="inline-flex gap-1">
                          <button type="button" onClick={() => openEdit(row)} className="rounded-lg p-2 text-navy-500 hover:bg-navy-50 hover:text-navy-900" aria-label="Edit record">
                            <Pencil size={15} aria-hidden />
                          </button>
                          {canDelete && (
                            <button type="button" onClick={() => remove(row)} className="rounded-lg p-2 text-red-500 hover:bg-red-50" aria-label="Delete record">
                              <Trash2 size={15} aria-hidden />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {filtered.length > PAGE_SIZE && (
            <div className="flex items-center justify-between border-t border-line px-4 py-3 text-xs text-navy-500">
              <span>Page {page} of {pages} · {filtered.length} records</span>
              <div className="flex gap-2">
                <button type="button" className="btn-outline !min-h-0 !px-3 !py-1.5 !text-xs" onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page === 1}>
                  <ChevronLeft size={14} aria-hidden /> Previous
                </button>
                <button type="button" className="btn-outline !min-h-0 !px-3 !py-1.5 !text-xs" onClick={() => setPage((p) => Math.min(pages, p + 1))} disabled={page === pages}>
                  Next <ChevronRight size={14} aria-hidden />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      <AnimatePresence>
        {editing && (
          <motion.div
            key="crud-overlay"
            className="fixed inset-0 z-[70] flex items-end justify-center bg-navy-950/60 p-0 backdrop-blur-sm sm:items-center sm:p-6"
            role="presentation"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onMouseDown={(event) => { if (event.target === event.currentTarget) setEditing(null); }}
          >
            <motion.div
              className="admin-scroll flex max-h-[92dvh] w-full max-w-3xl flex-col overflow-hidden rounded-t-3xl bg-white shadow-float sm:rounded-3xl"
              role="dialog"
              aria-modal="true"
              aria-labelledby="crud-title"
              initial={{ opacity: 0, y: 18, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 12, scale: 0.98 }}
              transition={{ duration: 0.2, ease: 'easeOut' }}
            >
            <div className="flex shrink-0 items-center justify-between border-b border-line px-6 py-4">
              <div>
                <h2 id="crud-title" className="font-display text-xl font-semibold text-navy-950">
                  {editing === 'new' ? `Add ${title.replace(/s$/, '')}` : `Edit ${title.replace(/s$/, '')}`}
                </h2>
                {editing !== 'new' && <p className="mt-0.5 text-xs text-navy-500">{formatDate(String(editing.created_at ?? ''))}</p>}
              </div>
              <button type="button" onClick={() => setEditing(null)} className="rounded-lg p-2 text-navy-500 hover:bg-navy-50" aria-label="Close dialog">
                <X size={19} aria-hidden />
              </button>
            </div>

            <div className="admin-scroll min-h-0 flex-1 overflow-y-auto px-6 py-5">
              {formError && <div className="mb-4"><Alert type="error">{formError}</Alert></div>}
              <div className="grid gap-4 sm:grid-cols-2">
                {fields.map((f) => {
                  if (editing === 'new' && f.hiddenOnCreate) return null;
                  const value = form[f.key];
                  const id = `field-${f.key}`;
                  return (
                    <div key={f.key} className={cn(f.half ? '' : 'sm:col-span-2')}>
                      <label htmlFor={id} className="label">
                        {f.label} {f.required && <span className="text-red-500">*</span>}
                      </label>
                      {f.type === 'images' ? (
                        <div className="space-y-2">
                          <textarea
                            id={id}
                            className="input min-h-[88px] resize-y font-mono text-xs"
                            value={String(value ?? '')}
                            placeholder={f.placeholder ?? 'One https image URL per line'}
                            onChange={(e) => setForm((v) => ({ ...v, [f.key]: e.target.value }))}
                          />
                          {imageUrls(value).length > 0 && (
                            <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1" aria-label="Image previews">
                              {imageUrls(value).map((url) => (
                                <div key={url} className="relative h-20 w-28 shrink-0 overflow-hidden rounded-lg border border-line bg-navy-50">
                                  <VehicleImage
                                    src={url}
                                    alt="Vehicle image preview"
                                    aspect="aspect-[4/3]"
                                    className="h-full w-full"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const urls = imageUrls(value).filter((item) => item !== url);
                                      setForm((v) => ({ ...v, [f.key]: urls.join('\n') }));
                                    }}
                                    className="absolute right-1 top-1 rounded-md bg-navy-950/75 p-1 text-white"
                                    aria-label="Remove image"
                                  >
                                    <X size={11} aria-hidden />
                                  </button>
                                </div>
                              ))}
                            </div>
                          )}
                          {uploadBucket && (
                            <label
                              htmlFor={`${id}-upload`}
                              className="flex min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-navy-300 bg-navy-50/60 px-4 text-xs font-semibold text-navy-700 transition-colors hover:border-gold-400 hover:bg-gold-50"
                            >
                              {uploadingKey === f.key
                                ? <><Loader2 size={15} className="animate-spin" aria-hidden /> Uploading…</>
                                : <><UploadCloud size={15} className="text-gold-700" aria-hidden /> Upload images</>}
                              <input
                                id={`${id}-upload`}
                                type="file"
                                accept="image/*"
                                multiple
                                className="sr-only"
                                disabled={uploadingKey === f.key}
                                onChange={(e) => {
                                  const files = e.target.files;
                                  e.target.value = '';
                                  void uploadImages(f.key, files);
                                }}
                              />
                            </label>
                          )}
                        </div>
                      ) : f.type === 'textarea' || f.type === 'tags' || f.type === 'json' ? (
                        <textarea
                          id={id}
                          className="input min-h-[88px] resize-y font-mono text-xs"
                          value={String(value ?? '')}
                          placeholder={f.placeholder}
                          onChange={(e) => setForm((v) => ({ ...v, [f.key]: e.target.value }))}
                        />
                      ) : f.type === 'select' ? (
                        <select
                          id={id}
                          className="input"
                          value={String(value ?? '')}
                          onChange={(e) => setForm((v) => ({ ...v, [f.key]: e.target.value }))}
                        >
                          <option value="">— Select —</option>
                          {f.options?.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                        </select>
                      ) : f.type === 'checkbox' ? (
                        <button
                          id={id}
                          type="button"
                          role="checkbox"
                          aria-checked={Boolean(value)}
                          onClick={() => setForm((v) => ({ ...v, [f.key]: !v[f.key] }))}
                          className={cn(
                            'inline-flex min-h-[44px] items-center gap-2 rounded-xl border px-4 text-sm font-semibold',
                            value ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : 'border-line bg-white text-navy-600',
                          )}
                        >
                          {value ? <CheckCircle2 size={15} aria-hidden /> : <AlertTriangle size={15} aria-hidden />}
                          {value ? 'Enabled' : 'Disabled'}
                        </button>
                      ) : (
                        <input
                          id={id}
                          type={f.type === 'number' ? 'number' : f.type === 'date' ? 'date' : f.type === 'email' ? 'email' : f.type === 'url' ? 'url' : 'text'}
                          className="input"
                          value={String(value ?? '')}
                          placeholder={f.placeholder}
                          required={f.required}
                          min={f.min}
                          max={f.max}
                          step={f.step}
                          onChange={(e) => setForm((v) => ({ ...v, [f.key]: e.target.value }))}
                        />
                      )}
                      {f.help && <p className="mt-1 text-[11px] leading-relaxed text-navy-500">{f.help}</p>}
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="flex shrink-0 justify-end gap-3 border-t border-line bg-navy-50/40 px-6 py-4">
              <button type="button" onClick={() => setEditing(null)} className="btn-outline">Cancel</button>
              <button type="button" onClick={save} disabled={saving} className="btn-primary">
                {saving ? <><Loader2 size={15} className="animate-spin" aria-hidden /> Saving…</> : 'Save changes'}
              </button>
            </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
