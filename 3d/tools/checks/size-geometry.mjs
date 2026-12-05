// Run with node --experimental-transform-types 3d/tools/checks/size-geometry.mjs.
import assert from 'node:assert/strict';
import { Group, MeshStandardMaterial } from 'three';
import { Builder } from '../../../src/components/studio/scene/batch.ts';
import { GeometryMotion } from '../../../src/components/studio/scene/geometry-motion.ts';
import { createServer } from 'vite';

const material = new MeshStandardMaterial();
const motion = new GeometryMotion(new Group(), () => material);
function design(width, depth, variant, direct = false) {
  const b = new Builder();
  b.part('home/floor-0-adu', 'deform', () => {
    b.part('slab', 'deform', () => b.box(0, 0, 0, width, 1, depth, 'concrete'));
    b.push(width / 2, 1, depth);
    b.part('opening-' + variant, 'rigid', () => b.box(-2, 2, 0, 4, 3, 0.2, 'glass'));
    b.pop();
    b.part('wall-' + variant, 'deform', () => b.box(0, 0, depth - 1, width, 9, 1, 'stucco', { faces: 16 }));
  });
  motion.set(b.snapshot(), b.finish(), direct);
}
const component = (suffix) => motion.states.find((s) => s.key.endsWith(suffix));
function near(value, expected) {
  assert.ok(Math.abs(value - expected) < 1e-4, `expected ${expected}, got ${value}`);
}
function checkOpening(name, center, depth) {
  const s = component(name), p = s.ranges.flatMap((r) => [...r.pos].filter((_, i) => i % 3 === 0));
  near(Math.max(...p) - Math.min(...p), 4);
  near((Math.max(...p) + Math.min(...p)) / 2, center);
  near(s.matrix.elements[14], depth);
}
function checkWall(name) {
  const r = component(name).ranges[0];
  for (let i = 0; i < r.pos.length / 3; i++) near(r.uv[i * 2], r.pos[i * 3] / 4);
}
design(24, 20, 'a');
design(36, 30, 'b');
motion.update(.5);
checkOpening('opening-a', 15, 25);
checkOpening('opening-b', 15, 25);
checkWall('wall-a');
checkWall('wall-b');
design(28, 22, 'a');
motion.update(0);
checkOpening('opening-a', 15, 25);
motion.update(1);
design(32, 27, 'b', true);
checkOpening('opening-a', 16, 27);
design(40, 35, 'b', true);
checkOpening('opening-a', 20, 35);
checkOpening('opening-b', 20, 35);
checkWall('wall-a');
motion.dispose();

