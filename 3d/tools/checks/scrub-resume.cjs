/** A held thumb can come to rest, then move again without a new pointerdown. */
const assert = require('node:assert/strict');
const { chromium } = require('playwright');

async function measure(browser, key, touch) {
  const page = await browser.newPage({
    hasTouch: touch, isMobile: touch,
    viewport: touch ? { width: 390, height: 844 } : { width: 1440, height: 900 },
  });
  try {
    const query = key === 'lot' ? '?t=sb9&lot=10000&studio-debug' : '?studio-debug';
    await page.goto((process.env.BASE || 'http://127.0.0.1:4399') + '/design-your-adu/' + query);
    await page.waitForFunction(() => window.__studio?.stage?.frames && !window.__studio.stage.revealPending);
    const track = page.locator('[data-st-range="' + key + '"]');
    await track.evaluate(el => {
      const y = scrollY + el.getBoundingClientRect().top - innerHeight * .75;
      if (window.__lenis) window.__lenis.scrollTo(y, { immediate: true, force: true });
      else window.scrollTo(0, y);
    });
    await page.waitForTimeout(350);
    const box = await track.boundingBox();
    const thumb = await track.locator('.cfg-range__thumb').boundingBox();
    const start = { x: thumb.x + thumb.width / 2, y: thumb.y + thumb.height / 2 };
    const cdp = await page.context().newCDPSession(page);
    const move = async fraction => {
      const point = { x: start.x + fraction * box.width, y: start.y };
      if (touch) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [point] });
      else await page.mouse.move(point.x, point.y);
    };
    await page.evaluate(key => {
      const stage = window.__studio.stage, build = stage.build.bind(stage);
      window.scrubSamples = [];
      stage.build = (...args) => {
        build(...args);
        if (args[2]?.direct) window.scrubSamples.push({ time: performance.now(), area: args[0][key] });
      };
    }, key);
    if (touch) await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [start] });
    else { await page.mouse.move(start.x, start.y); await page.mouse.down(); }
    for (let i = 1; i <= 8; i++) {
      await move(.09 * i / 8);
      await page.waitForTimeout(22);
    }
    await page.waitForTimeout(410);
    const resting = await page.evaluate(() => {
      const shown = window.scrubSamples.at(-1)?.area;
      window.scrubSamples = [];
      return shown;
    });
    assert.ok(Number.isFinite(resting), 'the first move reaches the renderer');
    await move(-.09);
    await page.waitForTimeout(410);
    const samples = await page.evaluate(() => window.scrubSamples);
    if (touch) await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    else await page.mouse.up();
    assert.ok(samples.length > 0, 'a held thumb moved a second time');
    const end = samples.at(-1).area;
    assert.ok(Math.abs(end - resting) > 30, 'the second movement changed the footprint');
    const progress = samples.map(s => (s.area - resting) / (end - resting));
    return {
      key, touch, firstFrameFraction: Number(progress[0].toFixed(3)), count: samples.length,
      msTo95: Math.round(samples[progress.findIndex(p => p >= .95)].time - samples[0].time),
      monotonic: progress.every((p, i) => i === 0 || p >= progress[i - 1]),
    };
  } finally { await page.close(); }
}

(async () => {
  const browser = await chromium.launch({ args: ['--enable-gpu', '--ignore-gpu-blocklist'] });
  try {
    const results = [];
    for (const touch of [false, true]) for (const key of ['sqft', 'lot']) {
      const result = await measure(browser, key, touch);
      console.log(JSON.stringify(result)); results.push(result);
    }
    for (const r of results) {
      assert.ok(r.firstFrameFraction < .90 && r.count >= 3, 'resuming a settled drag must draw intermediate sizes');
      assert.ok(r.monotonic, 'the model must not overshoot the held value');
    }
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
