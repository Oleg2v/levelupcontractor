/** Regression for worker results from lot-depth limits on opposite sides of a feasibility threshold. */
import { test, expect } from 'playwright/test';
import { defaultState } from '../src/components/studio/data';
import { collectFitEstimates, minArea, reuseFitEstimates } from '../src/components/studio/layout';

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
