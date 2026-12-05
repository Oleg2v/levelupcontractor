// Render every responsive Studio poster from the local, settled WebGL scene. Preserve
// the existing camera slots and pixel dimensions, targeting each candidate's previous size.
// BASE=http://127.0.0.1:4321 node 3d/tools/bake-posters.cjs <staging-directory> [poster-name.webp ...]
const fs = require('node:fs/promises');
const path = require('node:path');
const { chromium } = require('playwright');
const sharp = require('sharp');

const baseline = path.resolve(__dirname, '../../src/assets/studio/posters');
const base = new URL(process.env.BASE || 'http://127.0.0.1:4399');
const viewports = {
  desktop: [1440, 900], phone: [390, 844], wide: [1920, 1080], short: [375, 667],
  compact: [320, 568], phonewide: [500, 844], tablet: [768, 1024], smalltablet: [600, 800],
  landscape: [844, 390], narrow: [900, 900], medium: [1024, 768], laptop: [1366, 768],
  'landscape-narrow': [667, 375], 'landscape-tall': [899, 540],
  'landscape-wide-short': [915, 412], 'landscape-wide': [1024, 500],
};
const routes = { studio: '/design-your-adu/', lite: '/', conversion: '/garage-conversion-los-angeles/' };

async function encode(frame, row, target) {
  const raw = await sharp(frame).resize(row.width, row.height, { fit: 'fill' }).removeAlpha().raw().toBuffer();
  const source = sharp(raw, { raw: { width: row.width, height: row.height, channels: 3 } });
  let image;
  for (const quality of row.folder ? [75, 66, 55, 47] : [84, 76, 67, 57]) {
    image = await source.clone().webp({ quality }).toBuffer();
    if (image.length <= row.budget) break;
  }
  // Filter detail smaller than one display pixel before compressing busy high-DPI foliage.
  if (image.length > row.budget) image = await source.blur(.6).webp({ quality: 52 }).toBuffer();
  await fs.mkdir(path.dirname(target), { recursive: true });
  await fs.writeFile(target, image);
}

async function capture(browser, filename, target) {
  const [, family, name] = /^poster-(studio|lite|conversion)-(.+)\.webp$/.exec(filename);
  const [width, height] = viewports[name];
  const slots = [];
  for (const folder of ['', 'retina2', 'retina3', 'dense']) {
    const input = path.join(baseline, folder, filename);
    const stat = await fs.stat(input).catch((error) => { if (error.code !== 'ENOENT') throw error; });
    if (stat) slots.push({ folder, budget: stat.size, ...await sharp(input).metadata() });
  }
  const [first] = slots, largest = slots.at(-1);
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1 });
  try {
    const page = await context.newPage(), errors = [];
    page.on('pageerror', e => errors.push(e.message));
    // A dev preview can notify every open page while staging a new source asset.
    await page.routeWebSocket(/.*/, () => {});
    await page.goto(new URL(routes[family] + '?studio-debug', base).href, { waitUntil: 'load' });
    await page.waitForFunction(family => {
      const s = family === 'studio' ? window.__studio?.stage : window.__aduLite?.stage;
      if (family !== 'studio') {
        const frame = document.querySelector('#design-your-adu canvas');
        if (!window.__lenis || !frame) return false;
        const top = frame.getBoundingClientRect().top;
        if (Math.abs(top - 70) > 4) {
          window.__lenis.resize();
          window.__lenis.scrollTo(top + scrollY - 70, { immediate: true, force: true });
        }
      }
      return s?.stats().lookState === 'ready' && !s.compiling && !s.revealPending && !s.transition && !s.raf;
    }, family, { timeout: 60000, polling: 180 });
    const capture = await page.evaluate(async ({ family, size }) => {
      const stage = family === 'studio' ? window.__studio.stage : window.__aduLite.stage;
      const canvas = stage.o.canvas, r = stage.renderer;
      const current = [canvas.width, canvas.height];
      r.setPixelRatio(r.getPixelRatio() * size / canvas.width);
      stage.draw(false);
      const frame = await new Promise(resolve => canvas.toBlob(blob => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result.split(',')[1]);
        reader.readAsDataURL(blob);
      }, 'image/png'));
      const gl = r.getContext();
      return { frame, current, width: canvas.width, height: canvas.height, glError: gl.getError(), tier: stage.stats().lookTier };
    }, { family, size: largest.width });
    if (errors.length || capture.glError || capture.current[0] !== first.width || capture.current[1] !== first.height
        || Math.abs(capture.width - largest.width) > 1 || Math.abs(capture.height - largest.height) > 4) {
      throw Error('Unexpected camera or renderer: ' + JSON.stringify({ filename, ...capture, frame: undefined, errors }));
    }
    const pixels = Buffer.from(capture.frame, 'base64');
    for (const slot of slots) await encode(pixels, slot, path.join(target, slot.folder, filename));
    console.log(filename, capture.tier, slots.length + ' candidates');
  } finally { await context.close(); }
}

(async () => {
  if (!process.argv[2] || !['127.0.0.1', 'localhost'].includes(base.hostname)) throw Error('Expected a local preview and staging directory.');
  const target = path.resolve(process.argv[2]);
  if (target === baseline || target.startsWith(baseline + path.sep)) throw Error('Stage new frames outside the source directory.');
  const args = ['--enable-gpu', '--ignore-gpu-blocklist', '--use-gl=angle'];
  if (process.platform === 'win32') args.push('--use-angle=d3d11');
  const browser = await chromium.launch({ args });
  try {
    const files = (await fs.readdir(baseline)).filter(name => name.endsWith('.webp'));
    const selected = process.argv.slice(3);
    if (selected.some(name => !files.includes(name))) throw Error('Unknown poster name.');
    for (const filename of selected.length ? selected : files) await capture(browser, filename, target);
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
