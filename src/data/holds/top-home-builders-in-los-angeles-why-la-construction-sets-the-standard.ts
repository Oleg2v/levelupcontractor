/**
 * Copy-lint filing for /top-home-builders-in-los-angeles-why-la-construction-sets-the-standard/ (the blog, built in full after the owner's review, Dec 2026):
 * their sentences that use a superlative near the company's name, checked by hand and allowed as
 * they stand (no ranking claim about the company, nothing edited). Plain data only.
 */
import type { Allow, Hold } from './index';

export const holds: Hold[] = [];

export const allow: Allow[] = [
  { sentence: "If you're ready to build or remodel in Los Angeles, partnering with an experienced and licensed contractor like Level Up Contractor ensures your project meets the city's highest standards-safely, beautifully, and sustainably.", reason: "\"highest\" describes returns or the city's standards, not a ranking of the company" },
];
