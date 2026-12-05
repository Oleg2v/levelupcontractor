/** Regression for worker results from lot-depth limits on opposite sides of a feasibility threshold. */
import { test, expect } from 'playwright/test';
import { readFileSync } from 'node:fs';
import { defaultState } from '../src/components/studio/data';
import { collectFitEstimates, minArea, reuseFitEstimates, solve, type FitEstimates } from '../src/components/studio/layout';
import { sb9Rules } from '../src/components/studio/sb9';
import { maxHomeArea, projectSB9 } from '../src/components/studio/site';
import { change, normalize } from '../src/components/studio/state';

test('growing the default house keeps rooms on their side of the hall and moves their centers continuously', () => {
  const design = defaultState();
  const start = minArea(design)!;
  let previous = solve({ ...design, sqft: start }).floors[0];
  let largestStep = 0;
  for (let sqft = start + 1; sqft <= 1200; sqft++) {
    const { floors, ok } = solve({ ...design, sqft });
    expect(ok).toBe(true);
    for (const room of floors[0].rooms) {
      const old = previous.rooms.find(r => r.name === room.name && r.kind === room.kind);
      if (!old) continue;
      expect(room.back).toBe(old.back);
      largestStep = Math.max(largestStep, Math.hypot(
        room.x - old.x + (room.w - old.w) / 2,
        room.z - old.z + (room.d - old.d) / 2,
      ));
    }
    previous = floors[0];
  }
  expect(largestStep).toBeLessThan(.05); // ft per one-square-foot input, including bedroom shape boundaries
});

test('minimum areas retain the full precision of each footprint limit', () => {
  const design = defaultState();
  Object.assign(design, { type: 'detached', beds: 0, baths: 1, kitchen: 'galley', laundry: 'closet' });
  const minimum = (maxD: number) => minArea(design, { maxW: 42, maxD }, 300, 800);
  const worker = collectFitEstimates(() => minimum(15.181));
  expect(worker.result).toBe(400);
  expect(minimum(15.219)).toBe(410);
  reuseFitEstimates(worker.estimates);
  expect(minimum(15.219)).toBe(410);
  expect(minimum(15.181)).toBe(400);
});

test('the server seed includes the same exact estimates on warm and cold builds', () => {
  const design = defaultState();
  const calculate = () => ({ layout: solve(design), min: minArea(design) });
  const cold = collectFitEstimates(calculate, true);
  const warm = collectFitEstimates(calculate, true);
  expect(warm).toEqual(cold);
  expect(cold.estimates.spans.length).toBeGreaterThan(0);
  expect(cold.estimates.minimums.length).toBe(1);
  expect(collectFitEstimates(calculate).estimates).toEqual({ spans: [], suites: [], minimums: [] });
});

test('the built Studio seeds the exact default SB 9 switch without changing its project or slider bound', () => {
  const html = readFileSync('dist/design-your-adu/index.html', 'utf8');
  const attribute = html.match(/\bdata-st-fit="([^"]+)"/);
  expect(attribute, 'build the Studio before checking its emitted seed').toBeTruthy();
  const seed: FitEstimates = JSON.parse(attribute![1].replaceAll('&quot;', '"').replaceAll('&amp;', '&'));
  const calculate = () => {
    const design = normalize(defaultState());
    const notice = change(design, 'type', 'sb9', sb9Rules);
    return { design, notice, project: projectSB9(design), maximum: maxHomeArea(design) };
  };
  const cold = collectFitEstimates(calculate, true);
  // Comparing every used key prevents an existing in-process cache from masking a missing
  // SSR entry. These pairs include the exact floating-point lot limits and fixture spans.
  for (const group of ['spans', 'suites', 'minimums'] as const) {
    expect(seed[group]).toEqual(expect.arrayContaining(cold.estimates[group]));
  }
  expect(cold.result.project.ok).toBe(true);
  expect(cold.estimates.spans.length).toBeGreaterThan(0);
  reuseFitEstimates(seed);
  const reused = collectFitEstimates(calculate);
  expect(reused.result).toEqual(cold.result);
  expect(reused.estimates).toEqual({ spans: [], suites: [], minimums: [] });
});
