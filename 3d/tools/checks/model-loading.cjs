// Run against astro preview. Check compressed payloads and the boundary between a poster and a live Studio.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const base = process.env.BASE || 'http://127.0.0.1:4399';
const dir = path.resolve(__dirname, '../../../src/assets/studio/look');

function checkModels() {
  const names = fs.readdirSync(dir).filter(name => name.endsWith('.glb'));
  assert.ok(names.length);
  for (const name of names) {
    const bytes = fs.readFileSync(path.join(dir, name));
    assert.equal(bytes.toString('utf8', 0, 4), 'glTF');
    const doc = JSON.parse(bytes.toString('utf8', 20, 20 + bytes.readUInt32LE(12)));
    const required = doc.extensionsRequired || [];
    const compressed = doc.bufferViews.filter(view => view.extensions?.EXT_meshopt_compression);
    const draco = doc.meshes.flatMap(mesh => mesh.primitives).filter(p => p.extensions?.KHR_draco_mesh_compression);
    assert.ok((required.includes('EXT_meshopt_compression') && compressed.length) ||
      (required.includes('KHR_draco_mesh_compression') && draco.length), name + ' is missing compressed geometry');
    console.log(name, bytes.length, 'bytes,', compressed.length, 'meshopt buffer views,', draco.length, 'Draco primitives');
  }
}

async function checkPage(browser, route, viewport) {
  const context = await browser.newContext({ viewport });
  const page = await context.newPage();
  const full = route === '/design-your-adu/';
  const selector = full ? '[data-st-canvas]' : '#design-your-adu canvas.cfg-canvas';
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => {
    if (message.type() === 'error' || message.text().startsWith('[studio')) errors.push(message.text());
  });
  try {
    await page.addInitScript(full => {
      const proto = WebGL2RenderingContext.prototype;
      for (const method of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) {
        const draw = proto[method];
        proto[method] = function (...args) {
          const stage = (full ? window.__studio : window.__aduLite)?.stage;
          if (stage && this.canvas.matches?.('.cfg-canvas')) {
            if (stage.compiling) window.drawDuringPreparation = true;
            if (!window.firstStudioDraw) {
              const keys = stage.geometry.states.map(shape => shape.key);
              window.firstStudioDraw = { time: performance.now(), parts: keys.length,
                houseOnly: stage.houseOnly, neighbor: keys.some(key => key.includes('neighbor-')) };
            }
          }
          return draw.apply(this, args);
        };
      }
    }, full);
    await page.goto(base + route + '?studio-debug', { waitUntil: 'load' });
    const canvas = page.locator(selector);
    const viewer = page.locator('#design-your-adu [data-cfg-view]');
    const positionViewer = offset => page.waitForFunction(offset => {
      const top = document.querySelector('#design-your-adu [data-cfg-view]').getBoundingClientRect().top;
      const target = offset === 'outside' ? innerHeight + 50 : 60;
      if (Math.abs(top - target) <= 3) return true;
      const y = top + scrollY - target;
      if (window.__lenis) {
        window.__lenis.resize();
        window.__lenis.scrollTo(y, { immediate: true, force: true });
      } else window.scrollTo(0, y);
      return false;
    }, offset, { polling: 100, timeout: 15000 });
    const assets = () => page.evaluate(() => performance.getEntriesByType('resource')
      .filter(entry => /\.glb(?:$|\?)/.test(entry.name)).map(entry => ({ file: entry.name.split('/').pop(), start: entry.startTime })));
    if (!full) {
      // Pause 50 px before the viewer enters, then verify the visible poster does not start the models.
      await positionViewer('outside');
      await page.waitForTimeout(1400);
      assert.ok(await viewer.evaluate(el => el.getBoundingClientRect().top > innerHeight));
      assert.deepEqual(await assets(), []);
      await positionViewer('inside');
      await page.getByRole('button', { name: 'View in 3D', exact: true }).waitFor();
      assert.ok(await canvas.isHidden());
      assert.deepEqual(await assets(), []);
    }
    const gate = await page.evaluate(() => performance.now());
    if (!full) await page.getByRole('button', { name: 'View in 3D', exact: true }).click();
    assert.ok(await canvas.evaluate(el => {
      const r = el.getBoundingClientRect();
      return r.top < innerHeight && r.bottom > 0 && r.width > 0;
    }), 'Canvas did not enter the viewport');
    await page.waitForFunction(full => {
      const stage = (full ? window.__studio : window.__aduLite)?.stage;
      return stage?.frames && !stage.revealPending && (stage.lookTier === 'low' || ['ready', 'fallback'].includes(stage.lookState));
    }, full, { timeout: 90000 });
    const data = await assets();
    const stats = await page.evaluate(full => (full ? window.__studio : window.__aduLite).stage.stats(), full);
    const first = await page.evaluate(() => window.firstStudioDraw);
    assert.ok(first?.parts, 'Missing first Studio draw');
    assert.ok(!await page.evaluate(() => window.drawDuringPreparation), 'Studio drew during GPU preparation');
    if (full) assert.ok(first.houseOnly && !first.neighbor, 'First Studio frame should contain the house without neighbors');
    for (const asset of data) assert.ok(asset.start >= first.time, 'GLB before first house draw: ' + asset.file);
    if (stats.lookState === 'ready') assert.ok(data.length, 'Detailed garden should have fetched models');
    if (!full) for (const asset of data) assert.ok(asset.start >= gate, 'Early request for ' + asset.file);
    console.log(route, viewport.width, 'tier', stats.lookTier, 'look', stats.lookState, 'GLBs', data.length);
  } catch (error) {
    const state = await page.evaluate(({ full, selector }) => {
      const stage = (full ? window.__studio : window.__aduLite)?.stage;
      const canvas = document.querySelector(selector);
      return {
        bounds: canvas?.getBoundingClientRect().toJSON(), scrollY, innerHeight,
        viewer: canvas?.closest('.cfg-view')?.className, stats: stage?.stats(),
        compiling: stage?.compiling, revealPending: stage?.revealPending,
        firstDraw: window.firstStudioDraw, drawDuringPreparation: window.drawDuringPreparation,
      };
    }, { full, selector }).catch(() => null);
    console.error(route, viewport, JSON.stringify({ state, errors }));
    throw error;
  } finally {
    await context.close();
  }
}

(async () => {
  checkModels();
  const args = ['--enable-gpu', '--ignore-gpu-blocklist', '--use-gl=angle'];
  if (process.platform === 'win32') args.push('--use-angle=d3d11');
  const browser = await chromium.launch({ args });
  try {
    for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
      for (const route of ['/', '/design-your-adu/']) await checkPage(browser, route, viewport);
    }
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
