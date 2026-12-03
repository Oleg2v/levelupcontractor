/**
 * Copy-lint filing for /garage-conversions-vs-new-adus-what-works-best-in-los-angeles/ (the blog, built in full after the owner's review, Dec 2026):
 * their sentences that use a superlative near the company's name, checked by hand and allowed as
 * they stand (no ranking claim about the company, nothing edited). Plain data only.
 */
import type { Allow, Hold } from './index';

export const holds: Hold[] = [];

export const allow: Allow[] = [
  { sentence: "At Level Up Contractor, a licensed contractor in Los Angeles, we offer free consultations to assess your property and recommend the best solution.", reason: "\"best\" describes the reader's choice or result, not a ranking of the company" },
  { sentence: "In this guide, we’ll break down the differences between garage ADUs and new ADU construction in Los Angeles so you can make the best decision for your home.", reason: "\"best\" describes the reader's choice or result, not a ranking of the company" },
];
