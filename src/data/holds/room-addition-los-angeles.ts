/**
 * /room-addition-los-angeles/ — holds and trims (design spec 4.5, 1.15). Block numbers are the
 * repo collection's (r<n> = blocks[n] of src/content/pages/room-addition-los-angeles.json),
 * sentence numbers as src/data/holds/index.ts counts them. Plain data only (scripts/lint-copy.mjs
 * reads this file without Astro).
 *
 * Blocks the template never renders (r1–r3 buttons and the sidebar list, r24–r25 the before/after
 * pairs, whose photos the build sequence shows, r38–r40 the cost guide, r41–r42 the gallery strip,
 * r43 a button) are structure, not holds: the page's fill simply does not use them.
 */
import type { Allow, Hold } from './index';

export const holds: Hold[] = [
  // 02 Why us
  { block: 5, clause: ':', reason: 'Trailing colon of a heading (deletion only)' },
  { block: 6, rows: [5], reason: '"Eco-Friendly Materials: The materials we use are sustainable…" (unconfirmed)', ask: 'Q5' },
  // 03 Services
  { block: 11, clause: 'Los Angeles Family Room Addition: Adding More Floor Plan Area ', reason: 'A keyword lead-in fused into the paragraph (deletion only)' },
  { block: 12, clause: ':', reason: 'Trailing colon of a label (deletion only)' },
  { block: 16, clause: ':', reason: 'Trailing colon of a label (deletion only)' },
  { block: 20, clause: ':', reason: 'Trailing colon of a label (deletion only)' },
  { block: 17, rows: [1, 3], reason: 'Garbled ("From kitchen designing, We understand the space & decor…", "For our team who will construct your kitchen…")', ask: 'Q7' },
  { block: 21, rows: [1], reason: '"Our architects draft structural design plans…" (in-house architects, unconfirmed)', ask: 'Q5' },
  // 04 Before & after
  { block: 23, clause: '.', reason: 'Trailing period of a heading (deletion only)' },
  // 05 Process
  { block: 36, clause: ' & Warranty', reason: 'Warranty (unconfirmed; deletion only)', ask: 'Q5' },
  { block: 37, clause: ' and then we provide warranty on our work', reason: 'Warranty (unconfirmed; deletion only)', ask: 'Q5' },
  // 06 FAQ
  { faq: [1], reason: 'Garbled ("Cost of Room Additions Varying Withhold off Type and Additions Used Materials…")', ask: 'Q7' },
  { faq: [4], clause: 'However, ', capitalize: true, reason: 'A dangling "However" (deletion only)' },
  { faq: [13], reason: 'Property-value promise ("…can significantly increase the value of your home…")' },
  { faq: [14], reason: 'Not a question (a heading and a list of benefits, one of them "Enhances home value")' },
];

export const allow: Allow[] = [];