// Sample the strip above the entrance and window heads, where both configurations
// have uninterrupted stucco. A one-to-two-window change used to open a full-height slot.
const vite = await createServer({ configFile: false, optimizeDeps: { noDiscovery: true }, server: { middlewareMode: true, hmr: false }, appType: 'custom' });
try {
  const [{ defaultState }, { solve }, { buildSingle }, { openingsFor, openingsHouse, levelsFor }] = await Promise.all(
    ['data', 'layout', 'scene/build', 'openings'].map((name) => vite.ssrLoadModule('/src/components/studio/' + name + '.ts')));
  let priorSash, sawSecondSash = false;
  for (let sqft = 680; sqft <= 1200; sqft++) {
    const s = { ...defaultState(), sqft }, level = levelsFor(s, solve(s))[0];
    const sashes = openingsFor(level.lay, s, level.entry, level.shared).filter((o) => o.id.startsWith('living-front')).sort((a, b) => a.at - b.at);
    if (priorSash && priorSash.length !== sashes.length) {
      assert.equal(sashes[0].id, priorSash[0].id, 'widening the living room replaced its first window');
      assert.ok(Math.abs(sashes[0].at - priorSash[0].at) < .05, 'adding a sash displaced the existing one');
      sawSecondSash = true;
    }
    priorSash = sashes;
  }
  assert.ok(sawSecondSash, 'fixture must cross the second-window threshold');
  for (const width of [26.999, 27.001]) {
    const entry = openingsHouse(width, 30).find((o) => o.id === 'house-entry');
    near(entry.at, width / 2);
  }
  const design = (sqft, direct = false, options = {}) => {
    const s = { ...defaultState(), ...options, sqft }, b = new Builder();
    buildSingle(b, s, solve(s));
    motion.set(b.snapshot(), b.finish(), direct);
  };
  function continuous(side, height) {
    const slab = component('home/floor-0-adu/slab');
    const a = side === 's' ? 0 : 2, n = side === 's' ? 2 : 0;
    const footprint = slab.ranges.flatMap((r) => [...r.pos].filter((_, i) => i % 3 === a));
    const pieces = [];
    for (const s of motion.states) if (s.key.startsWith('home/floor-0-adu/') && (s.key.includes('/wall-' + side + '/') || (s.kind === 'rigid' && s.key.includes('/elevation-' + side + ':')))) {
      for (const r of s.ranges) for (let k = 0; k < r.pos.length; k += 12) {
        if (r.nor[k + n] < .99 || s.opacity <= .0001) continue;
        const values = [0, 3, 6, 9].map((j) => r.pos[k + j + a]);
        const heights = [0, 3, 6, 9].map((j) => r.pos[k + j + 1]);
        if (Math.min(...heights) > height || Math.max(...heights) < height) continue;
        let lo = Math.min(...values), hi = Math.max(...values);
        if (s.section && s.opacity < 1) {
          const section = s.section;
          assert.equal(section.axis, side === 's' ? 'x' : 'z');
          if (s.band) {
            lo = Math.max(lo, section.lo + s.band.lo * (section.hi - section.lo));
            hi = Math.min(hi, section.lo + s.band.hi * (section.hi - section.lo));
          } else if (section.reverse) lo = Math.max(lo, section.hi - s.opacity * (section.hi - section.lo));
          else hi = Math.min(hi, section.lo + s.opacity * (section.hi - section.lo));
        }
        if (hi > lo) pieces.push([lo, hi]);
      }
    }
    const inset = side === 'e' ? .45 : 0;
    let edge = Math.min(...footprint) + inset;
    for (const [lo, hi] of pieces.sort((a, b) => a[0] - b[0])) {
      assert.ok(lo <= edge + .002, `${side} facade slot of ${lo - edge} ft`);
      edge = Math.max(edge, hi);
    }
    near(edge, Math.max(...footprint) - inset);
  }
  const check = () => {
    for (const side of ['s', 'e']) for (const height of [1, 3, 5, 7.5, 9]) continuous(side, height);
  };
  const centers = (role) => motion.states.filter((s) => s.key.startsWith('home/floor-0-adu/') && s.key.includes('/opening-' + role + '-s-')).map((s) => s.matrix.elements[12]);
  design(1200); design(680);
  for (const t of [.2, .55, .8]) {
    motion.update(t);
    const xs = centers('living-front-0');
    assert.equal(xs.length, 2, 'fixture must switch facade patterns');
    near(Math.min(...xs), Math.max(...xs));
  }
  motion.update(1);
  design(1200, false, { beds: 2, baths: 2 }); motion.update(1);
  design(1200, false, { beds: 3, baths: 2 }); motion.update(.55);
  for (const role of ['living-front-0', 'living-front-1', 'entry']) {
    const xs = centers(role);
    assert.equal(xs.length, 2);
    near(Math.min(...xs), Math.max(...xs));
  }
  motion.update(1);
  design(680); motion.update(1); design(1200);
  // Sample the 4.5-foot second front living-room window at the filmstrip timestamps.
  for (const ms of [90, 220]) {
    motion.update(1 - (1 - ms / 500) ** 3);
    const sash = motion.states.find((s) => s.key.includes('/opening-living-front-1-'));
    assert.ok(sash, 'missing second front living-room sash');
    const xs = sash.ranges.flatMap((r) => [...r.pos].filter((_, i) => i % 3 === 0));
    near(Math.max(...xs) - Math.min(...xs), 4.5);
    check();
  }
  for (const t of [.15, .4, .5, .62, .78, .85]) { motion.update(t); check(); }
  design(700);
  for (const t of [0, .2, .4, .6, .8, 1]) { motion.update(t); check(); }
  design(1200, true);
  for (const ms of [40, 120, 200]) { motion.advanceDirect(performance.now() + ms); check(); }
  design(880, true); motion.advanceDirect(performance.now() + 45); check();
  design(680, true); motion.advanceDirect(performance.now() + 50); check();
  motion.advanceDirect(performance.now() + 500);
  design(880, true); motion.advanceDirect(performance.now() + 60);
  design(1200, true);
  for (const ms of [40, 90, 140, 200]) { motion.advanceDirect(performance.now() + ms); check(); }
  let seed = 1945;
  for (let i = 0; i < 32; i++) {
    seed = (1664525 * seed + 1013904223) >>> 0;
    const sqft = [680, 740, 880, 900, 1040, 1200][seed % 6];
    design(sqft, i % 5 !== 0);
    if (i % 5 === 0) motion.update(.55 + .4 * (seed / 2 ** 32));
    else motion.advanceDirect(performance.now() + 24 + (seed % 96));
    check();
  }
} finally { await vite.close(); motion.dispose(); material.dispose(); }
console.log('Rigid openings, interruption, wall texture density and facade coverage passed.');
