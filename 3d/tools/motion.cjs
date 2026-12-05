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
// Frames are saved to 3d/.cache/motion/<scenario>/, or MOTION_OUT/<scenario>/ when
// keeping separate desktop, phone and renderer captures.
// Exit code 1 on flicker, blank or invalid captures; hardware runs also fail on cuts,
// long frames after the first scenario, or a measured active median below 58 fps.
const { chromium } = require('playwright');
const sharp = require('sharp');
const fs = require('fs');
const path = require('path');

const BASE = process.env.BASE || 'http://127.0.0.1:4399';
const [VW, VH] = (process.env.VP || '1440x900').split('x').map(Number);
const REAL = !!process.env.REAL_GPU;
const OUT = path.resolve(process.env.MOTION_OUT || path.join(__dirname, '..', '.cache', 'motion'));
const FAKE = path.join(__dirname, 'fakegpu.js');
const only = process.argv.slice(2);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const S = (p, code) => p.evaluate(code);
const checkState = async (p, key, value) => {
  const got = await p.evaluate((key) => window.__studio.state[key], key);
  if (got !== value) throw new Error(`Scenario expected ${key}=${value}, got ${got}`);
};

// Each scenario: a name and what to do. `w` waits for the studio to settle afterwards.
const SCENARIOS = [
  ['sqft', 'drag the size slider from small to large and back', async (p) => {
    const r = await p.locator('#st-sqft').boundingBox();
    const y = r.y + r.height / 2;
    const touch = VW < 600 ? await p.context().newCDPSession(p) : null;
    const xAt = (i) => r.x + 14 + (r.width - 28) * i / 40;
    const point = (i) => ({ x: xAt(i), y });
    const move = async (i) => {
      if (touch) await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [point(i)] });
      else await p.mouse.move(xAt(i), y);
      await sleep(25);
    };
    const area = () => S(p, 'window.__studio.state.sqft');
    if (touch) await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point(0)] });
    else { await p.mouse.move(xAt(0), y); await p.mouse.down(); }
    for (let i = 1; i <= 10; i++) await move(i);
    const low = await area();
    for (let i = 11; i <= 40; i++) await move(i);
    const peak = await area();
    for (let i = 39; i >= 10; i--) await move(i);
    if (touch) { await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await touch.detach(); }
    else await p.mouse.up();
    if (peak - low < 100 || peak - await area() < 100) throw new Error('The range did not resize the house in both directions');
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
    for (const b of [2, 3, 1]) {
      await S(p, `window.__studio.set('beds', ${b})`);
      await checkState(p, 'beds', b);
      await sleep(1200);
    }
    await p.waitForFunction(() => /\b1 bed\b/.test(document.querySelector('[data-st-spec]')?.textContent || ''), null, { timeout: 60000 });
  }],
  ['finish', 'inside: signature -> essential -> luxe -> signature', async (p) => {
    await S(p, `window.__studio.setView('in')`); await sleep(1400);
    for (const level of ['essential', 'luxe', 'signature']) {
      await S(p, `window.__studio.set('pkg', '${level}')`); await checkState(p, 'pkg', level); await sleep(1200);
    }
    await S(p, `window.__studio.setView('out')`); await sleep(1400);
  }],
  ['plan', 'switch bedrooms and interrupt the change in floor plan', async (p) => {
    await S(p, `window.__studio.setView('plan')`); await sleep(1400);
    for (const beds of [2, 3, 1]) { await S(p, `window.__studio.set('beds', ${beds})`); await sleep(160); }
    await sleep(1400); await S(p, `window.__studio.setView('out')`); await sleep(1400);
  }],
  ['options', 'porch off/on and deck on/off', async (p) => {
    await S(p, `window.__studio.set('type', 'detached')`); await sleep(1000);
    for (const [name, checked] of [['porch', false], ['deck', true], ['porch', true], ['deck', false]]) {
      await p.evaluate(({ name, checked }) => {
        const input = document.querySelector(`input[name="opt-${name}"]`);
        input.checked = checked; input.dispatchEvent(new Event('change', { bubbles: true }));
      }, { name, checked });
      const got = await p.evaluate((name) => window.__studio.state.opts[name], name);
      if (got !== checked) throw new Error(`Scenario expected ${name}=${checked}, got ${got}`);
      await sleep(1200);
    }
  }],
  ['equipment', 'interrupt skylights, solar and patio-door edits, then remove mechanical and garden extras', async p => {
    const changeExtra = (name, enabled) => p.locator('input[name="opt-' + name + '"]').evaluate((el, value) => {
      if (el.checked !== value) el.click();
      if (window.__studio.state.opts[el.value] !== value) throw new Error('Extra did not change: ' + el.value);
    }, enabled);
    for (const name of ['skylights','solar','slider','ac','landscape']) {
      await changeExtra(name, name !== 'landscape'); await sleep(180);
      await changeExtra(name, name === 'landscape'); await sleep(700);
    }
  }],
  ['stories', 'one -> two -> one story', async (p) => {
    await S(p, `window.__studio.set('type', 'detached'); window.__studio.set('baths', 1.5)`); await sleep(1200);
    for (const n of [2, 1]) { await S(p, `window.__studio.set('stories', ${n})`); await checkState(p, 'stories', n); await sleep(1400); }
  }],
  ['two', 'two ADUs with a size change', async (p) => {
    await S(p, `window.__studio.set('type', 'two'); window.__studio.set('beds', 1)`); await checkState(p, 'type', 'two'); await sleep(1500);
    for (const n of [600, 800]) { await S(p, `window.__studio.set('sqft', ${n})`); await checkState(p, 'sqft', n); await sleep(1400); }
  }],
  ['sb9', 'SB 9 lot split and second-lot choices', async (p) => {
    await S(p, `window.__studio.set('type', 'sb9')`); await checkState(p, 'type', 'sb9'); await sleep(1600);
    for (const v of ['none', 'detached']) { await S(p, `window.__studio.set('lot2', '${v}')`); await checkState(p, 'lot2', v); await sleep(1500); }
  }],
  ['interrupt', 'reverse roof, size and mode while changes are in flight', async (p) => {
    await S(p, `window.__studio.set('type', 'detached')`); await sleep(1200);
    for (const code of [
      `window.__studio.set('roof', 'shed')`, `window.__studio.set('roof', 'gable')`,
      `window.__studio.set('sqft', 1000)`, `window.__studio.set('sqft', 800)`,
      `window.__studio.setMode(true)`, `window.__studio.setMode(false)`,
    ]) { await S(p, code); await sleep(120); }
    await sleep(1200);
  }],
  ['orbit', 'drag to turn the model, then let go', async (p) => {
    const c = await p.locator('canvas').first().boundingBox();
    const cx = c.x + c.width / 2, cy = c.y + c.height / 2;
    await p.mouse.move(cx, cy); await p.mouse.down();
    for (let i = 1; i <= 30; i++) { await p.mouse.move(cx - i * 12, cy + Math.sin(i / 5) * 10); await sleep(16); }
    await p.mouse.up();
  }],
  ['type-reverse', 'interrupt a building change with a second type and return to the detached home', async (p) => {
    for (const type of ['detached', 'attached', 'two', 'detached']) {
      await p.evaluate(type => window.__studio.set('type', type), type);
      await checkState(p, 'type', type);
      await sleep(type === 'detached' ? 800 : 205);
    }
  }],
  ['lot', 'drag the SB 9 lot boundary out and back, release between legal increments', p => dragLot(p, false)],
  ['lot-dusk', 'drag while dusk develops, hold the thumb still and reverse without lifting', p => dragLot(p, true)],
];

