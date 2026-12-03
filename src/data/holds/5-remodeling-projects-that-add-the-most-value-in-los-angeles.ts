/**
 * Copy-lint filing for /5-remodeling-projects-that-add-the-most-value-in-los-angeles/ (the blog, built in full after the owner's review, Dec 2026):
 * their sentences that use a superlative near the company's name, checked by hand and allowed as
 * they stand (no ranking claim about the company, nothing edited). Plain data only.
 */
import type { Allow, Hold } from './index';

export const holds: Hold[] = [];

export const allow: Allow[] = [
  { sentence: "At Level Up Contractor, we've seen exactly which renovations deliver the best results in this market.", reason: "\"best\" describes the reader's choice or result, not a ranking of the company" },
];
