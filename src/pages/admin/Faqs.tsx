import { useCallback, useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, Plus, RotateCcw, Save, Trash2 } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { AdminHeader } from './AdminLayout';
import { Alert, EmptyState, PageLoader } from '@/components/ui';
import {
  DEFAULT_FAQ_CONTENT,
  normalizeFaqItems,
  type FaqContent,
  type FaqItem,
} from '@/data/faqContent';

const TEXT_FIELDS: { key: Exclude<keyof FaqContent, 'faqs'>; label: string; hint?: string }[] = [
  { key: 'eyebrow', label: 'Homepage eyebrow' },
  { key: 'title', label: 'Homepage heading' },
  { key: 'description', label: 'Homepage description' },
  { key: 'linkLabel', label: '“More questions” link label' },
  { key: 'heroTitle', label: 'FAQ page hero heading' },
  { key: 'heroDescription', label: 'FAQ page hero description' },
  { key: 'sectionEyebrow', label: 'FAQ list eyebrow' },
  { key: 'sectionTitle', label: 'FAQ list heading' },
  { key: 'sectionDescription', label: 'FAQ list description' },
];

function asText(value: unknown, fallback: string): string {
  return typeof value === 'string' ? value : fallback;
}

function mergeContent(stored: unknown): FaqContent {
  const raw = stored && typeof stored === 'object' && !Array.isArray(stored)
    ? stored as Record<string, unknown>
    : {};
  const merged = { ...DEFAULT_FAQ_CONTENT };
  for (const { key } of TEXT_FIELDS) merged[key] = asText(raw[key], DEFAULT_FAQ_CONTENT[key]);
  const faqs = normalizeFaqItems(raw.faqs);
  merged.faqs = faqs.length ? faqs : DEFAULT_FAQ_CONTENT.faqs;
  return merged;
}

