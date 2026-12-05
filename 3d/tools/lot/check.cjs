/** Fixture acceptance checks and review captures. BASE defaults to the production preview. */
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { screenshot, cache, readLot, viewports, launch, setup, visit, load } = require('./browser.cjs');

// Front/side/rear runs in parcel-ring order and the main recorded building index.
// These surveyed fixture references are independent of the production edge classifier.
const fixtures = {
  typical: { size: null, elsewhere: 800, witness: [-47.999256396, -6.966099539, 179.770818], edges: 'rsfs', house: 3 },
  narrow: { size: 800, witness: [43.047258193, -7.161714111, 0], edges: 'rsfs', house: 34 },
  pie: { size: 800, witness: [-24.072924513, -28.383340316, 51.858082], edges: 'fssrrssffff', house: 7 },
  corner: { size: 740, tighter: 800, witness: [-9.642771293, -39.955488875, 179.724542], edges: 'ssrsffffffssss', house: 46 },
  tight: { size: 460, tighter: 600, witness: [-6.22855354, 37.815804837, 179.775532], edges: 'sssffsr', house: 28 },
  hillside: { size: 800, witness: [57.300335891, -8.879606295, 45], edges: 'rrsfs', house: 27 },
  large: { size: 800, witness: [-38.326049905, 103.649343463, 90.09832], edges: 'ssfssr', house: 12 },
  burbank: { size: 450, tighter: 590, witness: [24.042532371, -3.307087356, 21.485443], edges: 'sfsr', house: 51 },
};
const names = Object.keys(fixtures);
const dot = (a, b) => a[0] * b[0] + a[1] * b[1];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
const signedArea = ring => ring.reduce((sum, a, i) => {
  const b = ring[(i + 1) % ring.length];
  return sum + a[0] * b[1] - a[1] * b[0];
}, 0) / 2;
const ringArea = ring => Math.abs(signedArea(ring));
function walls(ring) {
  return ring.map((a, i) => [a, ring[(i + 1) % ring.length]])
    .filter(([a, b]) => a[0] !== b[0] || a[1] !== b[1]);
}

// Clip the actual recorded polygon to the four ADU walls. Shoelace area works
// on the clipped path even if a concavity produces disconnected intersections.
function clippedArea(ring, clip) {
  let result = ring;
  for (const [u, v] of walls(clip)) {
    const value = p => (v[0] - u[0]) * (p[1] - u[1]) - (v[1] - u[1]) * (p[0] - u[0]);
    const output = [];
    for (const [p, q] of walls(result)) {
      const a = value(p), b = value(q);
      if ((a > 0) !== (b > 0)) {
        const t = a / (a - b);
        output.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]);
      }
      if (b > 0) output.push(q);
    }
    result = output;
  }
  return ringArea(result);
}

function pointSegment(p, a, b) {
  const edge = sub(b, a);
  const t = Math.max(0, Math.min(1, dot(sub(p, a), edge) / dot(edge, edge)));
  return Math.hypot(p[0] - a[0] - t * edge[0], p[1] - a[1] - t * edge[1]);
}
function clearance(rect, edges) {
  let gap = Infinity;
  for (const [a, b] of walls(rect)) for (const [c, d] of edges) {
    gap = Math.min(gap, pointSegment(a, c, d), pointSegment(b, c, d), pointSegment(c, a, b), pointSegment(d, a, b));
  }
  return gap;
}