async function dragLot(p, changeLight) {
  const box = await p.locator('[data-st-range="lot"]').boundingBox();
  const thumb = await p.locator('[data-st-range="lot"] .cfg-range__thumb').boundingBox();
  const x = thumb.x + thumb.width / 2, y = thumb.y + thumb.height / 2;
  const touch = VW < 600 ? await p.context().newCDPSession(p) : null;
  if (changeLight) await p.locator('input[name="st-mode"][value="dusk"]').evaluate(input => input.click());
  if (touch) await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
  else { await p.mouse.move(x, y); await p.mouse.down(); }
  const move = async fraction => {
    const pt = { x: x + box.width * fraction, y };
    if (touch) await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [pt] });
    else await p.mouse.move(pt.x, pt.y);
    await sleep(25);
  };
  for (let i = 1; i <= 16; i++) await move(i / 74);
  const peak = await S(p, 'window.__studio.state.lot');
  if (changeLight) await sleep(410);
  for (let i = changeLight ? 10 : 15; i >= 4; i--) await move(i / 74);
  if (touch) { await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await touch.detach(); }
  else await p.mouse.up();
  const end = await S(p, 'window.__studio.state.lot');
  if (peak < 11000 || peak - end < 750 || end % 250) throw new Error('Lot drag did not travel in both directions and settle');
}

