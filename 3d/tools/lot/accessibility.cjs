/** Audit nine interactive planner states. VP=matrix covers all supported viewport profiles.
 * AXE_PATH may point to a local axe.min.js when axe-core is installed outside this checkout.
 * OUT overrides the default 3d/.cache/lot/accessibility report directory. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { answerLead, cache, launch, load, readLot, setup, viewports, visit } = require('./browser.cjs');

const output = process.env.OUT || path.join(cache, 'accessibility');

async function checkViewport(browser, size, axePath) {
  const { page, context, errors } = await setup(browser, size);
  await answerLead(page);
  const results = [];
  async function audit(scene) {
    const result = await page.evaluate(async () => {
      const tags = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];
      const run = await window.axe.run(document, { runOnly: { type: 'tag', values: tags } });
      return {
        axeVersion: run.testEngine.version,
        passed: run.passes.length,
        incomplete: run.incomplete.map(rule => rule.id),
        violations: run.violations.map(rule => ({
          id: rule.id, impact: rule.impact, help: rule.helpUrl,
          nodes: rule.nodes.map(node => ({ selector: node.target, failure: node.failureSummary })),
        })),
      };
    });
    results.push({ size, scene, ...result });
    fs.writeFileSync(path.join(output, size + '.json'), JSON.stringify(results, null, 2));
    console.log(size, scene, result.violations.length, 'violations', result.violations.map(rule => rule.id).join(', '));
  }

  try {
    await visit(page);
    await page.waitForFunction(() => window.__lot?.load);
    await page.addScriptTag({ path: axePath });
    await audit('arrival');

    await page.locator('[data-lot-manual]').first().click();
    const draw = page.getByRole('button', { name: /draw my lot/i });
    await draw.waitFor();
    await audit('manual-form');
    await draw.click();
    await page.waitForFunction(() => window.__lot.state?.ready);
    await audit('manual-model');

    await load(page, readLot('large'));
    await page.getByText('Position and sunlight', { exact: true }).click();
    await page.locator('#lot-time').waitFor();
    await audit('detached-controls');
    await page.getByRole('button', { name: 'Convert my garage' }).click();
    await page.locator('#lot-conversion[aria-pressed=true]').waitFor();
    await audit('garage');

    await load(page, readLot('tight'));
    await audit('tight-fit');
    await page.getByRole('button', { name: 'Get a free consultation', exact: true }).click();
    const dialog = page.locator('dialog[open]');
    await dialog.waitFor();
    await audit('consultation');
    const submit = dialog.getByRole('button', { name: 'Send request' });
    await submit.click();
    await dialog.locator('[name=first_name][aria-invalid=true]').waitFor();
    await audit('validation');
    await dialog.locator('[name=first_name]').fill('Example');
    await dialog.locator('[name=last_name]').fill('Tester');
    await dialog.locator('[name=email]').fill('example@example.invalid');
    await submit.click();
    await dialog.getByRole('heading', { name: /Thank you, Example/ }).waitFor();
    // The shared receipt staggers its text. Measure its final foreground colors.
    await page.waitForFunction(() => {
      const words = document.querySelectorAll('.cs-done.is-in > :not(svg)');
      return words.length > 0 && Array.from(words).every(el => +getComputedStyle(el).opacity === 1);
    });
    await audit('receipt');

    assert.deepEqual(errors, []);
    return results.filter(result => result.violations.length);
  } finally {
    await context.close();
  }
}

(async () => {
  const axePath = process.env.AXE_PATH ? path.resolve(process.env.AXE_PATH) : require.resolve('axe-core/axe.min.js');
  fs.mkdirSync(output, { recursive: true });
  const browser = await launch();
  const failures = [];
  try {
    for (const size of viewports) failures.push(...await checkViewport(browser, size, axePath));
  } finally {
    await browser.close();
  }
  if (failures.length) {
    throw new Error('Accessibility violations in ' + failures.map(result => result.size + '/' + result.scene).join(', '));
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
