/**
 * Sizing check (inner-pages spec 1.14): every photo is shown at most at half its crop's width
 * from 900 px and a third below, so it stays sharp on 2x and 3x screens.
 *
 * Loads every built page (dist/**\/*.html, 404 included) at 390 × 844 and 412 × 823 (a phone:
 * touch, mobile viewport) and at 1440 × 900 and 1920 × 1080 (a desktop with a fine pointer), served
 * by a static server this file starts on a free port (no network: every other host fails to
 * resolve). After the page has settled (every section joined, the scripts started, the cover's
 * parallax applied, the first-frame CSS animations finished) it fails when
 *   - an img[data-crop-w] renders wider than data-crop-w ÷ 2 (innerWidth ≥ 900) or ÷ 3, + 0.5 px:
 *     getBoundingClientRect().width, so transforms count (the cover's 1.08 parallax overscale);
 *   - an img inside <main> has no data-crop-w (Img.astro writes it from `cropW`), except on the
 *     homepage, whose existing photos are outside this rule (spec 1.14, Q15), and SVG images
 *     (vectors have no pixel width);
 *   - a section never joined the page (its photos would not have been measured).
 *
 * It does not run inside `npm run build`. Every track runs it before merging:
 *   npm run build && npm run test:sizing
 * Options (environment): SIZING_DIST=<dir> (default dist), SIZING_PAGES=<comma-separated paths>
 * to check only those pages. Playwright Test comes from the project when it is installed
 * (@playwright/test) and otherwise from the global install that runs this file (`playwright test`).
 */
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import type { AddressInfo } from 'node:net';

// ——— Playwright Test: the project's, else the runner's own package (global install) ———
const require = createRequire(import.meta.url);
function playwrightTest() {
  for (const id of ['@playwright/test', 'playwright/test']) {
    try {
      return require(id);
    } catch {}
  }
  let dir = path.dirname(fs.realpathSync(process.argv[1] || '.'));
  for (;;) {
    const pkg = path.join(dir, 'package.json');
    if (fs.existsSync(pkg)) {
      const name = JSON.parse(fs.readFileSync(pkg, 'utf8')).name;
      if (name === 'playwright' || name === '@playwright/test') return require(path.join(dir, 'test.js'));
    }
    const up = path.dirname(dir);
    if (up === dir) throw new Error('Playwright Test not found: run this file with `playwright test` (npm run test:sizing)');
    dir = up;
  }
}
const { test } = playwrightTest();

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.resolve(ROOT, process.env.SIZING_DIST || 'dist');
const VIEWPORTS = [
  { width: 390, height: 844, phone: true },
  { width: 412, height: 823, phone: true },
  { width: 1440, height: 900, phone: false },
  { width: 1920, height: 1080, phone: false },
];
/** Pages whose photos may lack data-crop-w (the homepage's existing assets, spec 1.14 / Q15). */
const EXEMPT_UNMARKED = new Set(['/']);

// ——— the built pages ———
function builtPages(): string[] {
  if (!fs.existsSync(DIST)) return [];
  const out: string[] = [];
  for (const e of fs.readdirSync(DIST, { recursive: true, withFileTypes: true })) {
    if (!e.isFile() || !e.name.endsWith('.html')) continue;
    const rel = path.relative(DIST, path.join(e.parentPath ?? (e as unknown as { path: string }).path, e.name)).split(path.sep).join('/');
    if (rel.startsWith('_a/')) continue;
    out.push(rel === 'index.html' ? '/' : rel.endsWith('/index.html') ? `/${rel.slice(0, -'index.html'.length)}` : `/${rel}`);
  }
  const only = (process.env.SIZING_PAGES || '').split(',').map((s) => s.trim()).filter(Boolean);
  return out.filter((p) => !only.length || only.includes(p)).sort();
}

