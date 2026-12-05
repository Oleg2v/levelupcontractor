/** Keep the address list open across WebKit keyboard-sized viewport changes. */
const assert = require('node:assert/strict');
const { webkit, devices } = require('playwright');
const { base } = require('./browser.cjs');

(async () => {
  const browser = await webkit.launch({ executablePath: process.env.WEBKIT_EXECUTABLE_PATH });
  try {
    const context = await browser.newContext({ ...devices['iPhone 13'], viewport:{width:390,height:844} });
    await context.route('**/*', route => {
      const u = new URL(route.request().url());
      if (u.pathname.endsWith('/suggest')) return route.fulfill({json:{suggestions:
        Array.from({length:6}, (_,i) => ({text:(100+i) + ' Example Street', magicKey:'sample-' + i}))}});
      if (u.origin === new URL(base).origin || !/^https?:$/.test(u.protocol)) return route.continue();
      return route.abort();
    });
    const page = await context.newPage();
    await page.goto(new URL('/adu-on-your-lot/', base).href);
    await page.locator('#lot-address').tap();
    await page.keyboard.type('100 Example');
    await page.locator('#lot-options li').first().waitFor();
    for (const [width,height] of [[390,844],[390,500],[390,420],[390,365],[844,390],[667,375]]) {
      await page.setViewportSize({width,height});
      // An intermediate browser screenshot may still have the pre-resize layout.
      await page.waitForFunction(() => {
        const vv = visualViewport, list = document.querySelector('#lot-options').getBoundingClientRect();
        const item = document.querySelector('#lot-options li'), r = item.getBoundingClientRect();
        const nav = document.querySelector('.nav').getBoundingClientRect();
        return list.top >= Math.max(vv.offsetTop,nav.bottom) - 1 &&
          list.bottom <= vv.offsetTop + vv.height + 1 &&
          item.contains(document.elementFromPoint(r.x + r.width/2,r.y + r.height/2));
      }, null, {timeout:4000});
      const metrics = await page.locator('#lot-options').boundingBox();
      assert(metrics.height >= 44);
      console.log(JSON.stringify({width,height,listTop:metrics.y,listHeight:metrics.height}));
    }
  } finally { await browser.close(); }
})().catch(error => {console.error(error);process.exitCode=1;});
