/** Resize a customized plan across CSS breakpoints, phone rotations and large desktop displays. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { launch, setup, visit, load, readLot, cache } = require('./browser.cjs');

const sizes = [
  '375x667', '412x915', '568x320', '740x360', '650x900', '651x900', '759x900', '760x900',
  '761x900', '820x1180', '834x1194', '850x519', '850x520', '850x521', '899x1100', '900x1100',
  '901x1100', '1023x768', '1024x1366', '1180x820', '1365x768', '1366x768', '1536x864',
  '1600x900', '2048x1152', '3440x1440', '3840x2160',
];

function readPlan() {
  const { size, stories, beds, pose } = window.__lot.state;
  return { size, stories, beds, pose };
}

async function checkSizes(browser) {
  const { page, context, errors } = await setup(browser, '1440x900', { reducedMotion: 'reduce' });
  try {
    await visit(page);
    await load(page, readLot('typical'));
    await page.locator('#lot-size').press('ArrowLeft');
    await page.locator('#lot-stories').selectOption('2');
    await page.locator('#lot-beds').selectOption('3');
    const plan = await page.evaluate(readPlan);
    assert.equal(plan.size, 790);
    assert.equal(plan.stories, 2);
    assert.equal(plan.beds, 3);
    const rows = [];
    for (const size of sizes) {
      const [width, height] = size.split('x').map(Number);
      await page.setViewportSize({ width, height });
      await page.waitForFunction(() => {
        const { camera, host } = window.__lot.stage;
        return Math.abs(camera.aspect - host.clientWidth / host.clientHeight) < .001;
      });
      const geometry = await page.evaluate(() => {
        const stage = window.__lot.stage.host.getBoundingClientRect();
        const panel = document.querySelector('#lot-panel').getBoundingClientRect();
        return {
          stage: [stage.x, stage.y, stage.width, stage.height],
          overflow: document.documentElement.scrollWidth - innerWidth,
          clipped: stage.top < -1 || stage.left < -1 || stage.right > innerWidth + 1 || stage.bottom > innerHeight + 1,
          panelVisible: Math.min(innerHeight, panel.bottom) - Math.max(0, panel.top),
        };
      });
      assert.equal(geometry.overflow, 0, size + ' document overflow');
      assert.equal(geometry.clipped, false, size + ' clipped model');
      assert(geometry.panelVisible >= 44, size + ' inspector must be reachable');
      assert.deepEqual(await page.evaluate(readPlan), plan, size + ' must preserve the customized plan');
      rows.push({ size, ...geometry, poseKept: true });
    }
    assert.deepEqual(errors, []);
    return { plan, rows, errors };
  } finally {
    await context.close();
  }
}

(async () => {
  const browser = await launch();
  try {
    const report = await checkSizes(browser);
    fs.mkdirSync(cache, { recursive: true });
    fs.writeFileSync(path.join(cache, 'breakpoints.json'), JSON.stringify(report, null, 2));
    console.log(report.rows.length + ' resized viewports preserved the customized plan and kept both surfaces visible');
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
