import { useEffect, type ReactNode } from 'react';
import { SITE } from '@/lib/constants';

interface SeoProps {
  title: string;
  description?: string;
  path?: string;
  image?: string;
  type?: 'website' | 'article';
  noindex?: boolean;
}

function setMeta(selector: string, attr: 'name' | 'property', key: string, content: string): void {
  let el = document.head.querySelector<HTMLMetaElement>(`${selector}[${attr}="${key}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function setCanonical(href: string): void {
  let link = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!link) {
    link = document.createElement('link');
    link.rel = 'canonical';
    document.head.appendChild(link);
  }
  link.href = href;
}

/**
 * Client-side SEO manager. Sets title, description, canonical, Open Graph and
 * Twitter tags per route. Static tags live in index.html for first paint.
 */
export function Seo({ title, description, path = '/', image, type = 'website', noindex = false }: SeoProps) {
  useEffect(() => {
    const fullTitle = `${title} | ${SITE.name}`;
    const url = `${SITE.url}${path.startsWith('/') ? path : `/${path}`}`;
    const ogImage = image ?? `${SITE.url}/RIddhi-tour-travel.png`;

    document.title = fullTitle;

    setMeta('meta', 'name', 'description', description ?? 'Curated domestic and international tour packages with secure online booking.');
    setMeta('meta', 'name', 'robots', noindex ? 'noindex, nofollow' : 'index, follow');
    setCanonical(url);

    setMeta('meta', 'property', 'og:title', fullTitle);
    setMeta('meta', 'property', 'og:description', description ?? '');
    setMeta('meta', 'property', 'og:url', url);
    setMeta('meta', 'property', 'og:image', ogImage);
    setMeta('meta', 'property', 'og:type', type);

    setMeta('meta', 'name', 'twitter:title', fullTitle);
    setMeta('meta', 'name', 'twitter:description', description ?? '');
    setMeta('meta', 'name', 'twitter:image', ogImage);
    setMeta('meta', 'name', 'twitter:card', 'summary_large_image');
  }, [title, description, path, image, type, noindex]);

  return null;
}

/** Convenience wrapper for pages with no custom metadata. */
export function PageSeo({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
