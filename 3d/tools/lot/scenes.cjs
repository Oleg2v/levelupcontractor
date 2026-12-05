/**
 * End-to-end review captures. County responses replay the anonymized typical record through the
 * public address field. LIVE_MAP=1 fetches public basemap tiles only. No homeowner data is sent.
 */
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { promisify } = require('node:util');
const { execFile } = require('node:child_process');
const { screenshot, cache, readLot, viewports, launch, setup, visit, load } = require('./browser.cjs');
const exec = promisify(execFile);
const label = '100 Example Avenue, Los Angeles';
const ain = '0000000001';
const lat = 34.196, lon = -118.548;

async function mockData(page) {
  const lot = readLot('typical'), house = lot.lot.house;
  let applicationBytes = 0, release;
  const records = new Promise(resolve => { release = resolve; });
  const features = (route, fs) => reply(route, { features: fs });
  function reply(route, obj) {
    const body = JSON.stringify(obj);
    applicationBytes += Buffer.byteLength(body);
    return route.fulfill({ contentType: 'application/json', body });
  }
  await page.route('https://geocode.gis.lacounty.gov/**', route => {
    const url = new URL(route.request().url());
    if (url.pathname.endsWith('/suggest')) return reply(route, { suggestions: [{ text: label, magicKey: 'example-street' }] });
    return reply(route, { candidates: [{ address: label, score: 100, location: { x: lon, y: lat },
      attributes: { Addr_type: 'StreetAddress', City: 'LOS ANGELES' } }] });
  });
  await page.route('https://services.arcgis.com/**', async route => {
    const u = new URL(route.request().url()), { pathname, searchParams: q } = u;
    if (!pathname.endsWith('/query')) return reply(route, { editingInfo: { dataLastEditDate: Date.UTC(2026,10,12) } });
    if (pathname.includes('/LA_County_Parcels_')) {
      assert(!q.get('outFields').includes('*'));
      if (q.get('where')?.includes('SitusHouseNo')) return features(route, []);
      if (q.get('outFields') === 'AIN') return features(route, lot.neighbors.map((r, i) => ({
        attributes: { AIN: String(i + 2).padStart(10, '0') }, geometry: { rings: [r] } })));
      return features(route, [{ attributes: { AIN: ain, SitusFullAddress: label, TaxRateCity: lot.lot.jurisdiction,
        SQFTmain1: house.sqft, YearBuilt1: house.yearBuilt, CENTER_X: 0, CENTER_Y: 0, CENTER_LAT: lat, CENTER_LON: lon },
        geometry: { rings: lot.lot.rings } }]);
    }
    if (pathname.includes('Building_Outlines')) {
      // Hold the data until the street can be photographed. Flight must proceed independently.
      await records;
      return features(route, lot.buildings.map(b => ({
      attributes: { HEIGHT: b.height, ELEV: b.ground === null || b.height === null ? null : b.height + b.ground },
      geometry: { rings: [b.ring] } })));
    }
    return features(route, lot.roads.map(r => ({ attributes: { Type: r.type }, geometry: { paths: r.paths } })));
  });
  const live = process.env.LIVE_MAP === '1';
  const tileDir = path.join(cache, 'basemap');
  fs.mkdirSync(tileDir, { recursive: true });
  // Cache only OpenFreeMap tile data under the ignored cache. curl honors the Cloud HTTP proxy.
  await page.context().route('https://tiles.openfreemap.org/**', async route => {
    const url = new URL(route.request().url()), key = url.pathname.replaceAll('/', '_');
    if (!live) {
      if (url.pathname === '/planet') return route.fulfill({ json: { tilejson: '3.0.0',
        tiles: ['https://tiles.openfreemap.org/offline/{z}/{x}/{y}.pbf'], minzoom: 0, maxzoom: 14 } });
      return route.fulfill({ status: 204, body: '' });
    }
    const file = path.join(tileDir, key);
    if (!fs.existsSync(file)) {
      const { stdout } = await exec('curl', ['--compressed', '-fsSL', '--retry', '1', '--max-time', '20', url.href],
        { encoding: 'buffer', maxBuffer: 10_000_000 });
      fs.writeFileSync(file, stdout);
    }
    return route.fulfill({ headers: { 'access-control-allow-origin': '*' },
      contentType: url.pathname.endsWith('.pbf') ? 'application/x-protobuf' : 'application/json', body: fs.readFileSync(file) });
  });
  return { bytes: () => applicationBytes, release };
}

