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
  try {
    const page = await context.newPage();
    const full = route === '/design-your-adu/';
    await page.addInitScript(full => {
      const draw = WebGL2RenderingContext.prototype.drawElements;
      WebGL2RenderingContext.prototype.drawElements = function (...args) {
        const stage = (full ? window.__studio : window.__aduLite)?.stage;
        if (stage?.compiling && this.canvas.matches?.('.cfg-canvas')) window.drawDuringPreparation = true;
        if (!window.firstStudioDraw && stage && this.canvas.matches?.('.cfg-canvas')) {
          const keys = stage.geometry.states.map(shape => shape.key);
          window.firstStudioDraw = { time: performance.now(), parts: keys.length,
            houseOnly: stage.houseOnly, neighbor: keys.some(key => key.includes('neighbor-')) };
        }
        return draw.apply(this, args);
      };
    }, full);
    await page.goto(base + route + '?studio-debug', { waitUntil: 'load' });
    const canvas = page.locator(full ? '[data-st-canvas]' : '#design-your-adu canvas.cfg-canvas');
    const assets = () => page.evaluate(() => performance.getEntriesByType('resource')
      .filter(entry => /\.glb(?:$|\?)/.test(entry.name)).map(entry => ({ file: entry.name.split('/').pop(), start: entry.startTime })));
    if (!full) {
      // Pause 50 px before the canvas crosses into the viewport. This also exercises the old prefetch margin.
      await canvas.evaluate(el => {
        const top = el.getBoundingClientRect().top + scrollY - innerHeight - 50;
        if (window.__lenis) window.__lenis.scrollTo(top, { immediate: true, force: true });
        else window.scrollTo(0, top);
      });
      await page.waitForTimeout(1400);
      assert.ok(await canvas.evaluate(el => el.getBoundingClientRect().top > innerHeight));
      assert.deepEqual(await assets(), []);
    }
    const gate = await page.evaluate(() => performance.now());
    if (!full) await canvas.scrollIntoViewIfNeeded();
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
  } finally {
    await context.close();
  }
}

(async () => {
  checkModels();
  const browser = await chromium.launch({ args: ['--enable-gpu', '--ignore-gpu-blocklist'] });
  try {
    for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
      for (const route of ['/', '/design-your-adu/']) await checkPage(browser, route, viewport);
    }
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
