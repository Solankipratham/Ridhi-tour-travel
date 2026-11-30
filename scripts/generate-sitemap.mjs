#!/usr/bin/env node
/**
 * Generates a conservative sitemap for stable public routes only.
 * Category fleet routes are stable pages backed by live database filters.
 * Dynamic vehicle/package URLs remain omitted until they carry verified SEO content.
 */
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const siteUrl = (process.env.SITE_URL ?? process.env.VITE_SITE_URL ?? 'https://riddhitravels.in')
  .replace(/\/+$/, '');

const routes = [
  ['/', '1.0', 'daily'],
  ['/book', '0.9', 'weekly'],
  ['/fleet', '0.8', 'weekly'],
  ['/fleet/suv', '0.7', 'weekly'],
  ['/fleet/urbania', '0.7', 'weekly'],
  ['/fleet/tempo-traveller', '0.7', 'weekly'],
  ['/fleet/minibus', '0.7', 'weekly'],
  ['/fleet/luxury-bus', '0.7', 'weekly'],
  ['/fleet/luxury-coaches', '0.6', 'weekly'],
  ['/fleet/sleeper-bus', '0.7', 'weekly'],
  ['/corporate', '0.7', 'monthly'],
  ['/packages', '0.8', 'weekly'],
  ['/domestic-tours', '0.7', 'monthly'],
  ['/international-tours', '0.7', 'monthly'],
  ['/destinations', '0.7', 'monthly'],
  ['/gallery', '0.5', 'monthly'],
  ['/reviews', '0.5', 'monthly'],
  ['/about', '0.6', 'monthly'],
  ['/faq', '0.5', 'monthly'],
  ['/contact', '0.6', 'monthly'],
  ['/track', '0.4', 'monthly'],
  ['/privacy-policy', '0.3', 'yearly'],
  ['/terms-and-conditions', '0.3', 'yearly'],
  ['/cancellation-refund-policy', '0.3', 'yearly'],
];

const escapeXml = (value) =>
  value.replace(/[<>&"']/g, (char) => ({
    '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;',
  })[char]);

const lastmod = new Date().toISOString().slice(0, 10);
const urls = routes.map(([path, priority, changefreq]) => `  <url>
    <loc>${escapeXml(siteUrl + path)}</loc>
    <lastmod>${lastmod}</lastmod>
    <changefreq>${changefreq}</changefreq>
    <priority>${priority}</priority>
  </url>`).join('\n');

const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls}
</urlset>
`;

const out = resolve(process.cwd(), 'public', 'sitemap.xml');
writeFileSync(out, xml, 'utf8');
console.log(`Wrote ${routes.length} URLs to ${out}`);
