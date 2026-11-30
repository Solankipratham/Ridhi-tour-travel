import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';

interface SectionHeaderProps {
  eyebrow?: string;
  title: string;
  description?: string;
  action?: { label: string; to: string };
  align?: 'center' | 'left';
  id?: string;
}

export function SectionHeader({ eyebrow, title, description, action, align = 'center', id }: SectionHeaderProps) {
  const centered = align === 'center';
  return (
    <div className={`mb-10 max-w-2xl ${centered ? 'mx-auto text-center' : ''}`}>
      {eyebrow && <p className="section-eyebrow mb-3">{eyebrow}</p>}
      <h2 id={id} className="section-title">
        {title}
      </h2>
      {description && <p className="lead-copy mt-4">{description}</p>}
      {action && (
        <Link
          to={action.to}
          className={`mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-navy-900 transition-colors hover:text-gold-700 ${centered ? 'justify-center' : ''}`}
        >
          {action.label} <ArrowRight size={15} aria-hidden />
        </Link>
      )}
    </div>
  );
}

export function Section({ children, className }: { children: ReactNode; className?: string }) {
  return <section className={`container-site section-pad ${className ?? ''}`}>{children}</section>;
}
