/**
 * /garage-conversion-los-angeles/ — holds and trims (design spec 4.4, 1.15). Block numbers are
 * the repo collection's (r<n> = blocks[n] of src/content/pages/garage-conversion-los-angeles.json),
 * sentence numbers as src/data/holds/index.ts counts them. Plain data only (scripts/lint-copy.mjs
 * reads this file without Astro).
 *
 * Blocks the template never renders (r1–r3 buttons and the sidebar list, r27/r36 buttons, r31–r32
 * the cost heading and its intro, r34–r35 a gallery that is the backyard gallery's, r37–r39 the
 * cost table and the lending-partner financing) are structure, not holds: the page's fill simply
 * does not use them.
 */
import type { Allow, Hold } from './index';

export const holds: Hold[] = [
  // 01 Overview
  { block: 4, sentences: [3, 4], reason: 'Financing offer (unconfirmed) and a property-value promise ("…adding 20-30% to the value of your home.")', ask: 'Q5' },
  // 02 Why us
  { block: 8, sentences: [2], reason: '"…energy-efficient designs that surpass California’s Title 24 standards." (unconfirmed)', ask: 'Q5' },
  // 04 Services
  { block: 10, clause: 'Garage conversion in Los Angeles – ', reason: 'A keyword lead-in (deletion only)' },
  { block: 14, sentences: [1], reason: 'Ranking word ("…is the best solution for visitors…")' },
  // 05 Process
  { block: 19, clause: 'Step 1: ', reason: 'The step numeral says it (deletion only)' },
  { block: 21, clause: 'Step 2: ', reason: 'The step numeral says it (deletion only)' },
  { block: 23, clause: 'Step 3: ', reason: 'The step numeral says it (deletion only)' },
  { block: 25, clause: 'Step 4: ', reason: 'The step numeral says it (deletion only)' },
  { block: 20, sentences: [1], reason: 'Garbled ("…listen to what need and ideas for the conversion.")', ask: 'Q7' },
  { block: 26, clause: ' so that we can approve it', reason: 'The building department approves, not the contractor (deletion only)' },
  // 07 FAQ
  { faq: [1], reason: 'Duration "4-8 months" with a permitting phase "up to 2-4 weeks" (unconfirmed, and the homepage says otherwise)', ask: 'Q6' },
  { faq: [2], sentences: [1], reason: 'Garbled ("Yes, LADBS does sweep with permits to keep things sane and legit.")', ask: 'Q7' },
  { faq: [3], reason: 'A legal statement about rentals (as on the ADU page)', ask: 'Q5' },
  { faq: [5], reason: 'Grants and a lending partner network (unconfirmed)', ask: 'Q5' },
];

export const allow: Allow[] = [];
