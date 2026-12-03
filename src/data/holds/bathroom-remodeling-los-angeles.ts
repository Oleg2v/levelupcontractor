/**
 * /bathroom-remodeling-los-angeles/ — holds and trims (design spec 4.2, 1.15). Block numbers are
 * the repo collection's (r<n> = blocks[n] of src/content/pages/bathroom-remodeling-los-angeles.json),
 * sentence numbers as src/data/holds/index.ts counts them. Plain data only (scripts/lint-copy.mjs
 * reads this file without Astro).
 *
 * Blocks the template never renders (r1–r3 buttons and the sidebar list, r14–r16 the cost
 * chapter, r34–r36 "Explore Our Other Services", replaced by the page turn's "All services", r38
 * the WordPress strip, r39 a button) are structure, not holds: the page's fill
 * (src/data/fills/bathroom-remodeling-los-angeles.ts) simply does not use them.
 */
import type { Allow, Hold } from './index';

export const holds: Hold[] = [
  // 01 Overview
  { block: 5, sentences: [3], reason: 'Guarantee and value claim ("…guaranteeing a remodel that enhances your home’s value and functionality.")', ask: 'Q5' },
  // 02 Why us
  { block: 7, reason: 'Garbled ("…supply winners that leave you taking a look at why did not we do this sooner?")', ask: 'Q7' },
  // 03 Services
  { block: 12, rows: [6], reason: 'Garbled row ("Affordable Updates — Quality changes to suit your precision")', ask: 'Q7' },
  // 04 Before & after
  { block: 18, clause: '.', reason: 'Trailing period of a heading (deletion only)' },
  // 05 Process (the CTA band's line is r17 s1)
  { block: 17, sentences: [2], reason: 'Return-on-investment promise ("…a remodel performed well returns them on their investment…")' },
  // 08 FAQ
  { block: 41, reason: '"Here are answers to five frequently asked questions" no longer holds (four are shown)' },
  { faq: [5], reason: 'Ranking word in the question ("How to choose the best bathroom remodeling contractor…")' },
];

export const allow: Allow[] = [];
