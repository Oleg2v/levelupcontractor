#!/usr/bin/env node
/**
 * Redactions of the inner-pages spec (1.14), cut once with sharp from the repo copies in
 * src/assets/photos/site/ and committed under src/assets/photos/redacted/<mediaId>-<name>.jpg.
 * These files replace the originals wherever the pages use them.
 *
 *   m2547  permit set on the ADU page (Permits margin print), gallery hub and ADU sub-gallery
 *          (On site): the homeowner's name, the permit number and date, both street addresses
 *          (the project's and the company's old North Hollywood one, which is not the West Hills
 *          office) and the QR code on the title blocks are blurred. The Level Up logos and the
 *          city's "Approved plans" stamp stay readable.
 *   m2501  yard sign in front of a finished house (About and Contact credentials): the house
 *          number is blurred, and so is the sign's last line, "Roofing & Much More" (roofing is
 *          unconfirmed, Q5).
 *   m1169  crew and van (About, Story print): the house number on the fascia behind the van
 *          (x 245–292, y 196–218) is cropped out of a 16:9 crop that starts right of it; the six
 *          crew members, the van's logo and its lettering stay. 976 × 549 (the source is 1274 ×
 *          717, so the print's cap is 488 / 325 CSS px, not the 637 the spec assumed for the
 *          full width).
 *
 * The rectangles were set by eye on the photos (see --preview). A blur here is a mosaic (the
 * region is averaged over blocks of `block` px, which no deblurring can undo) smoothed by a
 * Gaussian of `sigma` px, so it reads as an out-of-focus patch, not as squares; each region's
 * edge is feathered over a few pixels. Rotated regions follow the slant of the sheets.
 *
 * Output: JPEG, mozjpeg, quality 82, sRGB, no metadata (the settings of src/assets/photos/site,
 * docs/migration/media.md). Run `node scripts/placeholders.mjs` afterwards.
 *
 * Usage: node scripts/redact-photos.mjs [--only <id>] [--preview <dir>]
 *   --preview <dir>  also write <id>-regions.png (the source with the regions outlined) and
 *                    <id>-redacted.png (the result) to <dir>, for checking by eye.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

sharp.concurrency(1);
const ROOT = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
const PHOTOS = path.join(ROOT, 'src/assets/photos');
const OUT_DIR = path.join(PHOTOS, 'redacted');
const args = process.argv.slice(2);
const previewDir = args.includes('--preview') ? path.resolve(args[args.indexOf('--preview') + 1] || 'redact-preview') : null;
// --only <id>: redo one photo (the others stay as committed)
const only = args.includes('--only') ? Number(args[args.indexOf('--only') + 1]) : null;
const JPEG = { quality: 82, mozjpeg: true };

/**
 * A region is a rectangle in source pixels, axis-aligned ({ x, y, w, h }) or rotated about its
 * center ({ cx, cy, w, h, angle }: w along the text, angle in degrees clockwise from the x axis).
 */
const REDACTIONS = [
  {
    id: 2547,
    src: 'site/gallery/adu/2547-adu-gallery-7.jpg',
    out: '2547-adu-gallery-7.jpg',
    block: 6,
    sigma: 3,
    regions: [
      // title blocks on the three stacked sheets (text slants down to the right at ~31°)
      { name: 'company address (old, North Hollywood), sheet 1', cx: 223, cy: 342, w: 112, h: 58, angle: 31 },
      { name: 'company address, sheet 2', cx: 432, cy: 248, w: 92, h: 44, angle: 31 },
      { name: 'company address, sheet 3', cx: 271, cy: 404, w: 72, h: 58, angle: 31 },
      { name: 'project street address, sheet 1', cx: 179, cy: 392, w: 104, h: 80, angle: 31 },
      { name: 'project street address, sheet 2', cx: 211, cy: 454, w: 76, h: 68, angle: 31 },
      // the approval stamp on the lower-left sheet (text runs up to the right at ~-49°):
      // homeowner name, permit number and date; "Approved plans" below them stays
      { name: 'homeowner name, permit number and date', cx: 63, cy: 480, w: 187, h: 58, angle: -49 },
      { name: 'QR code', cx: 207, cy: 566, w: 70, h: 66, angle: 31 },
    ],
  },
  {
    id: 2501,
    src: 'site/gallery/general-remodeling/2501-room-addition-gallery-20.jpg',
    out: '2501-room-addition-gallery-20.jpg',
    // (coarser than the permit set's: the sign's lettering is large and must not stay legible)
    block: 10,
    sigma: 4,
    regions: [
      { name: 'house number plaque', x: 1518, y: 298, w: 60, h: 40 },
      // the sign's last line "Roofing & Much More": roofing is a claim Ray has not confirmed (Q5),
      // so the photo must not make it (design review, Dec 2026); the line slants up ~6° to the right
      { name: 'sign line "Roofing & Much More"', cx: 1052, cy: 890, w: 252, h: 30, angle: -5.6 },
    ],
  },
  {
    id: 1169,
    src: 'site/about/1169-about-1.jpg',
    out: '1169-about-1.jpg',
    // 16:9 (976 × 549 = 61 × 16 by 61 × 9), right of the house number, the crew's feet in
    crop: { left: 298, top: 112, width: 976, height: 549 },
  },
];

