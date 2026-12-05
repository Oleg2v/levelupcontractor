/** Read the actual lot carried into the renderer while a mouse or finger is still down. */
const assert = require('node:assert/strict');
const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch({ args: ['--enable-gpu', '--ignore-gpu-blocklist'] });
  const measurements = [];
  try {
    for (const touch of [false, true]) {
      const page = await browser.newPage({ hasTouch: touch, isMobile: touch, viewport: touch
        ? { width: 390, height: 844 } : { width: 1440, height: 900 } });
      await page.goto((process.env.BASE || 'http://127.0.0.1:4399') + '/design-your-adu/?t=sb9&lot=10000&studio-debug');
      await page.waitForFunction(() => window.__studio?.stage?.frames && !window.__studio.stage.revealPending);
      const track = page.locator('[data-st-range="lot"]');
      await track.evaluate(el => {
        const y = el.getBoundingClientRect().top + scrollY - innerHeight * .75;
        if (window.__lenis) window.__lenis.scrollTo(y, { immediate: true, force: true });
        else window.scrollTo(0, y);
      });
      await page.waitForTimeout(350);
      const slider = page.locator('#st-lot');
      const thumb = track.locator('.cfg-range__thumb');
      const readThumb = async () => { const b = await thumb.boundingBox(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
      const cdp = await page.context().newCDPSession(page);
      const finger = (type, pt) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pt ? [pt] : [] });
      const start = await readThumb(), width = (await track.boundingBox()).width;
      const initial = Number(await slider.inputValue());
      await page.evaluate(() => {
        const stage = window.__studio.stage, build = stage.build.bind(stage);
        window.lotFrames = [];
        stage.build = (...args) => {
          build(...args);
          window.lotFrames.push({ area: args[0].lot, direct: args[2]?.direct });
        };
      });
      if (touch) await finger('touchStart', start);
      else { await page.mouse.move(start.x, start.y); await page.mouse.down(); }
      for (let i = 1; i <= 16; i++) {
        const pt = { x: start.x + width * .20 * i / 16, y: start.y };
        if (touch) await finger('touchMove', pt);
        else await page.mouse.move(pt.x, pt.y);
        await page.waitForTimeout(12);
      }
      const during = await page.evaluate(() => new Set(window.lotFrames.filter(r => r.direct).map(r => r.area)).size);
      if (touch) await finger('touchEnd');
      else await page.mouse.up();
      await page.waitForTimeout(900);
      const settled = await page.evaluate(() => ({ area: window.__studio.state.lot, last: window.lotFrames.at(-1)?.area }));
      const box = await readThumb();
      if (touch) await page.touchscreen.tap(box.x + 6, box.y);
      await page.waitForTimeout(320);
      const tapDelta = Number(await slider.inputValue()) - settled.area;
      await slider.focus(); await slider.press('ArrowRight');
      await page.waitForTimeout(800);
      const keyDelta = Number(await slider.inputValue()) - settled.area - tapDelta;
      const shared = () => page.evaluate(() => new URL(window.__studio.shareUrl()).searchParams.toString());
      const before = await shared(), from = await readThumb(), bounds = await track.boundingBox();
      if (touch) await finger('touchStart', from);
      else { await page.mouse.move(from.x, from.y); await page.mouse.down(); }
      for (const px of [from.x - 8, bounds.x + 14, from.x]) {
        const pt = { x: px, y: from.y };
        if (touch) await finger('touchMove', pt);
        else await page.mouse.move(px, from.y, { steps: 3 });
        await page.waitForTimeout(95);
      }
      if (touch) await finger('touchEnd');
      else await page.mouse.up();
      await page.waitForTimeout(700);
      const restored = (await shared()) === before;
      const row = { touch, initial, during, ...settled, tapDelta, keyDelta, restored };
      console.log(JSON.stringify(row)); measurements.push(row);
      await page.close();
    }
    for (const r of measurements) {
      assert.ok(r.during >= 5, 'lot geometry follows the pointer before release');
      assert.ok(r.area > r.initial && r.area % 250 === 0 && r.area === r.last, 'renderer lands on the shared lot size');
      assert.equal(r.tapDelta, 0, 'resting a finger on the thumb keeps the selected value');
      assert.equal(r.keyDelta, 250, 'arrow changes one lot increment');
      assert.ok(r.restored, 'reversing one continuous drag restores the chosen homes and legal share URL');
    }
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
