/** Exercise rotation endpoints and fitting-position recovery through the public editing panel. */
const assert = require('node:assert/strict');
const { base, launch, setup, viewports } = require('./browser.cjs');

async function check(browser, size) {
  const { page, context, errors } = await setup(browser, size, { reducedMotion: 'reduce' });
  try {
    await page.goto(base + '/adu-on-your-lot/');
    await page.locator('#lot-sample').click();
    await page.locator('[data-lot-rotate]:visible').waitFor();
    await page.getByText('Position and sunlight', { exact: true }).click();
    const rotation = page.getByRole('slider', { name: /Rotation/ });
    const area = page.getByRole('slider', { name: /Floor area/ });
    const verdict = page.locator('#lot-verdict');
    // Returning to the initial whole degree uses the slider's displayed precision.
    await rotation.press('ArrowLeft');
    await rotation.press('ArrowRight');
    await area.press('ArrowLeft');
    assert.equal(await area.inputValue(), '790');
    assert.equal(await verdict.textContent(), 'Fits');

    await rotation.press('Home');
    assert.equal(await rotation.inputValue(), '-180');
    assert.equal(await verdict.textContent(), 'Doesn’t fit as drawn');
    await rotation.press('End');
    assert.equal(await rotation.inputValue(), '180', 'End must leave the rotation thumb at its maximum');
    await rotation.press('ArrowLeft');
    assert.equal(await rotation.inputValue(), '179');

    await page.getByRole('button', { name: 'Find a fitting position' }).click({ timeout: 8000 });
    await page.waitForFunction(() => document.querySelector('#lot-verdict')?.textContent === 'Fits');
    assert.equal(await area.inputValue(), '790', 'Moving the ADU must preserve the selected floor area');
    assert.equal(await page.evaluate(() => window.__lot === undefined), true);
    assert.deepEqual(errors, []);
    console.log(size, 'rotation endpoints, alternate placement and unchanged area passed');
  } finally {
    await context.close();
  }
}

(async () => {
  const browser = await launch();
  try { for (const size of viewports) await check(browser, size); }
  finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
