/**
 * Downloads the nine exact fleet photos supplied by the business into
 * `public/images/vehicles/demo/`.
 *
 * The source addresses are also stored in
 * `src/data/demoVehicles.ts` as `DEMO_VEHICLE_IMAGE_SOURCES`; keep both in sync.
 * Stored photos are committed locally so the site never depends on hotlinking
 * Google thumbnails at runtime. Admin-uploaded images still take precedence.
 */
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const outputDir = path.join(root, 'public', 'images', 'vehicles', 'demo');
fs.mkdirSync(outputDir, { recursive: true });

/** Exact image addresses supplied for each stable vehicle slug. */
const sources = {
  'demo-dzire': 'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcTs29wnM5eEMkDile_yNTTHZRh6snQzZzZWGDtr8KVvxA&s=10',
  'demo-hyundai-aura': 'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcRpMFlm1EBdUvi63Pyn2BQ7uf7fgNMKDcG8O4n3s41cfg&s=10',
  'demo-ertiga': 'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcTTQuRb8G_VPQrJRIVdEb28_RQKV1IEhVZdKr9s4NWwyQ&s=10',
  'demo-innova': 'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcQ5KL8v_GXvuu8HG1YKgyN1QA1gDImYlnjyEI0kpExbsA&s=10',
  'demo-innova-crysta': 'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcQ7GxuhnCI2xjeKYVTKjpVvQN_UTs2yCc6xgYddRxd8Yw&s=10',
  'demo-tempo-traveller': 'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcTGHVfvB0ZWPKekA6JFoREh1sjAfXQh1UtTDr6_pEni1Q&s=10',
  'demo-urbania': 'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcQy5q6U6-Ic1Nm3OVKH0hYwA4jiku4obMy80fLK_qsEwA&s=10',
  'demo-mini-bus': 'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcTlePX-XcFyw6zb3tevRRnQ2XeBNh-4QxrQFvNxtRifdQ&s=10',
  'demo-sedan-car': 'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcRfSGz-PAAtr8axQaoW8wJVWwMwnD4wqgH1iJIiwb9WEw&s=10',
};

for (const [slug, url] of Object.entries(sources)) {
  const response = await fetch(url, { signal: AbortSignal.timeout(30_000) });
  if (!response.ok) throw new Error(`Failed to download ${slug}: HTTP ${response.status}`);

  const contentType = response.headers.get('content-type') ?? '';
  if (!contentType.startsWith('image/')) {
    throw new Error(`Unexpected content type for ${slug}: ${contentType}`);
  }

  const bytes = Buffer.from(await response.arrayBuffer());
  if (!bytes.length) throw new Error(`Empty image for ${slug}`);

  fs.writeFileSync(path.join(outputDir, `${slug}.jpg`), bytes);
}

console.log(`Downloaded ${Object.keys(sources).length} vehicle photos into public/images/vehicles/demo`);
