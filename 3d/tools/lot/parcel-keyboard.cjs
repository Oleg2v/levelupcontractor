/** Follow a street match and correct its parcel through the ordinary public page using only keys. */
const assert = require('node:assert/strict');
const {launch, setup, base, readLot, viewports} = require('./browser.cjs');

const original = '0000000001';
const north = '0000000002';
const east = '0000000003';
const street = '100 Example Avenue, Los Angeles';

async function tabTo(page, selector, key = 'Tab') {
  for (let i = 0; i < 80; i++) {
    if (await page.locator(selector + ':focus').count()) return;
    await page.keyboard.press(key);
  }
  throw new Error('Cannot tab to ' + selector);
}

async function test(browser, size) {
  const {context, page, errors} = await setup(browser, size, {reducedMotion:'reduce'});
  const lot = readLot('typical');
  const queries = [];
  const shifted = (dx,dy) => lot.lot.rings.map(ring => ring.map(([x,y]) => [x+dx,y+dy]));
  let requested, release;
  const selectedRequest = new Promise(done => { requested = done; });
  const held = new Promise(done => { release = done; });
  try {
    await page.route('https://geocode.gis.lacounty.gov/**', route => {
      const suggestion = route.request().url().includes('/suggest?');
      return route.fulfill({json: suggestion ? {suggestions:[{text:street,magicKey:'nearest-street'}]} :
        {candidates:[{address:street,score:100,location:{x:-118.5,y:34.2},attributes:{Addr_type:'StreetAddress'}}]}});
    });
    await page.route('https://services.arcgis.com/**', async route => {
      const u = new URL(route.request().url()), q = u.searchParams;
      const send = features => route.fulfill({json:{features}});
      if (!u.pathname.endsWith('/query')) return route.fulfill({json:{editingInfo:{}}});
      if (!u.pathname.includes('LA_County_Parcels_') || q.get('outSR') === '4326') return send([]);
      if (q.get('where')?.includes('SitusHouseNo')) return send([]);
      if (q.get('outFields') === 'AIN') return send([
        {attributes:{AIN:north},geometry:{rings:shifted(0,150)}},
        {attributes:{AIN:east},geometry:{rings:shifted(70,0)}},
      ]);
      const id = q.get('where')?.match(/^AIN='(\d+)'$/)?.[1] || original;
      if (id !== original) {
        queries.push(id);
        requested();
        await held;
      }
      return send([{attributes:{AIN:id,SitusFullAddress:id===original ? street : 'Selected example parcel',
        TaxRateCity:'LOS ANGELES',CENTER_X:0,CENTER_Y:0,CENTER_LAT:34.2,CENTER_LON:-118.5},
        geometry:{rings:lot.lot.rings}}]);
    });
    await page.goto(base+'/adu-on-your-lot/');
    assert.equal(await page.evaluate(() => typeof window.__lot), 'undefined');
    async function findStreet() {
      await tabTo(page, '#lot-address');
      await page.keyboard.press('Control+a');
      await page.keyboard.type('100 Example');
      await page.getByRole('option').first().waitFor();
      await page.keyboard.press('ArrowDown');
      await page.keyboard.press('Enter');
      await page.locator('.lot-confirm select').waitFor();
      assert.equal(await page.locator('#lot-lead button:enabled').count(), 0);
      assert.match(await page.locator('.nav__cta').getAttribute('href'), /^\/contact-us\//);
    }
    async function checkAttachment(ain) {
      await page.waitForFunction(() => document.querySelector('#lot-lead button:enabled'));
      await tabTo(page, '#lot-lead button');
      await page.keyboard.press('Enter');
      const attachment = page.locator('dialog[open] input[name="lot_plan"]');
      await attachment.waitFor({state:'attached'});
      assert.equal(JSON.parse(await attachment.inputValue()).ain, ain);
      await page.keyboard.press('Escape');
      await page.locator('dialog').waitFor({state:'detached'});
    }
    await findStreet();
    const chooser = page.getByRole('combobox', {name:/Lot to use/});
    assert.deepEqual(await chooser.locator('option').allTextContents(),
      ['Suggested lot','70 ft east','150 ft north']);
    await tabTo(page, '.lot-confirm select');
    const usable = await chooser.evaluate(select => {
      const rect = select.getBoundingClientRect();
      const prompt = select.closest('form').getBoundingClientRect();
      const drawing = select.closest('.lot-drawing').getBoundingClientRect();
      return rect.width >= 100 && rect.height >= 44 && prompt.right <= drawing.right + 1 &&
        prompt.bottom <= drawing.bottom + 1 && prompt.top >= drawing.top - 1 &&
        document.documentElement.scrollWidth <= innerWidth;
    });
    assert(usable, 'The complete parcel chooser must fit inside the drawing at high zoom');
    await page.keyboard.press('ArrowDown');
    assert.equal(await chooser.locator('option:checked').textContent(), '70 ft east');
    assert.deepEqual(queries, [], 'Previewing a neighbor must not replace the edited lot');
    await page.keyboard.press('Tab');
    assert.equal(await page.locator('.lot-confirm button:focus').count(), 1);
    await page.keyboard.press('Enter');
    await Promise.race([selectedRequest, page.waitForTimeout(5000).then(() => { throw Error('Enter did not request the neighbor'); })]);
    assert.deepEqual(queries, [east]);
    assert.equal(await page.locator('#lot-lead button:enabled').count(), 0);
    assert.match(await page.locator('.lot-confirm [role=status]').innerText(), /Reading the selected lot/);
    release();
    await page.waitForFunction(() => document.querySelector('#lot-title').textContent === 'Selected example parcel');
    await page.waitForFunction(() => document.activeElement.id === 'lot-adu');
    assert.equal(await page.locator('.lot-confirm').count(), 0);
    await checkAttachment(east);
    await tabTo(page, '.lot-toolbar [data-lot-back]', 'Shift+Tab');
    await page.keyboard.press('Enter');
    await findStreet();
    await tabTo(page,'.lot-confirm button');
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => document.activeElement.id === 'lot-adu');
    await checkAttachment(original);
    assert.deepEqual(errors, []);
    console.log(size, 'street match, nearest-neighbor preview, explicit keyboard choice, focus on the corrected model');
  } finally {
    release();
    await context.close();
  }
}

(async () => {
  const browser = await launch();
  const sizes = process.env.VP ? viewports : ['320x203', ...viewports];
  try { for (const size of sizes) await test(browser,size); }
  finally { await browser.close(); }
})().catch(e => {console.error(e); process.exitCode=1;});
