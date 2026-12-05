/** Seek the actual floor-plan opening, closing and sheet-swap animations. */
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const path = require('node:path');

async function record(browser, reducedMotion) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, reducedMotion });
  try {
    await context.addInitScript({ path: path.join(__dirname, '..', 'fakegpu.js') });
    const page = await context.newPage();
    await page.goto((process.env.BASE || 'http://127.0.0.1:4399') + '/design-your-adu/?t=sb9&a=1400&lot=15000&l1=n&l2=d&studio-debug');
    await page.waitForFunction(() => window.__studio?.stage?.frames && !window.__studio.stage.revealPending);
    return await page.evaluate(async reduced => {
      const plan = document.querySelector('.st-plan');
      const frame = () => new Promise(requestAnimationFrame);
      async function select(value) {
        document.querySelector('input[name="st-view"][value="' + value + '"]').click();
        await frame();
      }
      async function selectSheet(text) {
        const button = [...document.querySelectorAll('[data-st-tab]')].find(el => el.textContent.trim() === text);
        button.click();
        await frame();
      }
      function coverage(el, side) {
        const style = getComputedStyle(el);
        if (reduced) return Number(style.opacity);
        const edges = style.clipPath.match(/inset\(([^)]*)\)/)[1].trim().split(/\s+/);
        return 1 - parseFloat(edges[side] ?? edges[0]) / 100;
      }
      function read(el, side) {
        const animation = el.getAnimations()[0];
        animation.pause();
        const duration = Number(animation.effect.getTiming().duration);
        const samples = [0, 1000 / 60, 60, 120, duration].map(ms => {
          animation.currentTime = ms;
          return coverage(el, side);
        });
        animation.currentTime = Math.min(duration / 2, 120);
        return { duration, samples, handoff: coverage(el, side) };
      }
      async function finish(el) {
        const animation = el.getAnimations()[0];
        animation.finish();
        await animation.finished;
        await frame();
        await frame();
      }
      await select('plan');
      const enter = read(plan, 0);
      await select('out');
      const reverse = read(plan, 0);
      await finish(plan);
      await select('plan');
      await finish(plan);
      await selectSheet('New home');
      const sheet = plan.lastElementChild;
      const change = read(sheet, 1);
      await selectSheet('Site plan');
      const returning = plan.lastElementChild;
      const sheetReverse = read(returning, 1);
      const retained = coverage(sheet, 1);
      await finish(returning);
      const sheets = plan.childElementCount;
      await select('out');
      const exit = read(plan, 0);
      await finish(plan);
      return { enter, reverse, exit, change, sheetReverse, retained, sheets, hidden: plan.hidden };
    }, reducedMotion === 'reduce');
  } finally { await context.close(); }
}

function check(result, reduced) {
  const near = (actual, expected, message) => assert.ok(Math.abs(actual - expected) < .004, message + ': ' + actual + ' vs ' + expected);
  for (const [operation, transition] of Object.entries({ enter:result.enter, exit:result.exit, reverse:result.reverse, change:result.change, sheetReverse:result.sheetReverse })) {
    assert.equal(transition.duration, reduced ? 120 : 500, operation);
    const [from, first, , at120, to] = transition.samples;
    near(to, operation === 'exit' || operation === 'reverse' ? 0 : 1, operation + ' endpoint');
    if (!reduced) {
      for (const [ms, value] of [[1000 / 60, first], [120, at120]]) {
        const t = ms / transition.duration;
        const progress = 1 - (1 - t) ** 3 * (1 + 3 * t);
        near(value, from + (to - from) * progress, operation + ' follows the building at ' + ms + 'ms');
      }
    }
  }
  near(result.reverse.samples[0], result.enter.handoff, 'Reversing a view starts at the displayed coverage');
  near(result.retained, result.change.handoff, 'The underlying sheet holds its visible clip when interrupted');
  assert.equal(result.sheets, 1, 'The settled drawing owns one sheet');
  assert.equal(result.hidden, true, 'The outside view finishes revealing the house');
}

(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  try {
    const normal = await record(browser, 'no-preference');
    const reduced = await record(browser, 'reduce');
    console.log(JSON.stringify({normal, reduced}));
    check(normal, false); check(reduced, true);
    console.log('PASS plan view, plan sheets and interrupted reveals at normal and reduced motion');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
