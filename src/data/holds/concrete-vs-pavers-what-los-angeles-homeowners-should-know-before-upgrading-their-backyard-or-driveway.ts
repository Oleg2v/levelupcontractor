/**
 * Copy-lint filing for /concrete-vs-pavers-what-los-angeles-homeowners-should-know-before-upgrading-their-backyard-or-driveway/ (the blog, built in full after the owner's review, Dec 2026):
 * their sentences that use a superlative near the company's name, checked by hand and allowed as
 * they stand (no ranking claim about the company, nothing edited). Plain data only.
 */
import type { Allow, Hold } from './index';

export const holds: Hold[] = [];

export const allow: Allow[] = [
  { sentence: "That’s why we offer a free consultation to go over your space, goals, and how you want to use the area—before recommending the best material for your lifestyle.", reason: "\"best\" describes the reader's choice or result, not a ranking of the company" },
];
