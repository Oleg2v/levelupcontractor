/**
 * Copy-lint filing for /bathroom-upgrades-that-add-the-most-value-to-los-angeles-homes/ (the blog, built in full after the owner's review, Dec 2026):
 * their sentences that use a superlative near the company's name, checked by hand and allowed as
 * they stand (no ranking claim about the company, nothing edited). Plain data only.
 */
import type { Allow, Hold } from './index';

export const holds: Hold[] = [];

export const allow: Allow[] = [
  { sentence: "Learn which renovations deliver the highest ROI and how Level Up Contractor helps homeowners remodel efficiently.", reason: "\"highest\" describes returns or the city's standards, not a ranking of the company" },
];
