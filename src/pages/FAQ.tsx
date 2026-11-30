import { useState } from 'react';
import { Plus, Minus } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { Seo } from '@/components/Seo';
import { SectionHeader } from '@/components/home/SectionHeader';
import { ContactCTA } from '@/components/home/Enquiry';
import { useSiteContent } from '@/hooks/useSiteContent';
import { DEFAULT_FAQ_CONTENT, normalizeFaqItems, type FaqContent } from '@/data/faqContent';

function FaqItem({ q, a, index }: { q: string; a: string; index: number }) {
  const [open, setOpen] = useState(index === 0);
  const [hovered, setHovered] = useState(false);
  const [hoverSuppressed, setHoverSuppressed] = useState(false);
  const expanded = open || (hovered && !hoverSuppressed);

  const toggle = () => {
    setOpen((v) => !v);
    // Keep a click decisive: closing while hovered should collapse the answer
    // until the pointer leaves and comes back.
    setHoverSuppressed(true);
  };

  return (
    <div
      className="border-b border-navy-100"
      onMouseEnter={() => {
        setHovered(true);
        setHoverSuppressed(false);
      }}
      onMouseLeave={() => {
        setHovered(false);
        setHoverSuppressed(false);
      }}
    >
      <h3>
        <button
          type="button"
          onClick={toggle}
          aria-expanded={expanded}
          className="flex w-full items-center justify-between gap-4 py-5 text-left transition-colors hover:text-gold-700"
        >
          <span className="font-display text-base font-semibold text-navy-950 sm:text-lg">{q}</span>
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-navy-200 text-navy-600">
            {expanded ? <Minus size={15} aria-hidden /> : <Plus size={15} aria-hidden />}
          </span>
        </button>
      </h3>
      <AnimatePresence initial={false}>
        {expanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.25 }}
            className="overflow-hidden"
          >
            <p className="pb-5 pr-12 text-sm leading-relaxed text-navy-600">{a}</p>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export default function FAQ() {
  const { data: content } = useSiteContent<FaqContent>('faqs', DEFAULT_FAQ_CONTENT);
  const storedFaqs = normalizeFaqItems(content.faqs);
  const faqs = storedFaqs.length ? storedFaqs : DEFAULT_FAQ_CONTENT.faqs;

  return (
    <>
      <Seo
        title="Frequently Asked Questions"
        description="Answers to common questions about enquiries, confirmations, changes and travelling with Riddhi Tour & Travels."
        path="/faq"
      />

      <section className="bg-navy-950 py-14 lg:py-20">
        <div className="container-site">
          <p className="section-eyebrow-inverse mb-3">{content.eyebrow}</p>
          <h1 className="page-title max-w-3xl text-white">{content.heroTitle}</h1>
          <p className="page-lead">{content.heroDescription}</p>
        </div>
      </section>

      <section className="container-site max-w-3xl py-14 lg:py-20">
        <SectionHeader
          eyebrow={content.sectionEyebrow}
          title={content.sectionTitle}
          description={content.sectionDescription}
        />
        <div>
          {faqs.map((f, i) => (
            <FaqItem key={`${f.question}-${i}`} q={f.question} a={f.answer} index={i} />
          ))}
        </div>
      </section>

      <ContactCTA />
    </>
  );
}
