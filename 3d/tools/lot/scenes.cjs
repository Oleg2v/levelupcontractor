/**
 * End-to-end review captures. County responses replay the anonymized tight parcel through the
 * public address field. LIVE_MAP=1 fetches public basemap tiles only. No homeowner data is sent.
 */
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { promisify } = require('node:util');
const { execFile } = require('node:child_process');
const { screenshot, cache, readLot, viewports, launch, setup, visit } = require('./browser.cjs');
const exec = promisify(execFile);
const label = '100 Example Avenue, Los Angeles';
const ain = '0000000001';
const lat = 34.196, lon = -118.548;

async function mockData(page) {
  const lot = readLot('tight'), house = lot.lot.house;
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
  const basemap = { cached: 0, downloaded: 0, unavailable: [], console: [] };
  const diagnostics = [];
  page.on('console', message => {
    if (message.type() !== 'error' || !basemap.unavailable.length) return;
    diagnostics.push((async () => {
      const args = await Promise.all(message.args().map(arg =>
        arg.evaluate(value => String(value?.url || value?.message || '')).catch(() => '')));
      const failed = basemap.unavailable.find(({url}) => message.location().url === url ||
        [message.text(), ...args].some(text => text.includes(url)));
      if (failed) basemap.console.push({text:message.text(), url:failed.url, status:failed.status});
    })());
  });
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
    if (fs.existsSync(file)) {
      basemap.cached++;
    } else {
      // Return the actual upstream status. An unavailable tile is a network outcome,
      // not a zero-length successful tile and not an unhandled error in the test harness.
      let stdout;
      try {
        ({ stdout } = await exec('curl', ['--compressed', '-sSL', '--max-time', '20',
          '--write-out', '%{http_code}', url.href], { encoding: 'buffer', maxBuffer: 10_000_000 }));
      } catch (error) {
        basemap.unavailable.push({url: url.href, status: null, transport: String(error.code)});
        return route.abort('failed');
      }
      const status = Number(stdout.subarray(-3).toString());
      const body = stdout.subarray(0, -3);
      if (status !== 200) {
        basemap.unavailable.push({url: url.href, status});
        return route.fulfill({status, headers: {'access-control-allow-origin':'*'}, body});
      }
      basemap.downloaded++;
      fs.writeFileSync(file, body);
    }
    return route.fulfill({ headers: { 'access-control-allow-origin': '*' },
      contentType: url.pathname.endsWith('.pbf') ? 'application/x-protobuf' : 'application/json', body: fs.readFileSync(file) });
  });
  return { bytes: () => applicationBytes, release, basemap, diagnostics };
}

