// Motion check for the ADU Studio: records every composited frame (CDP screencast) while the
// studio changes, then flags what a visitor sees as defects.
//
//   node 3d/tools/motion.cjs                 all scenarios, 1440x900
//   node 3d/tools/motion.cjs sqft view       only these scenarios
//   VP=390x844 node 3d/tools/motion.cjs      phone size
//   BASE=http://127.0.0.1:4399               where `npx astro preview` runs (default)
//   REAL_GPU=1                               use the machine's GPU instead of SwiftShader
//
// Per scenario it reports:
//   flicker  a frame that differs from both neighbours while the neighbours match each other
//            (A-B-A): something showed for one frame and went away. Always a defect.
//   blank    a frame where the 3D view is flat (one colour): the canvas was cleared or hidden.
//   cut      one frame carries most of a transition's change: it jumped instead of moving.
//            Only meaningful with REAL_GPU=1 (SwiftShader draws few frames per second).
//   long     frames slower than 50 ms (in-page requestAnimationFrame probe). REAL_GPU=1 only.
// Frames are saved to 3d/.cache/motion/<scenario>/ so they can be looked at one by one.
// Exit code 1 when any scenario has flicker or blank frames.
const { chromium } = require('playwright');
const sharp = require('sharp');
const fs = require('fs');
const path = require('path');

const BASE = process.env.BASE || 'http://127.0.0.1:4399';
const [VW, VH] = (process.env.VP || '1440x900').split('x').map(Number);
const REAL = !!process.env.REAL_GPU;
const OUT = path.join(__dirname, '..', '.cache', 'motion');
const FAKE = path.join(__dirname, 'fakegpu.js');
const only = process.argv.slice(2);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const S = (p, code) => p.evaluate(code);

// Each scenario: a name and what to do. `w` waits for the studio to settle afterwards.
const SCENARIOS = [
  ['sqft', 'drag the size slider from small to large and back', async (p) => {
    await p.locator('#st-sqft').scrollIntoViewIfNeeded();
    const r = await p.locator('#st-sqft').boundingBox();
    const y = r.y + r.height / 2;
    await p.mouse.move(r.x + 4, y); await p.mouse.down();
    for (let i = 0; i <= 40; i++) { await p.mouse.move(r.x + 4 + (r.width - 8) * i / 40, y); await sleep(25); }
    for (let i = 40; i >= 10; i--) { await p.mouse.move(r.x + 4 + (r.width - 8) * i / 40, y); await sleep(25); }
    await p.mouse.up();
  }],
  ['view', 'outside -> inside -> plan -> outside', async (p) => {
    for (const v of ['in', 'plan', 'out']) { await S(p, `window.__studio.setView('${v}')`); await sleep(1400); }
  }],
  ['mode', 'day -> dusk -> day', async (p) => {
    for (const d of [true, false]) { await S(p, `window.__studio.setMode(${d})`); await sleep(1400); }
  }],
  ['type', 'detached -> attached -> garage -> two -> detached', async (p) => {
    for (const t of ['attached', 'garage', 'two', 'detached']) { await S(p, `window.__studio.set('type', '${t}')`); await sleep(1600); }
  }],
  ['roof', 'gable -> shed -> flat -> gable', async (p) => {
    for (const t of ['shed', 'flat', 'gable']) { await S(p, `window.__studio.set('roof', '${t}')`); await sleep(1200); }
  }],
  ['beds', 'bedrooms 1 -> 2 -> 3 -> 1', async (p) => {
    for (const b of [2, 3, 1]) { await S(p, `window.__studio.set('beds', ${b})`); await sleep(1200); }
  }],
  ['orbit', 'drag to turn the model, then let go', async (p) => {
    const c = await p.locator('canvas').first().boundingBox();
    const cx = c.x + c.width / 2, cy = c.y + c.height / 2;
    await p.mouse.move(cx, cy); await p.mouse.down();
    for (let i = 1; i <= 30; i++) { await p.mouse.move(cx - i * 12, cy + Math.sin(i / 5) * 10); await sleep(16); }
    await p.mouse.up();
  }],
];

const gray = (buf, box) => sharp(buf).extract(box).resize(96, 60, { fit: 'fill' }).grayscale().raw().toBuffer();
const mad = (a, b) => { let d = 0; for (let i = 0; i < a.length; i++) d += Math.abs(a[i] - b[i]); return d / a.length; };
const spread = (a) => { let lo = 255, hi = 0; for (const v of a) { if (v < lo) lo = v; if (v > hi) hi = v; } return hi - lo; };

