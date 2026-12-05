/** Keep the chosen floor, its geometry and its labels together through a view change. */
const assert = require('node:assert/strict');
const path = require('node:path');
const playwright = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const engine = process.env.BROWSER || 'chromium';
const base = (process.env.BASE || 'http://127.0.0.1:4399') + '/design-your-adu/';
const fakeGPU = path.resolve(__dirname, '../fakegpu.js');

async function selectRadio(page, name, value) {
  // Use the real control and its change handler. Some panel sections are folded on phones.
  await page.locator('input[name="' + name + '"][value="' + value + '"]').evaluate(input => {
    for (let parent = input.parentElement; parent; parent = parent.parentElement) {
      if (parent instanceof HTMLDetailsElement) parent.open = true;
    }
    input.click();
  });
}

async function waitForPaper(page) {
  await page.waitForFunction(() => {
    const plan = document.querySelector('.st-plan');
    return !plan.hidden && !plan.getAnimations({ subtree: true }).length && Number(getComputedStyle(plan).opacity) === 1;
  });
}

async function checkProject(page, reducedMotion) {
  await page.goto(base + '?t=sb9&a=1400&lot=15000&l1=n&l2=d&v=plan&studio-debug');
  await page.waitForFunction(() => window.__studio);
  await page.getByRole('button', { name: 'New home', exact: true }).click();
  await waitForPaper(page);
  await selectRadio(page, 'lot1', 'attached');
  await page.waitForFunction(() => document.querySelector('[data-st-levels]').textContent.includes('Lot 1 ADU'));
  const selected = await page.locator('[data-st-tab][aria-pressed="true"]').textContent();
  assert.equal(selected, 'New home', 'Adding a preceding unit preserves the selected house');
  assert.match(await page.locator('.st-plan__paper:last-child .st-plan__foot').textContent(), /New home · 1,400 sq ft/);

  await page.getByRole('button', { name: 'Lot 1 ADU', exact: true }).click();
  await selectRadio(page, 'lot1', 'none');
  await page.waitForFunction(() => !document.querySelector('[data-st-levels]').textContent.includes('Lot 1 ADU'));
  assert.equal(await page.locator('[data-st-tab][aria-pressed="true"]').textContent(), 'Site plan');

  await selectRadio(page, 'st-view', 'in');
  await page.waitForFunction(() => window.__studio?.stage?.frames && !__studio.stage.revealPending && document.querySelector('.st-plan').hidden);
  await page.evaluate(() => {
    const stage = __studio.stage;
    stage.request = () => {};
    window.priorRooms = stage.tags.filter(tag => tag.el.textContent.includes('Bedroom'))
      .map(tag => ({ tag, point: tag.p.clone() }));
  });
  await selectRadio(page, 'lot1', 'attached');
  await page.waitForFunction(() => __studio.stage.tags.filter(tag => tag.el.textContent.includes('Bedroom')).length > window.priorRooms.length);
  const distances = await page.evaluate(() => {
    const stage = __studio.stage;
    return window.priorRooms.map(({ tag, point }) => {
      const move = stage.transition?.labels.find(label => label.tag === tag);
      return stage.tags.includes(tag) ? (move?.to || tag.p).distanceTo(point) : Infinity;
    });
  });
  assert.ok(distances.length >= 3);
  assert.ok(distances.every(distance => distance < .001), 'Existing rooms keep their pins when another unit appears');
  await page.evaluate(() => { delete __studio.stage.request; __studio.stage.request(); });
  console.log('PASS project drawing selection and cutaway label ownership, ' + reducedMotion);
}

