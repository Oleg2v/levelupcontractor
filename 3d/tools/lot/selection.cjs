/** Reduced-motion arrival and two consecutive neighborhood taps, with the first reply held.
 * Only the local planner and anonymized fixture geometry participate. */
const assert = require('node:assert/strict');
const { launch, setup, visit, readLot, viewports } = require('./browser.cjs');

async function tapNeighbor(page, avoid = '') {
  const target = await page.evaluate(avoid => {
    const { stage, data } = window.__lot;
    const canvas = stage.renderer.domElement;
    const rect = canvas.getBoundingClientRect();
    // Pick through the same projected canvas a homeowner can actually see and tap.
    for (let row = 2; row < 18; row++) for (let col = 2; col < 18; col++) {
      const x = rect.left + rect.width * col / 20, y = rect.top + rect.height * row / 20;
      if (document.elementFromPoint(x, y) !== canvas) continue;
      const ain = data.neighborAins[stage.pickLot(x, y)];
      if (!ain || ain === avoid) continue;
      const surrounded = [[-8,0],[8,0],[0,-8],[0,8]].every(([dx,dy]) =>
        document.elementFromPoint(x + dx,y + dy) === canvas && data.neighborAins[stage.pickLot(x + dx,y + dy)] === ain);
      if (surrounded) return { ain, x, y, touch: navigator.maxTouchPoints > 0 };
    }
  }, avoid);
  assert(target, 'A tappable neighbor must be visible in the viewport');
  if (target.touch) await page.touchscreen.tap(target.x, target.y);
  else await page.mouse.click(target.x, target.y);
  return target.ain;
}

