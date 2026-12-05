// Run with node --experimental-transform-types 3d/tools/checks/option-geometry.mjs.
import assert from 'node:assert/strict';
import { Group, MeshStandardMaterial } from 'three';
import { createServer } from 'vite';
import { Builder } from '../../../src/components/studio/scene/batch.ts';
import { GeometryMotion } from '../../../src/components/studio/scene/geometry-motion.ts';

const vite = await createServer({ configFile: false, optimizeDeps: { noDiscovery: true }, server: { middlewareMode: true, hmr: false }, appType: 'custom' });
const material = new MeshStandardMaterial(), motion = new GeometryMotion(new Group(), () => material);
try {
  const [{ defaultState }, { solve }, { buildSingle }] = await Promise.all(
    ['data', 'layout', 'scene/build'].map(name => vite.ssrLoadModule('/src/components/studio/' + name + '.ts')));
  const base = defaultState();
  function draw(changes = {}, opts = {}) {
    const s = { ...base, ...changes, opts: { ...base.opts, ...opts } }, b = new Builder();
    buildSingle(b, s, solve(s));
    motion.set(b.snapshot(), b.finish());
  }
  const find = part => motion.states.filter(s => s.key.includes(part));
  const coords = (shape, axis) => shape.ranges.flatMap(r => [...r.pos].filter((_, i) => i % 3 === axis));
  const near = (a, b) => assert.ok(Math.abs(a - b) < .002, a + ' differs from ' + b);
  draw(); draw({}, { skylights: true, solar: true }); motion.update(.42);
  for (const s of [...find('/skylight-'), ...find('/solar-')]) {
    const wipe = s.ranges.flatMap(r => [...r.wipe]);
    assert.ok(Math.min(...wipe) < .15 && Math.max(...wipe) > .85, s.key + ' should reveal across its own bounds');
  }
  const receivers = motion.batches.filter(b => b.wipe && b.mesh.receiveShadow && !b.mesh.castShadow);
  assert.ok(receivers.length && receivers.every(b => b.mesh.customDepthMaterial), 'VSM receivers must clip the same silhouette');
  draw({}, { porch: true }); motion.update(1); draw({}, { porch: true, deck: true }); motion.update(.5);
  assert.ok(find('porch-canopy').length && find('porch-canopy').every(s => s.opacity === 1 && !s.section));
  draw({ baths: 1.5 }); motion.update(1); draw({ baths: 1.5, stories: 2 });
  const upper = () => find('/floor-1').filter(s => s.kind === 'rigid' && s.key.includes('/opening-'));
  let last;
  for (const t of [.15, .42, .67]) {
    motion.update(t);
    assert.ok(upper().length && upper().every(s => Number.isFinite(s.storyFloor)), 'sashes and wall must share the floor cutoff');
    const s = upper()[0], y = Math.min(...coords(s, 1));
    if (last) assert.ok(y > last.y);
    last = { key: s.key, y };
  }
  draw({ baths: 1.5 }); near(Math.min(...coords(motion.states.find(s => s.key === last.key), 1)), last.y);
  for (const [from, to] of [['gable','shed'], ['shed','flat'], ['flat','gable']]) {
    const accessories = { skylights: true, solar: true };
    draw({ roof: from }, accessories); motion.update(1);
    draw({ roof: to }, accessories);
    for (const t of [0, .23, .58, 1]) {
      motion.update(t);
      for (const sign of [-1, 1]) {
        const panels = find('home/roof-shell/panel-' + sign + '-2');
        assert.ok(panels.length);
        for (const panel of panels.slice(1)) panel.ranges[0].pos.forEach((v,i) => near(v,panels[0].ranges[0].pos[i]));
      }
      for (const i of [0,1]) {
        const wall = find('/infill-eave-' + i)[0], cap = find('/infill-cap-' + i)[0];
        near(Math.max(...coords(wall, 1)), Math.min(...coords(cap, 1)));
      }
      for (const s of [...find('/skylight-'), ...find('/solar-')]) {
        assert.equal(s.kind, 'rigid');
        const x = coords(s,0);
        near(Math.max(...x) - Math.min(...x), s.key.includes('/solar-') ? 3.3 : 2.7);
      }
    }
  }
  console.log('Local accessory reveals, receiver shadows, retained canopy, story reversal, roof decks, coping and rigid rooftop fixtures passed.');
} finally {
  motion.dispose(); material.dispose(); await vite.close();
}