// At each lateral station shared by the two polygons, the first ADU wall must
// be behind the last house wall. Stations at vertices suffice because the wall
// intersections interpolate linearly between them. This includes rear recesses.
function rearMargin(rect, house, inward) {
  const orient = ring => ring.map(([x,y]) => [-inward[1] * x + inward[0] * y, inward[0] * x + inward[1] * y]);
  const adu = orient(rect), main = orient(house);
  const minDepth = Math.min(...adu.map(p => p[1]));
  const farWall = Math.max(...main.map(p => p[1]));
  const left = Math.max(Math.min(...adu.map(p => p[0])), Math.min(...main.map(p => p[0])));
  const right = Math.min(Math.max(...adu.map(p => p[0])), Math.max(...main.map(p => p[0])));
  if (right <= left + 1e-8) return minDepth - farWall;
  function depths(poly, x) {
    const hits = [];
    for (const [[a,b],[c,d]] of walls(poly)) {
      if (x < Math.min(a,c) - 1e-8 || x > Math.max(a,c) + 1e-8) continue;
      if (Math.abs(c-a) < 1e-8) hits.push(b,d);
      else hits.push(b + (x-a) * (d-b) / (c-a));
    }
    return hits;
  }
  let weightedDepth = 0, weight = 0;
  for (const [a,b] of walls(main)) {
    const cross = a[0] * b[1] - a[1] * b[0];
    weightedDepth += (a[1] + b[1]) * cross;
    weight += cross;
  }
  let margin = minDepth - weightedDepth / (3 * weight);
  for (const x of [left, right, ...main.map(p => p[0]), ...adu.map(p => p[0])]) {
    if (x < left || x > right) continue;
    margin = Math.min(margin, Math.min(...depths(adu, x)) - Math.max(...depths(main, x)));
  }
  return margin;
}

function measure(name, lot, pose, width, depth) {
  const { edges, house } = fixtures[name];
  const angle = pose.rotation * Math.PI / 180, c = Math.cos(angle), s = Math.sin(angle);
  const rect = [[-1,-1],[1,-1],[1,1],[-1,1]].map(([u, v]) => [
    pose.x + u * width / 2 * c - v * depth / 2 * s, pose.y + u * width / 2 * s + v * depth / 2 * c,
  ]);
  const lotRing = lot.lot.rings[0], boundary = walls(lotRing);
  const front = [0, 0], winding = Math.sign(signedArea(lotRing));
  for (const [i, [a, b]] of boundary.entries()) if (edges[i] === 'f') {
    front[0] += winding * (a[1] - b[1]);
    front[1] += winding * (b[0] - a[0]);
  }
  const length = Math.hypot(...front);
  const inward = front.map(value => value / length);
  const main = lot.buildings[house];
  const behind = rearMargin(rect, main.ring, inward);
  const obstacles = lot.buildings.map(b => {
    const overlap = clippedArea(b.ring, rect) - (b.holes ?? []).reduce((sum, h) => sum + clippedArea(h, rect), 0);
    const gap = overlap > 1e-5 ? 0 : clearance(rect, [b.ring, ...(b.holes ?? [])].flatMap(walls));
    return { overlap, gap };
  });
  const insideArea = clippedArea(lotRing, rect) -
    lot.lot.rings.slice(1).reduce((sum, hole) => sum + clippedArea(hole, rect), 0);
  return { behind, outsideArea: Math.max(0, width * depth - insideArea),
    overlapArea: Math.max(0, ...obstacles.map(o => o.overlap)), nearestBuilding: Math.min(...obstacles.map(o => o.gap)),
    side: clearance(rect, boundary.filter((_, i) => edges[i] === 's')),
    rear: clearance(rect, boundary.filter((_, i) => edges[i] === 'r')), house: obstacles[house].gap };
}

function assertDetached(name, lot, pose, width, depth) {
  const measurements = measure(name, lot, pose, width, depth);
  assert(measurements.overlapArea < 1e-4, name + ' overlaps a recorded building by ' + measurements.overlapArea + ' sq ft');
  assert(measurements.outsideArea < 1e-4, name + ' crosses the parcel by ' + measurements.outsideArea + ' sq ft');
  assert(measurements.behind >= -.001, name + ' crosses the surveyed rear wall silhouette by ' + -measurements.behind + ' ft');
  assert(measurements.side >= 3.999 && measurements.rear >= 3.999, name + ' enters the setback band');
  // In addition to wall-based setback dimensions, the projected pitched roof
  // (0.42-foot eaves, 0.28-foot thickness) must avoid every recorded building.
  const roof = measure(name, lot, pose, width + .84, depth + .84 + .28 * Math.sin(Math.atan(.21)));
  assert(roof.overlapArea < .0001, name + ' roof overlaps recorded walls by ' + roof.overlapArea + ' sq ft');
  return measurements;
}