async function checkViewReversal(page, reducedMotion) {
  await page.goto(base + '?a=1200&ba=2&s=2&v=in&studio-debug');
  await page.waitForFunction(() => window.__studio?.stage?.frames && !__studio.stage.revealPending);
  await page.locator('[data-st-tab="1"]').click();
  await page.waitForFunction(() => !__studio.stage.transition && __studio.stage.tags.some(tag => tag.el.textContent === 'Loft'));

  await selectRadio(page, 'st-view', 'plan');
  await waitForPaper(page);
  await selectRadio(page, 'type', 'above');
  await page.waitForFunction(() => document.querySelector('.st-plan__paper:last-child .st-plan__foot')?.textContent.includes('above'));
  await selectRadio(page, 'st-view', 'out');
  await page.waitForFunction(() => !__studio.stage.inside && !document.querySelector('.st-plan').hidden);
  const scene = await page.evaluate(() => ({
    cutParts: __studio.stage.geometry.states.filter(part => part.key.includes('/interior')).length,
    oldLabels: [...__studio.stage.retiring.keys()].map(tag => tag.el.textContent),
    pose: !!__studio.stage.transition,
  }));
  assert.deepEqual(scene, { cutParts: 0, oldLabels: [], pose: false }, 'The paper reveals the requested exterior from its first frame');

  await selectRadio(page, 'st-view', 'plan');
  await selectRadio(page, 'st-view', 'in');
  await page.waitForFunction(() => __studio.stage.inside && document.querySelector('.st-plan').hidden && !__studio.stage.transition);
  assert.equal(await page.locator('input[name="st-view"]:checked').inputValue(), 'in');
  console.log('PASS upper-floor plan to a different exterior and rapid view reversal, ' + reducedMotion);
}

async function checkProjectFloor(page) {
  await page.goto(base + '?t=sb9&a=1400&s=2&ba=2&lot=15000&l1=n&l2=d&v=plan&studio-debug');
  await page.waitForFunction(() => window.__studio);
  await page.getByRole('button', { name: 'Home · Floor 2' }).click();
  await selectRadio(page, 'st-view', 'in');
  await page.waitForFunction(() => window.__studio?.stage?.frames && !__studio.stage.revealPending);
  assert.equal(await page.locator('[data-st-tab][aria-pressed="true"]').textContent(), 'Upper floor');
  await page.getByRole('button', { name: 'Ground floor' }).click();
  await selectRadio(page, 'st-view', 'plan');
  await waitForPaper(page);
  assert.equal(await page.locator('[data-st-tab][aria-pressed="true"]').textContent(), 'Home · Floor 1');
  console.log('PASS upper-floor plan and cutaway selection round trip');
}

async function checkColdPlan(page) {
  // Hold the lazy renderer module so the first Outside click precedes any 3D frame.
  let releaseModule;
  const hold = new Promise(resolve => { releaseModule = resolve; });
  const moduleURL = /\/full(?:\.[\w-]+)?\.(?:js|ts)(?:\?|$)/;
  await page.route(moduleURL, async route => { await hold; await route.continue(); });
  try {
    await page.goto(base + '?a=1200&v=plan&studio-debug');
    await page.waitForFunction(() => window.__studio);
    await selectRadio(page, 'st-view', 'out');
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    const covered = await page.locator('.st-plan').evaluate(plan => !plan.hidden &&
      !plan.getAnimations().length && Number(getComputedStyle(plan).opacity) === 1);
    assert.ok(covered, 'The plan remains fully visible until the first 3D frame is ready');
  } finally {
    releaseModule();
  }
  await page.waitForFunction(() => window.__studio?.stage?.frames && !__studio.stage.revealPending && document.querySelector('.st-plan').hidden);
  await page.unroute(moduleURL);
}

(async () => {
  const browser = await playwright[engine].launch(engine === 'chromium'
    ? { args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] } : {});
  try {
    for (const reducedMotion of ['no-preference', 'reduce']) {
      const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, reducedMotion });
      if (engine === 'chromium') await context.addInitScript({ path: fakeGPU });
      const page = await context.newPage();
      await page.routeWebSocket(/.*/, () => {});
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      await checkProject(page, reducedMotion);
      await checkViewReversal(page, reducedMotion);
      await checkProjectFloor(page);
      await checkColdPlan(page);
      assert.deepEqual(errors, []);
      await context.close();
    }
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
