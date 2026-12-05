/** Check the displayed 2→3→2-bedroom plan, cutaway and reduced-motion alternative. */
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const path = require('node:path');

(async () => {
  const browser = await chromium.launch({
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  });
  try {
    for (const reducedMotion of ['no-preference', 'reduce']) {
      const context = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion });
      await context.addInitScript({ path: path.join(__dirname, '..', 'fakegpu.js') });
      const page = await context.newPage();
      await page.goto((process.env.BASE || 'http://127.0.0.1:4399') + '/design-your-adu/?a=1200&b=2&v=in&studio-debug');
      await page.waitForFunction(() => window.__studio?.stage?.frames && !window.__studio.stage.revealPending);

      if (reducedMotion === 'no-preference') {
        await page.evaluate(() => {
          __studio.stage.request = () => {};
          __studio.set('beds', 3);
        });
        await page.waitForFunction(() => !__studio.stage.compiling && __studio.stage.transition && __studio.stage.tags.some(tag => tag.el.textContent === 'Bedroom 3'));

        const samples = await page.evaluate(() => {
          const stage = __studio.stage;
          const transition = stage.transition;
          function capture(fraction) {
            stage.advanceDesign(transition.start + fraction * transition.duration);
            const interior = stage.geometry.states.filter(part => part.key.includes('/interior'));
            const floor = interior.find(part => part.key.endsWith('/interior'));
            const retainedBed = interior.find(part => part.key.includes('fixture-Bedroom 1-bed-bed-'));
            const arrivingBed = interior.find(part => part.key.includes('fixture-Bedroom 3-bed-bed-'));
            const heights = arrivingBed?.ranges.flatMap(range =>
              [...range.pos].filter((_, coordinate) => coordinate % 3 === 1)
            ) || [];
            const vertices = retainedBed?.ranges[0].pos;
            const edges = vertices ? [3, 6, 9].map(offset => Math.hypot(
              vertices[offset] - vertices[0],
              vertices[offset + 1] - vertices[1],
              vertices[offset + 2] - vertices[2],
            )) : [];
            return {
              floor: floor.opacity,
              rigid: retainedBed?.kind,
              arrivingHeight: Math.max(...heights) - Math.min(...heights),
              edges,
            };
          }
          return [0, .23, .50].map(capture);
        });
        for (const sample of samples) {
          assert.equal(sample.floor, 1, 'The common floor stays opaque throughout the room change');
          assert.equal(sample.rigid, 'rigid', 'The retained bed has its own physical pose');
          assert.ok(Math.abs(sample.arrivingHeight - 1.05) < .001, 'The arriving bed base keeps its thickness as it rises');
          sample.edges.forEach((length, index) => assert.ok(Math.abs(samples[0].edges[index] - length) < .001));
        }

        await page.evaluate(() => {
          const stage = __studio.stage;
          const transition = stage.transition;
          stage.advanceDesign(transition.start + transition.duration);
          delete stage.request;
          __studio.set('beds', 2);
        });
        await page.waitForFunction(() => !__studio.stage.transition && !__studio.stage.tags.some(tag => tag.el.textContent === 'Bedroom 3'));
      }

      await page.evaluate(() => __studio.setView('plan'));
      await page.waitForFunction(() => {
        const plan = document.querySelector('.st-plan');
        return !plan.hidden && !plan.getAnimations({ subtree: true }).length;
      });
      if (reducedMotion === 'reduce') {
        const effects = await page.evaluate(async () => {
          __studio.set('beds', 3);
          await new Promise(requestAnimationFrame);
          const papers = document.querySelectorAll('.st-plan__paper');
          const forward = papers[papers.length - 1].getAnimations()[0];
          forward.pause();
          forward.currentTime = 40;

          __studio.set('beds', 2);
          await new Promise(requestAnimationFrame);
          const reverse = document.querySelector('.st-plan__paper:last-child').getAnimations()[0];
          return [
            forward.effect.getTiming().duration,
            reverse.effect.getTiming().duration,
            document.querySelectorAll('.st-plan__paper').length,
          ];
        });
        assert.deepEqual(effects, [120, 120, 3]);
      } else {
        // Control only the JS frame queue and its timestamps while the actual UI renders.
        // Timers, compositor animations and the final plan geometry remain native.
        await page.evaluate(() => {
          const requestFrame = window.requestAnimationFrame;
          const cancelFrame = window.cancelAnimationFrame;
          const pending = new Map();
          let time = performance.now();
          let nextId = 0;

          Object.defineProperty(performance, 'now', { configurable: true, value: () => time });
          window.requestAnimationFrame = callback => {
            const id = ++nextId;
            pending.set(id, callback);
            return id;
          };
          window.cancelAnimationFrame = id => pending.delete(id);
          window.__stepPlan = {
            step(milliseconds) {
              time += milliseconds;
              const callbacks = [...pending.values()];
              pending.clear();
              callbacks.forEach(callback => callback(time));
            },
            finish() {
              window.requestAnimationFrame = requestFrame;
              window.cancelAnimationFrame = cancelFrame;
              delete performance.now;
              pending.forEach(callback => requestFrame(callback));
              pending.clear();
            },
          };
        });

        const sequence = await page.evaluate(() => {
          const clock = window.__stepPlan;
          function sample() {
            const bath = document.querySelector('[data-part="room-Bath 1"]');
            return {
              sheets: document.querySelectorAll('.st-plan__paper').length,
              width: bath ? Number(bath.getAttribute('width')) : null,
              names: document.querySelectorAll('[data-part="label-Bedroom 1"]').length,
            };
          }
          function edit(key, value) {
            __studio.set(key, value);
            clock.step(0);
          }

          const original = sample();
          edit('beds', 3);
          const start = sample();
          clock.step(110);
          const midway = sample();

          edit('beds', 2);
          const reversed = sample();
          clock.step(510);
          const restored = sample();

          edit('baths', 2);
          clock.step(85);
          const bathEdit = sample();
          edit('sqft', 1050);
          clock.step(90);
          const sizeEdit = sample();
          clock.step(510);
          clock.finish();

          return { original, start, midway, reversed, restored, bathEdit, sizeEdit };
        });
        for (const sample of Object.values(sequence)) {
          assert.equal(sample.sheets, 1, 'Compatible plans share one sheet');
          assert.equal(sample.names, 1);
        }
        assert.ok(Math.abs(sequence.start.width - sequence.original.width) < .001);
        assert.ok(Math.abs(sequence.midway.width - sequence.start.width) > .02, 'A retained room actually moves');
        assert.ok(Math.abs(sequence.reversed.width - sequence.midway.width) < .001, 'Reversal begins at the visible coordinates');
        assert.ok(Math.abs(sequence.restored.width - sequence.original.width) < .001);
      }

      await page.waitForFunction(() => document.querySelectorAll('.st-plan__paper').length === 1);
      console.log('PASS room layout continuity, ' + reducedMotion);
      await context.close();
    }
  } finally {
    await browser.close();
  }
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
