/** Compare one lighting/finish edit with the same edit during a stream of geometry builds. */
const assert = require('node:assert/strict');
const path = require('node:path');
const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  try {
    const page = await browser.newPage({ viewport: { width: 800, height: 720 } });
    await page.addInitScript({ path: path.join(__dirname, '../fakegpu.js') });
    await page.goto((process.env.BASE || 'http://127.0.0.1:4399') + '/design-your-adu/?studio-debug');
    await page.waitForFunction(() => window.__studio?.stage?.frames > 0 && !window.__studio.stage.revealPending);
    const result = await page.evaluate(async () => {
      const app = window.__studio, stage = app.stage;
      const slider = document.querySelector('#st-sqft');
      const poses = [], build = stage.build;
      // Capture two actual geometries from the range, then replay them on the exact same clock.
      stage.build = function(state, compose, options) {
        poses.push({ state: { ...state }, compose });
        return build.call(this, state, compose, options);
      };
      for (const area of [830, 950]) {
        slider.value = String(area);
        slider.dispatchEvent(new Event('input', { bubbles: true }));
        const deadline = performance.now() + 3000;
        do {
          await new Promise(requestAnimationFrame);
          if (performance.now() > deadline) throw Error('Range geometry did not arrive from the model worker');
        } while (app.modelPending);
      }
      stage.build = build;
      if (poses.length < 2) throw Error('Range did not produce both geometries');
      const now = performance.now.bind(performance);
      let clock = now();
      Object.defineProperty(performance, 'now', { configurable: true, value: () => clock });
      function run(resize, switchFinish = false) {
        app.setMode(false);
        stage.setFinish({ ...poses[0].state, fx: 'essential', ff: 'essential' });
        clock += 600; stage.advanceLight(clock);
        app.setMode(true);
        stage.setFinish({ ...poses[0].state, fx: 'luxe', ff: 'luxe' });
        const start = clock, samples = [];
        const maps = [...stage.textures.tracks.values()].filter(track => track.mix.value === 0);
        if (!maps.length) throw Error('Finish change did not animate a texture');
        let bakes = 0;
        for (let i = 1; i <= 30; i++) {
          clock = start + 500 * i / 30;
          stage.advanceLight(clock);
          samples.push({ dusk: stage.duskAmount, sun: stage.sun.intensity, mix: maps[0].mix.value });
          if (resize && i < 30) {
            const pose = poses[i % 2], previous = maps[0].from.value;
            const finish = switchFinish && i >= 15 ? 'essential' : 'luxe';
            stage.build({ ...pose.state, fx: finish, ff: finish }, pose.compose, { direct: true });
            if (previous !== maps[0].from.value) bakes++;
          }
        }
        return { samples, bakes };
      }
      try { return { alone: run(false), dragging: run(true), switched: run(true, true) }; }
      finally { delete performance.now; }
    });
    const sample = pass => [15, 21, 30].map(i => +pass.samples[i - 1].dusk.toFixed(4));
    console.log(JSON.stringify({ alone: sample(result.alone), dragging: sample(result.dragging), textureReplacements: result.dragging.bakes }));
    for (let i = 0; i < 30; i++) for (const channel of ['dusk', 'sun', 'mix']) {
      assert.ok(Math.abs(result.alone.samples[i][channel] - result.dragging.samples[i][channel]) < 1e-5, 'Geometry changed the ' + channel + ' trajectory at frame ' + (i + 1));
    }
    assert.equal(result.dragging.bakes, 0, 'An unchanged finish transition keeps the same source map throughout a drag');
    assert.equal(result.switched.bakes, 1, 'Changing the target material captures its displayed map once');
    const midpoint = result.alone.samples[14].mix;
    for (let i = 15; i < 30; i++) {
      const targetMix = (result.alone.samples[i].mix - midpoint) / (1 - midpoint);
      assert.ok(Math.abs(result.switched.samples[i].mix - targetMix) < 1e-5, 'Replacement map follows the remaining light curve');
      assert.ok(Math.abs(result.switched.samples[i].dusk - result.alone.samples[i].dusk) < 1e-5, 'Changing a map preserves sky brightness');
    }
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
