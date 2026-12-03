/**
 * /general-contractor-los-angeles/ — holds and trims (design spec 4.7, 1.15). Block numbers are
 * the repo collection's (r<n> = blocks[n] of src/content/pages/general-contractor-los-angeles.json),
 * sentence numbers as src/data/holds/index.ts counts them. Plain data only (scripts/lint-copy.mjs
 * reads this file without Astro).
 *
 * Blocks the template never renders (r1–r3 buttons and the sidebar list, r10 a repeated H2,
 * r24–r26 the before/after pairs (small, low-resolution files), r42 a keyword heading, r44 the
 * gallery strip, r45 a button) are structure, not holds: the page's fill simply does not use them.
 */
import type { Allow, Hold } from './index';

export const holds: Hold[] = [
  // Cover
  { block: 0, clause: ' | Level Up Contractor', reason: 'A title-tag suffix in the H1 (deletion only)' },
  // 01 Overview
  { block: 4, reason: 'Commercial work, tenant improvements and build-outs (the services offered are unconfirmed)', ask: 'Q5' },
  { block: 5, sentences: [3], reason: 'Garbled keyword sentence ("…if you are looking for a general contractor near me Los Angeles, Receive FREE estimate…")', ask: 'Q7' },
  // 02 Why us
  { block: 7, sentences: [1], reason: '"…more than 10 years of hands-on experience…" (unconfirmed)', ask: 'Q5' },
  { block: 8, sentences: [1], reason: 'Residential and commercial work (commercial unconfirmed)', ask: 'Q5' },
  { block: 8, sentences: [3, 4], reason: 'Keyword sentence ("When Los Angeles people type general contractors near me…") and its follow-on' },
  // 03 Services: Commercial construction (unconfirmed), two trade items
  { block: 16, reason: 'Commercial construction (unconfirmed)', ask: 'Q5' },
  { block: 17, reason: 'Commercial construction (unconfirmed)', ask: 'Q5' },
  { block: 18, reason: 'Commercial construction (unconfirmed)', ask: 'Q5' },
  { block: 19, reason: 'Commercial construction (unconfirmed)', ask: 'Q5' },
  { block: 22, rows: [2, 4], reason: 'Roofing and urgent repair services (unconfirmed)', ask: 'Q5' },
  // 05 Local knowledge
  { block: 28, sentences: [1], reason: 'Keyword sentence ("…hiring local general contractors Los Angeles property owners trust…")' },
  { block: 29, sentences: [2], reason: 'Garbled ("Check the local experience among the General Contractors Los Angeles CA in comparison…")', ask: 'Q7' },
  // 07 FAQ (q1 s2 is the CTA band's line)
  { faq: [1], reason: 'Garbled question and s1 ("Cost is funneled down by project type…")', ask: 'Q7' },
  { faq: [2], reason: 'Garbled ("And the answer is yes, they are licensed and bonded…"; bonding unconfirmed)', ask: 'Q7' },
];

export const allow: Allow[] = [];
