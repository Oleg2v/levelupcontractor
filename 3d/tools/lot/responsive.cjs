/** Check the planner's visible surfaces and reach controls using real scrolling input.
 * Locator.click()/tap() scrolls offscreen elements into view, masking scroll traps. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { launch, setup, visit, cache, screenshot, viewports } = require('./browser.cjs');

const screens = process.env.VP ? viewports : [
  '320x568', '360x800', '390x844', '667x375', '844x390', '768x1024', '1024x768', '1440x900',
];
const evidence = path.join(cache, 'responsive');
const point = r => ({ x: r.x + r.width / 2, y: r.y + r.height / 2 });
async function target(page, selector) {
  return page.locator(selector).evaluate(el => {
    const r = el.getBoundingClientRect();
    const x = r.x + r.width / 2, y = r.y + r.height / 2;
    return { x: r.x, y: r.y, width: r.width, height: r.height, usable: el.contains(document.elementFromPoint(x, y)) };
  });
}

async function scroll(page, cdp, selector, direction, touch) {
  const r = await page.locator(selector).boundingBox();
  // Gesture in the inner gutter, clear of sliders, text fields and form buttons.
  const x = r.x + 10;
  const from = r.y + r.height * (direction > 0 ? .8 : .2);
  const to = r.y + r.height * (direction > 0 ? .2 : .8);
  if (!touch) {
    await page.mouse.move(x, from);
    await page.mouse.wheel(0, (from - to) * 1.2);
  } else {
    await cdp.send('Input.dispatchTouchEvent', { type:'touchStart', touchPoints:[{x,y:from}] });
    for (let step = 1; step <= 5; step++) {
      await cdp.send('Input.dispatchTouchEvent', { type:'touchMove', touchPoints:[{x,y:from + (to-from)*step/5}] });
      await page.waitForTimeout(25);
    }
    await cdp.send('Input.dispatchTouchEvent', { type:'touchEnd', touchPoints:[] });
  }
  // A tap during native fling only stops inertia. Wait for the scroller to
  // settle before checking target coordinates or sending the next gesture.
  let previous;
  for (let sample = 0; sample < 20; sample++) {
    await page.waitForTimeout(85);
    const top = await page.locator(selector).evaluate(el => el.scrollTop);
    if (top === previous) break;
    previous = top;
  }
}

async function activate(page, selector, touch) {
  const r = await target(page, selector);
  assert(r.usable, selector + ' must be touchable at its visible center');
  const {x, y} = point(r);
  if (touch) await page.touchscreen.tap(x, y);
  else await page.mouse.click(x, y);
}

async function surface(browser, size) {
  const [width, height] = size.split('x').map(Number);
  const touch = width < 1200;
  const { page, context, errors } = await setup(browser, size, { hasTouch:touch, isMobile:touch, reducedMotion:'reduce' });
  try {
    const cdp = await context.newCDPSession(page);
    await page.route('**/suggest?**', route => route.fulfill({ json:{ suggestions:
      Array.from({length:6}, (_,i) => ({ text:(100 + i) + ' Example Street', magicKey:'sample-' + i })) } }));
    await visit(page);
    // The eager poster uses async decoding. Capture the painted image even
    // when the compositor is busy generating the larger desktop surfaces.
    await page.locator('.lot-plate img').evaluate(async image => {
      await image.decode();
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    });
    const field = await target(page, '#lot-address'), poster = await page.locator('.lot-plate').boundingBox();
    assert(field.usable && field.y + field.height <= height, 'Address field must fit on first screen');
    assert(poster.y < height && poster.width > width * .38, 'Poster must be visible on arrival');
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width, 'Arrival viewport overflow');
    await screenshot(page, path.join(evidence, size + '-arrival.png'));
    await page.locator('#lot-address').fill('100 Example');
    await page.locator('#lot-options li').first().waitFor();
    const list = await page.locator('#lot-options').boundingBox(), nav = await page.locator('.nav').boundingBox();
    assert(list.y >= nav.y + nav.height - 1 && list.y + list.height <= height + 1, 'Suggestions fit between nav and viewport bottom');
    assert((await target(page, '#lot-options li:first-child')).usable, 'First address option must receive a tap');
    if (touch && height > width) {
      // Headless Chrome has no operating-system keyboard. Exercise the panning
      // and resize events that the on-screen keyboard supplies on a real phone.
      const keyboard = await page.evaluate(() => {
        const viewport = window.visualViewport;
        const query = document.querySelector('.lot-query').getBoundingClientRect();
        const pan = 48, bottom = query.bottom + 70;
        Object.defineProperties(viewport, {
          offsetTop:{configurable:true, value:pan},
          height:{configurable:true, value:bottom-pan},
        });
        viewport.dispatchEvent(new Event('resize'));
        const list = document.querySelector('#lot-options').getBoundingClientRect();
        delete viewport.offsetTop;
        delete viewport.height;
        viewport.dispatchEvent(new Event('resize'));
        return {fits:list.top >= pan && list.bottom <= bottom, height:list.height};
      });
      assert(keyboard.fits && keyboard.height >= 44, 'Suggestions must fit the panned visual viewport');
    }
    await page.keyboard.press('Escape');
    await activate(page, '#lot-sample', touch);
    await page.waitForFunction(() => window.__lot?.state?.ready);
    await page.waitForTimeout(250);
    const panel = await page.locator('#lot-panel').boundingBox(), stage = await page.locator('#lot-stage').boundingBox();
    assert(stage.height >= 190 && stage.width >= Math.min(width, 305), 'Model remains visible');
    assert(panel.height >= 176 && panel.y + panel.height <= height + 1, 'Inspector fits viewport');
    assert(panel.width >= 210, 'Inspector must accommodate its design controls');
    const overflow = await page.evaluate(() => {
      const p = document.querySelector('#lot-panel');
      return [document.documentElement.scrollHeight-innerHeight, document.documentElement.scrollWidth-innerWidth, p.scrollWidth-p.clientWidth];
    });
    assert(overflow.every(px => px <= 1), 'Unintended document or inspector overflow: ' + overflow);
    const permit = await target(page, '#lot-permit');
    assert(permit.width >= 44 && permit.height >= 44, 'Permit-office link touch target');
    await screenshot(page, path.join(evidence, size + '-model.png'));
    const lead = '#lot-lead button';
    const controls = await page.evaluateHandle(() => {
      const panel = document.querySelector('#lot-panel');
      // Closed details may retain layout boxes for their links and inputs even
      // though hit testing excludes them. Exercise the fully expanded inspector.
      for (const disclosure of panel.querySelectorAll('details')) disclosure.open = true;
      const pending = new Set([...panel.querySelectorAll('summary, a, button, input[type=range], select')]
        .filter(el => el.getClientRects().length && !el.disabled));
      const inspect = () => {
        for (const el of pending) {
          const r = el.getBoundingClientRect();
          if (el.contains(document.elementFromPoint(r.x + r.width/2, r.y + r.height/2))) pending.delete(el);
        }
      };
      inspect();
      panel.addEventListener('scroll', inspect, {passive:true});
      return { pending, inspect, panel };
    });
    for (let i = 0; i < 12; i++) {
      if (await controls.evaluate(({pending,inspect}) => { inspect(); return !pending.size; })) break;
      await scroll(page, cdp, '#lot-panel', 1, touch);
    }
    const missed = await controls.evaluate(({pending,inspect,panel}) => {
      panel.removeEventListener('scroll', inspect);
      return [...pending].map(el => el.id || el.textContent.trim());
    });
    assert.deepEqual(missed, [], 'Every visible inspector control must be reachable by native scrolling');
    // The portrait tablet places its consultation beside the design column.
    for (let i = 0; i < 12 && !(await target(page, lead)).usable; i++) {
      const r = await target(page, lead);
      await scroll(page, cdp, '#lot-panel', r.y < panel.y ? -1 : 1, touch);
    }
    await activate(page, lead, touch);
    await page.locator('dialog[open]').waitFor();
    await screenshot(page, path.join(evidence, size + '-consultation.png'));
    const submit = '.lot-dialog [data-cs-submit]';
    for (let i = 0; i < 12 && !(await target(page, submit)).usable; i++) await scroll(page, cdp, '.lot-dialog .cs-card', 1, touch);
    assert((await target(page, submit)).usable, 'Contact submit reachable by scrolling');
    assert(await page.locator('.lot-dialog .cs-card').evaluate(el => el.scrollWidth<=el.clientWidth + 1), 'No horizontal consultation scroll');
    await activate(page, '.lot-close', touch);
    await page.locator('.lot-dialog').waitFor({state:'detached'});
    assert(await page.locator(lead).evaluate(el => el===document.activeElement), 'Closing restores focus to consultation opener');
    assert.equal(await page.evaluate(() => window.scrollY), 0, 'Inspector and consultation gestures must stay in their scroll containers');
    assert.deepEqual(errors, []);
    return {size, touch, stage:[stage.width,stage.height], panel:[panel.width,panel.height], dropdown:[list.y,list.height]};
  } finally {await context.close();}
}

(async () => {
  fs.mkdirSync(evidence,{recursive:true});
  const browser=await launch();
  const result=[];
  try {
    for (const size of screens) {
      try {
        const row=await surface(browser,size);
        result.push(row);console.log(JSON.stringify(row));
      } catch (error) { throw new Error(size + ': ' + error.message, {cause:error}); }
    }
    fs.writeFileSync(path.join(evidence,'report.json'), JSON.stringify(result,null,2));
  } finally {await browser.close();}
})().catch(error => {console.error(error); process.exitCode=1;});
