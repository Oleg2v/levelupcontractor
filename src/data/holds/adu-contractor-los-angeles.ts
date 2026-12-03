/**
 * /adu-contractor-los-angeles/ — holds and trims (design spec 4.3, 1.15). Block numbers are the
 * repo collection's (r<n> = blocks[n] of src/content/pages/adu-contractor-los-angeles.json),
 * sentence numbers as src/data/holds/index.ts counts them. Plain data only (scripts/lint-copy.mjs
 * reads this file without Astro).
 *
 * Blocks the template never renders (r1–r3 buttons and the sidebar list, r12–r13 the cost
 * heading and its intro with "competitive pricing" and a dated "2026", r27 the WordPress strip,
 * r28 a button, r31–r33 the closing block: "best course", unlinked contacts and a "form below" that
 * does not exist) are structure, not holds: the page's fill simply does not use them.
 */
import type { Allow, Hold } from './index';

export const holds: Hold[] = [
  // Cover
  { block: 0, clause: ' | ADU Builders & Construction', reason: 'A title-tag suffix in the H1 (deletion only)' },
  // 01 Overview
  { block: 4, sentences: [2], reason: 'Guarantee ("…every project we take on is guaranteed to be functional, aesthetic and valuable…")' },
  // 02 Why us
  { block: 7, clause: 'remodeling ', reason: 'The company is "Level Up Contractor", not "Level Up remodeling Contractor" (deletion only, as on Kitchens)' },
  { block: 7, sentences: [2], reason: 'Garbled ("…we just deliver hunts with results that you expect 10 out of 10 times.")', ask: 'Q7' },
  // 03 Services
  { block: 11, rows: [3], part: 'text', reason: 'Garbled ("…make a case for the budget homeowner who wants to avoid red tape and functionality.")', ask: 'Q7' },
  // 05 Before & after
  { block: 16, clause: '.', reason: 'Trailing period of a heading (deletion only)' },
  // 06 Permits
  { block: 20, sentences: [3], reason: '"Current laws permit units up to 1,200 sq ft…" (unconfirmed rule)', ask: 'Q5' },
  { block: 21, sentences: [2], reason: '"…the most recent 2026 changes…" (unconfirmed)', ask: 'Q5' },
  { block: 23, reason: 'Introduces the held neighborhoods list (r24)' },
  { block: 24, reason: 'Garbled, and contradicts the service-area list', ask: 'Q11' },
  // 08 FAQ
  { faq: [1], sentences: [2], reason: '"The Level Up Contractor process usually saves 20% of project time." (unconfirmed)', ask: 'Q5' },
  { faq: [3], reason: 'A legal statement about rentals ("LA regulations permit short- and long-term rentals with few limitations…")', ask: 'Q5' },
  { faq: [4], reason: 'Return-on-investment promise ("10–20% increase in property value")' },
];

export const allow: Allow[] = [];