async function run(browser, size) {
  const { page, context, errors } = await setup(browser, size);
  const dir = path.join(cache, size, 'scenes');
  fs.mkdirSync(dir, { recursive: true });
  const layouts = [];
  async function shot(name) {
    await screenshot(page, path.join(dir, name + '.png'));
    const layout = await page.evaluate(() => {
      const root = document.documentElement;
      return { width: root.clientWidth, scrollWidth: root.scrollWidth, scrollY: Math.round(scrollY) };
    });
    layouts.push({ name, ...layout });
  }
  const records = await mockData(page);
  try {
    await page.clock.install({ time: new Date() });
    await visit(page);
    await page.waitForTimeout(900);
    await shot('00-arrival');
    const field = page.getByRole('combobox');
    await field.fill('100 Example');
    const option = page.getByRole('option').first();
    await option.waitFor();
    await field.press('ArrowDown');
    await shot('01-address');
    // Photograph the real initial camera frame before flyTo advances. A full-size
    // software compositor can otherwise spend the entire flight on a single capture.
    await page.clock.pauseAt(await page.evaluate(() => new Date(Date.now() + 1000)));
    await page.keyboard.press('Enter');
    const print = page.locator('#lot-map .lot-map-print');
    const deadline = Date.now() + 30000;
    while (!(await print.count()) && Date.now() < deadline) {
      await page.clock.runFor(16);
      await new Promise(resolve => setTimeout(resolve, 30));
    }
    assert.equal(await print.count(), 1, 'Expected the georeferenced valley print');
    await print.evaluate(img => img.decode());
    await page.clock.runFor(16);
    await shot('02-valley');
    await page.clock.resume();
    if (process.env.LIVE_MAP === '1') {
      await page.waitForFunction(() => {
        const canvas = document.querySelector('#lot-map canvas');
        return canvas?.style.opacity === '1' && Number(getComputedStyle(canvas).opacity) >= .999;
      }, null, { timeout: 25000 });
      // The availability of valley tiles can precede completion of flyTo. Wait until
      // the registered print has stopped moving before capturing the street.
      await page.evaluate(() => new Promise(resolve => {
        const print = document.querySelector('#lot-map .lot-map-print');
        let transform = print.style.transform, stillSince = performance.now();
        function frame(now) {
          if (print.style.transform !== transform) {
            transform = print.style.transform;
            stillSince = now;
          }
          if (now - stillSince >= 600) resolve();
          else requestAnimationFrame(frame);
        }
        requestAnimationFrame(frame);
      }));
    }
    await shot('02-flight');
    records.release();
    await page.waitForFunction(() => document.querySelector('#lot-map')?.dataset.handoffPx);
    const errorPx = await page.locator('#lot-map').getAttribute('data-handoff-px');
    assert(Number(errorPx) < 2, 'Map handoff ' + errorPx + ' px');
    const confirm = page.getByText('Is this your lot?', { exact: false }).first();
    await confirm.waitFor();
    await shot('04-choice');
    await page.getByRole('button', { name: /use this lot|confirm lot|yes,? this|keep this lot/i }).click();
    await page.waitForFunction(() => window.__lot?.state?.ready);
    await shot('05-adu');
    // A new fixture rebuild also exercises replacement of an existing scene.
    await page.evaluate(d => { void window.__lot.load(d) }, readLot('hillside'));
    await page.waitForTimeout(520);
    await shot('03-block');
    await load(page, readLot('typical'));
    await page.evaluate(() => window.__lot.view('top'));
    await page.waitForTimeout(850);
    await shot('06-play');
    await page.getByRole('button', { name: /get a free consultation/i }).click();
    await page.waitForTimeout(650);
    const dialog = page.locator('dialog[open]');
    await dialog.waitFor();
    const thumbnailBytes = await dialog.locator('img').evaluate(img => {
      if (!img.complete || !img.naturalWidth || !img.src.startsWith('data:image/png;base64,')) return 0;
      return atob(img.src.split(',')[1]).length;
    });
    assert(thumbnailBytes > 0 && thumbnailBytes <= 200 * 1024, 'Bounded PNG plan attachment');
    assert.match(await dialog.locator('textarea').inputValue(), /800 sq ft/);
    await shot('08-consultation');
    await dialog.getByRole('button', { name: 'Close consultation' }).click();
    await dialog.waitFor({ state: 'detached' });
    assert.match(await page.evaluate(() => document.activeElement.textContent), /Get a free consultation/);
    await visit(page);
    await page.getByRole('button', { name: /enter dimensions/i }).first().click();
    await page.locator('#lot-width').waitFor();
    await page.waitForTimeout(450);
    await shot('07-manual-input');
    await page.getByRole('button', { name: /draw my lot/i }).click();
    await page.waitForFunction(() => window.__lot?.state?.ready);
    await page.waitForTimeout(750);
    await shot('07-manual-lot');
    const report = { size, liveBasemap: process.env.LIVE_MAP === '1', handoffPx: Number(errorPx), mockResponseBytes: records.bytes(), thumbnailBytes, layouts, errors };
    fs.writeFileSync(path.join(dir, 'report.json'), JSON.stringify(report, null, 2));
    console.log(JSON.stringify(report));
    assert.deepEqual(errors, []);
    for (const frame of layouts) {
      assert(frame.scrollWidth <= frame.width + 1, frame.name + ' overflows the viewport by ' +
        (frame.scrollWidth - frame.width) + ' CSS px');
    }
  } finally { await context.close(); }
}
(async () => {
  const browser = await launch();
  try { for (const size of viewports) await run(browser, size); } finally { await browser.close(); }
})().catch(err => { console.error(err); process.exitCode = 1; });
