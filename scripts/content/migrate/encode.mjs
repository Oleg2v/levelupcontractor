// Encode the planned photos with sharp (sequential, libvips concurrency 1).
// Usage: node encode.mjs <media-plan.json> <photo-root> <dims-out.json> [--only id,id]
// auto-rotate (EXIF), optional letterbox trim, longest edge <= maxEdge, sRGB, metadata stripped, mozjpeg q82.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(path.join(process.cwd(), 'package.json'));
const sharp = require('sharp');
sharp.concurrency(1);
sharp.cache(false);

const [planPath, root, dimsPath, ...rest] = process.argv.slice(2);
const only = rest[0] === '--only' ? new Set(rest[1].split(',').map(Number)) : null;
const plan = JSON.parse(fs.readFileSync(planPath, 'utf8'));
const dims = fs.existsSync(dimsPath) ? JSON.parse(fs.readFileSync(dimsPath, 'utf8')) : {};
const QUALITY = 82;
let done = 0;
let bytes = 0;
const t0 = Date.now();
for (const row of plan) {
  if (only && !only.has(row.id)) continue;
  const out = path.join(root, row.out);
  const prev = dims[row.id];
  if (!only && prev && prev.out === row.out && prev.maxEdge === row.maxEdge && JSON.stringify(prev.crop || null) === JSON.stringify(row.crop || null) && fs.existsSync(out)) {
    bytes += fs.statSync(out).size;
    continue; // already encoded with the same settings
  }
  fs.mkdirSync(path.dirname(out), { recursive: true });
  let img = sharp(row.src, { failOn: 'none', limitInputPixels: false }).rotate();
  if (row.crop) img = img.extract(row.crop);
  const info = await img
    .flatten({ background: '#ffffff' })
    .resize({ width: row.maxEdge, height: row.maxEdge, fit: 'inside', withoutEnlargement: true })
    .toColourspace('srgb')
    .jpeg({ quality: QUALITY, mozjpeg: true })
    .toFile(out);
  dims[row.id] = { width: info.width, height: info.height, bytes: info.size, out: row.out, maxEdge: row.maxEdge, crop: row.crop || null, quality: QUALITY };
  bytes += info.size;
  done += 1;
  if (done % 20 === 0) {
    fs.writeFileSync(dimsPath, JSON.stringify(dims, null, 1));
    console.log(`${done} encoded, ${(bytes / 1e6).toFixed(1)} MB so far, ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  }
}
fs.writeFileSync(dimsPath, JSON.stringify(dims, null, 1));
console.log(`done: ${done} encoded this run; total ${(bytes / 1e6).toFixed(1)} MB in ${((Date.now() - t0) / 1000).toFixed(0)} s`);
