/** Exercise the public lot entry and its privacy and loading boundaries. All County data is replayed locally. */
const assert = require('node:assert/strict');
const { base, launch, setup, viewports } = require('./browser.cjs');
const { mockData } = require('./scenes.cjs');

const sources = ['/', '/adu-contractor-los-angeles/', '/garage-conversion-los-angeles/'];
const destination = base + '/adu-on-your-lot/';
const full = '100 Example Avenue, Los Angeles';
const partial = '100 Example Avenue';
const relayKey = 'lot:entry-address';
const privateData = /100 Example|0000000001/i;
const countyHosts = new Set(['geocode.gis.lacounty.gov', 'services.arcgis.com']);

// Include the existing Studio and coverage map as well as the planner. Ignore image posters.
const sceneScript = /\/(?:three|maplibre-gl|area|core|map|county|stage|lot\.init|place\.worker)(?:[.-][^/]*)?\.(?:m?js|ts)$|\/lot-planner-chunks\.json$/i;

async function near(page, selector) {
  await page.locator(selector).evaluate(el => {
    if (window.__lenis) window.__lenis.scrollTo(el, { immediate: true, force: true, offset: -120 });
    else el.scrollIntoView({ block: 'center' });
  });
}

async function checkSource(browser, size, source) {
  const { context, page, errors } = await setup(browser, size);
  page.setDefaultTimeout(20000);
  const before = [], leaks = [], searches = [], geocodes = [];
  const isHome = source === '/', ambiguous = source === sources[1];
  const address = isHome ? full : ambiguous ? partial : '100 Example Avenue, Thousand Oaks';
  let submitted = false;
  page.on('request', req => {
    const url = new URL(req.url());
    if (!['http:', 'https:'].includes(url.protocol)) return;
    const county = countyHosts.has(url.hostname);
    if (!submitted && (county || url.hostname === 'tiles.openfreemap.org' || sceneScript.test(url.pathname))) before.push(url.pathname);
    if (!county && privateData.test(decodeURIComponent(url.href.replace(/\+/g, ' ')) + (req.postData() || ''))) leaks.push(url.pathname);
  });
  page.on('framenavigated', frame => {
    if (frame === page.mainFrame() && privateData.test(decodeURIComponent(frame.url().replace(/\+/g, ' ')))) leaks.push('page URL');
  });
  await page.exposeFunction('recordEntryLeak', kind => leaks.push(kind));
  await page.addInitScript(() => {
    const contains = value => /100 Example|0000000001/i.test(JSON.stringify(value));
    const layer = window.dataLayer = [];
    layer.push = function(...args) {
      if (contains(args)) window.recordEntryLeak('analytics event');
      return Array.prototype.push.apply(this, args);
    };
    const store = Storage.prototype.setItem;
    Storage.prototype.setItem = function(key, value) {
      if (this === localStorage && contains([key, value])) window.recordEntryLeak('persistent storage');
      return store.call(this, key, value);
    };
  });
  const records = await mockData(page);
  records.release();
  await page.route('https://geocode.gis.lacounty.gov/**', route => {
    const url = new URL(route.request().url());
    if (url.pathname.endsWith('/suggest')) {
      const term = url.searchParams.get('text');
      searches.push(term);
      const choices = [{ text: full, magicKey: 'la' }];
      if (term === partial) choices.push({ text: partial + ', Burbank', magicKey: 'burbank' });
      return route.fulfill({ json: { suggestions: choices } });
    }
    geocodes.push(url.searchParams.get('magicKey'));
    return route.fulfill({ json: { candidates: [{ address: full, score: 100, location: { x: -118.548, y: 34.196 },
      attributes: { Addr_type: 'PointAddress' } }] } });
  });
  try {
    await page.goto(base + source);
    await page.waitForFunction(() => window.__lenis);
    if (isHome) {
      await near(page, '#area');
      await page.waitForTimeout(750); // Allow near-viewport initialization to run before leaving the map.
    }
    await near(page, '#design-your-adu [data-init~="lot-entry"]');
    const form = page.locator('[data-lot-entry]');
    const field = form.getByRole('textbox', { name: 'Property address' });
    await field.fill(address);
    await page.waitForTimeout(2200); // Exercise the planner's usual idle-warming and geocoder debounce windows.
    assert.deepEqual(before, [], source + ' loaded scene or County resources before submit');
    assert.equal(await page.locator('[data-lot-entry-link]').isVisible(), false);
    await page.emulateMedia({ reducedMotion: 'reduce' }); // Keep the fixture model check independent of external map tiles.
    submitted = true;
    if (ambiguous) await field.press('Enter');
    else await form.getByRole('button', { name: 'Check your lot' }).click();
    await page.waitForURL(destination);
    if (ambiguous) {
      await page.getByRole('option', { name: full }).waitFor();
      assert.equal(await page.getByRole('option').count(), 2);
      assert.deepEqual(geocodes, [], 'Ambiguous entry selected a property without confirmation');
      await page.getByRole('option', { name: full }).click();
    }
    if (isHome || ambiguous) {
      await page.locator('#lot-planner[data-mode="model"]').waitFor({ timeout: 60000 });
      assert.equal(await page.locator('#lot-area').textContent(), '4,776');
      assert.deepEqual(searches, [address]);
      assert.deepEqual(geocodes, ['la']);
    } else {
      await page.getByText(/For Ventura County or an unlisted address/).waitFor();
      assert.deepEqual(searches, []);
      await page.locator('[data-lot-manual]:visible').first().click();
      await page.locator('#lot-manual').waitFor();
    }
    assert.equal(await page.evaluate(key => sessionStorage.getItem(key), relayKey), null, 'Address handoff must be consumed');
    assert.equal(page.url(), destination);
    assert(!privateData.test(await page.evaluate(() => JSON.stringify([localStorage, sessionStorage, window.dataLayer]))));
    if (isHome) {
      await page.reload();
      await page.locator('#lot-address').fill(partial);
      await page.getByRole('option', { name: full }).waitFor();
      assert.deepEqual(searches, [address, partial], 'Reload replayed the entry or direct typing stopped working');
      assert.deepEqual(geocodes, ['la'], 'Typing on the planner selected a suggestion before confirmation');
    }
    assert.deepEqual(leaks, [], 'Address or parcel ID escaped the lookup');
    assert.deepEqual(errors, []);
  } finally { await context.close(); }
}