async function run(browser, size) {
  const primary = await setup(browser, size);
  let page = primary.page, manual;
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
  // The capture clock deliberately stops and restarts RAF. Poll from the driver
  // so a saturated software compositor cannot strand a wait on a virtual frame.
  async function waitForPlacedModel() {
    const deadline = Date.now() + 90000;
    do {
      if (await page.evaluate(() => window.__lot?.state?.ready)) return;
      await new Promise(resolve => setTimeout(resolve, 120));
    } while (Date.now() < deadline);
    throw new Error('Timed out waiting for the placed model');
  }
  const records = await mockData(page);
  try {
    await page.clock.install({ time: new Date() });
    await visit(page);
    await page.locator('.lot-plate img').evaluate(async image => {
      await image.decode();
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    });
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
    const atlas = await print.evaluate(img => {
      const image = img.getBoundingClientRect();
      const host = img.closest('#lot-map').getBoundingClientRect();
      const drawing = img.closest('.lot-drawing').getBoundingClientRect();
      const mercatorY = lat => -Math.log(Math.tan(Math.PI/4 + lat*Math.PI/360)) / (2*Math.PI);
      const dy = mercatorY(33.94) - mercatorY(34.51);
      const centerX = image.left + image.width * (-118.47 + 118.98) / .98;
      const centerY = image.top + image.height * (mercatorY(34.205) - mercatorY(34.51)) / dy;
      return {
        uncovered:Math.max(image.left-host.left, host.right-image.right, image.top-host.top, host.bottom-image.bottom),
        centerError:Math.hypot(centerX-drawing.left-drawing.width/2, centerY-drawing.top-drawing.height/2),
        aspectError:Math.abs(image.width - image.height * (.98/360) / dy),
      };
    });
    assert(atlas.uncovered <= 1, 'The opening atlas must cover all edges before vector tiles arrive: ' + JSON.stringify(atlas));
    assert(atlas.centerError < 2 && atlas.aspectError < 2, 'The Valley center and Mercator scale must stay registered: ' + JSON.stringify(atlas));
    await page.clock.runFor(16);
    await shot('02-valley');
    await page.clock.resume();
    let streetLayer = 'georeferenced print';
    if (process.env.LIVE_MAP === '1') {
      // At zoom 16.3 the original 0.98-degree print spans over 100,000 CSS px.
      // Check the street camera independently from the availability of remote tiles.
      await page.waitForFunction(() => parseFloat(document.querySelector('.lot-map-print')?.style.width) > 100000,
        null, {timeout: 60000});
      const started = Date.now();
      let painted = false;
      do {
        painted = await page.evaluate(() => {
          const canvas = document.querySelector('#lot-map .maplibregl-canvas');
          return canvas?.style.opacity === '1' && Number(getComputedStyle(canvas).opacity) >= .999;
        });
        if (painted) break;
        await page.waitForTimeout(100);
      } while (Date.now() - started < (records.basemap.unavailable.length ? 700 : 25000));
      if (painted) {
        streetLayer = 'public vector tiles';
      } else {
        assert(records.basemap.unavailable.length, 'Public street tiles never appeared');
        // The real page receives the records while flying. Freeze at the destination so
        // the compositor can capture its registered County linework before the handoff.
        await page.clock.pauseAt(await page.evaluate(() => new Date(Date.now() + 1000)));
        records.release();
        const ink = page.locator('.lot-map-ink');
        const deadline = Date.now() + 30000;
        while (!(await ink.count()) && Date.now() < deadline) {
          await page.clock.runFor(16);
          await new Promise(resolve => setTimeout(resolve, 40));
        }
        assert.equal(await ink.count(), 1, 'Recorded street outlines missing during the tile outage');
        await page.clock.runFor(16);
        streetLayer = 'County parcel and building outlines';
      }
    }
    await shot('02-flight');
    records.release();
    if (streetLayer === 'County parcel and building outlines') await page.clock.resume();
    await page.locator('#lot-map[data-handoff-px]').waitFor({ state: 'attached', timeout: 90000 });
    const errorPx = await page.locator('#lot-map').getAttribute('data-handoff-px');
    assert(Number(errorPx) < 2, 'Map handoff ' + errorPx + ' px');
    const confirm = page.getByText('Is this your lot?', { exact: false }).first();
    await confirm.waitFor({timeout:60000});
    await shot('04-choice');
    const parcelChoice = page.locator('.lot-confirm select');
    const suggested = await parcelChoice.inputValue();
    await parcelChoice.press('ArrowDown');
    assert.notEqual(await parcelChoice.inputValue(), suggested);
    await shot('04-keyboard-neighbor');
    await parcelChoice.press('Home');
    assert.equal(await parcelChoice.inputValue(), suggested);
    await parcelChoice.press('Tab');
    await page.keyboard.press('Enter');
    await confirm.waitFor({ state: 'hidden' });
    await waitForPlacedModel();
    await shot('05-adu');
    await page.evaluate(() => window.__lot.view('top'));
    await page.waitForTimeout(850);
    await shot('06-play');
    const chosenSize = await page.evaluate(() => window.__lot.state.size);
    await page.getByRole('button', { name: /get a free consultation/i }).click();
    await page.waitForTimeout(650);
    const dialog = page.locator('dialog[open]');
    await dialog.waitFor();
    const thumbnailBytes = await dialog.locator('img').evaluate(img => {
      if (!img.complete || !img.naturalWidth || !img.src.startsWith('data:image/png;base64,')) return 0;
      return atob(img.src.split(',')[1]).length;
    });
    assert(thumbnailBytes > 0 && thumbnailBytes <= 200 * 1024, 'Bounded PNG plan attachment');
    assert((await dialog.locator('textarea').inputValue()).includes(chosenSize + ' sq ft'));
    assert.equal(JSON.parse(await dialog.locator('[name=lot_plan]').inputValue()).adu.sqft, chosenSize);
    await shot('08-consultation');
    await dialog.getByRole('button', { name: 'Close consultation' }).click();
    await dialog.waitFor({ state: 'detached' });
    assert.match(await page.evaluate(() => document.activeElement.textContent), /Get a free consultation/);
    // Photograph the wall rise at the same animation time on hardware and software GL.
    await page.clock.pauseAt(await page.evaluate(() => new Date(Date.now() + 1000)));
    await page.evaluate(d => window.__lot.load(d), readLot('hillside'));
    const frameAtMount = await page.evaluate(() => window.__lot.stage.renderer.info.render.frame);
    await page.clock.fastForward(800);
    await page.clock.runFor(32);
    const frameAtCapture = await page.evaluate(() => window.__lot.stage.renderer.info.render.frame);
    assert(frameAtCapture > frameAtMount, 'Construction did not render at the capture time');
    await shot('03-block');
    await page.clock.resume();
    // Manual entry is an independent public entry path. It does not need the
    // animation clock used to capture the flight and block construction.
    await primary.context.close();
    manual = await setup(browser, size);
    page = manual.page;
    await visit(page);
    await page.getByRole('button', { name: /enter dimensions/i }).first().click();
    await page.locator('#lot-width').waitFor();
    await page.waitForTimeout(450);
    await shot('07-manual-input');
    await page.getByRole('button', { name: /draw my lot/i }).click();
    await waitForPlacedModel();
    await page.waitForTimeout(750);
    await shot('07-manual-lot');
    await Promise.all(records.diagnostics);
    const unexpected = [...primary.errors, ...manual.errors];
    for (const message of records.basemap.console) {
      const index = unexpected.indexOf(message.text);
      if (index !== -1) unexpected.splice(index, 1);
    }
    const report = { size, streetLayer, basemap: records.basemap, liveBasemap: process.env.LIVE_MAP === '1', atlas, handoffPx: Number(errorPx), mockResponseBytes: records.bytes(), thumbnailBytes, layouts, errors: unexpected };
    fs.writeFileSync(path.join(dir, 'report.json'), JSON.stringify(report, null, 2));
    console.log(JSON.stringify(report));
    assert.deepEqual(unexpected, []);
    for (const frame of layouts) {
      assert(frame.scrollWidth <= frame.width + 1, frame.name + ' overflows the viewport by ' +
        (frame.scrollWidth - frame.width) + ' CSS px');
    }
  } finally {
    if (manual) await manual.context.close();
    if (!primary.page.isClosed()) await primary.context.close();
  }
}
module.exports = { mockData };

if (require.main === module) (async () => {
  const browser = await launch();
  try { for (const size of viewports) await run(browser, size); } finally { await browser.close(); }
})().catch(err => { console.error(err); process.exitCode = 1; });
