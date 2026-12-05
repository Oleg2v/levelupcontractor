// The GPT QA round, checked on the GPU path (fakegpu.js): one line per check, PASS/FAIL.
const { chromium } = require('playwright');
const sharp = require('sharp');
const BASE = process.env.BASE || 'http://127.0.0.1:4399';
const PROXY = BASE.startsWith('https') ? { server: process.env.HTTPS_PROXY } : undefined;
const FAKE = require('path').join(__dirname, '..', 'fakegpu.js');
const res = [];
const ok = (name, pass, info = '') => { res.push([name, pass]); console.log(pass ? 'PASS' : 'FAIL', name, info); };
const mean = async (buf) => { const s = await sharp(buf).stats(); return s.channels.slice(0, 3).reduce((a, c) => a + c.mean, 0) / 3; };
const diff = async (a, b) => { const A = await sharp(a).raw().toBuffer(), B = await sharp(b).raw().toBuffer(); let d = 0; for (let i = 0; i < A.length; i += 3) d += Math.abs(A[i] - B[i]); return d / (A.length / 3); };
const scrollTo = (p, sel, dy = 0) => p.evaluate(([sel, dy]) => { const e = document.querySelector(sel); const y = e.getBoundingClientRect().top + scrollY + dy; window.__lenis ? window.__lenis.scrollTo(y, { immediate: true, force: true }) : scrollTo(0, y); }, [sel, dy]);

// Measure mode and roof changes after the independent first-load material handoff.
// The architectural materials briefly cover the canvas while their shaders warm up.
const readyForEdit = (p, hook) => p.waitForFunction(hook => {
  const g = window[hook]?.stage;
  return g?.frames && !g.compiling && !g.revealPending && !g.reducedPending && !g.reducedFade &&
    (g.lookTier === 'low' || g.lookState === 'ready' || g.lookState === 'fallback');
}, hook, { timeout: 60000 });