// Feasible lower bounds from independent GEOS polygon erosion, measured
// again against the source records. Allow 3 inches for the continuous search.
function assertComfort(name, lot, width, depth, actual) {
  const [x, y, rotation] = fixtures[name].witness;
  const witness = assertDetached(name, lot, { x, y, rotation }, width, depth);
  // Every detached fixture here has a surveyed rear layout with three feet
  // to *all* buildings at this size. That threshold applies to the first draw
  // even if the larger footprint offered to the owner would sit closer.
  assert(witness.nearestBuilding >= 3, name + ' needs a three-foot rear witness');
  assert(actual.nearestBuilding >= 3 - .00002, name + ': default is only ' +
    actual.nearestBuilding.toFixed(4) + ' ft from a recorded building');
  assert(actual.nearestBuilding >= witness.nearestBuilding - .25,
    name + ': nearest recorded building is ' + actual.nearestBuilding.toFixed(2) +
    ' ft away; a known rear position achieves ' + witness.nearestBuilding.toFixed(2) + ' ft');
}

// Capture slab dimensions and the group transform at the renderer’s first
// visible draw, including the airborne part of the landing. Watching only
// __lot.state.ready would miss a house drawn at the origin during setup.
async function watchLanding(page) {
  await page.evaluate(() => {
    document.addEventListener('lot:ready', () => {
      window.__firstDetached = null;
      window.__observedRenders = 0;
      const { stage } = window.__lot, render = stage.renderer.render;
      stage.renderer.render = function(...args) {
        window.__observedRenders++;
        if (!window.__firstDetached) {
          for (const group of stage.root.children) {
            if (!group.visible) continue;
            const pieces = group.children.find(child => child.isGroup)?.children.find(child => child.isInstancedMesh);
            if (!pieces?.visible || !pieces.count || !pieces.material.opacity) continue;
            const slab = pieces.instanceMatrix.array;
            pieces.computeBoundingBox();
            const { min, max } = pieces.boundingBox;
            window.__firstDetached = { x: group.position.x, y: -group.position.z, rotation: group.rotation.y * 180 / Math.PI,
              width: Math.abs(slab[0]), depth: Math.abs(slab[10]),
              bounds: { x: (min.x + max.x) / 2, z: (min.z + max.z) / 2, width: max.x - min.x, depth: max.z - min.z } };
          }
        }
        return render.apply(this, args);
      };
    }, { once: true });
  });
}

async function readState(page) {
  return page.evaluate(() => {
    const { state, stage } = window.__lot;
    const text = document.body.innerText;
    const labels = [...stage.host.querySelectorAll('[data-lot-label]')].filter(el => {
      const style = getComputedStyle(el);
      return el.getClientRects().length && style.visibility !== 'hidden' && Number(style.opacity) > .5;
    }).map(el => ({ text: el.textContent, rect: el.getBoundingClientRect().toJSON() }));
    return { pose: state.pose, fit: state.fit, type: state.type, size: state.size, width: state.width, depth: state.depth,
      nearestSize: state.nearestSize, text, labels, rendered: window.__firstDetached, drawsObserved: window.__observedRenders,
      verdict: document.querySelector('#lot-verdict').textContent,
      note: document.querySelector('#lot-fit-note').textContent,
      sizeText: document.querySelector('#lot-size-value').textContent,
      slider: Number(document.querySelector('#lot-size').value),
      authority: document.querySelector('#lot-permit').textContent,
      source: document.querySelector('#lot-source').textContent,
      live: document.querySelector('#lot-live').textContent, calls: stage.renderer.info.render.calls };
  });
}

async function keyboard(page, name, lot) {
  // Test a legal cardinal direction selected from the recorded geometry.
  // A maximum-size footprint can be wedged on every side; in that case
  // explicitly reduce its floor area first, as a homeowner would.
  const directions = [['ArrowDown', 0, -1], ['ArrowUp', 0, 1], ['ArrowLeft', -1, 0], ['ArrowRight', 1, 0]];
  for (const size of [null, 400]) {
    if (size) await page.evaluate(n => window.__lot.set('size', n), size);
    const start = await readState(page);
    for (const [key, dx, dy] of directions) {
      const pose = {...start.pose, x: start.pose.x + dx, y: start.pose.y + dy};
      const gap = measure(name, lot, pose, start.width, start.depth);
      if (gap.outsideArea > .0001 || gap.overlapArea > .0001 || gap.side < 4 || gap.rear < 4) continue;
      await page.locator('#lot-adu').focus();
      await page.keyboard.press(key);
      const after = await readState(page);
      const moved = Math.hypot(after.pose.x - start.pose.x, after.pose.y - start.pose.y);
      assert(Math.abs(moved - 1) < .01 && after.fit.fits, key + ' should move the ADU one foot, moved ' + moved);
      assert.match(after.live, /feet from/i, 'Keyboard live status must announce the clearances');
      return;
    }
  }
  assert.fail('Expected an available cardinal direction for a detached ADU');
}