(async () => {
  const args = REAL ? ['--enable-gpu', '--ignore-gpu-blocklist'] : ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
  const browser = await chromium.launch({ args });
  const ctx = await browser.newContext({ viewport: { width: VW, height: VH }, deviceScaleFactor: 1 });
  if (!REAL) await ctx.addInitScript({ path: FAKE });
  const p = await ctx.newPage();
  const errors = [];
  p.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  p.on('pageerror', (e) => errors.push(String(e)));
  await p.goto(`${BASE}/design-your-adu/?studio-debug`, { waitUntil: 'load' });
  await p.waitForFunction(() => window.__studio?.stage?.built, null, { timeout: 60000 });
  await sleep(2500);

  const cdp = await ctx.newCDPSession(p);
  let frames = [], recording = false;
  cdp.on('Page.screencastFrame', async (f) => {
    cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {});
    if (recording) frames.push({ t: f.metadata.timestamp, arrival: frames.length, data: Buffer.from(f.data, 'base64'), w: f.metadata.deviceWidth, h: f.metadata.deviceHeight });
  });
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 80, maxWidth: VW, maxHeight: VH, everyNthFrame: 1 });
  await S(p, `(() => { window.__raf = []; const f = (t) => { window.__raf.push(t); requestAnimationFrame(f); }; requestAnimationFrame(f); })()`);

  const report = [];
  let bad = 0;
  for (const [name, what, run] of SCENARIOS) {
    if (only.length && !only.includes(name)) continue;
    frames = []; recording = true;
    await S(p, 'window.__raf.length = 0');
    await sleep(300);
    await run(p);
    await sleep(1500);
    recording = false;
    const raf = await S(p, 'window.__raf.slice()');
    const canvas = await p.locator('canvas').first().boundingBox();
    const long = raf.slice(1).map((t, i) => t - raf[i]).filter((d) => d > 50).length;

    const dir = path.join(OUT, name);
    fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
    // CDP can deliver encoded screencast frames out of capture order. An arrival-order A-B-A
    // can therefore be a false flicker. Keep the raw timing evidence and analyze capture order.
    const timed = frames.every((f) => Number.isFinite(f.t));
    const inversions = timed ? frames.slice(1).filter((f, i) => f.t < frames[i].t).length : null;
    fs.writeFileSync(path.join(dir, 'capture-order.json'), JSON.stringify(frames.map(({ t, arrival }) => ({ t, arrival })), null, 2));
    if (timed) frames.sort((a, b) => a.t - b.t || a.arrival - b.arrival);
    const g = [];
    for (let i = 0; i < frames.length; i++) {
      const f = frames[i], meta = await sharp(f.data).metadata();
      const k = meta.width / VW;
      const box = { left: Math.max(0, Math.round(canvas.x * k)), top: Math.max(0, Math.round(canvas.y * k)), width: Math.min(meta.width - Math.round(canvas.x * k), Math.round(canvas.width * k)), height: Math.min(meta.height - Math.round(canvas.y * k), Math.round(canvas.height * k)) };
      fs.writeFileSync(path.join(dir, `${String(i).padStart(3, '0')}.jpg`), f.data);
      g.push(await gray(f.data, box));
    }
    const d = g.slice(1).map((x, i) => mad(g[i], x));
    const flicker = [], blank = [];
    for (let i = 1; i < g.length - 1; i++) {
      const a = d[i - 1], b = d[i], skip = mad(g[i - 1], g[i + 1]);
      if (a > 6 && b > 6 && skip < 0.35 * Math.min(a, b)) flicker.push(i);
    }
    g.forEach((x, i) => { if (spread(x) < 6) blank.push(i); });
    const total = g.length > 1 ? mad(g[0], g[g.length - 1]) : 0;
    const cut = d.map((x, i) => [x, i + 1]).filter(([x]) => x > 25).map(([, i]) => i);
    const row = { name, what, frames: g.length, captureOrderInversions: inversions, flicker, blank, cut: REAL ? cut : `${cut.length} (SwiftShader: advisory)`, long: REAL ? long : 'n/a', biggestStep: +Math.max(0, ...d).toFixed(1), total: +total.toFixed(1) };
    report.push(row);
    const fail = flicker.length || blank.length;
    if (fail) bad++;
    console.log(`${fail ? 'FAIL' : 'ok  '} ${name.padEnd(6)} frames ${String(g.length).padStart(3)}  flicker [${flicker}]  blank [${blank}]  cut ${REAL ? `[${cut}]` : row.cut}  long ${row.long}`);
  }
  await cdp.send('Page.stopScreencast');
  fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify({ viewport: `${VW}x${VH}`, realGpu: REAL, report, consoleErrors: errors }, null, 2));
  if (errors.length) { console.log('console errors:'); for (const e of errors) console.log('  ' + e); }
  console.log(`frames in ${OUT}/<scenario>/, report in ${OUT}/report.json`);
  await browser.close();
  process.exit(bad || errors.length ? 1 : 0);
})();
