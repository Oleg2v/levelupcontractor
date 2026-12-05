// Regressions for two independently interrupted design controls and both WebGL recovery paths.
const assert = require('node:assert/strict');
const path = require('node:path');
const { chromium } = require('playwright');

const base = process.env.BASE || 'http://127.0.0.1:4399';
const real = process.env.REAL_GPU === '1';

async function checkContext(page, name, stageHook, viewSelector, posterSelector, customized = true) {
  if (customized) {
    await page.evaluate((hook) => {
      const app = window[hook];
      app.setMode(true);
      app.stage.rotateBy(.45);
    }, stageHook);
    await page.waitForFunction((hook) => {
      const stage = window[hook].stage;
      return !window[hook].modelPending && !stage.raf && !stage.dirty && !stage.compiling && !stage.transition && !stage.lightMotion;
    }, stageHook);
    await page.evaluate((hook) => {
      const stage = window[hook].stage, src = stage.renderer.domElement;
      const scale = Math.min(1, 960 / Math.max(src.width, src.height));
      const reference = document.createElement('canvas');
      reference.width = Math.round(src.width * scale); reference.height = Math.round(src.height * scale);
      stage.renderer.render(stage.scene, stage.camera);
      reference.getContext('2d').drawImage(src, 0, 0, reference.width, reference.height);
      const sample = document.createElement('canvas');
      sample.width = 48; sample.height = 32;
      const ctx = sample.getContext('2d', { willReadFrequently: true });
      // Copy all four channels. Alpha-to-coverage foliage can have fractional alpha
      // after MSAA resolve, and source-over would accumulate the previous sample.
      ctx.globalCompositeOperation = 'copy';
      const pixels = (canvas) => {
        ctx.drawImage(canvas, 0, 0, sample.width, sample.height);
        return ctx.getImageData(0, 0, sample.width, sample.height).data;
      };
      const expected = pixels(reference);
      window.matchesRecoveryImage = (canvas) => !!canvas && pixels(canvas).every((v, i) => v === expected[i]);
    }, stageHook);
    await page.waitForFunction((hook) => window.matchesRecoveryImage(window[hook].stage.recoveryStill), stageHook);
  }
  const framesBefore = await page.evaluate((hook) => {
    const stage = window[hook].stage;
    const extension = stage.renderer.getContext().getExtension('WEBGL_lose_context');
    if (!extension) throw new Error('WebGL context-loss simulation unavailable');
    window.restoreTestContext = () => extension.restoreContext();
    extension.loseContext();
    return stage.frames;
  }, stageHook);
  await page.waitForFunction(([view, poster]) => {
    const style = getComputedStyle(document.querySelector(poster));
    return document.querySelector(view).classList.contains('is-context-lost')
      && style.visibility === 'visible' && Number(style.opacity) === 1;
  }, [viewSelector, posterSelector]);
  const correct = await page.evaluate(([hook, custom]) => {
    const still = window[hook].stage.recoveryStill;
    if (!custom) return !still;
    return still?.isConnected && getComputedStyle(still).visibility === 'visible' && window.matchesRecoveryImage(still);
  }, [stageHook, customized]);
  assert.ok(correct, name + ' displayed the wrong recovery image');
  await page.evaluate(([hook, custom]) => {
    if (custom) window[hook].setMode(false);
    window.blockRecoveryImage = false;
    window.restoreTestContext();
  }, [stageHook, customized]);
  await page.waitForFunction(([hook, view, before]) =>
    window[hook].stage.frames > before && document.querySelector(view).classList.contains('is-live'),
  [stageHook, viewSelector, framesBefore]);
  if (customized) await page.waitForFunction((hook) => {
    const stage = window[hook].stage;
    return stage.mode === 'day' && stage.drawnDusk === 0 && !window.matchesRecoveryImage(stage.recoveryStill);
  }, stageHook);
  console.log('PASS', name + (customized ? ' retains the customized image through loss and redraws the updated design' : ' shows the shipped poster before its first capture'));
}