export default function AdminFaqs() {
  const [form, setForm] = useState<FaqContent>(DEFAULT_FAQ_CONTENT);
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
      .eq('section_key', 'faqs')
      .maybeSingle();

    if (loadError) {
      console.error('[admin:faqs] load failed', loadError.message);
      setError('FAQs could not be loaded. Please refresh and try again.');
    } else {
      setForm(mergeContent(data?.data));
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const setField = (key: Exclude<keyof FaqContent, 'faqs'>, value: string) => {
    setForm((current) => ({ ...current, [key]: value }));
    setNotice('');
  };

  const setFaq = (index: number, key: keyof FaqItem, value: string) => {
    setForm((current) => ({
      ...current,
      faqs: current.faqs.map((item, i) => (i === index ? { ...item, [key]: value } : item)),
    }));
    setNotice('');
  };

  const moveFaq = (index: number, direction: -1 | 1) => {
    setForm((current) => {
      const target = index + direction;
      if (target < 0 || target >= current.faqs.length) return current;
      const faqs = [...current.faqs];
      [faqs[index], faqs[target]] = [faqs[target]!, faqs[index]!];
      return { ...current, faqs };
    });
    setNotice('');
  };

  const save = async () => {
    setError('');
    setNotice('');

    const faqs = form.faqs
      .map((item) => ({ question: item.question.trim(), answer: item.answer.trim() }))
      .filter((item) => item.question && item.answer);
    if (faqs.length !== form.faqs.length) {
      setError('Every FAQ needs both a question and an answer. Remove or complete blank rows.');
      return;
    }
    if (faqs.length === 0) {
      setError('Add at least one FAQ before saving.');
      return;
    }

    const payload: FaqContent = {
      ...form,
      faqs,
      eyebrow: form.eyebrow.trim(),
      title: form.title.trim(),
      description: form.description.trim(),
      heroTitle: form.heroTitle.trim(),
      heroDescription: form.heroDescription.trim(),
      sectionEyebrow: form.sectionEyebrow.trim(),
      sectionTitle: form.sectionTitle.trim(),
      sectionDescription: form.sectionDescription.trim(),
      linkLabel: form.linkLabel.trim(),
    };

    setSaving(true);
    const { error: saveError } = await supabase
      .from('site_content')
      .upsert(
        {
          section_key: 'faqs',
          data: payload as unknown as Record<string, unknown>,
          active: true,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'section_key' },
      );

    setSaving(false);
    if (saveError) {
      console.error('[admin:faqs] save failed', saveError.message);
      setError('FAQs could not be saved. Please try again.');
      return;
    }
    setForm(payload);
    setNotice('FAQs saved. The public FAQ page and homepage section update immediately.');
  };

  if (loading) return <PageLoader label="Loading FAQs" />;

  return (
    <div className="space-y-6">
      <AdminHeader
        title="FAQs"
        description="Edit the questions and answers shown on the FAQ page and homepage."
        action={
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn-outline !py-2 !text-sm" onClick={() => void load()} disabled={saving}>
              <RotateCcw size={15} aria-hidden /> Reload
            </button>
            <button type="button" className="btn-primary !py-2 !text-sm" onClick={() => void save()} disabled={saving}>
              <Save size={15} aria-hidden /> {saving ? 'Saving…' : 'Save FAQs'}
            </button>
          </div>
        }
      />

      {error && <Alert type="error">{error}</Alert>}
      {notice && <Alert type="success">{notice}</Alert>}

      <section className="card p-5 sm:p-6">
        <h2 className="font-display text-lg font-semibold text-navy-950">Section copy</h2>
        <p className="mt-1 text-xs text-navy-500">Both public FAQ views read from this one content row.</p>
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          {TEXT_FIELDS.map(({ key, label, hint }) => (
            <div key={key} className={key.includes('Description') ? 'sm:col-span-2' : undefined}>
              <label className="label" htmlFor={`faq-${key}`}>{label}</label>
              {key.includes('Description') ? (
                <textarea
                  id={`faq-${key}`}
                  className="input min-h-[84px] resize-y"
                  maxLength={500}
                  value={form[key]}
                  onChange={(e) => setField(key, e.target.value)}
                />
              ) : (
                <input
                  id={`faq-${key}`}
                  className="input"
                  maxLength={180}
                  value={form[key]}
                  onChange={(e) => setField(key, e.target.value)}
                />
              )}
              {hint && <p className="mt-1 text-[11px] text-navy-500">{hint}</p>}
            </div>
          ))}
        </div>
      </section>

      <section className="card p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-semibold text-navy-950">Questions &amp; answers</h2>
            <p className="mt-1 text-xs text-navy-500">Drag-free reordering using the arrows. Order is reflected publicly.</p>
          </div>
          <button
            type="button"
            className="btn-outline !py-2 !text-sm"
            onClick={() => setForm((current) => ({
              ...current,
              faqs: [...current.faqs, { question: '', answer: '' }],
            }))}
          >
            <Plus size={15} aria-hidden /> Add FAQ
          </button>
        </div>

        {form.faqs.length === 0 ? (
          <div className="mt-5">
            <EmptyState title="No FAQs yet" description="Add your first question and answer to publish this section." />
          </div>
        ) : (
          <div className="mt-5 space-y-4">
            {form.faqs.map((item, index) => (
              <div key={`${index}-${item.question}`} className="rounded-2xl border border-line bg-navy-50/40 p-4">
                <div className="mb-3 flex items-center justify-between gap-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-navy-500">FAQ {index + 1}</span>
                  <div className="flex items-center gap-1">
                    <button type="button" className="btn-ghost !h-8 !w-8 !p-0" onClick={() => moveFaq(index, -1)} disabled={index === 0} aria-label={`Move FAQ ${index + 1} up`}>
                      <ArrowUp size={15} aria-hidden />
                    </button>
                    <button type="button" className="btn-ghost !h-8 !w-8 !p-0" onClick={() => moveFaq(index, 1)} disabled={index === form.faqs.length - 1} aria-label={`Move FAQ ${index + 1} down`}>
                      <ArrowDown size={15} aria-hidden />
                    </button>
                    <button
                      type="button"
                      className="btn-ghost !h-8 !w-8 !p-0 !text-red-500"
                      onClick={() => setForm((current) => ({
                        ...current,
                        faqs: current.faqs.filter((_, i) => i !== index),
                      }))}
                      aria-label={`Remove FAQ ${index + 1}`}
                    >
                      <Trash2 size={15} aria-hidden />
                    </button>
                  </div>
                </div>
                <div className="grid gap-3">
                  <div>
                    <label className="label" htmlFor={`faq-q-${index}`}>Question</label>
                    <input
                      id={`faq-q-${index}`}
                      className="input"
                      value={item.question}
                      maxLength={220}
                      placeholder="e.g. Do I need to pay when I enquire?"
                      onChange={(e) => setFaq(index, 'question', e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="label" htmlFor={`faq-a-${index}`}>Answer</label>
                    <textarea
                      id={`faq-a-${index}`}
                      className="input min-h-[96px] resize-y"
                      value={item.answer}
                      maxLength={1000}
                      placeholder="Write a clear, factual answer."
                      onChange={(e) => setFaq(index, 'answer', e.target.value)}
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
