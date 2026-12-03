/**
 * Copy-lint filing for /essential-questions-to-ask-your-los-angeles-remodeling-contractor/ (the blog, built in full after the owner's review, Dec 2026):
 * their sentences that use a superlative near the company's name, checked by hand and allowed as
 * they stand (no ranking claim about the company, nothing edited). Plain data only.
 */
import type { Allow, Hold } from './index';

export const holds: Hold[] = [];

export const allow: Allow[] = [
  { sentence: "We believe that an informed homeowner is the best partner for a successful project.", reason: "\"best\" describes the reader's choice or result, not a ranking of the company" },
];
