#!/usr/bin/env node
/**
 * Dominant colours (inner-pages spec 1.14, "Loading"): for every photo under src/assets/photos/,
 * sharp's stats().dominant as "#rrggbb", written to src/data/placeholders.json and keyed by the
 * path relative to src/assets/ ("photos/site/gallery/kitchen-remodeling/1979-1-after.jpg"). Img
 * paints it as the frame's background (--ph) until the photo arrives.
 *
 * Run it after adding, replacing or removing photos (crop-covers, redact-photos and video-posters
 * write photos too, so run it after them). Entries of deleted files are dropped; the file is
 * sorted, one entry per line, so a diff shows exactly what changed.
 *
 * Usage: node scripts/placeholders.mjs [--missing]
 *   --missing  only measure photos that have no entry yet (fast; keeps the others as they are)
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

sharp.concurrency(1);
const ROOT = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
const ASSETS = path.join(ROOT, 'src/assets');
const PHOTOS = path.join(ASSETS, 'photos');
const OUT = path.join(ROOT, 'src/data/placeholders.json');
const MISSING = process.argv.includes('--missing');
const IMAGE = /\.(jpe?g|png|webp|avif|gif|tiff?)$/i;

const t0 = performance.now();
const files = fs
  .readdirSync(PHOTOS, { recursive: true, withFileTypes: true })
  .filter((e) => e.isFile() && IMAGE.test(e.name))
  .map((e) => path.relative(ASSETS, path.join(e.parentPath ?? e.path, e.name)).split(path.sep).join('/'))
  .sort();
let old = {};
try {
  old = JSON.parse(fs.readFileSync(OUT, 'utf8'));
} catch {}
const hex = (n) => n.toString(16).padStart(2, '0');
const out = {};
let measured = 0;
for (const rel of files) {
  if (MISSING && typeof old[rel] === 'string') {
    out[rel] = old[rel];
    continue;
  }
  const { dominant: d } = await sharp(path.join(ASSETS, rel)).stats();
  out[rel] = `#${hex(d.r)}${hex(d.g)}${hex(d.b)}`;
  measured++;
}
const dropped = Object.keys(old).filter((k) => !(k in out));
const changed = Object.keys(out).filter((k) => k in old && old[k] !== out[k]);
fs.writeFileSync(OUT, `{\n${files.map((k) => `  ${JSON.stringify(k)}: ${JSON.stringify(out[k])}`).join(',\n')}\n}\n`);
console.log(
  `[placeholders] ${files.length} photo(s) → ${path.relative(ROOT, OUT)}: ${measured} measured, ${files.length - Object.keys(old).filter((k) => k in out).length} new, ${changed.length} changed, ${dropped.length} dropped (${((performance.now() - t0) / 1000).toFixed(1)} s)`,
);