async function test(browser, size) {
  const { page, context, errors } = await setup(browser, size);
  const initial = readLot('typical'), chosen = readLot('burbank');
  const original = '0000000001', label = 'Example site on the rotated grid';
  initial.neighborAins = initial.neighbors.map((_, i) => String(i + 2).padStart(10, '0'));
  Object.assign(initial, { ain: original, exact: false, address: 'Example street match', location: { lat: 34.2, lon: -118.5 } });
  const ids = [], mapRequests = [];
  let release, accept;
  const held = new Promise(resolve => { release = resolve; });
  const winner = new Promise(resolve => { accept = resolve; });
  page.on('request', r => { if (r.url().includes('tiles.openfreemap.org')) mapRequests.push(r.url()); });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript(() => {
    window.lotQA = { fades: [], aborted: [], heights: [] };
    const animate = Element.prototype.animate, fetcher = window.fetch;
    Element.prototype.animate = function(frames, timing) {
      if (this.matches('canvas.lp-model-canvas')) window.lotQA.fades.push({ frames, duration: timing.duration });
      return animate.call(this, frames, timing);
    };
    window.fetch = function(input, init) {
      const url = new URL(String(input), location.href);
      const ain = url.searchParams.get('where')?.match(/^AIN='(\d+)'$/)?.[1];
      if (ain && init?.signal) init.signal.addEventListener('abort', () => window.lotQA.aborted.push(ain), { once: true });
      return fetcher.call(this, input, init);
    };
    document.addEventListener('lot:ready', () => {
      const { stage } = window.__lot;
      const mass = stage.root.children.find(obj => obj.isMesh && obj.castShadow && !obj.isInstancedMesh);
      const position = mass.geometry.getAttribute('position');
      stage.onFrame(() => {
        if (window.lotQA.heights.length >= 8) return;
        let y = 0;
        for (let i = 0; i < position.count; i++) y += position.getY(i);
        window.lotQA.heights.push(y);
      });
    }, { once: true });
  });

  await page.route('https://services.arcgis.com/**', async route => {
    const { pathname, searchParams: q } = new URL(route.request().url());
    const features = features => route.fulfill({ json: { features } });
    if (!pathname.endsWith('/query')) return route.fulfill({ json: { editingInfo: { dataLastEditDate: Date.UTC(2026,10,12) } } });
    if (pathname.includes('Building_Outlines')) return features(chosen.buildings.map(b => ({
      attributes: { HEIGHT: b.height, ELEV: b.ground == null || b.height == null ? null : b.height + b.ground }, geometry: { rings: [b.ring] },
    })));
    if (pathname.includes('ROAD_LINES')) return features([]);
    if (q.get('outFields') === 'AIN') return features([]);
    const id = q.get('where').match(/^AIN='(\d{10})'$/)[1];
    ids.push(id);
    if (ids.length === 1) await held;
    else await winner;
    return features([{ attributes: {
      AIN: id, SitusFullAddress: label, TaxRateCity: chosen.lot.jurisdiction,
      SQFTmain1: chosen.lot.house.sqft, YearBuilt1: chosen.lot.house.yearBuilt, CENTER_X: 0, CENTER_Y: 0,
    }, geometry: { rings: chosen.lot.rings } }]);
  });

  try {
    await visit(page);
    await page.waitForFunction(() => window.__lot);
    await page.evaluate(lot => {
      document.dispatchEvent(new CustomEvent('lot:flight', { detail: {
        match: { label: lot.address, lat: lot.location.lat, lon: lot.location.lon, type: 'StreetAddress' },
        lot: Promise.resolve(lot),
      } }));
    }, initial);
    await page.waitForFunction(() => window.__lot.state.ready);
    assert.equal(await page.locator('#lot-map canvas').count(), 0, 'Reduced motion skips the map');
    assert.deepEqual(mapRequests, []);
    const observed = await page.evaluate(() => window.lotQA);
    assert.deepEqual(observed.fades[0], { frames: [{ opacity: 0 }, { opacity: 1 }], duration: 150 });
    assert(observed.heights.length >= 2 && observed.heights[0] !== 0 && new Set(observed.heights).size === 1, 'All frames have the completed block heights');
    assert.equal(await page.locator('.lot-confirm').count(), 1);
    const firstQuery = page.waitForRequest(r => r.url().includes('services.arcgis.com') && new URL(r.url()).searchParams.has('where'));
    const first = await tapNeighbor(page);
    const sent = new URL((await firstQuery).url());
    assert.equal(sent.searchParams.get('where'), "AIN='" + first + "'");
    // The camera must have actually drawn its final pose. A wall-clock timeout can
    // expire between software-rendered frames on a busy worker.
    await page.waitForFunction(ain => {
      const { stage, data } = window.__lot, rect = stage.renderer.domElement.getBoundingClientRect();
      const cx = rect.left + rect.width / 2, cy = rect.top + rect.height / 2;
      return data.neighborAins[stage.pickLot(cx, cy)] === ain;
    }, first);
    await page.evaluate(() => new Promise(resolve => {
      const controls = window.__lot.stage.controls;
      let previous = controls.target.clone(), still = 0;
      function frame() {
        if (previous.distanceToSquared(controls.target) < 1e-8) still++;
        else still = 0;
        previous.copy(controls.target);
        if (still >= 3) resolve();
        else requestAnimationFrame(frame);
      }
      requestAnimationFrame(frame);
    }));
    const second = await tapNeighbor(page, first);
    assert.notEqual(first, second);
    // Both network replies are still withheld. Only the second tap could cancel the first.
    await page.waitForFunction(ain => window.lotQA.aborted.includes(ain), first);
    accept();
    await page.waitForFunction(ain => window.__lot.data?.ain === ain && window.__lot.state.ready, second);
    release();
    await page.waitForTimeout(350);
    assert.deepEqual(ids, [first, second]);
    assert.equal(await page.locator('.lot-confirm').count(), 0);
    assert.equal(await page.locator('#lot-title').textContent(), label);
    assert.equal(await page.locator('#lot-area').textContent(), chosen.lot.area.toLocaleString('en-US'));
    assert.equal(await page.locator('#lot-year').textContent(), String(chosen.lot.house.yearBuilt));
    assert.equal(await page.locator('#lot-permit').textContent(), 'City of Burbank');
    // The largest rear fit can fill its pocket. Leave space for a one-foot move
    // by choosing a smaller two-story footprint through the public controls.
    await page.locator('#lot-stories').selectOption('2');
    await page.waitForFunction(() => window.__lot.state.stories === 2 && window.__lot.state.fit.fits);
    await page.locator('#lot-size').focus();
    await page.keyboard.press('Home');
    await page.waitForFunction(() => window.__lot.state.size === 400 && window.__lot.state.fit.fits);
    const start = await page.evaluate(() => window.__lot.state.pose);
    await page.locator('#lot-adu').focus();
    for (const key of ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']) {
      await page.keyboard.press(key);
      await page.waitForTimeout(200);
      const result = await page.evaluate(() => window.__lot.state);
      if (result.fit.fits && Math.hypot(result.pose.x - start.x, result.pose.y - start.y) >= .99) {
        assert.deepEqual(errors, []);
        console.log(size, '150 ms fade; fixed building heights; no map; latest parcel selected; older request canceled; 1 ft keyboard edit');
        return;
      }
    }
    throw new Error('The selected ADU must respond to keyboard placement in reduced motion.');
  } finally { release(); accept(); await context.close(); }
}

(async () => {
  const browser = await launch();
  try { for (const size of viewports) await test(browser, size); } finally { await browser.close(); }
})().catch(err => { console.error(err); process.exitCode = 1; });
