/**
 * Copy-lint filing for /interior-remodeling-in-los-angeles-tips-to-maximize-light-and-flow/ (the blog, built in full after the owner's review, Dec 2026):
 * their sentences that use a superlative near the company's name, checked by hand and allowed as
 * they stand (no ranking claim about the company, nothing edited). Plain data only.
 */
import type { Allow, Hold } from './index';

export const holds: Hold[] = [];

export const allow: Allow[] = [
  { sentence: "With careful planning and by working with Level Up Contractor, your home can achieve the perfect balance of style, functionality, and efficiency, reflecting the very best of LA living.", reason: "\"best\" describes the reader's choice or result, not a ranking of the company" },
];
