/**
 * CDP composite-frame meter. Run with BASE, VP or REAL_GPU=1, and optionally scenario names.
 * Each JPEG is retained. Frame timing thresholds apply only to a verified hardware renderer.
 */
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const sharp = require('sharp');
const { screenshot, cache, readLot, realGpu, viewports, launch, setup, visit, load } = require('./browser.cjs');
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));

async function sweep(page, selector, fractions) {
  const input = page.locator(selector);
  const values = await input.evaluate((el, f) => f.map(t => Number(el.min) + t * (el.max - el.min)), fractions);
  for (const value of values) {
    await input.evaluate((el, next) => {
      el.value = String(next);
      el.dispatchEvent(new Event('input', { bubbles: true }));
    }, value);
    await pause(130);
  }
}

// Project points in the planner's own ground coordinates so pointer tests also work on rotated lots.
async function drag(page, target, invalid = false) {
  const points = await page.evaluate(target => {
    const { stage, state: { pose, stories } } = window.__lot;
    const host = stage.host.getBoundingClientRect();
    function client(x, y, z) {
      const p = stage.project(x, y, z);
      return { x: host.x + p.x, y: host.y + p.y };
    }
    return [client(pose.x, pose.y, stories * 9), client(target[0], target[1], 0)];
  }, target);
  await page.mouse.move(points[0].x, points[0].y);
  await page.mouse.down();
  assert(await page.evaluate(() => !window.__lot.stage.controls.enabled), 'Drag must hit the ADU');
  await page.mouse.move(points[1].x, points[1].y, { steps: 14 });
  await pause(260);
  if (invalid) assert(!(await page.evaluate(() => window.__lot.state.fit.fits)), 'Drag reached an invalid position');
  await page.mouse.up();
}

const scenarios = {
  arrival: page => load(page, readLot('typical')),
  'drag-limit': async page => {
    const { x, y } = await page.evaluate(() => window.__lot.state.pose);
    await drag(page, [x + 16, y + 6]);
  },
  'invalid-return': async page => {
    await drag(page, [0, 45], true);
    await page.waitForFunction(() => window.__lot.state.fit.fits, null, { timeout: 8000 });
  },
  rotate: page => sweep(page, '#lot-angle', [0.04, 0.08, 0.12, 0.16, 0.2]),
  resize: page => sweep(page, '#lot-size', [0.5, 0.6, 0.7, 0.8, 0.7, 0.6, 0.5]),
  garage: async page => {
    await page.evaluate(() => window.__lot.set('conversion', true));
    await pause(850);
    assert.equal(await page.evaluate(() => window.__lot.state.type), 'conversion');
    await page.evaluate(() => window.__lot.set('conversion', false));
  },
  view: async page => {
    await page.evaluate(() => window.__lot.view('top'));
    await pause(850);
    await page.evaluate(() => window.__lot.view('orbit'));
  },
  sun: page => sweep(page, '#lot-time', [0.2, 0.32, 0.45, 0.6, 0.77, 0.9]),
};

function difference(a, b) {
  let sum = 0;
  for (let i = 0; i < a.length; i++) sum += Math.abs(a[i] - b[i]);
  return sum / a.length;
}

async function analyze(frames, canvas, viewport, dir) {
  const gray = [];
  fs.mkdirSync(dir, { recursive: true });
  for (const old of fs.readdirSync(dir).filter(name => /^\d+\.jpg$/.test(name))) fs.unlinkSync(path.join(dir, old));
  for (const [index, data] of frames.entries()) {
    fs.writeFileSync(path.join(dir, String(index).padStart(4, '0') + '.jpg'), data);
    const meta = await sharp(data).metadata();
    const k = meta.width / viewport.width;
    const left = Math.max(0, Math.round(canvas.x * k)), top = Math.max(0, Math.round(canvas.y * k));
    const right = Math.min(meta.width, Math.round((canvas.x + canvas.width) * k));
    const bottom = Math.min(meta.height, Math.round((canvas.y + canvas.height) * k));
    gray.push(await sharp(data).extract({ left, top, width: right - left, height: bottom - top })
      .resize(128, 80, { fit: 'fill' }).grayscale().raw().toBuffer());
  }
  const delta = gray.slice(1).map((img, i) => difference(gray[i], img));
  const flicker = [], blank = [], cuts = [];
  gray.forEach((img, i) => {
    if (Math.max(...img) - Math.min(...img) < 6) blank.push(i);
    if (i && delta[i - 1] > 25) cuts.push(i);
    if (i && i + 1 < gray.length && delta[i - 1] > 6 && delta[i] > 6 &&
      difference(gray[i - 1], gray[i + 1]) < 0.35 * Math.min(delta[i - 1], delta[i])) flicker.push(i);
  });
  return { frames: gray.length, flicker, blank, cuts: realGpu ? cuts : null };
}

async function run(browser, size) {
  const { page, context, errors } = await setup(browser, size);
  try {
    await visit(page);
    await page.waitForFunction(() => window.__lot?.load);
    const viewport = page.viewportSize();
    const cdp = await context.newCDPSession(page);
    let capture = null;
    cdp.on('Page.screencastFrame', frame => {
      if (capture) capture.push(Buffer.from(frame.data, 'base64'));
      cdp.send('Page.screencastFrameAck', { sessionId: frame.sessionId }).catch(() => {});
    });
    await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 85, everyNthFrame: 1,
      maxWidth: viewport.width, maxHeight: viewport.height });
    await page.evaluate(() => {
      window.__frameTimes = [];
      const tick = t => { window.__frameTimes.push(t); requestAnimationFrame(tick); };
      requestAnimationFrame(tick);
    });
    const out = path.join(cache, size, 'motion');
    const report = [];
    const only = process.argv.slice(2);
    for (const [name, action] of Object.entries(scenarios)) {
      if (only.length && !only.includes(name)) continue;
      // Each action begins in a known state even when selected in isolation.
      if (name !== 'arrival') await load(page, readLot('typical'));
      if (name !== 'arrival') {
        const settled = path.join(out, 'settled');
        fs.mkdirSync(settled, { recursive: true });
        await screenshot(page, path.join(settled, name + '.png'));
      }
      capture = [];
      await page.evaluate(() => { window.__frameTimes.length = 0; });
      await action(page);
      await pause(1000);
      const final = path.join(out, 'settled');
      fs.mkdirSync(final, { recursive: true });
      await screenshot(page, path.join(final, name + '-end.png'));
      await pause(350);
      const frames = capture;
      capture = null;
      const canvas = await page.locator('#lot-adu').boundingBox();
      const row = await analyze(frames, canvas, viewport, path.join(out, name));
      if (realGpu) {
        const timing = await page.evaluate(() => window.__frameTimes.slice(1).map((t, i) => t - window.__frameTimes[i]));
        timing.sort((a, b) => a - b);
        row.long = timing.filter(ms => ms > 50).length;
        row.medianFps = 1000 / timing[Math.floor(timing.length / 2)];
      }
      report.push({ name, ...row });
      console.log(size, name, JSON.stringify(row));
    }
    await cdp.send('Page.stopScreencast');
    fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify({ size, realGpu, report, errors }, null, 2));
    assert.deepEqual(errors, []);
    for (const row of report) {
      assert(row.frames >= 3 && !row.flicker.length && !row.blank.length, row.name);
      if (realGpu) assert(!row.cuts.length && (row.name === 'arrival' || !row.long), row.name);
    }
  } finally { await context.close(); }
}

(async () => {
  const browser = await launch();
  try { for (const size of viewports) await run(browser, size); } finally { await browser.close(); }
})().catch(err => { console.error(err); process.exitCode = 1; });
