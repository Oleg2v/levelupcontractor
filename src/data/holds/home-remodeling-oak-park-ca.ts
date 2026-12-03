/**
 * Copy-lint filing for /home-remodeling-oak-park-ca/ (a city page carried over from their site, Dec 2026):
 * their sentences with a word the lint watches, checked by hand and allowed as they stand (no
 * ranking claim about the company, nothing edited). Plain data only.
 */
import type { Allow, Hold } from './index';

export const holds: Hold[] = [];

export const allow: Allow[] = [
  { sentence: "California state law allows accessory dwelling units on most single-family lots, and Ventura County applies its own standards on top of that.", reason: "\"on top of\" means \"in addition to\", not a ranking" },
];