(async () => {
  const browser = await chromium.launch({ args: real ? ['--enable-gpu', '--ignore-gpu-blocklist']
    : ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  try {
    const page = await browser.newPage({ viewport: { width: 960, height: 720 } });
    if (!real && process.env.LOW_TIER !== '1') await page.addInitScript({ path: path.join(__dirname, '..', 'fakegpu.js') });
    await page.addInitScript(() => {
      window.Worker = class extends Worker {
        postMessage(request, ...args) {
          this.checksSB9 = request?.state?.type === 'sb9';
          return super.postMessage(request, ...args);
        }
        set onmessage(handler) {
          super.onmessage = handler && ((event) => {
            if (this.checksSB9 && window.holdLotCheck) window.deliverLotCheck = () => handler.call(this, event);
            else handler.call(this, event);
          });
        }
      };
    });
    const errors = [];
    page.on('pageerror', (err) => errors.push(err.message));
    page.on('console', (msg) => { if (msg.type() === 'error') errors.push(msg.text()); });
    await page.goto(base + '/design-your-adu/?studio-debug');
    await page.waitForSelector('.st-view.is-live');
    const result = await page.evaluate(async () => {
      const studio = window.__studio, stage = studio.stage;
      const draw = () => new Promise(requestAnimationFrame);
      const settle = async () => {
        const deadline = performance.now() + 10000;
        await draw();
        while (studio.modelPending || stage.lightMotion || stage.transition) {
          if (performance.now() > deadline) throw new Error('Studio transition did not settle');
          await draw();
        }
      };
      const light = () => [stage.sun.intensity, stage.hemi.intensity, stage.renderer.toneMappingExposure, stage.drawnDusk];
      const finish = () => {
        const roof = stage.mats.get('roof');
        return [roof.color.getHex(), roof.roughness, roof.metalness];
      };
      // Capture the intended end states from real interactions so this check also works with
      // updated presets. The second pair of changes happens in the same animation frame.
      studio.setMode(true); await settle();
      const expectedLight = light();
      studio.setMode(false); await settle();
      studio.setMode(true); await draw();
      studio.set('ff', 'essential'); await settle();
      const actualLight = light();
      studio.setMode(false); await settle();
      studio.set('pkg', 'luxe'); await settle();
      const expectedFinish = finish();
      studio.set('pkg', 'signature'); await settle();
      studio.set('pkg', 'luxe'); await draw(); await draw();
      studio.setMode(true); await settle();
      return { expectedLight, actualLight, expectedFinish, actualFinish: finish() };
    });
    for (const [actual, expected] of [[result.actualLight, result.expectedLight], [result.actualFinish, result.expectedFinish]]) {
      assert.ok(actual.every((v, i) => Math.abs(v - expected[i]) < 1e-5), JSON.stringify(result));
    }
    console.log('PASS mixed finish and lighting changes reach their requested endpoints in both orders');
    const reversal = await page.evaluate(() => {
      const app = window.__studio, stage = app.stage;
      app.setMode(false);
      if (!stage.lightMotion) return null;
      stage.advanceLight(stage.lightMotion.start + stage.lightMotion.duration);
      app.setMode(true);
      const forward = stage.lightMotion;
      stage.advanceLight(forward.start + 120);
      const peak = stage.duskAmount;
      app.setMode(false);
      const from = stage.duskAmount;
      stage.advanceLight(stage.lightMotion.start + 50);
      return { peak, from, back: stage.duskAmount };
    });
    if (reversal) {
      assert.ok(reversal.peak > 0 && reversal.peak < .30, 'a 120 ms tap creates only partial dusk');
      assert.ok(Math.abs(reversal.from - reversal.peak) < .0001 && reversal.back < reversal.peak &&
        reversal.peak - reversal.back < .025, 'reversing the light starts at the displayed brightness without a one-frame flash');
      console.log('PASS a rapid day/dusk reversal eases back from the displayed light');
    } else {
      assert.equal(process.env.LOW_TIER, '1', 'the normal renderer must animate the lighting change');
    }
    await page.evaluate(() => { window.holdLotCheck = true; window.__studio.set('type', 'sb9'); });
    await page.waitForFunction(() => !!window.deliverLotCheck);
    const staleWasIgnored = await page.evaluate(() => {
      const note = document.querySelector('[data-st-note="kitchen"]');
      const slider = document.querySelector('#st-lot');
      note.textContent = 'Awaiting lot validation';
      slider.value = String(Number(slider.value) + Number(slider.step));
      slider.dispatchEvent(new Event('input', { bubbles: true }));
      // Deliver the previous lot's actual results before the debounced rebuild runs.
      window.holdLotCheck = false;
      window.deliverLotCheck();
      return note.textContent === 'Awaiting lot validation';
    });
    assert.ok(staleWasIgnored, 'A previous lot overwrote the current design during a slider gesture');
    await page.waitForFunction(() => document.querySelector('[data-st-note="kitchen"]').textContent !== 'Awaiting lot validation');
    console.log('PASS lot input discards stale worker results and validates the settled size');
    await checkContext(page, 'Studio', '__studio', '.st-view', '[data-st-poster]');
    await page.addInitScript(() => {
      window.blockRecoveryImage = true;
      const getContext = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (kind, ...args) {
        if (kind === '2d' && window.blockRecoveryImage && this.matches('.cfg-poster__image')) return null;
        return getContext.call(this, kind, ...args);
      };
    });
    await page.goto(base + '/?studio-debug#design-your-adu');
    await page.evaluate(() => {
      const top = document.querySelector('#design-your-adu').getBoundingClientRect().top + scrollY;
      if (window.__lenis) window.__lenis.scrollTo(top, { immediate: true, force: true });
      else scrollTo(0, top);
    });
    await page.getByRole('button', { name: 'View in 3D', exact: true }).click();
    await page.waitForSelector('[data-cfg-view].is-live', { timeout: 60000 });
    await checkContext(page, 'Homepage', '__aduLite', '[data-cfg-view]', '[data-cfg-poster]', false);
    await checkContext(page, 'Homepage', '__aduLite', '[data-cfg-view]', '[data-cfg-poster]');
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
})().catch((err) => { console.error(err); process.exitCode = 1; });
