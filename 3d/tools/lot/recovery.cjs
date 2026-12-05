/** Public UI regression suite for County outages, incomplete records and consultation privacy.
 * All County responses are simulated from anonymized fixtures. Other external requests are blocked. */
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { launch, setup, screenshot, readLot, base, cache, viewports } = require('./browser.cjs');

const anonId = '0000000573';
const anonAddress = '573 Example Orchard Way';
const privateEmail = 'planner-example@example.invalid';
const sources = new Set(['geocode.gis.lacounty.gov', 'services.arcgis.com']);

function deferred() {
  let resolve;
  const promise = new Promise(done => { resolve = done; });
  return { promise, resolve };
}

async function run(browser, size) {
  const { page, context, errors } = await setup(browser, size);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const directory = path.join(process.env.EVIDENCE || cache, size, 'recovery');
  fs.mkdirSync(directory, { recursive: true });
  const report = { viewport: size, assertions: [], screens: [], thumbnailBytes: 0 };
  const passed = name => { report.assertions.push(name); console.log(size, name); };
  const shot = async name => { await screenshot(page, path.join(directory, name + '.png')); report.screens.push(name); };
  const f = readLot('typical'), field = page.getByRole('combobox');
  const heldAddress = deferred(), heldBuildings = deferred(), replacedBuildings = deferred(), flightBuildings = deferred();
  const dismissedSuggestions = deferred(), staleGeocode = deferred();
  let nearbyQueries = 0, roadQueries = 0;
  let scenario = '', countyCalls = 0, tileRequests = 0, lookupActive = true;
  const leakedRequests = [], unexpectedWrites = [];
  page.on('request', request => {
    const u = new URL(request.url());
    if (!/^https?:$/.test(u.protocol)) return;
    if (sources.has(u.hostname) && lookupActive) return;
    const text = decodeURIComponent(request.url().replaceAll('+', ' ')) + (request.postData() || '');
    if ([anonId, anonAddress, privateEmail].some(value => text.includes(value))) leakedRequests.push(u.pathname);
    if (!['GET','HEAD'].includes(request.method())) unexpectedWrites.push(u.pathname);
  });
  await page.addInitScript(() => { window.dataLayer = []; window.canceledLotQueries = [];
    const fetcher = window.fetch;
    window.fetch = function(input, options) {
      const url = new URL(String(input),location.href);
      if (url.hostname.endsWith('lacounty.gov') || url.hostname === 'services.arcgis.com') {
        options?.signal?.addEventListener('abort', () => window.canceledLotQueries.push(url.pathname + '?' + url.searchParams.get('text')), {once:true});
      }
      return fetcher.call(this, input, options);
    };
  });
  await page.route('https://tiles.openfreemap.org/**', route => {
    tileRequests++;
    const path = new URL(route.request().url()).pathname;
    return path === '/planet'
      ? route.fulfill({json:{tilejson:'3.0.0',tiles:['https://tiles.openfreemap.org/offline/{z}/{x}/{y}.pbf'],minzoom:0,maxzoom:14}})
      : route.fulfill({status:204,body:''});
  });
  await page.route('https://geocode.gis.lacounty.gov/**', async route => {
    countyCalls++;
    const u = new URL(route.request().url());
    if (scenario === 'down') return route.fulfill({json: { error: { message: 'Service unavailable' } }});
    if (u.pathname.endsWith('/suggest')) {
      const term = u.searchParams.get('text');
      if (term === '151 Example Old') await heldAddress.promise;
      if (scenario === 'dismiss') await dismissedSuggestions.promise;
      return route.fulfill({ json: { suggestions: scenario === 'no-match' ? [] : [{text: term, magicKey:'test'}] } });
    }
    if (scenario === 'old-geocode') await staleGeocode.promise;
    return route.fulfill({ json: { candidates: scenario === 'no-match' ? [] : [
      { address: anonAddress, score: 100, location: {x:-118.5,y:34.2}, attributes:{Addr_type:['unknown-height','street-gap'].includes(scenario) ? 'StreetAddress' : 'PointAddress'} },
    ] } });
  });
  await page.route('https://services.arcgis.com/**', async route => {
    countyCalls++;
    const url = new URL(route.request().url()), q = url.searchParams;
    const features = items => route.fulfill({json:{features:items}});
    if (scenario === 'down' || scenario === 'parcel-down') return route.fulfill({json:{error:{message:'Layer unavailable'}}});
    if (!url.pathname.endsWith('/query')) return route.fulfill({json:{editingInfo:{dataLastEditDate:Date.UTC(2026,10,12)}}});
    assert(!q.get('outFields')?.includes('*'));
    if (url.pathname.includes('Building_Outlines')) {
      if (scenario === 'buildings-down') return route.fulfill({json:{error:{message:'Footprints unavailable'}}});
      if (scenario === 'slow') await heldBuildings.promise;
      if (scenario === 'replace') await replacedBuildings.promise;
      if (scenario === 'flight') await flightBuildings.promise;
      return features(scenario === 'empty' ? [] : f.buildings.map(b => ({
        attributes: {HEIGHT:scenario === 'unknown-height' ? null : b.height, ELEV:null}, geometry:{rings:[b.ring]},
      })));
    }
    if (url.pathname.includes('ROAD_LINES')) {
      roadQueries++;
      if (scenario === 'roads-down') return route.fulfill({json:{error:{message:'Road lines unavailable'}}});
      return features([]);
    }
    if (q.get('outSR') === '4326' || q.get('where')?.includes('SitusHouseNo')) return features([]);
    if (q.get('outFields') === 'AIN') return features(f.neighbors.map((r,i) => ({attributes:{AIN:String(i+1000).padStart(10,'0')},geometry:{rings:[r]}})));
    if (scenario === 'no-parcel') return features([]);
    if (scenario === 'point-gap' || scenario === 'street-gap') {
      if (!q.has('distance')) return features([]);
      nearbyQueries++;
    }
    return features([{attributes:{ AIN:anonId, SitusFullAddress:anonAddress, TaxRateCity:'LOS ANGELES', SQFTmain1:f.lot.house.sqft, YearBuilt1:f.lot.house.yearBuilt,
      UseDescription:'Single',CENTER_X:0,CENTER_Y:0,CENTER_LAT:34.2,CENTER_LON:-118.5 },geometry:{rings:f.lot.rings}}]);
  });
  const visit = async value => {
    scenario=value;
    await page.goto(base + '/adu-on-your-lot/',{waitUntil:'load'});
    await field.waitFor();
  };
  async function lookup() {
    await field.fill(anonAddress);
    await page.getByRole('option').first().waitFor();
    await field.press('ArrowDown');
    const submitted = Date.now();
    await field.press('Enter');
    return submitted;
  }
  const status = text => page.waitForFunction(needle => document.querySelector('#lot-status')?.textContent.includes(needle), text);
  const ready = () => page.waitForFunction(() => document.querySelector('#lot-lead button')?.disabled === false);
  try {
    await visit('no-match');
    const before = countyCalls;
    await field.fill('101 Example Oak Way, Simi Valley CA 93063'); await status('Ventura County');
    assert.equal(before, countyCalls);
    await field.fill('No address record'); await status('wasn’t found'); await field.press('Enter'); await status('wasn’t found');
    passed('Ventura stays local; empty County suggestion and geocoder response show manual entry');

    await visit('canceled');
    const pending = page.waitForRequest(req => req.url().includes('151+Example+Old'));
    await field.fill('151 Example Old'); await pending;
    await field.fill('252 Example New');
    await page.waitForFunction(() => window.canceledLotQueries.some(q => q.endsWith('?151 Example Old')));
    await page.getByRole('option',{name:'252 Example New'}).waitFor();
    heldAddress.resolve(); await page.waitForTimeout(200);
    assert.equal(await page.getByRole('option').count(),1);
    assert.equal(await page.getByRole('option').textContent(),'252 Example New');
    await field.press('Escape'); assert.equal(await field.getAttribute('aria-expanded'),'false');
    passed('Aborted older suggestion cannot replace newer results; Escape closes combobox');

    await visit('dismiss');
    for (const method of ['Tab', 'Pointer']) {
      const term = '450 Example ' + method;
      const started = page.waitForRequest(req => new URL(req.url()).searchParams.get('text') === term);
      await field.fill(term); await started;
      if (method === 'Tab') await field.press('Tab');
      else await page.getByRole('heading', {level:1}).click();
      await page.waitForFunction(prefix => window.canceledLotQueries.some(q => q.endsWith('?' + prefix)), term);
    }
    dismissedSuggestions.resolve();
    assert.equal(await field.getAttribute('aria-expanded'), 'false');
    assert.equal(await page.locator('#lot-search').getAttribute('aria-busy'), null);
    passed('Tab and outside click cancel pending suggestions and leave the list dismissed');

    await visit('down'); await field.fill('351 Example Down'); await status('unavailable');
    await shot('county-down');
    passed('Unavailable geocoder and assessor expose a recoverable help message');
    await visit('no-parcel'); await lookup();
    await page.waitForFunction(() => document.querySelector('#lot-planner').dataset.mode === 'arrival' && /wasn’t found|unavailable/.test(document.querySelector('#lot-status').textContent));
    await visit('parcel-down'); await lookup(); await status('unavailable');
    passed('Missing parcel and failed parcel service both return to address entry');

    await visit('point-gap'); await lookup(); await status('wasn’t found');
    assert.equal(nearbyQueries,0);
    assert(await page.locator('.lot-arrival').isVisible());
    await visit('street-gap'); await lookup();
    const confirm = page.getByRole('button',{name:'Yes, use this lot'});
    await confirm.waitFor();
    assert.equal(await page.locator('#lot-lead button:enabled').count(),0);
    await confirm.click(); await ready();
    assert.equal(nearbyQueries,1);
    passed('An address point in a parcel gap never borrows the neighbor; a street interpolation requires confirmation');

    await visit('roads-down'); await lookup(); await ready();
    assert.equal(await page.locator('#lot-area').textContent(),'6,500');
    const partialCount = roadQueries;
    await page.getByRole('button',{name:'Change lot',exact:true}).click();
    scenario = 'restored-roads';
    await lookup(); await ready();
    assert.equal(roadQueries,partialCount+1);
    await visit('buildings-down'); await lookup(); await status('unavailable');
    assert(await page.locator('.lot-arrival').isVisible());
    passed('A road-layer outage preserves the surveyed model and retries on the next lookup; missing footprint data still offers manual entry');

    await visit('old-geocode');
    const geocoding = page.waitForRequest(r => r.url().includes('/findAddressCandidates'));
    await lookup(); await geocoding;
    await page.getByRole('button',{name:'Explore a sample lot'}).click();
    await page.waitForFunction(() => window.canceledLotQueries.some(q=>q.includes('/findAddressCandidates')));
    staleGeocode.resolve(); await ready();
    assert.equal(await page.locator('#lot-title').textContent(),'Example parcel');
    assert.equal(await page.locator('#lot-area').textContent(),'7,168');
    passed('Selecting the sample while an address match is in flight keeps the sample parcel');

    await visit('replace');
    const inFlight = page.waitForRequest(r => r.url().includes('Building_Outlines'));
    await lookup(); await inFlight;
    await field.fill('601 Example Replacement');
    await page.getByRole('option',{name:'601 Example Replacement'}).waitFor();
    replacedBuildings.resolve(); await page.waitForTimeout(200);
    assert.equal(await page.getByRole('option').textContent(),'601 Example Replacement');
    passed('Address edit during a reduced-motion block lookup cancels its scene and preserves the newer search');

    await visit('slow');
    const start = await lookup();
    await status('taking longer');
    report.slowOptionMs = Date.now() - start;
    assert(report.slowOptionMs >= 5900, 'Give County requests six seconds before showing the slow response');
    await page.locator('#lot-status').waitFor();
    assert.equal(await page.locator('.lot-arrival').isVisible(), true);
    assert.equal(await page.locator('#lot-map canvas').count(), 0);
    assert.equal(tileRequests, 0);
    await shot('slow-records');
    await page.locator('.lot-entry-actions [data-lot-manual]').click();
    await page.locator('#lot-manual').waitFor();
    await page.waitForFunction(() => window.canceledLotQueries.some(q=>q.includes('Building_Outlines')));
    await page.locator('#lot-width').fill('50'); await page.locator('#lot-depth').fill('100'); await page.locator('#lot-house').fill('5300');
    await page.locator('#lot-manual button[type=submit]').click();
    assert.equal(await page.locator('#lot-house').evaluate(e=>e.validity.valid),false);
    await page.locator('#lot-house').fill('900'); await page.locator('#lot-manual button[type=submit]').click(); await ready();
    heldBuildings.resolve(); await page.waitForTimeout(200);
    assert.equal(await page.locator('#lot-title').textContent(),'Typical lot, not your records.');
    assert.equal(await page.locator('#lot-area').textContent(),'5,000');
    assert(await page.locator('#lot-record').isHidden());
    await shot('manual-after-timeout');
    await page.getByRole('button',{name:'Change lot',exact:true}).click();
    assert.equal(await page.locator('.lot-arrival').isVisible(),true);
    assert.equal(await field.evaluate(e=>e===document.activeElement),true);
    assert.equal(await page.locator('#lot-stage canvas').count(),0);
    passed('6-second recovery cancels the pending block; manual validation and the 5,000 sq ft model survive the late reply');

    await page.emulateMedia({reducedMotion:'no-preference'}); await visit('flight'); await lookup();
    const flightNote = page.locator('#lot-flight-status');
    await flightNote.getByText('County records are taking longer to arrive.').waitFor({timeout:18000});
    assert.equal(await flightNote.getAttribute('role'),'status');
    await shot('flight-slow-records');
    await flightNote.locator('[data-lot-manual]').click(); await page.locator('#lot-manual').waitFor();
    flightBuildings.resolve(); await page.waitForTimeout(200);
    assert.equal(await page.locator('#lot-manual').isVisible(),true);
    passed('Normal flight announces the slow County response in the visible status and offers manual entry');

    await page.emulateMedia({reducedMotion:'reduce'}); await visit('empty'); await lookup(); await ready();
    assert.match(await page.locator('#lot-record-note').textContent(), /shows no building/);
    assert.equal(await page.locator('.lot-confirm,#lot-conversion,.lp-house').count(),0);
    assert.equal(await page.locator('#lot-area').textContent(),'6,500');
    await shot('no-footprints');
    passed('Empty footprint survey keeps real lot facts, explains the gap, and omits garage conversion');

    await visit('unknown-height'); await lookup(); await confirm.click(); await ready();
    assert.equal(await page.locator('.lot-confirm').count(),0);
    assert.equal(await page.locator('#lot-title').textContent(),anonAddress);
    assert.match(await page.locator('#lot-record-note').textContent(),/14 ft/);
    if (!await page.evaluate(() => navigator.maxTouchPoints)) {
      // A viewport-only scan exercises the public hover interaction without accessing the renderer.
      const tip = await page.locator('.lp-model-canvas').evaluate(canvas => {
        const r = canvas.getBoundingClientRect();
        const tip = document.querySelector('.lp-height-tip');
        for (let row=1;row<20;row++) for(let col=1;col<20;col++) {
          const clientX=r.left+r.width*col/20, clientY=r.top+r.height*row/20;
          if (document.elementFromPoint(clientX,clientY)!==canvas) continue;
          canvas.dispatchEvent(new PointerEvent('pointermove',{clientX,clientY,pointerType:'mouse'}));
          if (!tip.hidden) return tip.textContent;
        }
      });
      assert.match(tip, /Height unavailable.*14 ft/);
    }
    await shot('unknown-height');
    passed('Street interpolation asks for confirmation; chosen lot remains active and missing-height assumption is visible');

    lookupActive=false;
    const preFormQueries = countyCalls;
    // A confirmed parcel without rear space can still carry an explicitly chosen plan.
    const manualPlacement = page.locator('#lot-manual-place');
    if (await manualPlacement.isVisible()) {
      await manualPlacement.click();
      await page.keyboard.press('Enter');
      await page.locator('[data-lot-rotate]:visible').waitFor();
    }
    const sizeControl = page.locator('#lot-size');
    const originalSize = Number(await sizeControl.inputValue());
    await sizeControl.focus();
    const step = originalSize > Number(await sizeControl.getAttribute('min')) ? -10 : 10;
    await page.keyboard.press(step < 0 ? 'ArrowLeft' : 'ArrowRight');
    const requestedSize = Number(await sizeControl.inputValue());
    assert.equal(requestedSize, originalSize + step);
    await page.getByRole('button',{name:'Get a free consultation',exact:true}).click();
    const dialog = page.locator('dialog[open]');
    await dialog.waitFor();
    const result = await dialog.evaluate(d => {
      const lead = JSON.parse(d.querySelector('input[name=lot_plan]').value);
      return { address:lead.address, ain:lead.ain, sqft:lead.adu.sqft, fits:lead.fits, area:lead.lotArea,
        snapshot: d.querySelector('img').src === lead.snapshot, png:lead.snapshot.startsWith('data:image/png;base64,iVBORw0KGgo'),
        bytes:atob(lead.snapshot.split(',')[1]).length, text:d.querySelector('textarea').value };
    });
    assert.equal(result.address,anonAddress); assert.equal(result.ain,anonId); assert.equal(result.area,6500); assert.equal(result.sqft,requestedSize);
    assert(result.png && result.snapshot && result.bytes <= 200000 && result.text.includes(anonAddress));
    report.thumbnailBytes=result.bytes;
    await dialog.locator('[data-cs-submit]').click();
    assert.equal(await dialog.locator('[name=first_name]').getAttribute('aria-invalid'),'true');
    await dialog.locator('[name=first_name]').fill('Example'); await dialog.locator('[name=last_name]').fill('Resident'); await dialog.locator('[name=email]').fill(privateEmail);
    await dialog.locator('[data-cs-submit]').click(); await dialog.locator('[data-cs-done]').waitFor();
    assert.match(await dialog.locator('[data-cs-done]').innerText(),/doesn’t send anything yet/);
    await page.keyboard.press('Escape'); await dialog.waitFor({state:'detached'});
    assert.equal(await page.locator('#lot-lead button').evaluate(e=>e===document.activeElement),true);
    const traces = await page.evaluate(() => JSON.stringify({url:location.href,local:localStorage,session:sessionStorage,analytics:window.dataLayer,studio:document.querySelector('#lot-lead a').href}));
    assert([anonId, anonAddress, privateEmail].every(token=>!traces.includes(token)));
    assert.equal(countyCalls,preFormQueries);
    assert.deepEqual(leakedRequests,[]);assert.deepEqual(unexpectedWrites,[]);assert.deepEqual(errors,[]);
    passed('Local consultation validation and demo success; matching PNG; zero sensitive URLs, analytics/storage traces or external writes');
  } finally {
    heldAddress.resolve();dismissedSuggestions.resolve();staleGeocode.resolve();heldBuildings.resolve();replacedBuildings.resolve();flightBuildings.resolve(); fs.writeFileSync(path.join(directory,'report.json'),JSON.stringify(report,null,2));await context.close();
  }
}

(async()=>{
  const browser=await launch();
  try { for(const size of viewports) await run(browser,size); } finally { await browser.close(); }
})().catch(err=>{console.error(err);process.exitCode=1;});
