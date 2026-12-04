#!/usr/bin/env node
/**
 * Video posters of the inner-pages spec (VideoFacade, 1.8 and 2.1; the ids are the service pages'
 * in 4.0) and of the /video/ library (src/data/videos.json): each video's own YouTube still, fetched ONCE from i.ytimg.com and committed as
 * src/assets/photos/video/<youtubeId>.jpg, so the build and the pages never call YouTube (the
 * facade loads the player only on click). The pages serve the poster through Img like any photo.
 *
 * Per id, one request: maxresdefault.jpg (1280 × 720, kept byte for byte). Only when YouTube has
 * no maxres still (404) does it ask for sddefault.jpg (640 × 480), then hqdefault.jpg (480 × 360):
 * those are 4:3 frames with black bars, so the bars are cut off (16:9) and the result is encoded
 * as mozjpeg q82. A Short (vertical) asks for oardefault.jpg (1080 × 1920, kept byte for byte)
 * and nothing else: its landscape stills are pillarboxed. A library entry's `still` names the one
 * still to fetch instead (maxres1–3: YouTube's own frames from the video, 1280 × 720, kept byte
 * for byte), for a video whose poster still is small, pillarboxed or carries text. An id whose
 * file exists is skipped (no request) unless --force.
 *
 * Every still is checked by eye before it is committed (spec 1.8): no baked-in text with typos;
 * else crop it to the photo area; else the facade is the graphite 16:9 card with the roof mark.
 * A service page's still under 1216 px wide cannot fill the 608-px text column within the sizing
 * rule (÷2): the script says so, and that facade is the graphite card too.
 *
 * Network: i.ytimg.com only. Behind an HTTPS proxy (this sandbox), run it with
 * NODE_USE_ENV_PROXY=1 so Node's fetch uses it. Then run `node scripts/placeholders.mjs`.
 *
 * Usage: NODE_USE_ENV_PROXY=1 node scripts/video-posters.mjs [--force] [--dry]
 *   --dry  print what would be fetched, fetch nothing
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import LIBRARY from '../src/data/videos.json' with { type: 'json' };

sharp.concurrency(1);
const ROOT = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
const OUT_DIR = path.join(ROOT, 'src/assets/photos/video');
const args = process.argv.slice(2);
const FORCE = args.includes('--force');
const DRY = args.includes('--dry');

/** The service pages' videos (spec 4.0), in series order. `start` is the facade's, not the poster's. */
export const VIDEOS = [
  { id: 'yumPprcj0Bs', page: 'kitchens', still: 'maxres2' },
  { id: '3eJkGdbNQW4', page: 'bathrooms' },
  { id: 'SxCofXe_Qww', page: 'adus' },
  { id: 'Vgm_8lvmVVs', page: 'additions', start: 73 },
  { id: 'iSw2djQVVd8', page: 'backyards' },
  { id: 'BYyjSGqeG1A', page: 'general', start: 223 },
];
/** Every video once: the service pages' first, then the library's (`short` asks for the vertical still). */
const ALL = [...VIDEOS, ...LIBRARY.filter((l) => !VIDEOS.some((v) => v.id === l.id)).map((l) => ({ id: l.id, page: 'video', short: !!l.short, still: l.still }))];
const STILLS = ['maxresdefault', 'sddefault', 'hqdefault'];
const SHORT_STILLS = ['oardefault'];
const KEEP = new Set(['maxresdefault', 'oardefault', 'maxres1', 'maxres2', 'maxres3']);
const MIN_TEXT_COLUMN = 1216; // 608 CSS px × 2

/** Rows of a 4:3 still that are letterbox (near-black across the width), top and bottom. */
async function letterbox(buf) {
  const { data, info } = await sharp(buf).greyscale().raw().toBuffer({ resolveWithObject: true });
  const dark = (y) => {
    let sum = 0;
    for (let x = 0; x < info.width; x++) sum += data[y * info.width + x];
    return sum / info.width < 18;
  };
  let top = 0;
  while (top < info.height / 4 && dark(top)) top++;
  let bottom = info.height - 1;
  while (bottom > (info.height * 3) / 4 && dark(bottom)) bottom--;
  return { top, height: bottom - top + 1, width: info.width };
}

fs.mkdirSync(OUT_DIR, { recursive: true });
let failed = 0;
for (const v of ALL) {
  const dest = path.join(OUT_DIR, `${v.id}.jpg`);
  if (fs.existsSync(dest) && !FORCE) {
    const m = await sharp(dest).metadata();
    console.log(`[video] ${v.id} (${v.page}) kept: ${path.relative(ROOT, dest)} ${m.width}×${m.height} (no request)`);
    continue;
  }
  let done = false;
  for (const still of v.still ? [v.still] : v.short ? SHORT_STILLS : STILLS) {
    const url = `https://i.ytimg.com/vi/${v.id}/${still}.jpg`;
    if (DRY) {
      console.log(`[video] ${v.id} (${v.page}) would fetch ${url}`);
      done = true;
      break;
    }
    const res = await fetch(url, { headers: { accept: 'image/jpeg,image/*' } });
    if (res.status === 404) {
      console.log(`[video] ${v.id} (${v.page}) has no ${still} (404)`);
      continue;
    }
    if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
    const buf = Buffer.from(await res.arrayBuffer());
    const meta = await sharp(buf).metadata();
    if (KEEP.has(still)) {
      fs.writeFileSync(dest, buf); // as YouTube encoded it: no second compression
      console.log(`[video] ${v.id} (${v.page}) ${still} ${meta.width}×${meta.height} → ${path.relative(ROOT, dest)} ${(buf.length / 1024).toFixed(0)} KB`);
    } else {
      const box = await letterbox(buf);
      const info = await sharp(buf).extract({ left: 0, top: box.top, width: box.width, height: box.height }).jpeg({ quality: 82, mozjpeg: true }).toFile(dest);
      console.log(`[video] ${v.id} (${v.page}) ${still} ${meta.width}×${meta.height}, bars cut → ${info.width}×${info.height} ${path.relative(ROOT, dest)}`);
    }
    const w = (await sharp(dest).metadata()).width;
    if (v.page !== 'video' && w < MIN_TEXT_COLUMN) console.log(`[video]   ${v.id}: ${w} px wide, under ${MIN_TEXT_COLUMN}: too small for the 608-px facade (÷2); use the graphite card`);
    done = true;
    break;
  }
  if (!done) {
    failed++;
    console.log(`[video] ${v.id} (${v.page}): no still at all; the facade is the graphite card`);
  }
}
if (failed) process.exitCode = 1;
