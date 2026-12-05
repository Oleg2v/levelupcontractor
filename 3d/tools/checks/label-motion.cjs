/** Check world-space label projection and the shared camera fade through a reversed lot refit. */
const assert = require('node:assert/strict');
const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch({
    args: process.env.REAL_GPU === '1' ? ['--enable-gpu', '--ignore-gpu-blocklist']
      : ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    if (process.env.REAL_GPU !== '1') await page.addInitScript({ path: require('node:path').join(__dirname, '../fakegpu.js') });
    await page.goto((process.env.BASE || 'http://127.0.0.1:4399') + '/design-your-adu/?studio-debug');
    await page.waitForFunction(() => {
      const s = window.__studio?.stage;
      const pill = s?.tags.find((t) => t.el.textContent === 'ADU');
      const ready = s?.lookTier === 'low' || s?.lookState === 'ready' || s?.lookState === 'fallback';
      return ready && s.frames && !s.revealPending && !s.raf && !s.compiling && pill && Number(getComputedStyle(pill.el).opacity) === 1;
    });
    await page.evaluate(() => {
      const app = window.__studio, s = app.stage;
      // Drive the stage and its retirement deadlines from the same sampled clock.
      // Browser CSS keeps running so an independent opacity transition is still detectable.
      let sampledTime = performance.now();
      const request = s.request;
      s.request = () => {};
      Object.defineProperty(performance, 'now', { configurable: true, value: () => sampledTime });
      window.stallLabelFrame = (delay) => {
        sampledTime += delay;
        const tag = [...s.retiring.keys()].find(t => t.el.textContent === 'ADU');
        return tag && { opacity: Number(tag.el.style.opacity), expired: performance.now() > s.retiring.get(tag).until };
      };
      window.resumeLabelClock = () => { delete performance.now; s.request = request; };
      const firstGeometryFrames = [];
      let composing = false;
      const build = s.build.bind(s), update = s.geometry.update.bind(s.geometry);
      s.build = (...args) => {
        composing = true;
        try { return build(...args); } finally { composing = false; }
      };
      s.geometry.update = (fraction) => {
        if (composing) firstGeometryFrames.push(fraction);
        return update(fraction);
      };
      const original = s.tags.find((t) => t.el.textContent === 'ADU');
      // Sample the identical transition timestamps on slow and fast renderers.
      window.sampleLabelRefit = (fraction) => {
        cancelAnimationFrame(s.raf); s.raf = 0;
        const m = s.transition;
        sampledTime = m.start + m.duration * fraction;
        s.advanceDesign(sampledTime);
        s.draw(false);
        const t = original, v = t.p.clone().add(s.world.position).project(s.camera);
        const x = Math.round((v.x * .5 + .5) * s.w + t.dx - t.w / 2);
        const y = Math.round((.5 - v.y * .5) * s.h + t.dy - t.h / 2);
        const entry = m.reveal.find(({ tag }) => tag.el.textContent === 'New home');
        const entryTrack = m.tracks?.find((track) => track.tag === entry?.tag);
        const entryStart = Math.max(entryTrack?.lastBlock ?? 0, 0);
        const returning = m.reveal.find(({ tag }) => tag === original);
        const track = m.tracks?.find(({ tag }) => tag === original);
        const end = Math.min(track?.firstBlock ?? 1, 1);
        const expectOpacity = returning ? null : Math.max(0, 1 - m.progress / end);
        return {
          firstGeometryFrames: [...firstGeometryFrames], length: m.duration, progress: m.progress, visible: Number(t.el.style.opacity), expectOpacity,
          actual: t.el.style.transform, expected: `translate(${x}px, ${y}px)`,
          entering: Number(entry?.tag.el.style.opacity),
          expectedEntry: Math.max(0, (m.progress - entryStart) / Math.max(.0001, 1 - entryStart)),
          revivedFrom: returning?.from, stillRetiring: s.retiring.has(t),
          sameNode: s.tags.some((tag) => tag === original && tag.el === original.el),
        };
      };
      app.set('type', 'sb9');
    });
    await page.waitForFunction(() => !window.__studio.stage.compiling && window.__studio.stage.transition?.wideRefit);
    const first = await page.evaluate(() => window.sampleLabelRefit(.22));
    const middle = await page.evaluate(() => window.sampleLabelRefit(.50));
    assert.equal(middle.length, 650);
    assert.deepEqual(first.firstGeometryFrames, [0], 'the geometry is initialized and uploaded once at the original pose');
    for (const frame of [first, middle]) {
      assert.equal(frame.actual, frame.expected, 'outgoing label tracks its moving pin');
      assert.ok(Math.abs(frame.visible - frame.expectOpacity) < 1e-5, 'outgoing label shares camera fade');
      assert.ok(Math.abs(frame.entering - frame.expectedEntry) < 1e-5, 'incoming label follows the collision-free part of the wide-refit curve');
    }
    assert.notEqual(first.actual, middle.actual);
    assert.ok(middle.entering > first.entering, 'incoming label gains opacity as the camera moves');
    await page.waitForTimeout(90);
    const held = await page.evaluate(() => {
      const tag = window.__studio.stage.tags.find((item) => item.el.textContent === 'New home');
      return Number(getComputedStyle(tag.el).opacity);
    });
    assert.ok(Math.abs(held - middle.entering) < 1e-5, 'the pill holds its sampled frame without a separate CSS fade');
    // Simulate a blocked frame while the previous sample is still visible on screen.
    const stalled = await page.evaluate(() => window.stallLabelFrame(850));
    assert.ok(stalled?.expired && stalled.opacity > 0, 'the retirement deadline passed while the ADU was visible');
    assert.equal(stalled.opacity, middle.visible);
    await page.evaluate(() => window.__studio.set('type', 'detached'));
    await page.waitForFunction(() => !window.__studio.stage.compiling && window.__studio.stage.tags.some((tag) => tag.el.textContent === 'ADU'));
    const returning = await page.evaluate(() => window.sampleLabelRefit(.35));
    assert.ok(returning.sameNode && !returning.stillRetiring, 'interruption revives the original pill');
    assert.ok(Math.abs(returning.revivedFrom - middle.visible) < 1e-5, 'revival preserves displayed opacity');
    assert.ok(returning.visible >= 0 && returning.visible <= 1);
    assert.equal(returning.actual, returning.expected);
    await page.evaluate(() => window.sampleLabelRefit(1));
    assert.equal(await page.evaluate(() => window.__studio.stage.retiring.size), 0);
    const source = await page.evaluate(() => {
      const app = window.__studio, s = app.stage;
      window.resumeLabelClock();
      s.request(); app.set('type', 'sb9');
      return s.w;
    });
    await page.waitForFunction(() => window.__studio.stage.transition?.wideRefit);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForFunction((oldWidth) => {
      const s = window.__studio.stage;
      return s.w !== oldWidth && !s.transition && !s.raf;
    }, source);
    const offsets = await page.evaluate(() => {
      const s = window.__studio.stage, view = () => [s.camera.view.offsetX, s.camera.view.offsetY];
      const settled = view();
      s.fit(false);
      return { settled, fresh: view() };
    });
    for (let i = 0; i < 2; i++) assert.ok(Math.abs(offsets.settled[i] - offsets.fresh[i]) < .1, 'resize uses the current viewer insets');
    console.log('PASS outgoing, incoming and revived labels follow the wide-refit camera');
  } finally { await browser.close(); }
})().catch((error) => { console.error(error); process.exitCode = 1; });
