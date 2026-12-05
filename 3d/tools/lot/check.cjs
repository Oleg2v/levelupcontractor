/** Fixture acceptance checks and review captures. BASE defaults to the production preview. */
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { screenshot, cache, readLot, viewports, launch, setup, visit, load } = require('./browser.cjs');

const names = ['typical', 'narrow', 'pie', 'corner', 'tight', 'hillside', 'large', 'burbank'];
async function readState(page) {
  return page.evaluate(() => {
    const { state, stage } = window.__lot;
    const text = document.body.innerText;
    const labels = [...stage.host.querySelectorAll('[data-lot-label]')].filter(el => {
      const style = getComputedStyle(el);
      return el.getClientRects().length && style.visibility !== 'hidden' && Number(style.opacity) > .5;
    }).map(el => ({ text: el.textContent, rect: el.getBoundingClientRect().toJSON() }));
    return { pose: state.pose, fit: state.fit, size: state.size, text, labels,
      authority: document.querySelector('#lot-permit').textContent,
      source: document.querySelector('#lot-source').textContent,
      live: document.querySelector('#lot-live').textContent, calls: stage.renderer.info.render.calls };
  });
}

async function keyboard(page, name, before) {
  // On the tight fixture establish a fitting footprint before testing a one-foot move.
  if (!before.fit.fits) {
    await page.evaluate(() => window.__lot.set('size', 400));
    if (!(await readState(page)).fit.fits) {
      const position = page.locator('#lot-fit-action');
      await position.waitFor();
      await position.evaluate(el => el.click());
      await page.waitForFunction(() => window.__lot.state.fit.fits);
    }
  }
  const start = await readState(page);
  await page.locator('#lot-adu').focus();
  const key = ['typical', 'large', 'burbank', 'tight'].includes(name) ? 'ArrowDown' : 'ArrowUp';
  await page.keyboard.press(key);
  const after = await readState(page);
  const moved = Math.hypot(after.pose.x - start.pose.x, after.pose.y - start.pose.y);
  assert(Math.abs(moved - 1) < .01 && after.fit.fits, 'A one-foot keyboard nudge must remain valid');
  assert.match(after.live, /feet from/i, 'Keyboard live status must announce the clearances');
}

function assertLabels(labels, viewport) {
  assert(labels.length, 'Expected visible model annotations');
  for (let i = 0; i < labels.length; i++) {
    const { text, rect: a } = labels[i];
    assert(a.left >= -1 && a.top >= -1 && a.right <= viewport.width + 1 && a.bottom <= viewport.height + 1,
      'Label beyond viewport: ' + text);
    for (const { text: other, rect: b } of labels.slice(i + 1)) {
      const overlap = Math.min(a.right,b.right) - Math.max(a.left,b.left) > 1 &&
        Math.min(a.bottom,b.bottom) - Math.max(a.top,b.top) > 1;
      assert(!overlap, 'Overlapping labels: ' + text + ' / ' + other);
    }
  }
}

async function run(browser, size) {
  const { page, context, errors } = await setup(browser, size);
  const out = path.join(cache, size, 'fixtures');
  fs.mkdirSync(out, { recursive: true });
  const report = [];
  try {
    await visit(page);
    for (const name of names) {
      const lot = readLot(name);
      console.log(size, 'Loading', name);
      try {
        await load(page, lot);
        const state = await readState(page);
        await screenshot(page, path.join(out, name + '.png'));
        assert.equal(state.size, 800, 'Requested size');
        assert.equal(state.fit.fits, name !== 'tight', 'Default verdict');
        assert(state.text.includes(lot.lot.area.toLocaleString('en-US')), 'Visible recorded lot area');
        assert(state.text.includes(String(lot.lot.house.yearBuilt)), 'Visible year');
        assert(state.text.includes(lot.lot.house.sqft.toLocaleString('en-US')), 'Visible living area');
        assert.equal(state.authority, name === 'burbank' ? 'City of Burbank' : 'LADBS');
        assert.match(state.source, /County of Los Angeles public records/);
        assert.match(state.source, /2020/);
        assert.match(state.live, state.fit.fits ? /fits/i : /fit/i);
        for (const kind of ['side', 'rear', 'house']) {
          const ft = state.fit.clearances[kind];
          assert(Number.isFinite(ft) && ft >= 0, 'Missing ' + kind + ' measurement');
          const expected = EXPECTED[name][['side', 'rear', 'house'].indexOf(kind)];
          assert(Math.abs(ft - expected) < .11, kind + ' clearance ' + ft + ', expected ' + expected);
          if (kind !== 'house' && state.fit.fits) assert(ft >= 3.99, kind + ' setback');
        }
        assert(state.calls > 0 && state.calls < 60, 'Draw calls ' + state.calls);
        assertLabels(state.labels, page.viewportSize());
        await keyboard(page, name, state);
        report.push({ name, fit: state.fit.fits, clearances: state.fit.clearances, calls: state.calls });
      } catch (err) {
        report.push({ name, error: err.message });
      }
      console.log(size, JSON.stringify(report.at(-1)));
    }
    fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify({ size, report, errors }, null, 2));
    assert.deepEqual(errors, []);
    assert(!report.some(row => row.error), 'Fixture checks failed. See ' + out);
  } finally { await context.close(); }
}

// Side, rear and house witness lengths from the independently exercised fixture table (US ft).
const EXPECTED = { typical: [4,81.3,14.6], narrow: [4,4,35.1], pie: [4,4,6.5], corner: [4,4,3.3],
  tight: [4,0,1.3], hillside: [4,4,135.2], large: [4,4,73.5], burbank: [4,110.6,.4] };
(async () => {
  const browser = await launch();
  try { for (const size of viewports) await run(browser, size); } finally { await browser.close(); }
})().catch(err => { console.error(err); process.exitCode = 1; });