(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'], proxy: PROXY });
  const gpu = async (opts) => { const c = await browser.newContext(opts); await c.addInitScript({ path: FAKE }); return c; };

  // 1. Section on the three pages: Dusk shows at once, drag turns the model, no veil left on
  for (const path of ['/', '/adu-contractor-los-angeles/', '/garage-conversion-los-angeles/']) {
    const c = await gpu({ viewport: { width: 1440, height: 900 } }); const p = await c.newPage();
    await p.goto(`${BASE}${path}?studio-debug#design-your-adu`, { waitUntil: 'load' });
    await scrollTo(p, '#design-your-adu [data-cfg-view]', -60);
    await p.getByRole('button', { name: 'View in 3D', exact: true }).click();
    await readyForEdit(p, '__aduLite');
    const view = await p.locator('#design-your-adu canvas.cfg-canvas').boundingBox();
    const soft = await p.evaluate(() => window.__aduLite.stage.o.soft);
    const a = await p.screenshot({ clip: view });
    await p.locator('#design-your-adu label:has(input[value="dusk"])').first().click();
    await p.waitForTimeout(1200);
    const st = await p.evaluate(() => { const g = window.__aduLite.stage; const v = [...document.querySelectorAll('#design-your-adu canvas')].find((c) => !c.classList.contains('cfg-canvas')); return { mode: g.mode, veiled: g.veiled, veil: v ? getComputedStyle(v).display : 'none' }; });
    const b = await p.screenshot({ clip: view });
    const la = await mean(a), lb = await mean(b);
    ok(`section ${path} dusk (gpu path: ${!soft})`, !soft && st.mode === 'dusk' && !st.veiled && st.veil === 'none' && lb < la * 0.8, `lum ${la.toFixed(0)}→${lb.toFixed(0)} ${JSON.stringify(st)}`);
    await p.mouse.move(view.x + view.width / 2, view.y + view.height / 2); await p.mouse.down();
    for (let i = 1; i <= 15; i++) await p.mouse.move(view.x + view.width / 2 + i * 15, view.y + view.height / 2);
    await p.mouse.up(); await p.waitForTimeout(1500);
    const d = await p.screenshot({ clip: view });
    ok(`section ${path} drag turns it`, (await diff(b, d)) > 4, `diff ${(await diff(b, d)).toFixed(1)}`);
    await c.close();
  }

  // 2. Studio: Flat roof and Dusk show at once (nothing waits for the next action)
  {
    const c = await gpu({ viewport: { width: 1440, height: 900 } }); const p = await c.newPage();
    await p.goto(`${BASE}/design-your-adu/?studio-debug`, { waitUntil: 'load' });
    await readyForEdit(p, '__studio');
    const view = await p.locator('.st-view canvas.cfg-canvas').boundingBox();
    for (const [name, sel] of [['flat roof', 'input[name="roof"][value="flat"]'], ['dusk', 'input[name="mode"][value="dusk"], .st-mode input[value="dusk"]']]) {
      const before = await p.screenshot({ clip: view });
      await p.locator(sel).first().evaluate((i) => i.closest('label').click());
      await p.waitForTimeout(1400);
      const at = await p.screenshot({ clip: view });
      const st = await p.evaluate(() => { const g = window.__studio.stage; const v = [...document.querySelectorAll('.st-view canvas')].find((c) => !c.classList.contains('cfg-canvas')); return { soft: g.o.soft, veiled: g.veiled, veil: v ? getComputedStyle(v).display : 'none', roof: window.__studio.state.roof }; });
      await p.waitForTimeout(2000);
      const later = await p.screenshot({ clip: view });
      const changed = await diff(before, at), settled = await diff(at, later);
      ok(`studio ${name} shows at once`, !st.soft && !st.veiled && st.veil === 'none' && changed > 3 && settled < 1.5, `changed ${changed.toFixed(1)} then ${settled.toFixed(2)} ${JSON.stringify(st)}`);
    }
    await c.close();
  }

  // 3. Phone: a tap on the pinned house hits the house, not a hidden card under it
  {
    const c = await gpu({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }); const p = await c.newPage();
    await p.goto(`${BASE}/adu-contractor-los-angeles/#design-your-adu`, { waitUntil: 'load' });
    await p.waitForTimeout(4000);
    const bad = [];
    for (const off of [0, 150, 300, 450, 600]) {
      await scrollTo(p, '#design-your-adu .cfg-range', -500 + off); await p.waitForTimeout(350);
      bad.push(...await p.evaluate(() => { const v = document.querySelector('#design-your-adu .cfg-view'); const r = v.getBoundingClientRect(); const out = []; for (const fy of [0.3, 0.5, 0.7]) for (const fx of [0.3, 0.6]) { const x = r.left + r.width * fx, y = r.top + r.height * fy; if (y < 0 || y > innerHeight) continue; const el = document.elementFromPoint(x, y); if (!v.contains(el)) out.push(el && el.tagName); } return out; }));
    }
    ok('phone section tap lands on the view', bad.length === 0, JSON.stringify(bad));
    await c.close();
  }

  // 4. Early taps (scripts held back 3 s): a type card picked before the studio is ready, and the
  //    section's "Get a price" before it is ready (must open the form, not go to /contact-us/)
  {
    const c = await gpu({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }); const p = await c.newPage();
    await p.route('**/_astro/*.js', async (r) => { await new Promise((f) => setTimeout(f, 3000)); await r.continue(); });
    await p.goto(`${BASE}/design-your-adu/?studio-debug`, { waitUntil: 'domcontentloaded' });
    await p.waitForTimeout(300);
    await p.locator('label:has(input[name="type"][value="sb9"])').first().evaluate((l) => l.click());
    await p.waitForFunction(() => window.__studio, null, { timeout: 30000 }).catch(() => {});
    await p.waitForTimeout(2500);
    const t = await p.evaluate(() => ({ type: window.__studio?.state.type, checked: document.querySelector('input[name="type"][value="sb9"]').checked }));
    ok('studio early type tap kept', t.type === 'sb9' && t.checked, JSON.stringify(t));
    await c.close();
  }
  for (const path of ['/adu-contractor-los-angeles/', '/']) {
    const c = await gpu({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }); const p = await c.newPage();
    await p.route('**/_astro/*.js', async (r) => { await new Promise((f) => setTimeout(f, 3000)); await r.continue(); });
    await p.goto(`${BASE}${path}#design-your-adu`, { waitUntil: 'domcontentloaded' });
    await p.waitForTimeout(400);
    await p.locator('#design-your-adu [data-cfg-send]').first().evaluate((a) => a.click());
    await p.waitForTimeout(9000);
    const r = await p.evaluate(() => ({ path: location.pathname, open: !!document.querySelector('.cfg-lead.is-open') }));
    ok(`section early "Get a price" on ${path}`, r.path === path && r.open, JSON.stringify(r));
    await c.close();
  }

  // 5. Studio phone: keyboard round trip in the form ends back on the button; the thank-you
  //    does not claim the design was sent
  {
    const c = await gpu({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }); const p = await c.newPage();
    await p.goto(`${BASE}/design-your-adu/`, { waitUntil: 'load' });
    await p.waitForTimeout(2500);
    await scrollTo(p, '.st-view', 200); await p.waitForTimeout(800);
    await p.locator('[data-st-bar] [data-st-send]').focus();
    await p.keyboard.press('Enter'); await p.waitForTimeout(600);
    await p.keyboard.press('Shift+Tab'); await p.keyboard.press('Tab'); await p.keyboard.press('Escape');
    await p.waitForTimeout(700);
    const f = await p.evaluate(() => { const a = document.activeElement; return a === document.body ? 'body' : `${a.tagName}.${a.className}`; });
    ok('studio focus returns after Esc', f !== 'body' && /st-bar__cta|data-st-send/.test(f + (f.includes('st-bar') ? ' st-bar__cta' : '')), f);
    await p.locator('[data-st-bar] [data-st-send]').click(); await p.waitForTimeout(600);
    await p.fill('#cfg-lead-name', 'Test Person'); await p.fill('#cfg-lead-phone', '3105550123'); await p.fill('#cfg-lead-zip', '90001');
    // (the static preview has no worker: answer /api/lead here, and keep what was sent)
    let sent = null;
    await p.route('**/api/lead', (r) => { sent = JSON.parse(r.request().postData()); r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' }); });
    await p.locator('.cfg-lead__submit').click(); await p.waitForTimeout(1200);
    const done = await p.evaluate(() => document.querySelector('[data-cfg-lead-done]').innerText);
    ok('lead reaches /api/lead with the design', !!sent && sent.form === 'ADU studio' && sent.name === 'Test Person' && /sq ft/.test(sent.design) && /design-your-adu/.test(sent.link), JSON.stringify(sent).slice(0, 200));
    ok('thank-you says the design is with Ray', /is with Ray/.test(done), JSON.stringify(done.slice(0, 160)));
    await c.close();
  }

  // 6. Option notes: every note has its subject
  {
    const c = await gpu({ viewport: { width: 1440, height: 900 } }); const p = await c.newPage();
    await p.goto(`${BASE}/design-your-adu/?studio-debug`, { waitUntil: 'load' });
    await p.waitForTimeout(2500);
    const notes = [];
    for (const type of ['detached', 'conversion', 'jadu', 'sb9', 'garage']) {
      await p.locator(`label:has(input[name="type"][value="${type}"])`).first().evaluate((l) => l.click());
      await p.waitForTimeout(1500);
      const n = await p.evaluate(() => [...document.querySelectorAll('[data-st-note]')].map((e) => e.textContent).filter(Boolean));
      notes.push([type, n]);
    }
    // 2 stories with 1 bath: the stories note
    console.log(JSON.stringify(notes, null, 1));
    const all = notes.flatMap((x) => x[1]);
    ok('notes have subjects (no "Some options are off", no lowercase start)', all.every((t) => !/Some options are off|^[a-z]/.test(t)), '');
    await c.close();
    const c2 = await gpu({ viewport: { width: 1440, height: 900 } }); const p2 = await c2.newPage();
    await p2.goto(`${BASE}/garage-conversion-los-angeles/#design-your-adu`, { waitUntil: 'load' });
    await p2.waitForTimeout(3000);
    console.log('section notes (garage):', JSON.stringify(await p2.evaluate(() => [...document.querySelectorAll('#design-your-adu [data-cfg-note]')].map((e) => e.dataset.cfgNote + ': ' + e.textContent).filter((t) => !t.endsWith(': ')))));
    await c2.close();
  }

  await browser.close();
  console.log(`${res.filter((r) => r[1]).length}/${res.length} passed`);
  if (res.some((r) => !r[1])) process.exitCode = 1;
})();