const gray = (buf, box) => sharp(buf).extract(box).resize(96, 60, { fit: 'fill' }).grayscale().raw().toBuffer();
const mad = (a, b) => { let d = 0; for (let i = 0; i < a.length; i++) d += Math.abs(a[i] - b[i]); return d / a.length; };
const spread = (a) => { let lo = 255, hi = 0; for (const v of a) { if (v < lo) lo = v; if (v > hi) hi = v; } return hi - lo; };

(async () => {
  const args = REAL ? ['--enable-gpu', '--ignore-gpu-blocklist'] : ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
  const browser = await chromium.launch({ args });
  const ctx = await browser.newContext({ viewport: { width: VW, height: VH }, deviceScaleFactor: 1, hasTouch: VW < 600 });
  if (!REAL) await ctx.addInitScript({ path: FAKE });
  const p = await ctx.newPage();
  const errors = [];
  p.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  p.on('pageerror', (e) => errors.push(String(e)));
  await p.goto(`${BASE}/design-your-adu/?studio-debug`, { waitUntil: 'load' });
  await p.waitForFunction(() => window.__studio?.stage?.frames > 0, null, { timeout: 60000 });
  const renderer = await p.evaluate(() => {
    const gl = window.__studio.stage.renderer.getContext();
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    return gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER);
  });
  if (REAL && /swiftshader|llvmpipe|softpipe|software|basic render/i.test(renderer)) {
    throw new Error(`REAL_GPU requested, but Chromium reported a software renderer: ${renderer}`);
  }
  await sleep(2500);

  const cdp = await ctx.newCDPSession(p);
  let frames = [], recording = false;
  cdp.on('Page.screencastFrame', async (f) => {
    cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {});
    if (recording) frames.push({ t: f.metadata.timestamp, arrival: frames.length, data: Buffer.from(f.data, 'base64'), w: f.metadata.deviceWidth, h: f.metadata.deviceHeight });
  });
  await p.evaluate(() => {
    const plan = document.querySelector('[data-st-plan]');
    let svgPainted = false;
    new MutationObserver(() => { svgPainted = true; }).observe(plan, {
      attributes: true, subtree: true, attributeFilter: ['viewBox', 'transform', 'd', 'x', 'opacity'],
    });
    window.__raf = [];
    const sample = t => {
      const stage = window.__studio?.stage;
      const planMoving = !plan.hidden && (svgPainted || plan.getAnimations().some(a => a.playState === 'running') ||
        plan.lastElementChild?.getAnimations().some(a => a.playState === 'running'));
      svgPainted = false;
      window.__raf.push({ t, modelPending: !!window.__studio?.modelPending,
        active: !!(stage?.transition || stage?.lightMotion || stage?.directWasFading || planMoving) });
      requestAnimationFrame(sample);
    };
    requestAnimationFrame(sample);
  });

  const report = [];
  let bad = 0;
  for (const [name, what, run] of SCENARIOS) {
    if (only.length && !only.includes(name)) continue;
    // Put the size control in view before recording. On phones this scroll moves the
    // entire sticky canvas; comparing fixed screen coordinates across that scroll
    // would classify the page moving as a cut in the 3D transition.
    if (name === 'sqft') { await p.locator('#st-sqft').scrollIntoViewIfNeeded(); await sleep(300); }
    if (name === 'lot' || name === 'lot-dusk') {
      await S(p, "window.__studio.set('type','sb9'); window.__studio.set('lot',10000); window.__studio.setView('out')");
      await p.locator('#st-lot').evaluate(el => {
        const y = scrollY + el.getBoundingClientRect().top - innerHeight * .75;
        if (window.__lenis) window.__lenis.scrollTo(y, { immediate: true, force: true });
        else window.scrollTo(0, y);
      });
      await sleep(1400);
    }
    frames = []; recording = true;
    await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 80, maxWidth: VW, maxHeight: VH, everyNthFrame: 1 });
    await S(p, 'window.__raf.length = 0');
    await sleep(300);
    const actionStart = await S(p, 'performance.now()');
    await run(p);
    const actionEnd = await S(p, 'performance.now()');
    await sleep(1500);
    recording = false;
    await cdp.send('Page.stopScreencast');
    // Compare the last streamed frame with a fresh compositor capture. A stream can
    // lag an entire scenario on an overloaded renderer while still containing motion
    // from the previous one. Such a recording is not evidence of this scenario.
    const endpoint = await p.screenshot({ type: 'jpeg', quality: 80 });
    const raf = await S(p, 'window.__raf.slice()');
    const canvas = await p.locator('canvas').first().boundingBox();
    const intervals = raf.slice(1).map((point, i) => ({ ms: point.t - raf[i].t, active: point.active || raf[i].active, t: point.t }));
    const long = intervals.filter((d) => d.ms > 50).length;
    // Size drag and orbit are direct interactions; other scenarios sample the stage's active
    // transition flags. Keep the sample count so a result with no active frames is not mistaken
    // for a performance measurement. These are browser rAF intervals, not GPU timings.
    const sampled = intervals.filter((d) => ['sqft', 'orbit', 'lot', 'lot-dusk'].includes(name)
      ? d.t >= actionStart && d.t <= actionEnd : d.active).map((d) => d.ms).sort((a, b) => a - b);
    const medianMs = sampled.length ? sampled[Math.floor(sampled.length / 2)] : null;

    const dir = path.join(OUT, name);
    fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'endpoint.jpg'), endpoint);
    fs.writeFileSync(path.join(dir, 'raf.json'), JSON.stringify({ actionStart, actionEnd, samples: raf }, null, 2));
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
    // A stale screencast can repeat an old composited frame while WebGL continues drawing.
    // Every scenario above visibly changes the view; do not report success without evidence
    // that the recording actually captured a change.
    const biggestStep = Math.max(0, ...d);
    const endpointMeta = await sharp(endpoint).metadata();
    const ek = endpointMeta.width / VW;
    const endpointBox = { left: Math.max(0, Math.round(canvas.x * ek)), top: Math.max(0, Math.round(canvas.y * ek)), width: Math.min(endpointMeta.width - Math.round(canvas.x * ek), Math.round(canvas.width * ek)), height: Math.min(endpointMeta.height - Math.round(canvas.y * ek), Math.round(canvas.height * ek)) };
    const endpointDiff = g.length ? mad(g[g.length - 1], await gray(endpoint, endpointBox)) : Infinity;
    const invalidCapture = g.length < 3 || biggestStep < 0.05 || endpointDiff > 5;
    const row = { name, what, frames: g.length, captureOrderInversions: inversions, invalidCapture, endpointDiff: +endpointDiff.toFixed(2), flicker, blank, cut: REAL ? cut : `${cut.length} (SwiftShader: advisory)`, long: REAL ? long : 'n/a', activeSamples: REAL ? sampled.length : 'n/a', medianFps: REAL && medianMs ? +(1000 / medianMs).toFixed(1) : 'n/a', biggestStep: +biggestStep.toFixed(1), total: +total.toFixed(1) };
    report.push(row);
    const fail = flicker.length || blank.length || invalidCapture || (REAL &&
      (cut.length || (report.length > 1 && long) || !medianMs || 1000 / medianMs < 58));
    if (fail) bad++;
    console.log(`${fail ? 'FAIL' : 'ok  '} ${name.padEnd(6)} frames ${String(g.length).padStart(3)}  flicker [${flicker}]  blank [${blank}]  invalid ${invalidCapture}  cut ${REAL ? `[${cut}]` : row.cut}  long ${row.long}`);
  }
  fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify({ viewport: `${VW}x${VH}`, realGpu: REAL, renderer, report, consoleErrors: errors }, null, 2));
  if (errors.length) { console.log('console errors:'); for (const e of errors) console.log('  ' + e); }
  console.log(`frames in ${OUT}/<scenario>/, report in ${OUT}/report.json`);
  await browser.close();
  process.exit(bad || errors.length ? 1 : 0);
})();
