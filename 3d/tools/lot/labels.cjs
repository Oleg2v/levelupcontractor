/** Project the drawn ADU independently of the label layout. Reproduces the short landscape roof overlap. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { launch, setup, visit, load, readLot, screenshot, cache } = require('./browser.cjs');

function labelGaps() {
  const { stage } = window.__lot;
  const canvas = stage.renderer.domElement.getBoundingClientRect();
  const pieces = stage.root.getObjectByProperty('isInstancedMesh', true);
  pieces.computeBoundingBox();
  const { min, max } = pieces.boundingBox;
  const point = min.clone();
  const xs = [], ys = [];
  for (const x of [min.x, max.x]) for (const y of [min.y, max.y]) for (const z of [min.z, max.z]) {
    point.set(x, y, z).applyMatrix4(pieces.matrixWorld).project(stage.camera);
    xs.push(canvas.left + (point.x + 1) * canvas.width / 2);
    ys.push(canvas.top + (1 - point.y) * canvas.height / 2);
  }
  const left = Math.min(...xs), right = Math.max(...xs);
  const top = Math.min(...ys), bottom = Math.max(...ys);
  return Array.from(stage.host.querySelectorAll('[data-lot-label]'))
    .filter(label => Number(getComputedStyle(label).opacity) >= .99)
    .map(label => {
      const box = label.getBoundingClientRect();
      const gap = Math.max(left - box.right, box.left - right, top - box.bottom, box.top - bottom);
      return { label: label.dataset.lotLabel, text: label.textContent, gap };
    });
}

(async () => {
  const browser = await launch();
  try {
    const lot = readLot('typical');
    lot.buildings.forEach(building => { building.height = null; building.ground = null; });
    const result = [];
    for (const size of ['844x390', '390x844', '1440x900']) {
      const { page, context, errors } = await setup(browser, size, { reducedMotion: 'reduce' });
      try {
        await visit(page);
        await load(page, lot);
        await page.waitForFunction(() => ['.lp-house', '.lp-dimension'].every(selector =>
          Array.from(document.querySelectorAll(selector)).some(el => Number(getComputedStyle(el).opacity) >= .99)
        ));
        const gaps = await page.evaluate(labelGaps);
        assert.deepEqual(gaps.map(item => item.label).sort(),
          ['dimension', 'dimension', 'dimension', 'house', 'setback'],
          'All five annotations on the missing-height fixture must remain readable');
        const dir = path.join(cache, size, 'labels');
        fs.mkdirSync(dir, { recursive: true });
        await screenshot(page, path.join(dir, 'unknown-height.png'));
        for (const item of gaps) assert(item.gap >= -.5, item.text + ' covers the ADU by ' + -item.gap + ' px at ' + size);
        assert.deepEqual(errors, []);
        result.push({ size, gaps });
        console.log(size, gaps.length + ' visible labels, minimum separation', Math.min(...gaps.map(item => item.gap)).toFixed(1), 'CSS px');
      } finally { await context.close(); }
    }
    fs.writeFileSync(path.join(cache, 'labels.json'), JSON.stringify(result, null, 2));
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
