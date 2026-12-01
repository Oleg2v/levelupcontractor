#!/usr/bin/env node
/**
 * Cover crops of the inner-pages spec (1.2, boxes in 4.0): for each service with a cover photo,
 * a square master and a 4:5 crop, cut once with sharp from the repo copies in
 * src/assets/photos/site/ (or their redacted versions in src/assets/photos/redacted/) and
 * committed:
 *
 *   src/assets/photos/covers/<key>-1x1.jpg   the square master: the Bleed cover plate (desktop
 *                                            and phones), also the source of any other square use
 *   src/assets/photos/covers/<key>-4x5.jpg   the 4:5 crop: the menu preview (services panel), the
 *                                            services hub thumbnail and pointer preview, the page
 *                                            turn plate, the gallery hub tile (each sub-gallery's
 *                                            tile 1 is its service's cover), the article's
 *                                            "Related service" print and the homepage's Room
 *                                            additions card (Q2)
 *
 * <key> is the series key of src/data/series.ts: kitchens, bathrooms, adus, additions, backyards,
 * general. Garage conversions has no cover photo until Ray names one (Q1): its cover is the Type
 * variant with the roof mark, and nothing is cut for it.
 *
 * The boxes are the spec's (section 4.0), confirmed by eye against the media notes (--preview),
 * except Room additions (see its entry): every square keeps the room or the building whole and
 * leaves the clutter the notes name outside, and every 4:5 sits on its square's subject. Sizes
 * are the boxes themselves (no source is enlarged; a square over 2,000 px or a 4:5 over 2,400 px
 * would be scaled down, none is). fpM / fpD are the focal points for object-position on phones /
 * desktop, as series.ts carries them; caps = crop ÷ 2 (≥ 900 px) and ÷ 3 (phones) (spec 1.14).
 *
 * Output: JPEG, mozjpeg, quality 82, sRGB, no metadata (the settings of src/assets/photos/site).
 * Run `node scripts/placeholders.mjs` afterwards.
 *
 * Usage: node scripts/crop-covers.mjs [--preview <dir>]
 *   --preview <dir>  also write <key>-boxes.png (the source with the square in magenta and the
 *                    4:5 in cyan) to <dir>, for checking by eye.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

sharp.concurrency(1);
const ROOT = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
const PHOTOS = path.join(ROOT, 'src/assets/photos');
const OUT_DIR = path.join(PHOTOS, 'covers');
const args = process.argv.slice(2);
const previewDir = args.includes('--preview') ? path.resolve(args[args.indexOf('--preview') + 1] || 'covers-preview') : null;
const JPEG = { quality: 82, mozjpeg: true };
const MAX_SQUARE = 2000;
const MAX_EDGE = 2400;

/** square: [x, y, side]; portrait (4:5): [x, y, w, h] — source pixels of the repo copy */
export const COVERS = [
  { key: 'kitchens', id: 1979, src: 'site/gallery/kitchen-remodeling/1979-1-after.jpg', square: [0, 588, 1800], portrait: [0, 150, 1800, 2250], fpM: '50% 60%', fpD: '50% 55%' },
  { key: 'bathrooms', id: 4569, src: 'site/blog/featured/4569-dsc0397.jpg', square: [35, 0, 1611], portrait: [196, 0, 1289, 1611], fpM: '50% 60%', fpD: '50% 55%' },
  { key: 'adus', id: 2553, src: 'site/gallery/adu/2553-adu-gallery-13.jpg', square: [800, 0, 1600], portrait: [1040, 0, 1280, 1600], fpM: '60% 50%', fpD: '55% 50%' },
  // Room additions departs from the spec's boxes (600, 0, 1800 / 960, 0, 1440 × 1800): checked by
  // eye, those keep two stacks of folding chairs, garden tools and a planter in the lower left
  // (x 510–1132), against the spec's own note and the clutter rule of 1.14. The chairs end at
  // x 1018 and the planter spans x 980–1132, y 1475–1790, so the square starts at x 1008 and
  // stops at y 1475: 1392 px, exactly the Bleed minimum (÷2 at the 696-px plate at 1440), with
  // no headroom for the plate's 1.08 parallax overscale at that width. The 4:5 starts right of
  // the planter.
  { key: 'additions', id: 2467, src: 'site/gallery/room-addition/2467-room-addition-gallery-7.jpg', square: [1008, 83, 1392], portrait: [1133, 108, 1267, 1584], fpM: '55% 50%', fpD: '55% 50%' },
  { key: 'backyards', id: 2418, src: 'site/gallery/backyard-remodeling/2418-backyard-gallery-14.jpg', square: [520, 0, 1600], portrait: [680, 0, 1280, 1600], fpM: '50% 45%', fpD: '50% 45%' },
  { key: 'general', id: 2486, src: 'site/gallery/general-remodeling/2486-room-addition-gallery-5-1.jpg', square: [300, 0, 1800], portrait: [480, 0, 1440, 1800], fpM: '50% 55%', fpD: '50% 55%' },
];

