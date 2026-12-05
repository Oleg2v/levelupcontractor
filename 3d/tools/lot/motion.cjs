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

async function startLeg(page, cdp, config, waitForBaseline) {
  // The first screencast frame can arrive after the input on a slow compositor.
  const baseline = waitForBaseline && new Promise(resolve => cdp.once('Page.screencastFrame', resolve));
  await cdp.send('Page.startScreencast', config);
  if (baseline) {
    await page.evaluate(() => window.__lot.stage.invalidate());
    let timeout;
    try {
      await Promise.race([baseline, new Promise((_, reject) => {
        timeout = setTimeout(() => reject(new Error('The initial surface was never composited')), 10000);
      })]);
    } finally { clearTimeout(timeout); }
  }
  await page.evaluate(() => { window.__frameTimes.length = 0; });
}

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
    const { stage, state: { pose, stories, width, depth } } = window.__lot;
    const host = stage.host.getBoundingClientRect();
    function client(x, y, z) {
      const p = stage.project(x, y, z);
      return { x: host.x + p.x, y: host.y + p.y };
    }
    // On a phone the rotation handle can cover the center of a distant roof.
    // Start on a visible point inside the roof that actually reaches the canvas.
    const angle = pose.rotation * Math.PI / 180;
    const points = [[0, 0], [.3, .2], [-.3, .2], [.3, -.2], [-.3, -.2]];
    const start = points.map(([u, v]) =>
      client(pose.x + u * width * Math.cos(angle) - v * depth * Math.sin(angle),
        pose.y + u * width * Math.sin(angle) + v * depth * Math.cos(angle), stories * 9))
      .find(p => document.elementFromPoint(p.x, p.y) === stage.renderer.domElement);
    if (!start) throw new Error('No visible roof point was available for the drag');
    const [gx, gy] = stage.unproject(start.x, start.y);
    return [start, client(gx + target[0] - pose.x, gy + target[1] - pose.y, 0)];
  }, target);
  const [from, to] = points;
  const touch = await page.evaluate(() => navigator.maxTouchPoints > 0);
  const gesture = touch ? await page.context().newCDPSession(page) : null;
  try {
    if (gesture) await gesture.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [from] });
    else {
      await page.mouse.move(from.x, from.y);
      await page.mouse.down();
    }
    assert(await page.evaluate(() => !window.__lot.stage.controls.enabled), 'Drag must hit the ADU');
    if (gesture) {
      for (let i = 1; i <= 14; i++) {
        const p = { x: from.x + (to.x - from.x) * i / 14, y: from.y + (to.y - from.y) * i / 14 };
        await gesture.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [p] });
      }
    } else await page.mouse.move(to.x, to.y, { steps: 14 });
    await pause(260);
    if (invalid) assert(!(await page.evaluate(() => window.__lot.state.fit.fits)), 'Drag reached an invalid position');
  } finally {
    if (gesture) {
      await gesture.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await gesture.detach();
    } else await page.mouse.up();
  }
}