function assertLabels(labels, viewport) {
  assert(labels.length, 'Expected visible model annotations');
  for (let i = 0; i < labels.length; i++) {
    const { text, rect: a } = labels[i];
    assert(a.left >= -1 && a.top >= -1 && a.right <= viewport.width + 1 && a.bottom <= viewport.height + 1,
      'Label beyond viewport: ' + text);
    for (const { text: other, rect: b } of labels.slice(i + 1)) {
      const overlap = Math.min(a.right,b.right) - Math.max(a.left,b.left) > 1 &&
        Math.min(a.bottom,b.bottom) - Math.max(a.top,b.top) > 1;
      assert(!overlap, 'Overlapping labels: ' + text + ' / ' + other);
    }
  }
}

async function run(browser, size) {
  const { page, context, errors } = await setup(browser, size);
  const out = path.join(cache, size, 'fixtures');
  fs.mkdirSync(out, { recursive: true });
  const report = [];
  try {
    await visit(page);
    for (const name of names) {
      const lot = readLot(name);
      console.log(size, 'Loading', name);
      try {
        await watchLanding(page);
        await load(page, lot);
        // An unplaced plan becomes actionable before its block labels finish
        // fading in. Wait for the rendered end state before testing annotations.
        await page.waitForFunction(() => [...window.__lot.stage.host.querySelectorAll('[data-lot-label]')]
          .some(el => el.getClientRects().length && Number(getComputedStyle(el).opacity) > .5));
        const state = await readState(page);
        await screenshot(page, path.join(out, name + '.png'));
        assert(state.text.includes(lot.lot.area.toLocaleString('en-US')), 'Visible recorded lot area');
        assert(state.text.includes(String(lot.lot.house.yearBuilt)), 'Visible year');
        assert(state.text.includes(lot.lot.house.sqft.toLocaleString('en-US')), 'Visible living area');
        assert.equal(state.authority, name === 'burbank' ? 'City of Burbank' : 'LADBS');
        assert.match(state.source, /County of Los Angeles public records/);
        assert.match(state.source, /2020/);
        assert.match(state.live, state.fit.fits ? /fits/i : /fit/i);
        assert(state.calls > 0 && state.calls < 60, 'Draw calls ' + state.calls);
        assert(state.drawsObserved > 0, 'Camera actually drew this lot');
        assertLabels(state.labels, page.viewportSize());
        let clearance = null, roofOverlapArea = null, tighter = null;
        const expected = fixtures[name];
        if (state.pose) {
          assert(state.rendered, 'Expected the rendered detached model');
          const drawn = state.rendered;
          clearance = assertDetached(name, lot, drawn, drawn.width, drawn.depth);
          const box = drawn.bounds, angle = drawn.rotation * Math.PI / 180;
          const physical = { x: drawn.x + Math.cos(angle) * box.x + Math.sin(angle) * box.z,
            y: drawn.y + Math.sin(angle) * box.x - Math.cos(angle) * box.z, rotation: drawn.rotation };
          const rendered = measure(name, lot, physical, box.width, box.depth);
          assert(box.width > drawn.width && box.depth > drawn.depth, 'Geometry includes the roof overhang');
          roofOverlapArea = rendered.overlapArea;
          assert(roofOverlapArea < .0001, 'First visible roof overlaps a recorded building by ' + roofOverlapArea);
          assert(Math.hypot(drawn.x - state.pose.x, drawn.y - state.pose.y) < .001, 'First drawing and settled position agree');
          assert(Math.abs(drawn.width - state.width) < .001 && Math.abs(drawn.depth - state.depth) < .001, 'Rendered footprint dimensions');
          assert(Math.abs(drawn.width * drawn.depth - state.size) < .01, 'Rendered floor area equals the selected size');
          assert.equal(state.fit.fits, true);
          assert.equal(state.fit.frontYard, false);
          for (const kind of ['side', 'rear', 'house']) {
            assert(Math.abs(state.fit.clearances[kind] - clearance[kind]) < .02, kind + ' dimension must measure the surveyed geometry');
          }
          assert.equal(state.size, expected.size, 'Largest rear size up to 800 sq ft with three feet to every building');
          assert.equal(state.slider, state.size, 'Area slider matches rendered floor area');
          assert.equal(state.sizeText, state.size + ' sq ft');
          assert.equal(state.verdict, 'Fits');
          assertComfort(name, lot, state.width, state.depth, clearance);
          if (state.size < 800) {
            assert.match(state.note, /3 (ft|feet)/i, 'Panel explains the clearance used to size the default');
            assert(state.note.includes(state.size + ' sq ft') && state.note.includes('800 sq ft'), 'Panel explains requested and displayed sizes');
          }
          const choice = page.locator('#lot-size-choice');
          if (expected.tighter) {
            assert(await choice.isVisible(), 'Offer the larger rear arrangement as a secondary action');
            const label = await choice.innerText();
            assert(label.includes(expected.tighter + ' sq ft') && /closer/i.test(label), 'Link names the larger size and proximity');
            await choice.press('Enter');
            const alternative = await readState(page);
            assert.equal(alternative.slider, expected.tighter);
            assert.equal(alternative.sizeText, expected.tighter + ' sq ft');
            assert.equal(alternative.size, expected.tighter);
            assert(alternative.pose && alternative.fit.fits && !alternative.fit.frontYard);
            const gap = assertDetached(name, lot, alternative.pose, alternative.width, alternative.depth);
            assert(gap.nearestBuilding < 3 && gap.nearestBuilding > 0,
              'The larger user-selected plan fits with less than three feet to the closest building');
            assert.match(label, gap.house > gap.nearestBuilding + .01 ? /another building/i : /house/i,
              'Identify which recorded building limits the larger layout');
            assert(alternative.note.includes(gap.nearestBuilding.toFixed(2) + ' ft'),
              'After choosing the larger design, the panel reports its measured distance');
            tighter = { size: alternative.size, house: gap.house, nearestBuilding: gap.nearestBuilding };
            assert((await choice.innerText()).includes(state.size + ' sq ft'), 'Offer a return to the initial size');
            await choice.press('Enter');
            const back = await readState(page);
            assert.equal(back.size, state.size);
            assert.deepEqual(back.pose, state.pose, 'Return to exactly the original clear placement');
          } else {
            assert(await choice.isHidden(), 'No larger alternative to the requested design');
          }
          await keyboard(page, name, lot);
        } else {
          assert.equal(state.rendered, null, 'No detached mesh should appear when the backyard cannot fit one');
          assert.equal(expected.size, null, 'A known fitting rear footprint must land');
          assert.equal(state.fit.fits, false);
          assert.match(state.verdict, /doesn.t fit/i);
          assert.match(state.note, /400 sq ft.+behind|behind.+400 sq ft/i);
          assert.equal(state.nearestSize, expected.elsewhere);
          if (expected.elsewhere) assert(state.note.includes(expected.elsewhere + ' sq ft'), 'Panel states the largest alternate fit');
          const button = page.locator('#lot-conversion');
          assert(await button.isVisible(), 'A qualifying recorded garage should be offered');
          assert.equal(await button.getAttribute('aria-pressed'), 'false', 'Offer conversion without automatically selecting it');
          await button.evaluate(el => el.click());
          assert.equal((await readState(page)).type, 'conversion');
        }
        report.push({ name, placement: state.pose ? 'rear' : 'unplaced', size: state.pose ? state.size : null,
          nearestSize: state.nearestSize, clearance, roofOverlapArea, tighter, panel: state.note, calls: state.calls });
      } catch (err) {
        report.push({ name, error: err.message });
      }
      console.log(size, JSON.stringify(report.at(-1)));
    }
    fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify({ size, report, errors }, null, 2));
    assert.deepEqual(errors, []);
    assert(!report.some(row => row.error), 'Fixture checks failed. See ' + out);
  } finally { await context.close(); }
}

module.exports = { fixtures, measure, assertDetached, assertComfort };
if (require.main === module) (async () => {
  const browser = await launch();
  try { for (const size of viewports) await run(browser, size); } finally { await browser.close(); }
})().catch(err => { console.error(err); process.exitCode = 1; });
