/**
 * /backyard-remodeling/ — holds and trims (design spec 4.6, 1.15). Block numbers are the repo
 * collection's (r<n> = blocks[n] of src/content/pages/backyard-remodeling.json), sentence numbers
 * as src/data/holds/index.ts counts them (a row's: of its text after the lead). Plain data only
 * (scripts/lint-copy.mjs reads this file without Astro).
 *
 * Blocks the template never renders (r1–r3 buttons and the sidebar list, r26–r27 the pairs'
 * blocks, whose photos the fill places, r38/r41 buttons, r40 the gallery strip) are structure, not
 * holds: the page's fill simply does not use them.
 */
import type { Allow, Hold } from './index';

export const holds: Hold[] = [
  // 01 Why us
  { block: 5, rows: [1], reason: 'Garbled ("Your skilled backyard remodeling contractors at the organization are well-educated…")', ask: 'Q7' },
  { block: 5, rows: [2], reason: 'Pricing claims ("…simply great service at a fair price.")', ask: 'Q5' },
  { block: 5, rows: [5], sentences: [1], reason: 'Guarantee ("…accelerated turnarounds, which guarantees that the project is finished as planned…")' },
  // 02 Services (the row titles: their one-item lists, colons trimmed)
  { block: 9, rows: [1], clause: ':', reason: 'Trailing colon of a title (deletion only)' },
  { block: 11, rows: [1], clause: ':', reason: 'Trailing colon of a title (deletion only)' },
  { block: 18, rows: [1], clause: ':', reason: 'Trailing colon of a title (deletion only)' },
  { block: 21, rows: [1], clause: ':', reason: 'Trailing colon of a title (deletion only)' },
  { block: 23, rows: [1], clause: ':', reason: 'Trailing colon of a title (deletion only)' },
  { block: 29, rows: [1], clause: ':', reason: 'Trailing colon of a title (deletion only)' },
  { block: 31, rows: [1], clause: ':', reason: 'Trailing colon of a title (deletion only)' },
  { block: 10, sentences: [1], reason: 'Garbled ("…hardscaping professionals who deliver completion patios…")', ask: 'Q7' },
  { block: 12, sentences: [2], reason: 'Garbled ("…a landscaping design that will give you your outdoors with natural beauty.")', ask: 'Q7' },
  { block: 15, reason: 'Ranking words and a garbled close ("state-of-the-art pizza ovens", "Like all our BBQ designs, it will keep…")', ask: 'Q7' },
  { block: 22, sentences: [1], reason: 'Garbled ("We design drought-tolerant.")', ask: 'Q7' },
  // 03 Before & after
  { block: 25, clause: '.', reason: 'Trailing period of a heading (deletion only)' },
  // 04 Process
  { block: 34, clause: ':', reason: 'Trailing colon of a heading (deletion only)' },
  { block: 36, clause: ':', reason: 'Trailing colon of a heading (deletion only)' },
  { block: 35, sentences: [2], reason: '"Whether adding a custom swimming pool…" (pools, unconfirmed)', ask: 'Q5' },
  { block: 37, sentences: [3], reason: 'Guarantee ("Our project management method guarantees your backyard remodel is delivered on schedule…")' },
];

export const allow: Allow[] = [];