const scenarios = {
  arrival: page => load(page, readLot('tight')),
  'drag-limit': async page => {
    const { x, y } = await page.evaluate(() => window.__lot.state.pose);
    await drag(page, [x - 6, y + 1]);
    const at = await page.evaluate(() => window.__lot.state);
    assert(at.fit.fits && at.fit.clearances.side < 4.65 && Math.abs(at.pose.x - x) > 3,
      'Drag must slide along the four-foot band');
  },
  'invalid-return': async page => {
    await drag(page, [40, 42], true);
    await page.waitForFunction(() => window.__lot.state.fit.fits, null, { timeout: 8000 });
  },
  'front-yard-drag': async page => {
    // The large parcel has clear ground between the recorded house and the street.
    assert.equal(await page.evaluate(() => window.__lot.state.fit.frontYard), false);
    await drag(page, [0, -80]);
    const placed = await page.evaluate(() => window.__lot.state);
    assert(placed.fit.fits && placed.fit.frontYard, 'A homeowner can move the ADU into the front yard');
    assert.match(await page.locator('#lot-fit-note').innerText(), /front-yard placement depends on your city/i);
  },
  rotate: page => sweep(page, '#lot-angle', [0.04, 0.08, 0.12, 0.16, 0.2]),
  resize: page => sweep(page, '#lot-size', [0.5, 0.6, 0.7, 0.8, 0.7, 0.6, 0.5]),
  garage: async (page, checkpoint) => {
    await page.evaluate(() => window.__lot.set('conversion', true));
    await pause(850);
    assert.equal(await page.evaluate(() => window.__lot.state.type), 'conversion');
    await checkpoint('toGarage', 'toDetached');
    await page.evaluate(() => window.__lot.set('conversion', false));
    assert.equal(await page.evaluate(() => window.__lot.state.type), 'detached');
  },
  view: async (page, checkpoint) => {
    const orbitAngle = await page.evaluate(() => window.__lot.stage.controls.getPolarAngle());
    assert(orbitAngle > 0.1, 'Camera begins in orbit');
    async function reach(name, angle) {
      await page.evaluate(name => window.__lot.view(name), name);
      await page.waitForFunction(angle =>
        Math.abs(window.__lot.stage.controls.getPolarAngle() - angle) < 0.0001, angle);
    }
    await reach('top', 0);
    await checkpoint('toTop', 'toOrbit');
    await reach('orbit', orbitAngle);
  },
  sun: page => sweep(page, '#lot-time', [0.2, 0.32, 0.45, 0.6, 0.77, 0.9]),
};

// The timing check includes an actual orbit gesture. Software GL can attest only to pixels.
if (realGpu) scenarios.orbit = async page => {
  const box = await page.locator('#lot-adu').boundingBox();
  const y = box.y + box.height * .25;
  await page.mouse.move(box.x + box.width * .2, y);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * .72, y + 20, { steps: 45 });
  await page.mouse.up();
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
  const flicker = [], blank = [], black = [], cuts = [];
  let maximumDarkCoverage = 0;
  gray.forEach((img, i) => {
    // A few light DOM labels can sit over an otherwise black, unpainted WebGL surface.
    const darkCoverage = img.reduce((count, luminance) => count + Number(luminance < 19), 0) / img.length;
    maximumDarkCoverage = Math.max(maximumDarkCoverage, darkCoverage);
    if (darkCoverage >= .95) black.push(i);
    if (darkCoverage >= .95 || Math.max(...img) - Math.min(...img) < 6) blank.push(i);
    if (i && delta[i - 1] > 25) cuts.push(i);
    if (i && i + 1 < gray.length && delta[i - 1] > 6 && delta[i] > 6 &&
      difference(gray[i - 1], gray[i + 1]) < 0.35 * Math.min(delta[i - 1], delta[i])) flicker.push(i);
  });
  return { frames: gray.length, flicker, blank, black, maximumDarkCoverage, cuts: realGpu ? cuts : null };
}