async function checkLinks(browser, size) {
  const disabled = await setup(browser, size, { javaScriptEnabled: false });
  disabled.page.setDefaultTimeout(20000);
  try {
    for (const source of sources) {
      await disabled.page.goto(base + source + '#design-your-adu');
      const row = disabled.page.locator('#design-your-adu');
      assert.equal(await row.locator('[data-lot-entry]').isVisible(), false);
      const link = row.getByRole('link', { name: 'Check your lot' });
      assert.equal(await link.getAttribute('href'), '/adu-on-your-lot/');
      await link.click();
      await disabled.page.waitForURL(destination);
      console.log(size, source, 'native link passed');
    }
    assert.deepEqual(disabled.errors, []);
  } finally { await disabled.context.close(); }

  const { page, context, errors } = await setup(browser, size);
  page.setDefaultTimeout(20000);
  try {
    await page.goto(base);
    await page.waitForFunction(() => window.__lenis);
    const desktop = page.viewportSize().width >= 1200;
    await page.locator(desktop ? '[data-svc-toggle]' : '[data-menu-toggle]').press('Enter');
    await page.locator(desktop ? '.svc-panel.is-open' : '.menu.is-open').waitFor();
    const links = page.locator((desktop ? '.svc-panel__list' : '#menu .menu__sub') + ' a');
    const labels = await links.allTextContents();
    const planner = labels.findIndex(text => text.trim() === 'ADU lot planner');
    assert(planner > 0 && /ADU/i.test(labels[planner - 1]), 'Services list places the lot planner immediately after ADU');
    // An expired handoff must not turn a plain menu visit into another address search.
    await page.evaluate(({ key, address }) => sessionStorage.setItem(key, JSON.stringify({ address, expires: Date.now() - 1 })),
      { key: relayKey, address: full });
    await links.nth(planner).press('Enter');
    await page.waitForURL(destination);
    await page.waitForFunction(key => !sessionStorage.getItem(key), relayKey);
    assert.equal(await page.locator('#lot-address').inputValue(), '');
    assert.deepEqual(errors, []);
  } finally { await context.close(); }
}

(async () => {
  const browser = await launch();
  try {
    for (const size of viewports) {
      for (const source of sources) {
        await checkSource(browser, size, source);
        console.log(size, source, 'entry and privacy checks passed');
      }
      await checkLinks(browser, size);
      console.log(size, 'service menu and no-JavaScript links passed');
    }
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
