/**
 * Copy-lint filing for /home-remodeling-trends-la-county-residents-should-watch-in-2026/ (the blog, built in full after the owner's review, Dec 2026):
 * their sentences that use a superlative near the company's name, checked by hand and allowed as
 * they stand (no ranking claim about the company, nothing edited). Plain data only.
 */
import type { Allow, Hold } from './index';

export const holds: Hold[] = [];

export const allow: Allow[] = [
  { sentence: "Discover the top home remodeling trends for LA County in 2026—including smart tech, flexible design, energy efficiency and natural materials—with insights from Level Up Contractor.", reason: "\"top\" names the trends, not a ranking of the company" },
];
