/**
 * /about-us/ (design spec 3.1, 4.8): what the page does not show until Ray confirms it, and the one
 * sentence the copy lint lets pass. Blocks are src/content/pages/about-us.json's (the spec's r<n>).
 * Structure, not holds (fills/about-us.ts): r4 (H2 "About Us", repeats the H1) and the r11 / r22
 * buttons are not rendered; r16 (an H3 tab) becomes the Founder chapter's H2; r2 "Ray Kalini" (an
 * H2) is the portrait's caption; r12 (m2137, logo baked in) is not used.
 */
import type { Allow, Hold } from './index';

export const holds: Hold[] = [
  { block: 8, sentences: [1], reason: 'Names a pool ("an outdoor oasis with a new pool or patio"): pools are not a confirmed service', ask: 'Q5' },
  { block: 9, sentences: [3], reason: 'Names solar panel installation: not a confirmed service', ask: 'Q5' },
  // Giving back (spec 3.1): the chapter renders once both pledges are confirmed
  { block: 18, reason: 'Giving back: the Feeding America pledge is not confirmed', ask: 'Q5' },
  { block: 19, reason: 'Giving back: the Feeding America pledge ("a percentage of every completed project") is not confirmed', ask: 'Q5' },
  { block: 20, reason: 'Giving back: the St. Jude Children’s Research Hospital pledge is not confirmed', ask: 'Q5' },
  { block: 21, reason: 'Giving back: the St. Jude pledge ("a percentage of every completed project") is not confirmed', ask: 'Q5' },
];

export const allow: Allow[] = [
  {
    sentence: 'Your satisfaction is our top priority, and we’re here to ensure the remodeling experience is as smooth, enjoyable, and rewarding as possible.',
    reason: 'the client’s satisfaction ("top priority"), not a ranking (spec 1.15)',
  },
];
