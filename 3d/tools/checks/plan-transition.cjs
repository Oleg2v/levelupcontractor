// A plan selection must blend, including when it is interrupted; reduced motion stays short.
const { chromium } = require('playwright');
const path = require('path');
const BASE = process.env.BASE || 'http://127.0.0.1:4399';
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  for (const reducedMotion of ['no-preference', 'reduce']) {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion });
    await context.addInitScript({ path: path.join(__dirname, '..', 'fakegpu.js') });
    const page = await context.newPage();
    await page.goto(`${BASE}/design-your-adu/?studio-debug`);
    await page.waitForFunction(() => window.__studio?.stage?.frames > 0, null, { timeout: 60000 });
    await page.evaluate(() => window.__studio.setView('plan'));
    await sleep(1800);
    await page.evaluate(() => window.__studio.set('beds', 1));
    await sleep(reducedMotion === 'reduce' ? 40 : 100);
    const first = await page.locator('.st-plan__paper').count();
    await page.evaluate(() => window.__studio.set('beds', 3));
    await sleep(reducedMotion === 'reduce' ? 30 : 80);
    const interrupted = await page.locator('.st-plan__paper').count();
    await sleep(reducedMotion === 'reduce' ? 200 : 650);
    const settled = await page.locator('.st-plan__paper').count();
    if (first < 2 || interrupted < 3 || settled !== 1) throw new Error(`${reducedMotion}: expected layered interrupted transition, got ${first}/${interrupted}/${settled}`);
    console.log(`${reducedMotion}: layered transition ${first}/${interrupted}, then ${settled} settled`);
    await context.close();
  }
  await browser.close();
})().catch((error) => { console.error(error); process.exitCode = 1; });
