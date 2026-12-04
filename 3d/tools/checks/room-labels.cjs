/** Check the shared 2½-bath design before and after scrolling its viewer under the header. */
const assert = require('node:assert/strict');
const path = require('node:path');
const { chromium } = require('playwright');

const rooms = ['Bedroom 1', 'Bedroom 2', 'Kitchen', 'Dining', 'Living', 'Laundry', 'Powder room', 'Bath 1', 'Bath 2'];
const clear = (a, b) => a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top;

async function checkRooms(page) {
  await page.waitForFunction(names => {
    const visible = [...document.querySelectorAll('.st-tag')].filter(el => Number(getComputedStyle(el).opacity) >= .99);
    return names.every(name => visible.some(el => el.textContent === name));
  }, rooms);
  const { labels, controls } = await page.evaluate(() => {
    const rect = el => ({ name: el.textContent.trim() || el.className, ...el.getBoundingClientRect().toJSON() });
    const visible = el => Number(getComputedStyle(el).opacity) >= .99 && el.getBoundingClientRect().width && getComputedStyle(el).visibility !== 'hidden';
    const controls = '.nav, .st-tabs, .st-mode, .st-levels, .st-chip, .st-cam, .st-hint, .st-bar';
    return {
      labels: [...document.querySelectorAll('.st-tag')].filter(visible).map(rect),
      controls: [...document.querySelectorAll(controls)].filter(visible).map(rect),
    };
  });
  for (const [i, label] of labels.entries()) {
    for (const other of [...labels.slice(i + 1), ...controls]) assert.ok(clear(label, other), label.name + ' overlaps ' + other.name);
  }
}

(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  try {
    for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }, { width: 360, height: 640 }, { width: 320, height: 568 }, { width: 568, height: 320 }]) {
      const touch = viewport.width < 600;
      const page = await browser.newPage({ viewport, isMobile: touch, hasTouch: touch });
      await page.addInitScript({ path: path.resolve(__dirname, '../fakegpu.js') });
      const base = process.env.BASE || 'http://127.0.0.1:4399';
      await page.goto(base + '/design-your-adu/?a=1200&ba=2.5&bs=c&sh=t&l=r&r=s&f=lell&x=dkoal&v=in&studio-debug');
      await page.waitForFunction(() => window.__studio?.stage?.frames && !window.__studio.stage.revealPending);
      await checkRooms(page);
      if (touch && viewport.height > viewport.width) {
        await page.evaluate(() => {
          const view = document.querySelector('.st-view');
          window.__lenis.scrollTo(view.getBoundingClientRect().top + scrollY + 100, { immediate: true, force: true });
        });
        await checkRooms(page);
      }
      if (viewport.width === 320) {
        for (const size of [{ width: 390, height: 844 }, viewport, { width: 568, height: 320 }, viewport]) {
          await page.setViewportSize(size);
          await page.waitForFunction(width => window.__studio.stage.w === width && !window.__studio.stage.raf, size.width);
          if (size.width > size.height) {
            // On short landscape phones the viewer scrolls normally. Bring it back into view
            // after rotating a portrait page that was already scrolled beneath the header.
            await page.evaluate(() => {
              const view = document.querySelector('.st-view');
              window.__lenis.scrollTo(view.getBoundingClientRect().top + scrollY, { immediate: true, force: true });
            });
          }
          await checkRooms(page);
        }
      }
      await page.evaluate(() => window.__studio.setView('plan'));
      const powder = page.locator('.st-plan__name').filter({ hasText: /^Powder( room)?$/ });
      await powder.waitFor({ state: 'visible' });
      const box = await powder.boundingBox();
      assert.ok(box && Math.min(box.width, box.height) >= 8, 'Readable powder room plan label');
      console.log('PASS narrow-room labels at ' + viewport.width);
      await page.close();
    }
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
