/**
 * Copy-lint filing for /home-remodeling-westlake-village-ca/ (a city page carried over from their site, Dec 2026):
 * their sentences with a word the lint watches, checked by hand and allowed as they stand (no
 * ranking claim about the company, nothing edited). Plain data only.
 */
import type { Allow, Hold } from './index';

export const holds: Hold[] = [];

export const allow: Allow[] = [
  { sentence: "On top of that, many neighborhoods need HOA architectural review, and some sit in fire hazard severity zones.", reason: "\"on top of\" means \"in addition to\", not a ranking" },
];
