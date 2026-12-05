/** Catch an opaque black WebGL surface before the first render, including on lot replacement. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const sharp = require('sharp');
const { cache, launch, load, readLot, screenshot, setup, viewports, visit } = require('./browser.cjs');

async function run(browser, size) {
  const { page, context, errors } = await setup(browser, size);
  const dir = path.join(cache, size, 'first-paint');
  fs.mkdirSync(dir, { recursive: true });
  await page.addInitScript(() => {
    window.__lotAttachments = [];
    new MutationObserver(records => {
      for (const record of records) for (const node of record.addedNodes) {
        if (!(node instanceof HTMLCanvasElement) || !node.matches('.lp-model-canvas')) continue;
        // Mutation observers run after synchronous setup and before the next animation frame.
        const style = getComputedStyle(node);
        const hidden = style.visibility !== 'visible' || style.display === 'none' || +style.opacity === 0;
        const gl = node.getContext('webgl2');
        const pixel = new Uint8Array(4);
        gl.readPixels(Math.floor(gl.drawingBufferWidth / 2), Math.floor(gl.drawingBufferHeight / 2),
          1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
        window.__lotAttachments.push({ hidden, rgba: Array.from(pixel) });
      }
    }).observe(document, { subtree: true, childList: true });
  });
  const report = [];
  try {
    await visit(page);
    for (const name of ['typical', 'hillside']) {
      await load(page, readLot(name));
      const bounds = await page.locator('.lp-model-canvas').boundingBox();
      const file = path.join(dir, name + '.png');
      await screenshot(page, file);
      assert(bounds, 'Drawn model canvas is invisible');
      const stats = await sharp(file).extract({
        left: Math.round(bounds.x + bounds.width * .15), top: Math.round(bounds.y + bounds.height * .15),
        width: Math.round(bounds.width * .7), height: Math.round(bounds.height * .7),
      }).stats();
      const before = await page.evaluate(() => window.__lotAttachments.at(-1));
      assert(before, 'Did not observe model attachment');
      report.push({ name, before, mean: stats.channels[0].mean, stdev: stats.channels[0].stdev });
    }
    const attachments = await page.evaluate(() => window.__lotAttachments.length);
    assert.equal(attachments, report.length);
    fs.writeFileSync(path.join(dir, 'report.json'), JSON.stringify({ size, report, errors }, null, 2));
    console.log(size, JSON.stringify(report));
    for (const { name, before, mean, stdev } of report) {
      assert(before.hidden || before.rgba[3] === 0 || Math.max(...before.rgba.slice(0, 3)) > 32,
        name + ' exposes an opaque black drawing buffer before the first render');
      assert(mean > 50 && stdev > 7, name + ' has no visible model in the compositor capture');
    }
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
}
(async () => {
  const browser = await launch();
  try { for (const size of viewports) await run(browser, size); }
  finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
