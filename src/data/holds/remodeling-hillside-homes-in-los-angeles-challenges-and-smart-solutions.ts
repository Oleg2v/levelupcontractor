/**
 * Copy-lint filing for /remodeling-hillside-homes-in-los-angeles-challenges-and-smart-solutions/ (the blog, built in full after the owner's review, Dec 2026):
 * their sentences that use a superlative near the company's name, checked by hand and allowed as
 * they stand (no ranking claim about the company, nothing edited). Plain data only.
 */
import type { Allow, Hold } from './index';

export const holds: Hold[] = [];

export const allow: Allow[] = [
  { sentence: "Here is our take on how to turn those slope-related headaches into your home’s best features.", reason: "\"best\" describes the reader's choice or result, not a ranking of the company" },
];
