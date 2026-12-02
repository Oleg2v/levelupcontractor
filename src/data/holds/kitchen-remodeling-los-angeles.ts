/**
 * /kitchen-remodeling-los-angeles/ — holds and trims (design spec 4.1, 1.15). Block numbers are
 * the repo collection's (r<n> = blocks[n] of src/content/pages/kitchen-remodeling-los-angeles.json),
 * sentence numbers as src/data/holds/index.ts counts them. Plain data only (scripts/lint-copy.mjs
 * reads this file without Astro).
 *
 * Blocks the template never renders (r1–r3 buttons and the sidebar list, r35–r36 the cost
 * chapter, r37 s2, r39 the WordPress strip, r40 a button, r43–r45 "Explore Our Additional
 * Services", replaced by the page turn's "All services") are structure, not holds: the page's
 * fill (src/data/fills/kitchen-remodeling-los-angeles.ts) simply does not use them.
 */
import type { Allow, Hold } from './index';

export const holds: Hold[] = [
  // 01 Overview
  { block: 5, sentences: [2], reason: 'Stray "Kitchen Remodels" pasted into the sentence, and "architects" (in-house architects are unconfirmed)', ask: 'Q5' },
  // 02 Why us
  { block: 6, clause: 'Top ', reason: 'Ranking word in the heading (deletion only)', ask: 'Q14' },
  { block: 7, reason: 'Popularity claim ("homeowners consistently turn to…"); its second sentence only introduces the list' },
  // 03 Services
  { block: 14, reason: 'Heading of a near-duplicate row: r15 repeats r13 (Custom Kitchen Design) in other words' },
  { block: 15, reason: 'Near-duplicate of r13 (Custom Kitchen Design) in other words' },
  { block: 17, sentences: [1], reason: 'A pasted heading ("Custom Kitchen Cabinets Los Angeles Maximize Your Storage.")', ask: 'Q7' },
  // 05 Process
  { block: 24, reason: 'Garbled intro ("That streamlines the remodeling process into this 5-step process:")', ask: 'Q7' },
  { block: 25, clause: ':', reason: 'Trailing colon of a step title (deletion only)' },
  { block: 27, clause: ':', reason: 'Trailing colon of a step title (deletion only)' },
  { block: 29, clause: ':', reason: 'Trailing colon of a step title (deletion only)' },
  { block: 31, clause: ':', reason: 'Trailing colon of a step title (deletion only)' },
  { block: 33, clause: ':', reason: 'Trailing colon of a step title (deletion only)' },
  { block: 34, clause: ' and completing your remodel on time and in budget', reason: 'Schedule and budget guarantee (deletion only)', ask: 'Q5' },
  // 07 Reviews
  { block: 42, reason: '"5-star reviews" claim, a value promise and a garbled question' },
  // 08 FAQ
  { faq: [3], reason: 'The answer reads backwards ("Yes, for electrical, plumbing, or structural work.")', ask: 'Q13' },
  { faq: [4], clause: 'Remodeling ', reason: 'The company is "Level Up Contractor", not "Level Up Remodeling Contractor" (deletion only)' },
  { faq: [5], reason: 'Garbled answer ("Indeed, brilliant across the board for any budget.")', ask: 'Q13' },
];

export const allow: Allow[] = [];
