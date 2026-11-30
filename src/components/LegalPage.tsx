import type { ReactNode } from 'react';
import { Seo } from '@/components/Seo';

interface LegalPageProps {
  title: string;
  description: string;
  path: string;
  lastUpdated: string;
  children: ReactNode;
}

/** Shared chrome for policy pages: consistent typography + SEO. */
export function LegalPage({ title, description, path, lastUpdated, children }: LegalPageProps) {
  return (
    <>
      <Seo title={title} description={description} path={path} />
      <section className="bg-navy-950 py-14 lg:py-20">
        <div className="container-site">
          <p className="section-eyebrow-inverse mb-3">Legal</p>
          <h1 className="page-title max-w-3xl text-white">
            {title}
          </h1>
          <p className="mt-4 text-sm text-navy-300">Last updated: {lastUpdated}</p>
        </div>
      </section>

      <article className="container-site max-w-3xl py-14 lg:py-20">
        <div className="prose-sm space-y-6 text-sm leading-relaxed text-navy-700">{children}</div>

        <div className="mt-12 rounded-2xl border border-navy-100 bg-navy-50 p-5 text-sm text-navy-600">
          Questions about this policy? Email{' '}
          <a href="mailto:bookings@riddhitravels.in" className="font-semibold text-gold-700 underline">
            bookings@riddhitravels.in
          </a>{' '}
          or call us — we respond within one business day.
        </div>
      </article>
    </>
  );
}

export function H2({ children }: { children: ReactNode }) {
  return <h2 className="pt-4 font-display text-xl font-semibold text-navy-950">{children}</h2>;
}

export function P({ children }: { children: ReactNode }) {
  return <p>{children}</p>;
}

export function UL({ items }: { items: ReactNode[] }) {
  return (
    <ul className="list-disc space-y-2 pl-5">
      {items.map((item, i) => (
        <li key={i}>{item}</li>
      ))}
    </ul>
  );
}
