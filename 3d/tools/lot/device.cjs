/** Rotate a touch device during a real edit, then inspect the consultation and its local receipt. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { launch, setup, visit, load, readLot, cache, answerLead } = require('./browser.cjs');

async function turnHandle(page, context) {
  const handle = page.getByRole('button', { name: 'Turn the ADU' });
  await handle.tap({ trial: true });
  // Camera tweening, keyboard scrolling and the visual viewport must finish before hit testing.
  await handle.evaluate(el => new Promise((resolve, reject) => {
    let previous, consecutive = 0;
    const deadline = performance.now() + 15000;
    function check() {
      const { x, y } = el.getBoundingClientRect();
      consecutive = previous && Math.hypot(x - previous.x, y - previous.y) < .1 ? consecutive + 1 : 0;
      previous = { x, y };
      if (consecutive >= 5) return resolve();
      if (performance.now() >= deadline) return reject(new Error('The turn handle never settled'));
      requestAnimationFrame(check);
    }
    requestAnimationFrame(check);
  }));
  const rect = await handle.boundingBox();
  assert(rect, 'The handle must be visible');
  const start = { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
  const points = await page.evaluate(start => {
    const { stage, state: { pose } } = window.__lot;
    const [x, y] = stage.unproject(start.x, start.y);
    const r = stage.host.getBoundingClientRect();
    return [8, 16, 24, 32].map(angle => {
      const a = angle * Math.PI / 180, dx = x - pose.x, dy = y - pose.y;
      const p = stage.project(pose.x + dx * Math.cos(a) - dy * Math.sin(a),
        pose.y + dx * Math.sin(a) + dy * Math.cos(a), 0);
      return { x: r.x + p.x, y: r.y + p.y };
    });
  }, start);
  const cdp = await context.newCDPSession(page);
  const before = await page.evaluate(() => window.__lot.state.pose.rotation);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [start] });
  for (const point of points) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [point] });
  const turning = await page.evaluate(() => window.__lot.state.pose.rotation);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await cdp.detach();
  assert(Math.abs(turning - before) > 10, 'Touch must turn the proposed ADU');
}

async function testDevice(browser, size, rotated, dpr) {
  const { page, context, errors } = await setup(browser, size, {
    deviceScaleFactor: dpr, hasTouch: true, isMobile: true, reducedMotion: 'reduce',
  });
  const sent = await answerLead(page);
  try {
    await visit(page);
    // This parcel has room for the 800 sq ft detached edit and a recorded garage.
    await load(page, readLot('large'));
    const sizeInput = page.locator('#lot-size');
    await sizeInput.press('ArrowLeft');
    await page.locator('#lot-stories').selectOption('2');
    await page.locator('#lot-beds').selectOption('3');
    await page.getByText('Position and sunlight', { exact: true }).tap();
    await page.locator('#lot-time').press('Home');
    await page.locator('#lot-time').press('ArrowRight');
    await page.locator('#lot-top').tap();
    await page.waitForTimeout(450);
    await turnHandle(page, context);
    const plan = () => page.evaluate(() => {
      const s = window.__lot.state;
      return { size: s.size, stories: s.stories, beds: s.beds, pose: s.pose, time: s.time };
    });
    const before = await plan();
    assert.equal(before.size, 790);
    assert.equal(before.stories, 2);
    assert.equal(before.beds, 3);
    assert.equal(before.time, .005);
    const [width, height] = rotated.split('x').map(Number);
    await page.setViewportSize({ width, height });
    await page.waitForFunction(() => {
      const s = window.__lot.stage;
      return Math.abs(s.camera.aspect - s.host.clientWidth / s.host.clientHeight) < .002;
    });
    const after = await plan();
    assert.deepEqual(after, before, 'Device rotation must preserve the edit');
    await page.locator('#lot-conversion').tap();
    const conversion = await page.evaluate(() => window.__lot.state);
    assert.equal(conversion.type, 'conversion');
    assert(await sizeInput.isDisabled());
    const studioLink = page.getByRole('link', { name: 'Design it in the Studio' });
    await studioLink.focus();
    const studioUrl = new URL(await studioLink.getAttribute('href'), page.url());
    assert.equal(studioUrl.pathname, '/design-your-adu/');
    assert.equal(studioUrl.searchParams.get('t'), 'conversion');
    await page.getByRole('button', { name: 'Get a free consultation' }).tap();
    const dialog = page.locator('dialog[open]');
    const lead = JSON.parse(await dialog.locator('[name=lot_plan]').inputValue());
    assert.equal(lead.adu.type, 'conversion');
    assert.equal(lead.adu.sqft, conversion.size);
    assert.equal(lead.adu.width, conversion.width);
    assert.equal(lead.adu.depth, conversion.depth);
    assert.deepEqual(lead.adu.position, { x: conversion.pose.x, y: conversion.pose.y });
    assert.deepEqual(lead.clearances, conversion.fit.clearances);
    assert.equal(lead.snapshot, await dialog.locator('img').getAttribute('src'));
    const pngBytes = Buffer.from(lead.snapshot.split(',')[1], 'base64').byteLength;
    assert(pngBytes > 1000 && pngBytes <= 200000);
    const submit = dialog.getByRole('button', { name: 'Send request' });
    await submit.tap();
    assert.equal(await page.locator(':focus').getAttribute('name'), 'first_name');
    await dialog.locator('[name=first_name]').fill('Example');
    await dialog.locator('[name=last_name]').fill('Tester');
    await dialog.locator('[name=email]').fill('example@example.invalid');
    await submit.tap();
    await dialog.getByRole('heading', { name: /Thank you, Example/ }).waitFor();
    assert.equal(sent.length, 1);
    assert.equal(sent[0].form, 'ADU lot planner');
    assert.match(sent[0].design, new RegExp('Plan: ' + conversion.size + ' sq ft garage conversion'));
    await page.keyboard.press('Escape');
    await dialog.waitFor({ state: 'detached' });
    assert.match(await page.locator(':focus').innerText(), /Get a free consultation/);
    assert.deepEqual(errors, []);
    return { size, rotated, dpr, pngBytes, consultation: 'sent to /api/lead', errors };
  } finally {
    await context.close();
  }
}

(async () => {
  const browser = await launch();
  try {
    const result = [];
    for (const [size, rotated, dpr] of [['390x844', '844x390', 3], ['768x1024', '1024x768', 2]]) {
      const row = await testDevice(browser, size, rotated, dpr);
      result.push(row);
      console.log(JSON.stringify(row));
    }
    fs.mkdirSync(cache, { recursive: true });
    fs.writeFileSync(path.join(cache, 'device.json'), JSON.stringify(result, null, 2));
  } finally {
    await browser.close();
  }
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
