// "Design your ADU" (studio-lite) on /, the ADU page and the garage page at 390x844 and 1440x900:
// start state, 3D going live, type/roof/baths rules, dusk, turning, the studio link, the lead
// sheet with the snapshot, console, overflow. Screenshots: shots/lite-<page>-<vp>-<step>.png
const { chromium } = require('playwright');
const path = require('node:path');
const fakeGpu = path.join(__dirname, '..', 'fakegpu.js');
const OUT = process.env.OUT || path.join(__dirname, '..', '..', '.cache', 'shots') + '/';
require('fs').mkdirSync(OUT, { recursive: true });
const BASE = process.env.BASE || 'http://127.0.0.1:4399';
// LOW_TIER=1 deliberately leaves SwiftShader detectable for the fallback check.
const LOW = process.env.LOW_TIER === '1';
const PAGES = [['home', '/'], ['adu', '/adu-contractor-los-angeles/'], ['garage', '/garage-conversion-los-angeles/']];
const only = process.argv[2];
const fails = [];
const ok = (cond, msg) => { if (!cond) fails.push(msg); console.log(`${cond ? '  ok ' : '  FAIL'} ${msg}`); };
// Use the site's scroll controller after its deferred section CSS has established real bounds.
async function scrollTo(page, selector, center = false) {
  await page.evaluate(([selector, center]) => {
    const box = document.querySelector(selector).getBoundingClientRect();
    window.__lenis.resize();
    window.__lenis.scrollTo(scrollY + box.top - (center ? (innerHeight - box.height) / 2 : 0), { immediate: true, force: true });
  }, [selector, center]);
}

