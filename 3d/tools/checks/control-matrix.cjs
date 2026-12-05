/** Exercise the Studio through its rendered labels, buttons and ranges. Read debug state only
 * after input, so an inaccessible control or stale selection fails at the visitor's entry point. */
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const { chromium } = require('playwright');

const base = process.env.BASE || 'http://127.0.0.1:4399';
const hardware = process.env.REAL_GPU === '1';
const evidence = process.env.OUT;
const types = ['detached', 'two', 'garage', 'attached', 'above', 'conversion', 'jadu', 'sb9'];
const extras = ['porch', 'slider', 'deck', 'skylights', 'solar', 'ac', 'landscape'];

async function run(browser, touch) {
  const viewport = touch ? { width: 390, height: 844 } : { width: 1440, height: 900 };
  const device = touch ? 'phone' : 'desktop';
  const page = await browser.newPage({ viewport, isMobile: touch, hasTouch: touch });
  await page.routeWebSocket(/.*/, () => {});
  if (!hardware) await page.addInitScript({ path: path.join(__dirname, '../fakegpu.js') });
  const errors = [], rows = [], rejected = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.setDefaultTimeout(4000);
  const pass = name => rows.push(name);
  async function snapshot(name) {
    if (evidence) await page.screenshot({ path: path.join(evidence, device + '-' + name + '.jpg'), quality: 83 });
  }
  async function activate(el) {
    // When the view is sticky, the form occupies only the strip below it. Center in that strip.
    await page.mouse.wheel(0, 1);
    await el.evaluate(node => {
      const box = node.getBoundingClientRect();
      const stage = document.querySelector('[data-st-stage], [data-cfg-view]');
      if (stage?.contains(node) && box.top >= 0 && box.bottom <= innerHeight) return;
      const top = stage && getComputedStyle(stage).position === 'sticky' && !stage.contains(node) && matchMedia('(max-width: 899px)').matches ? stage.offsetHeight : 80;
      const y = scrollY + box.top + box.height / 2 - (top + innerHeight - 80) / 2;
      if (window.__lenis) window.__lenis.scrollTo(y, { immediate: true, force: true });
      else window.scrollTo(0, y);
    });
    if (touch) await el.tap(); else await el.click();
  }
  function control(name, value) {
    return page.locator('input[name="' + name + '"]' + (value === undefined ? '' : '[value="' + value + '"]'));
  }
  async function choice(name, value) {
    const input = control(name, value), label = input.locator('..');
    await activate(label);
    await page.waitForFunction(({ name, value }) => {
      const current = document.querySelector('input[name="' + name + '"][value="' + value + '"]');
      if (!current?.checked) return false;
      if (name === 'st-mode') return document.querySelector('[data-st-stage]').dataset.mode === value;
      if (name === 'st-view') return document.querySelector('[data-st-view]').dataset.stView === value;
      return String(window.__studio.state[name === 'bathsJadu' ? 'baths' : name]) === value;
    }, { name, value: String(value) }, { timeout: 2500 }).catch(async () => {
      const actual = await page.evaluate(name => ({state: window.__studio.state[name], selected: Array.from(document.querySelectorAll('input:checked')).find(el=>el.name===name)?.value, lot: window.__studio.state.lot }), name);
      throw Error('Choice did not apply: ' + name + '=' + value + ' ' + JSON.stringify(actual));
    });
    pass(name + '=' + value);
  }
  async function toggle(name) {
    const input = control(name), expected = !await input.isChecked();
    await activate(input.locator('..'));
    const got = await page.evaluate(name => name === 'primary' ? window.__studio.state.primary : window.__studio.state.opts[name.slice(4)], name);
    assert.equal(got, expected, name);
    assert.equal(await input.isChecked(), expected, name + ' checkbox');
    pass(name + '=' + expected);
  }
  async function range(name, key) {
    const el = control(name);
    await el.focus();
    const before = await el.inputValue();
    await el.press(key);
    await page.waitForFunction(({ name, before }) => {
      const v = document.querySelector('input[name="' + name + '"]').value;
      return v !== before && Number(v) === window.__studio.state[name];
    }, { name, before }, { timeout: 2500 });
    pass(name + ' ' + key);
  }
  async function tabs(expected) {
    await page.waitForFunction(n => document.querySelectorAll('[data-st-tab]').length >= n, expected, { timeout: 4000 });
    const all = page.locator('[data-st-tab]');
    const count = await all.count();
    for (let i = 0; i < count; i++) {
      const tab = all.nth(i);
      await activate(tab);
      await page.waitForFunction(i => document.querySelector('[data-st-tab="' + i + '"]')?.getAttribute('aria-pressed') === 'true', i, { timeout: 2500 });
      pass('level ' + i);
    }
  }
  async function pendingAvailability() {
    await choice('baths', 2);
    await page.waitForFunction(() => !document.querySelector('input[name="stories"][value="2"]').disabled);
    await page.evaluate(() => {
      const post = Worker.prototype.postMessage;
      Worker.prototype.postMessage = function (job, ...rest) {
        if (!job?.choices) return post.call(this, job, ...rest);
        window.resumeAvailability = () => {
          Worker.prototype.postMessage = post;
          post.call(this, job, ...rest);
        };
      };
    });
    await choice('stories', 2);
    await page.waitForFunction(() => window.resumeAvailability);
    const stale = control('baths', 1);
    assert.ok(await stale.isEnabled(), 'old one-story availability is still shown');
    if (touch) await activate(stale.locator('..')); else await stale.press('Space');
    const state = await page.evaluate(() => [window.__studio.state.stories, window.__studio.state.baths]);
    assert.deepEqual(state, [2, 2], 'a stale one-bath option must preserve the second story');
    assert.ok(await control('baths', 2).isChecked());
    assert.ok(await stale.isDisabled());
    rejected.push('One bath for a two-story home');
    await page.evaluate(() => window.resumeAvailability());
    pass('blocked choice during pending validation');
    await choice('stories', 1);
  }
  async function embed() {
    await page.goto(base + '/?studio-debug', { waitUntil: 'domcontentloaded', timeout: 90000 });
    await page.mouse.wheel(0, 1);
    await page.waitForFunction(() => window.__lenis);
    await page.locator('#design-your-adu [data-cfg-view]').scrollIntoViewIfNeeded();
    await activate(page.getByRole('button', { name: 'View in 3D', exact: true }));
    // Earlier homepage sections mount as they enter the viewport and can move this canvas.
    await page.waitForFunction(() => {
      const canvas = document.querySelector('#design-your-adu canvas');
      const top = canvas.getBoundingClientRect().top;
      if (top < 0 || top > innerHeight / 2) window.__lenis.scrollTo(scrollY + top - 60, { immediate: true, force: true });
      return window.__aduLite?.stage?.frames > 0;
    }, null, { polling: 250, timeout: 45000 });
    const kitchen = control('kitchen', 'kitchenette');
    await activate(kitchen.locator('..'));
    await page.evaluate(() => {
      const yieldToMain = window.scheduler.yield.bind(window.scheduler);
      window.scheduler.yield = () => new Promise(resolve => {
        window.resumeEmbedAvailability = () => { window.scheduler.yield = yieldToMain; resolve(); };
      });
    });
    await activate(control('type', 'jadu').locator('..'));
    await page.waitForFunction(() => window.resumeEmbedAvailability);
    const full = control('kitchen', 'full');
    assert.ok(await full.isEnabled(), 'old detached kitchen availability is still shown');
    if (touch) await activate(full.locator('..')); else await full.press('Space');
    assert.equal(await page.evaluate(() => window.__aduLite.state.kitchen), 'kitchenette');
    assert.ok(await kitchen.isChecked());
    assert.ok(await full.isDisabled());
    rejected.push('Full kitchen for a JADU');
    await page.evaluate(() => window.resumeEmbedAvailability());
    pass('embed blocked kitchen during pending validation');
    for (const [name, value] of [
      ['type','jadu'], ['bathsJadu','1'], ['type','conversion'], ['type','detached'],
      ['roof','flat'], ['kitchen','kitchenette'], ['pkg','luxe'], ['beds','1'], ['cfg-mode','dusk'],
    ]) {
      const input = control(name, value);
      await activate(input.locator('..'));
      await page.waitForFunction(({name, value}) => {
        const lite = window.__aduLite;
        if (name === 'cfg-mode') return document.querySelector('[data-cfg-view]').dataset.mode === value;
        return String(lite.state[name === 'bathsJadu' ? 'baths' : name]) === value;
      }, {name, value});
      pass('embed ' + name + '=' + value);
    }
    for (const name of ['porch','skylights','laundry']) {
      const input = control(name), changed = !await input.isChecked();
      await activate(input.locator('..'));
      const checked = await page.evaluate(name => name === 'laundry' ? window.__aduLite.state.laundry !== 'none' : window.__aduLite.state.opts[name], name);
      assert.equal(checked, changed, 'embed ' + name);
      pass('embed ' + name);
    }
    const link = page.locator('[data-cfg-full]');
    const before = await page.evaluate(() => JSON.parse(JSON.stringify(window.__aduLite.state)));
    await activate(link);
    await page.waitForURL('**/design-your-adu/**');
    // The HTML ships the default design. Wait for the Studio controller to apply its shared URL.
    await page.waitForFunction(before => ['roof', 'kitchen', 'pkg', 'beds'].every(name =>
      document.querySelector('input[name="' + name + '"]:checked')?.value === String(before[name])
    ) && document.querySelector('input[name="st-mode"]:checked')?.value === 'dusk', before);
    pass('reopen embedded design');
  }
  try {
    await page.goto(base + '/design-your-adu/?a=1200&studio-debug', {waitUntil:'domcontentloaded', timeout:90000});
    await page.waitForFunction(() => window.__studio?.stage?.frames > 0 && !window.__studio.stage.revealPending, null, {timeout:60000});
    for (const mode of ['dusk', 'day']) await choice('st-mode', mode);
    for (const cam of ['left', 'right', 'in', 'out', 'reset']) {
      const button = page.locator('[data-st-cam-btn="' + cam + '"]');
      if (!await button.isVisible()) continue;
      const pose = () => page.evaluate(() => { const s = window.__studio.stage; return [s.goal.theta, s.goal.r, s.goal.phi]; });
      const before = await pose();
      await activate(button);
      if (cam !== 'reset') assert.notDeepEqual(await pose(), before, cam);
      pass('camera ' + cam);
    }
    await range('sqft', 'ArrowLeft');
    await range('sqft', 'End');
    await pendingAvailability();
    for (const [name, values] of Object.entries({
      beds: [1, 3, 2], baths: [1.5, 2.5, 2], bedSize: ['cozy', 'spacious', 'standard'],
      kitchen: ['kitchenette', 'galley', 'l', 'island'], bathStyle: ['tub', 'shower'],
      laundry: ['room', 'none', 'closet'], roof: ['flat', 'shed', 'gable'],
      pkg: ['signature', 'luxe', 'essential'], fx: ['luxe', 'essential'], fk: ['signature', 'essential'],
      fb: ['luxe', 'essential'], ff: ['signature', 'essential'],
    })) for (const value of values) await choice(name, value);
    await toggle('primary'); await toggle('primary');
    for (const extra of extras) { await toggle('opt-' + extra); await toggle('opt-' + extra); }
    await choice('stories', 2); await choice('st-view', 'in'); await tabs(2); await snapshot('two-story-inside');
    await choice('st-view', 'plan'); await tabs(2); await choice('st-view', 'out'); await choice('stories', 1);
    for (const type of types.slice(1)) {
      await choice('type', type);
      if (type === 'two') {
        for (const v of ['0', '1', '2', 'same']) await choice('adu2', v);
        await choice('st-view', 'plan'); await tabs(3); await snapshot('two-adu-plan');
      } else if (type === 'jadu') {
        for (const v of [1, 0]) await choice('bathsJadu', v);
      } else if (type === 'sb9') {
        await range('lot', 'End');
        await choice('lot2', 'none');
        for (const [name, values] of Object.entries({split:[60,40,50],lot1:['attached','detached','none','jadu'],lot2:['attached','none','detached'],sbAdu:[2,0,1]}))
          for (const v of values) await choice(name, v);
        await choice('st-view', 'plan'); await tabs(4); await snapshot('sb9-plan');
      }
      await choice('st-view', 'in'); await choice('st-view', 'out');
      assert.ok(await page.locator('[data-st-title]').first().innerText());
    }
    await choice('type','detached');
    await page.waitForFunction(()=>!window.__studio.stage.transition && !window.__studio.stage.compiling);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,'horizontal overflow');
    await embed();
    assert.deepEqual(errors,[]);
    console.log(device + ': ' + rows.length + ' user actions passed; ' + errors.length + ' browser errors.');
  } catch (error) {
    console.error('Page at failure:', page.url());
    throw Error(device + ' after ' + rows.length + ' actions; last ' + rows.slice(-4).join(', ') + ': ' + error.message);
  } finally {
    if (evidence) fs.writeFileSync(path.join(evidence, device + '.json'), JSON.stringify({ viewport, actions: rows, rejected, errors }, null, 2));
    await page.close();
  }
}
(async () => {
  if (evidence) fs.mkdirSync(evidence, { recursive: true });
  const args = hardware ? ['--enable-gpu', '--ignore-gpu-blocklist'] : ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
  const browser = await chromium.launch({ args });
  try {
    for (const touch of [false, true]) {
      if (!process.env.VIEWPORT || process.env.VIEWPORT === (touch ? 'phone' : 'desktop')) await run(browser, touch);
    }
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
