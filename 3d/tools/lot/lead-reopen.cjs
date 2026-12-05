/** Exercise the public consultation entry, its native dialog lifecycle and a real WebGL loss/restoration. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const sharp = require('sharp');
const { base, cache, launch, setup, viewports } = require('./browser.cjs');

async function attachment(dialog) {
  const record = JSON.parse(await dialog.locator('[name=lot_plan]').inputValue());
  assert.equal(await dialog.locator('img').getAttribute('src'), record.snapshot);
  const png = Buffer.from(record.snapshot.replace(/^data:image\/png;base64,/, ''), 'base64');
  assert(png.length <= 200000, 'Plan attachment exceeded its byte limit');
  assert((await sharp(png).stats()).channels[0].stdev > 8, 'Plan attachment contains no visible model');
  return { png, record, message: await dialog.locator('textarea').inputValue() };
}

async function verify(browser, size) {
  const { context, page, errors } = await setup(browser, size);
  try {
    await page.goto(base + '/adu-on-your-lot/');
    assert.equal(await page.evaluate(() => typeof window.__lot), 'undefined');
    await page.locator('#lot-sample').click();
    const consult = page.locator('#lot-lead button');
    const dialog = page.locator('dialog[open]');
    await page.waitForFunction(() => document.querySelector('#lot-lead button:enabled'));
    await consult.click();
    const initial = await attachment(dialog);
    assert.equal(initial.record.adu.sqft, 800);

    // A native dialog closes synchronously, but its close event can run after the next click.
    await dialog.locator('.lot-close').evaluate(close => {
      close.click();
      document.querySelector('#lot-lead button').click();
    });
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    assert.equal(await dialog.count(), 1, 'The old close event dismissed the replacement dialog');
    assert.equal(await page.locator('dialog.lot-dialog').count(), 1);
    await page.keyboard.press('Escape');
    await page.locator('dialog').waitFor({ state: 'detached' });

    await page.locator('#lot-size').press('ArrowLeft');
    await page.locator('#lot-beds').selectOption('3');
    await page.locator('#lot-angle').evaluate(el => {
      el.value = '72';
      el.dispatchEvent(new Event('input', { bubbles: true }));
    });
    // Open before even one frame of the story-height tween can run.
    await page.locator('#lot-stories').evaluate(el => {
      el.value = '2';
      el.dispatchEvent(new Event('input', { bubbles: true }));
      document.querySelector('#lot-lead button').click();
    });
    const latest = await attachment(dialog);
    assert.deepEqual([latest.record.adu.sqft, latest.record.adu.beds, latest.record.adu.stories, latest.record.adu.rotation],
      [790, 3, 2, 72]);
    assert.match(latest.message, /790 sq ft detached ADU/);
    assert(!initial.png.equals(latest.png), 'The edited plan retained its original picture');
    await page.keyboard.press('Escape');
    await page.locator('dialog').waitFor({ state: 'detached' });

    const menu = page.locator('[data-menu-toggle]');
    const header = page.locator('.nav__cta');
    const desktop = await header.isVisible();
    if (!desktop) await menu.click();
    const trigger = desktop ? header : page.locator('.menu__cta');
    await trigger.focus();
    await trigger.press('Enter');
    const reopened = await attachment(dialog);
    assert.deepEqual(reopened.record.adu, latest.record.adu);
    assert.deepEqual(reopened.record.clearances, latest.record.clearances);
    assert(reopened.png.equals(latest.png), 'The instant thumbnail differs from the settled plan');
    await dialog.locator('textarea').fill('A custom note for this first request.');
    await dialog.locator('[name=first_name]').fill('Sample');
    await dialog.locator('[name=last_name]').fill('Tester');
    await dialog.locator('[name=email]').fill('sample@example.invalid');
    await dialog.getByRole('button', { name: 'Send request' }).click();
    await dialog.getByRole('heading', { name: /Thank you, Sample/ }).waitFor();
    await dialog.getByRole('button', { name: 'Start over' }).click();
    assert.equal(await dialog.locator('textarea').inputValue(), latest.message);
    assert.deepEqual(JSON.parse(await dialog.locator('[name=lot_plan]').inputValue()), reopened.record);
    await page.keyboard.press('Escape');
    await page.locator('dialog').waitFor({ state: 'detached' });
    assert(await (desktop ? header : menu).evaluate(el => el === document.activeElement), 'Closing must return focus to the navigation trigger');

    // Use the browser's actual lost/restored events and framebuffer, without a debug model.
    const extension = await page.locator('#lot-adu').evaluateHandle(canvas =>
      canvas.getContext('webgl2').getExtension('WEBGL_lose_context'));
    await extension.evaluate(ext => ext.loseContext());
    const fallback = page.getByRole('link', { name: 'Request a consultation without a plan image' });
    await fallback.waitFor();
    assert.equal(await fallback.getAttribute('href'), '/contact-us/#contact');
    assert.equal(await consult.count(), 0);
    await fallback.focus();
    await extension.evaluate(ext => ext.restoreContext());
    await extension.dispose();
    await consult.waitFor();
    assert(await consult.evaluate(el => el === document.activeElement), 'GPU recovery must preserve keyboard focus');
    await consult.click();
    const restored = await attachment(dialog);
    assert(restored.png.equals(latest.png), 'Restoring the context must reproduce the edited plan image');
    assert.deepEqual(restored.record.adu, latest.record.adu);
    assert.deepEqual(restored.record.clearances, latest.record.clearances);
    const dir = path.join(cache, size, 'lead-reopen');
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'original.png'), initial.png);
    fs.writeFileSync(path.join(dir, 'edited.png'), latest.png);
    assert.deepEqual(errors, []);
    console.log(size, JSON.stringify({ initialBytes: initial.png.length, editedBytes: latest.png.length,
      restoredBytes: restored.png.length, repeatedImageIdentical: true, errors }));
  } finally {
    await context.close();
  }
}

(async () => {
  const browser = await launch();
  try {
    for (const size of viewports) await verify(browser, size);
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
