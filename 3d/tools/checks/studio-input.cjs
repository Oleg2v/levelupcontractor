/** Exercise native camera and size inputs on desktop and with touch events on a phone viewport. */
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const path = require('node:path');

const url = (process.env.BASE || 'http://127.0.0.1:4399') + '/design-your-adu/?studio-debug';
const hardware = process.env.REAL_GPU === '1';

(async () => {
  const browser = await chromium.launch({ args: hardware ? ['--enable-gpu', '--ignore-gpu-blocklist']
    : ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  try {
    for (const touch of [false, true]) {
      const viewport = touch ? { width: 390, height: 844 } : { width: 1440, height: 900 };
      const page = await browser.newPage({ viewport, hasTouch: touch, isMobile: touch });
      if (!hardware) await page.addInitScript({ path: path.join(__dirname, '../fakegpu.js') });
      await page.goto(url);
      await page.waitForFunction(() => window.__studio?.stage?.frames && !window.__studio.stage.revealPending);
      const canvas = page.locator('[data-st-canvas]');
      const start = await page.evaluate(() => window.__studio.stage.goal.phi);
      if (touch) {
        const bbox = await canvas.boundingBox();
        const x = Math.round(bbox.x + bbox.width * .4), y = Math.round(bbox.y + bbox.height * .5);
        const cdp = await page.context().newCDPSession(page);
        const drag = async (points) => {
          await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
          for (const [dx, dy] of points) {
            await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + dx, y: y + dy }] });
            await page.waitForTimeout(24);
          }
          await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        };
        await drag([[14, 0], [30, 0], [34, -12], [38, -30], [40, -55]]);
        await page.waitForFunction((initial) => window.__studio.stage.cur.phi > initial + .15, start);
        const before = await page.evaluate(() => ({ pitch: window.__studio.stage.goal.phi, y: scrollY }));
        await drag([[0, -12], [1, -30], [2, -65], [2, -100]]);
        await page.waitForFunction((y) => scrollY > y + 25, before.y);
        assert.equal(await page.evaluate(() => window.__studio.stage.goal.phi), before.pitch);
      } else {
        await canvas.hover();
        const cursor = await canvas.evaluate((el) => ({
          native: getComputedStyle(el).cursor,
          badge: document.querySelector('.cursor') && getComputedStyle(document.querySelector('.cursor')).visibility,
        }));
        assert.equal(cursor.native, 'grab');
        assert.ok(!cursor.badge || cursor.badge === 'hidden');
        await canvas.press('ArrowUp');
        await page.waitForFunction((initial) => window.__studio.stage.cur.phi > initial + .1, start);
        await canvas.press('ArrowDown');
        await page.waitForFunction((initial) => Math.abs(window.__studio.stage.cur.phi - initial) < .005, start);
      }
      console.log('PASS', touch ? 'touch orbit, vertical tilt and native page scroll' : 'keyboard tilt and unobstructed native cursor');
      const slider = page.locator('#st-sqft');
      await slider.scrollIntoViewIfNeeded();
      const track = await slider.boundingBox();
      const x = track.x + track.width * .91, y = track.y + track.height / 2;
      await page.evaluate(() => {
        const stage = window.__studio.stage, build = stage.build.bind(stage);
        window.sizeChanges = [];
        stage.build = (...args) => {
          build(...args);
          window.sizeChanges.push({ direct: !!args[2]?.direct, duration: stage.transition?.duration, sqft: args[0].sqft });
        };
      });
      if (touch) await page.touchscreen.tap(x, y);
      else {
        await page.mouse.move(x, y);
        assert.ok(await page.evaluate(() => !document.querySelector('.cursor') || getComputedStyle(document.querySelector('.cursor')).visibility === 'hidden'),
          'the delayed site cursor cannot appear as a second thumb');
        await page.mouse.down();
      }
      await page.waitForFunction(() => window.sizeChanges.length > 0);
      const selected = await page.evaluate(() => window.sizeChanges[0]);
      assert.ok(!selected.direct && selected.duration >= 350 && selected.duration <= 700, 'a track tap animates to its destination');
      if (!touch) await page.mouse.up();
      await page.waitForFunction(() => !window.__studio.stage.transition);
      const thumb = await page.locator('[data-st-range="sqft"] .cfg-range__thumb').boundingBox();
      const from = thumb.x + thumb.width / 2;
      const to = from - track.width * .25;
      if (touch) {
        const cdp = await page.context().newCDPSession(page);
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: from, y }] });
        for (let i = 1; i <= 8; i++) {
          await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: from + (to - from) * i / 8, y }] });
        }
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      } else {
        await page.mouse.move(from, y); await page.mouse.down();
        await page.mouse.move(to, y, { steps: 8 }); await page.mouse.up();
      }
      const dragged = await page.evaluate(() => window.sizeChanges.some(v => v.direct && v.sqft < window.sizeChanges[0].sqft - 80));
      assert.ok(dragged, 'dragging the thumb directly updates the footprint');
      await page.waitForFunction(() => {
        const end = window.sizeChanges.at(-1);
        return end?.sqft === window.__studio.state.sqft && !window.__studio.stage.transition;
      });
      assert.equal(await page.evaluate(() => window.sizeChanges.at(-1).direct), true, 'release lands on the legal size without starting another half-second refit');
      if (touch) {
        const cdp = await page.context().newCDPSession(page);
        const box = await page.locator('[data-st-range="sqft"] .cfg-range__thumb').boundingBox();
        const x = box.x + box.width / 2, y = box.y + box.height / 2;
        await page.evaluate(() => { window.sizeChanges.length = 0; });
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + 2, y }] });
        await page.waitForFunction(() => window.sizeChanges.some(s => s.direct), null, { timeout: 1500 });
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      }
      console.log('PASS', touch ? 'touch track selection and thumb scrub' : 'mouse track selection and thumb scrub');
      await page.close();
    }
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
