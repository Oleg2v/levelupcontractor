/**
 * Copy-lint filing for /home-remodeling-porter-ranch-ca/ (a city page carried over from their site, Dec 2026):
 * their sentences with a word the lint watches, checked by hand and allowed as they stand (no
 * ranking claim about the company, nothing edited). Plain data only.
 */
import type { Allow, Hold } from './index';

export const holds: Hold[] = [];

export const allow: Allow[] = [
  { sentence: "Who is the best bathroom remodeler in Porter Ranch?", reason: "the reader's question as they would search it; the answer is how to choose a contractor, not a claim about the company" },
];