/** The polygon of a region, in source pixels. */
function corners(r) {
  if (r.angle === undefined) return [[r.x, r.y], [r.x + r.w, r.y], [r.x + r.w, r.y + r.h], [r.x, r.y + r.h]];
  const a = (r.angle * Math.PI) / 180;
  const ux = [Math.cos(a), Math.sin(a)];
  const uy = [-Math.sin(a), Math.cos(a)];
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sy]) => [
    r.cx + (sx * r.w * ux[0] + sy * r.h * uy[0]) / 2,
    r.cy + (sx * r.w * ux[1] + sy * r.h * uy[1]) / 2,
  ]);
}
const polygon = (r, attrs) => `<polygon points="${corners(r).map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ')}" ${attrs}/>`;

async function blurRegions(job, file) {
  const img = sharp(file).rotate().toColourspace('srgb').removeAlpha();
  const { width: W, height: H } = await img.metadata();
  const base = await img.clone().raw().toBuffer();
  // the mosaic-and-blur version of the whole photo
  const small = await img.clone().resize(Math.round(W / job.block), Math.round(H / job.block), { kernel: 'lanczos3' }).raw().toBuffer({ resolveWithObject: true });
  const soft = await sharp(small.data, { raw: small.info }).resize(W, H, { kernel: 'cubic' }).blur(job.sigma).raw().toBuffer();
  // the mask: the regions, feathered over ~2 px
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><rect width="100%" height="100%" fill="#000"/>${job.regions.map((r) => polygon(r, 'fill="#fff"')).join('')}</svg>`;
  const mask = await sharp(Buffer.from(svg)).removeAlpha().blur(1.5).extractChannel(0).raw().toBuffer();
  if (mask.length !== W * H) throw new Error(`mask is ${mask.length} bytes, expected ${W * H}`);
  const out = Buffer.alloc(base.length);
  for (let i = 0, p = 0; p < mask.length; p++, i += 3) {
    const a = mask[p] / 255;
    out[i] = Math.round(base[i] * (1 - a) + soft[i] * a);
    out[i + 1] = Math.round(base[i + 1] * (1 - a) + soft[i + 1] * a);
    out[i + 2] = Math.round(base[i + 2] * (1 - a) + soft[i + 2] * a);
  }
  return sharp(out, { raw: { width: W, height: H, channels: 3 } });
}

fs.mkdirSync(OUT_DIR, { recursive: true });
if (previewDir) fs.mkdirSync(previewDir, { recursive: true });
for (const job of REDACTIONS) {
  if (only && job.id !== only) continue;
  const file = path.join(PHOTOS, job.src);
  const result = job.crop ? sharp(file).rotate().toColourspace('srgb').extract(job.crop) : await blurRegions(job, file);
  const dest = path.join(OUT_DIR, job.out);
  const info = await result.clone().jpeg(JPEG).toFile(dest);
  console.log(`[redact] m${job.id} → ${path.relative(ROOT, dest)} ${info.width}×${info.height} ${(info.size / 1024).toFixed(0)} KB (${job.crop ? `crop ${job.crop.left},${job.crop.top} ${job.crop.width}×${job.crop.height}` : `${job.regions.length} region(s) blurred`})`);
  if (previewDir) {
    const { width: W, height: H } = await sharp(file).metadata();
    const outline = job.crop
      ? `<rect x="${job.crop.left}" y="${job.crop.top}" width="${job.crop.width}" height="${job.crop.height}" fill="none" stroke="#ff00ff" stroke-width="3"/>`
      : job.regions.map((r) => polygon(r, 'fill="none" stroke="#ff00ff" stroke-width="2"')).join('');
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">${outline}</svg>`;
    await sharp(file).composite([{ input: Buffer.from(svg) }]).png().toFile(path.join(previewDir, `${job.id}-regions.png`));
    await result.clone().png().toFile(path.join(previewDir, `${job.id}-redacted.png`));
  }
}
