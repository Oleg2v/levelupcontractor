/** Reopen a shared 2½-bath design and check that even its narrow half bath is identified. */
const assert = require('node:assert/strict');
const path = require('node:path');
const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  try {
    for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
      const page = await browser.newPage({ viewport });
      await page.addInitScript({ path: path.resolve(__dirname, '../fakegpu.js') });
      const base = process.env.BASE || 'http://127.0.0.1:4399';
      await page.goto(base + '/design-your-adu/?a=1200&ba=2.5&bs=c&sh=t&l=r&r=s&f=lell&x=dkoal&v=in&studio-debug');
      await page.waitForFunction(() => window.__studio?.stage?.tags.some(t => t.el.textContent === 'Laundry') && !window.__studio.stage.revealPending);
      await page.waitForFunction(() => [...document.querySelectorAll('.st-tag')].some(el => el.textContent === 'Laundry' && Number(getComputedStyle(el).opacity) === 1));
      const labels = await page.locator('.st-tag').evaluateAll(tags => tags.filter(el => Number(getComputedStyle(el).opacity) >= .99)
        .map(el => ({ name: el.textContent, rect: el.getBoundingClientRect().toJSON() })));
      for (const name of ['Laundry', 'Powder room', 'Bath 1', 'Bath 2']) assert.ok(labels.some(l => l.name === name), name);
      for (const [i, a] of labels.entries()) for (const b of labels.slice(i + 1)) {
        assert.ok(a.rect.right <= b.rect.left || b.rect.right <= a.rect.left || a.rect.bottom <= b.rect.top || b.rect.bottom <= a.rect.top,
          a.name + ' overlaps ' + b.name);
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