// ——— a static server for dist (Pages-like: /x/ → /x/index.html, unknown → 404.html) ———
const TYPES: Record<string, string> = {
  html: 'text/html; charset=utf-8', css: 'text/css; charset=utf-8', js: 'text/javascript; charset=utf-8', mjs: 'text/javascript; charset=utf-8',
  json: 'application/json', svg: 'image/svg+xml', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', avif: 'image/avif',
  gif: 'image/gif', ico: 'image/x-icon', woff2: 'font/woff2', woff: 'font/woff', txt: 'text/plain; charset=utf-8', xml: 'application/xml',
  webmanifest: 'application/manifest+json', glb: 'model/gltf-binary', bin: 'application/octet-stream', pbf: 'application/x-protobuf',
};
function serve(root: string): Promise<http.Server> {
  const file = (p: string) => {
    try {
      return fs.statSync(p).isFile() ? p : null;
    } catch {
      return null;
    }
  };
  const server = http.createServer((req, res) => {
    let p = decodeURIComponent((req.url || '/').split(/[?#]/)[0]);
    if (p.includes('\0') || p.includes('..')) p = '/404';
    let f = file(path.join(root, p.endsWith('/') ? `${p}index.html` : p)) || file(path.join(root, p, 'index.html'));
    let status = 200;
    if (!f) {
      f = file(path.join(root, '404.html'));
      status = 404;
    }
    if (!f) {
      res.writeHead(404).end();
      return;
    }
    res.writeHead(status, { 'content-type': TYPES[path.extname(f).slice(1).toLowerCase()] || 'application/octet-stream', 'cache-control': 'no-store' });
    fs.createReadStream(f).pipe(res);
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server)));
}

// ——— in the page: settle, then measure ———
async function settle(page: import('playwright').Page) {
  await page.evaluate(async () => {
    const w = window as unknown as { __luShown?: (f: () => void) => void };
    const frames = (n: number) => new Promise<void>((r) => { const f = () => (n-- <= 0 ? r() : requestAnimationFrame(f)); f(); });
    const until = async (ok: () => boolean, ms: number) => {
      const t = performance.now();
      while (!ok() && performance.now() - t < ms) await new Promise((r) => setTimeout(r, 50));
    };
    // every section has joined the page (base.css .cv), the fonts are in
    if (w.__luShown) await Promise.race([new Promise<void>((r) => w.__luShown!(r)), new Promise((r) => setTimeout(r, 8000))]);
    await document.fonts?.ready;
    // the scripts have started (motion arms the reveals: html.rv), then the parallax of what is in view
    if (document.documentElement.classList.contains('js')) await until(() => document.documentElement.classList.contains('rv'), 6000);
    const near = [...document.querySelectorAll<HTMLElement>('[data-parallax]')].filter((el) => el.getBoundingClientRect().top < innerHeight * 1.5 && el.getBoundingClientRect().width > 0);
    if (near.length && !matchMedia('(prefers-reduced-motion: reduce)').matches) await until(() => near.every((el) => getComputedStyle(el).transform !== 'none'), 3000);
    // first-frame animations end where they rest (a cover's 1.04 settle is not its size)
    for (const a of document.getAnimations()) {
      try {
        if (a.effect?.getComputedTiming().iterations !== Infinity) a.finish();
      } catch {}
    }
    await frames(2);
  });
}

interface Row { crop: string | null; width: number; inMain: boolean; svg: boolean; src: string; alt: string; block: string }
async function measure(page: import('playwright').Page) {
  return page.evaluate(() => {
    const unjoined = document.documentElement.classList.contains('js') && !document.documentElement.classList.contains('cv-all') ? document.querySelectorAll('.cv:not(.cv-on)').length : 0;
    const rows: Row[] = [...document.querySelectorAll('img')].map((img) => {
      const src = img.currentSrc || img.getAttribute('src') || '';
      const block = img.closest('main > *, body > footer, body > header');
      const frame = img.getBoundingClientRect();
      // Art-directed pictures may have a different original raster at each breakpoint.
      // Media queries select that source even before a below-the-fold lazy img downloads.
      const sources = img.parentElement?.tagName === 'PICTURE' ? Array.from(img.parentElement.querySelectorAll<HTMLSourceElement>('source[srcset]')) : [];
      const source = sources.find((candidate) => !candidate.media || matchMedia(candidate.media).matches);
      const original = source?.hasAttribute('data-crop-w') ? source : img;
      let crop = original.getAttribute('data-crop-w');
      const sourceHeight = original.getAttribute('data-crop-h');
      if (crop !== null && sourceHeight !== null && frame.height > 0 && getComputedStyle(img).objectFit === 'cover') {
        crop = String(Math.min(Number(crop), Number(sourceHeight) * frame.width / frame.height));
      }
      return {
        crop,
        width: frame.width,
        inMain: !!img.closest('main'),
        svg: /\.svg(?:[?#]|$)/i.test(src) || src.startsWith('data:image/svg'),
        src: src.split('/').pop()!.split('?')[0],
        alt: img.getAttribute('alt') ?? '(no alt)',
        block: block ? `${block.tagName.toLowerCase()}${block.id ? `#${block.id}` : ''}` : '',
      };
    });
    return { innerWidth, unjoined, rows };
  });
}

const pages = builtPages();
test.describe.configure({ mode: 'parallel' });
test.use({ launchOptions: { args: ['--no-proxy-server', '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1, EXCLUDE localhost'] } });

let server: http.Server;
let base = '';
test.beforeAll(async () => {
  server = await serve(DIST);
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
test.afterAll(async () => {
  await new Promise((r) => server?.close(r));
});

if (!pages.length) {
  test('built pages', () => {
    throw new Error(`no built page in ${path.relative(ROOT, DIST) || DIST}: run npm run build first`);
  });
}

for (const p of pages) {
  test(`${p}`, async ({ browser }) => {
    test.setTimeout(120_000);
    const problems: string[] = [];
    for (const phone of [true, false]) {
      const ctx = await browser.newContext({ isMobile: phone, hasTouch: phone, deviceScaleFactor: 1, viewport: VIEWPORTS.find((v) => v.phone === phone)! });
      const page = await ctx.newPage();
      for (const vp of VIEWPORTS.filter((v) => v.phone === phone)) {
        await page.setViewportSize({ width: vp.width, height: vp.height });
        await page.goto(base + p, { waitUntil: 'load' });
        await settle(page);
        const { innerWidth, unjoined, rows } = await measure(page);
        const at = `${p} @ ${vp.width}×${vp.height}`;
        if (process.env.SIZING_VERBOSE)
          console.log(`${at}: ${rows.length} img, ${rows.filter((r) => r.crop !== null).length} with data-crop-w, ${rows.filter((r) => r.inMain && r.width > 0).length} rendered in main, ${unjoined} unjoined, widest ${Math.max(0, ...rows.map((r) => r.width)).toFixed(0)} px`);
        if (unjoined) problems.push(`${at}: ${unjoined} section(s) never joined the page; their photos were not measured`);
        const div = innerWidth >= 900 ? 2 : 3;
        for (const r of rows) {
          const what = `<img alt="${r.alt.slice(0, 60)}" src="${r.src}">${r.block ? ` in ${r.block}` : ''}`;
          if (r.crop !== null) {
            const crop = Number(r.crop);
            if (!(crop > 0)) problems.push(`${at}: ${what} has data-crop-w="${r.crop}", not a width in source pixels`);
            else if (r.width > crop / div + 0.5)
              problems.push(`${at}: ${what} renders ${r.width.toFixed(1)} px wide, over its cap of ${(crop / div).toFixed(1)} (data-crop-w ${crop} ÷ ${div})`);
          } else if (r.inMain && !r.svg && !EXEMPT_UNMARKED.has(p)) {
            problems.push(`${at}: ${what} has no data-crop-w (render photos through Img with cropW)`);
          }
        }
      }
      await ctx.close();
    }
    if (problems.length) throw new Error(`${problems.length} sizing problem(s) (spec 1.14):\n${problems.join('\n')}`);
  });
}
