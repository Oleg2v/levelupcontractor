/**
 * Copy-lint filing for /home-remodeling-burbank-ca/ (a city page carried over from their site, Dec 2026):
 * their sentences with a word the lint watches, checked by hand and allowed as they stand (no
 * ranking claim about the company, nothing edited). Plain data only.
 */
import type { Allow, Hold } from './index';

export const holds: Hold[] = [];

export const allow: Allow[] = [
  { sentence: "Burbank summers make the backyard either the best room in the house or an unusable slab.", reason: "\"best\" describes a room of the reader's house, not the company" },
];