async function run(browser, size) {
  const { page, context, errors } = await setup(browser, size);
  try {
    await visit(page);
    await page.waitForFunction(() => window.__lot?.load);
    if (realGpu) {
      await load(page, readLot('typical'));
      const gpu = await page.evaluate(() => {
        const gl = window.__lot.stage.renderer.getContext();
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        return ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : '';
      });
      assert(gpu && !/swiftshader|llvmpipe|software/i.test(gpu), 'REAL_GPU requires hardware acceleration. Detected ' + gpu);
      console.log('Hardware renderer:', gpu);
      await visit(page);
    }
    const viewport = page.viewportSize();
    const cdp = await context.newCDPSession(page);
    let capture = null;
    cdp.on('Page.screencastFrame', frame => {
      if (capture) capture.push(Buffer.from(frame.data, 'base64'));
      cdp.send('Page.screencastFrameAck', { sessionId: frame.sessionId }).catch(() => {});
    });
    const screencast = { format: 'jpeg', quality: 85, everyNthFrame: 1,
      maxWidth: viewport.width, maxHeight: viewport.height };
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
      if (name !== 'arrival') {
        const dragging = name === 'drag-limit' || name === 'invalid-return';
        await load(page, readLot(dragging ? 'narrow' : 'large'));
        if (dragging) {
          // A surveyed side line runs along the top of this plan. Seed the
          // pointer gesture just inside its setback, independently of auto-placement.
          await page.evaluate(() => window.__lot.place(40, 6, 0));
          const start = await page.evaluate(() => window.__lot.state);
          assert(start.fit.fits && start.fit.clearances.side < 4.5);
        }
        if (name === 'front-yard-drag') {
          await page.evaluate(() => window.__lot.view('top'));
          await page.waitForFunction(() => window.__lot.stage.controls.getPolarAngle() < .0001);
        }
        // Begin the sunlight recording at morning so a monotonic sweep cannot
        // look like an afternoon → morning → afternoon reversal to the A–B–A test.
        if (name === 'sun') await sweep(page, '#lot-time', [.2]);
        const settled = path.join(out, 'settled');
        fs.mkdirSync(settled, { recursive: true });
        await screenshot(page, path.join(settled, name + '.png'));
      }
      capture = [];
      await startLeg(page, cdp, screencast, name === 'view' || name === 'garage');
      const timings = [];
      const readInputTimings = async () => {
        if (!realGpu) return;
        timings.push(...await page.evaluate(() => window.__frameTimes.slice(1).map((t, i) => t - window.__frameTimes[i])));
      };
      const frames = capture;
      async function finishLeg() {
        await page.evaluate(async () => {
          const stage = window.__lot.stage;
          stage.invalidate();
          await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
          stage.renderer.getContext().finish();
        });
        await pause(350);
        await cdp.send('Page.stopScreencast');
        capture = null;
        // Backpressure can drop a settled presentation. Read the actual final surface.
        const last = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 85, fromSurface: true });
        frames.push(Buffer.from(last.data, 'base64'));
      }
      let legs;
      await action(page, async (outbound, inbound) => {
        await readInputTimings();
        await finishLeg();
        legs = { outbound, inbound, firstCount: frames.length };
        capture = frames;
        await startLeg(page, cdp, screencast, true);
      });
      await readInputTimings();
      await pause(1000);
      await finishLeg();
      const canvas = await page.locator('#lot-adu').boundingBox();
      const row = await analyze(frames, canvas, viewport, path.join(out, name));
      if (legs) row.legs = { [legs.outbound]: legs.firstCount, [legs.inbound]: frames.length - legs.firstCount };
      if (realGpu) {
        timings.sort((a, b) => a - b);
        row.long = timings.filter(ms => ms > 50).length;
        row.medianFps = 1000 / timings[Math.floor(timings.length / 2)];
      }
      report.push({ name, ...row });
      console.log(size, name, JSON.stringify(row));
    }
    const input = await page.evaluate(() => navigator.maxTouchPoints > 0 ? 'touch' : 'mouse');
    fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify({
      size, realGpu, input, viewport, capture: { width: screencast.maxWidth, height: screencast.maxHeight },
      modelBounds: await page.locator('#lot-adu').boundingBox(), report, errors,
    }, null, 2));
    assert.deepEqual(errors, []);
    for (const row of report) {
      assert(row.frames >= 3 && !row.flicker.length && !row.blank.length, row.name);
      if (row.legs) assert(Object.values(row.legs).every(count => count >= 3), row.name + ' must sample each direction');
      if (realGpu) {
        assert(!row.cuts.length && (row.name === 'arrival' || !row.long), row.name);
        if (['orbit', 'drag-limit'].includes(row.name)) assert(row.medianFps >= 58, row.name + ' median fps below target');
      }
    }
  } finally { await context.close(); }
}

(async () => {
  const browser = await launch();
  try { for (const size of viewports) await run(browser, size); } finally { await browser.close(); }
})().catch(err => { console.error(err); process.exitCode = 1; });