(async () => {
  const browser = await chromium.launch({ channel: 'chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'], ...(/^https/.test(BASE) ? { proxy: { server: process.env.HTTPS_PROXY } } : {}) });
  for (const [vp, w, h, mobile] of [['m', 390, 844, true], ['d', 1440, 900, false]]) {
    if (only && only !== vp) continue;
    for (const [name, url] of PAGES) {
      console.log(`== ${name} ${vp}`);
      const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, isMobile: mobile, hasTouch: mobile });
      if (!LOW) await ctx.addInitScript({ path: fakeGpu });
      const page = await ctx.newPage();
      const logs = [];
      page.on('console', (m) => { if ((m.type() === 'error' || m.type() === 'warning') && !/ReadPixels|GPU stall/.test(m.text())) logs.push(m.type() + ': ' + m.text()); });
      page.on('pageerror', (e) => logs.push('pageerror: ' + e.message));
      await page.goto(BASE + url + '?studio-debug', { waitUntil: 'load' });
      // The first wheel wakes the deferred shell. Measuring before Lenis is ready
      // reads the placeholder height and can scroll past the actual configurator.
      await page.mouse.wheel(0, 100);
      await page.waitForFunction(() => window.__lenis);
      const top = await page.evaluate(() => document.getElementById('design-your-adu').getBoundingClientRect().top + scrollY);
      for (let y = h * .8; y < top; y += h * .8) {
        await page.evaluate(y => window.__lenis.scrollTo(y, { immediate: true, force: true }), y);
        await page.waitForTimeout(120);
      }
      await scrollTo(page, '#design-your-adu');
      await page.waitForFunction(() => window.__aduLite, null, { timeout: 15000 });
      await page.getByRole('button', { name: 'View in 3D', exact: true }).click();
      const live = await page.waitForSelector('#design-your-adu .cfg-view.is-live', { timeout: 40000 }).then(() => true, () => false);
      ok(live, '3D view goes live');
      const st = await page.evaluate(() => ({ type: window.__aduLite.state.type, beds: window.__aduLite.state.beds, sqft: window.__aduLite.state.sqft, link: window.__aduLite.link }));
      ok(st.type === (name === 'garage' ? 'conversion' : 'detached'), `starts on ${st.type} (${st.beds} bed, ${st.sqft} sq ft)`);
      ok(/\/design-your-adu\/\?/.test(st.link), `studio link ${st.link}`);
      const sec = await page.$('#design-your-adu');
      await page.waitForTimeout(1200);
      await page.screenshot({ path: `${OUT}lite-${name}-${vp}-view.png` });
      await sec.screenshot({ path: `${OUT}lite-${name}-${vp}-full.png` });
      // controls visible (not left hidden by the entrance)
      const hiddenIn = await page.evaluate(() => [...document.querySelectorAll('#design-your-adu [data-cfg-in]')].filter((el) => getComputedStyle(el).opacity !== '1').length);
      // (scroll the panel into view first so the entrance runs)
      await scrollTo(page, '#design-your-adu [data-cfg-form]');
      // A loaded compositor may deliver the last entrance frame after a wall-clock delay.
      await page.waitForFunction(() => [...document.querySelectorAll('#design-your-adu [data-cfg-in]')]
        .every(el => getComputedStyle(el).opacity === '1'), null, { timeout: 6000 }).catch(() => {});
      const hiddenAfter = await page.evaluate(() => [...document.querySelectorAll('#design-your-adu [data-cfg-in]')].filter((el) => getComputedStyle(el).opacity !== '1').length);
      ok(hiddenAfter === 0, `controls shown after scrolling to them (hidden before: ${hiddenIn}, after: ${hiddenAfter})`);

      // JADU: shared/private baths, roof locked with a note
      // (on a phone the card must first come out from under the sticky view, as a finger needs it)
      await page.evaluate(() => { const r = document.getElementById('design-your-adu'); const c = r.querySelector('input[name="type"][value="jadu"]').closest('label'); const vb = r.querySelector('.cfg-view').getBoundingClientRect(); const top = getComputedStyle(r.querySelector('.cfg-view')).position === 'sticky' ? vb.height : 0; const y = c.getBoundingClientRect().top + scrollY - top - 40; window.__lenis ? window.__lenis.scrollTo(y, { immediate: true, force: true }) : scrollTo(0, y); });
      await page.waitForTimeout(400);
      await page.click('#design-your-adu input[name="type"][value="jadu"] + *', { force: true }).catch(() => page.evaluate(() => { const i = document.querySelector('#design-your-adu input[name="type"][value="jadu"]'); i.click(); }));
      await page.waitForTimeout(700);
      const j = await page.evaluate(() => {
        const r = document.getElementById('design-your-adu');
        return {
          type: window.__aduLite.state.type,
          aduHidden: r.querySelector('[data-cfg-baths="adu"]').hidden, jaduHidden: r.querySelector('[data-cfg-baths="jadu"]').hidden,
          roofDisabled: [...r.querySelectorAll('input[name="roof"]')].every((i) => i.disabled),
          roofNote: r.querySelector('[data-cfg-note="roof"]')?.textContent, extras: r.querySelector('[data-cfg-extras]')?.textContent,
          chip: r.querySelector('[data-cfg-roll="chip"]')?.lastElementChild?.textContent, sqft: window.__aduLite.state.sqft,
        };
      });
      ok(j.type === 'jadu' && j.aduHidden && !j.jaduHidden && j.roofDisabled && /house/.test(j.roofNote || ''), `JADU: baths groups swap, roof locked ("${j.roofNote}"), chip "${j.chip}", ${j.sqft} sq ft, extras "${j.extras}"`);
      await scrollTo(page, '#design-your-adu [data-cfg-view]');
      await page.waitForTimeout(900);
      await sec.screenshot({ path: `${OUT}lite-${name}-${vp}-jadu.png` });

      // conversion, then back to detached with a flat roof + kitchenette + dusk
      await page.evaluate(() => { const L = window.__aduLite; L.set('type', 'detached'); });
      await page.evaluate(() => { const r = document.getElementById('design-your-adu'); r.querySelector('input[name="roof"][value="flat"]').click(); r.querySelector('input[name="kitchen"][value="kitchenette"]').click(); });
      await page.evaluate(() => document.querySelector('#design-your-adu input[name="cfg-mode"][value="dusk"]').click());
      await page.waitForTimeout(900);
      const d = await page.evaluate(() => ({ roof: window.__aduLite.state.roof, kitchen: window.__aduLite.state.kitchen, mode: document.querySelector('#design-your-adu [data-cfg-view]').dataset.mode, link: window.__aduLite.link }));
      ok(d.roof === 'flat' && d.kitchen === 'kitchenette' && d.mode === 'dusk' && /m=d/.test(d.link), `detached, flat roof, kitchenette, dusk → ${d.link}`);
      await scrollTo(page, '#design-your-adu [data-cfg-view]');
      await page.waitForTimeout(700);
      // turn the model by dragging
      const cb = await page.evaluate(() => { const r = document.querySelector('#design-your-adu [data-cfg-canvas]').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
      if (!mobile) { await page.mouse.move(cb.x, cb.y); await page.mouse.down(); await page.mouse.move(cb.x + 160, cb.y, { steps: 8 }); await page.mouse.up(); }
      else await page.evaluate(() => window.__aduLite.stage && window.__aduLite.stage.rotateBy(0.8));
      await page.waitForTimeout(1200);
      const after = await page.evaluate(() => window.__aduLite.link);
      ok(mobile || /[?&]c=/.test(after), `after turning: ${after}`);
      await sec.screenshot({ path: `${OUT}lite-${name}-${vp}-dusk.png` });

      // the lead sheet with the snapshot
      await scrollTo(page, '#design-your-adu [data-cfg-send]', true);
      await page.waitForTimeout(400);
      await page.click('#design-your-adu [data-cfg-send]');
      await page.waitForTimeout(1200);
      const lead = await page.evaluate(() => {
        const l = document.querySelector('[data-cfg-lead]');
        const img = l?.querySelector('[data-cfg-lead-img]');
        return { open: !!l && getComputedStyle(l).display !== 'none' && !l.hidden, title: l?.querySelector('[data-cfg-lead-type]')?.textContent, spec: l?.querySelector('[data-cfg-lead-spec]')?.textContent, extras: l?.querySelector('[data-cfg-lead-extras]')?.textContent, img: img ? (img.getAttribute('src') || '').slice(0, 23) : '', shotHidden: l?.querySelector('[data-cfg-lead-shot]')?.hidden };
      });
      ok(lead.open && /^data:image\/jpeg/.test(lead.img) && !lead.shotHidden, `lead sheet: "${lead.title}" · ${lead.spec} · ${lead.extras} · img ${lead.img}`);
      await page.screenshot({ path: `${OUT}lite-${name}-${vp}-lead.png` });
      await page.keyboard.press('Escape');
      await page.waitForTimeout(600);

      // many quick changes: nothing breaks, the page stays responsive
      const t0 = Date.now();
      await page.evaluate(async () => {
        const L = window.__aduLite; const types = ['conversion', 'detached', 'jadu', 'detached'];
        for (let i = 0; i < 50; i++) {
          if (i % 10 === 0) L.set('type', types[(i / 10) % 4 | 0]);
          else if (i % 3 === 0) L.set('beds', i % 2);
          else if (i % 3 === 1) L.set('pkg', ['essential', 'signature', 'luxe'][i % 3]);
          else L.set('baths', 1 + (i % 2));
          await new Promise((r) => requestAnimationFrame(r));
        }
      });
      await page.waitForTimeout(800);
      ok(true, `50 changes in ${Date.now() - t0} ms`);
      const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      ok(over === 0, `no sideways overflow (${over})`);
      ok(logs.length === 0, `console clean ${logs.length ? JSON.stringify(logs.slice(0, 5)) : ''}`);
      await ctx.close();
    }
  }
  await browser.close();
  console.log(fails.length ? `\n${fails.length} FAILED:\n- ${fails.join('\n- ')}` : '\nall passed');
  if (fails.length) process.exitCode = 1;
})();