function check(c, W, H) {
  const [sx, sy, side] = c.square;
  const [px, py, pw, ph] = c.portrait;
  const bad = [];
  if (sx < 0 || sy < 0 || sx + side > W || sy + side > H) bad.push(`square ${c.square} outside ${W}×${H}`);
  if (px < 0 || py < 0 || px + pw > W || py + ph > H) bad.push(`4:5 ${c.portrait} outside ${W}×${H}`);
  if (Math.abs(pw / ph - 0.8) > 0.001) bad.push(`4:5 box is ${pw}×${ph} (${(pw / ph).toFixed(4)})`);
  if (bad.length) throw new Error(`${c.key}: ${bad.join('; ')}`);
}

fs.mkdirSync(OUT_DIR, { recursive: true });
if (previewDir) fs.mkdirSync(previewDir, { recursive: true });
for (const c of COVERS) {
  // a redacted version replaces the original wherever it exists (spec 1.14)
  const redacted = path.join(PHOTOS, 'redacted', path.basename(c.src));
  const file = fs.existsSync(redacted) ? redacted : path.join(PHOTOS, c.src);
  const { width: W, height: H } = await sharp(file).metadata();
  check(c, W, H);
  const [sx, sy, side] = c.square;
  const [px, py, pw, ph] = c.portrait;
  const sq = sharp(file).rotate().toColourspace('srgb').extract({ left: sx, top: sy, width: side, height: side });
  if (side > MAX_SQUARE) sq.resize(MAX_SQUARE, MAX_SQUARE);
  const pt = sharp(file).rotate().toColourspace('srgb').extract({ left: px, top: py, width: pw, height: ph });
  if (ph > MAX_EDGE) pt.resize(Math.round((MAX_EDGE * pw) / ph), MAX_EDGE);
  const a = await sq.jpeg(JPEG).toFile(path.join(OUT_DIR, `${c.key}-1x1.jpg`));
  const b = await pt.jpeg(JPEG).toFile(path.join(OUT_DIR, `${c.key}-4x5.jpg`));
  console.log(`[covers] ${c.key.padEnd(9)} m${c.id}  1x1 ${a.width}×${a.height} (caps ${a.width / 2} / ${Math.floor(a.width / 3)})  4x5 ${b.width}×${b.height} (caps ${b.width / 2} / ${Math.floor(b.width / 3)})  from ${path.relative(PHOTOS, file)}`);
  if (previewDir) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">
      <rect x="${sx}" y="${sy}" width="${side}" height="${side}" fill="none" stroke="#ff00ff" stroke-width="8"/>
      <rect x="${px}" y="${py}" width="${pw}" height="${ph}" fill="none" stroke="#00ffff" stroke-width="8" stroke-dasharray="40 20"/></svg>`;
    const boxed = await sharp(file).composite([{ input: Buffer.from(svg) }]).png().toBuffer();
    await sharp(boxed).resize({ width: 1200, height: 1200, fit: 'inside' }).png().toFile(path.join(previewDir, `${c.key}-boxes.png`));
  }
}
