/**
 * The contact sheet's contract (design spec 2.1 `contact/ContactSheet`
 * `{form: FormBlock (their Zoho fields), routes, lead, slogan}`; 3.6), plus what its cover needs
 * from the page: the label line, the H1 and the word of it set in orange, the form card's heading,
 * the hidden page field.
 */
import type { CollectionEntry } from 'astro:content';

type PageBlock = CollectionEntry<'pages'>['data']['blocks'][number];
/** Their form block (contact-us.json r11: the Zoho "WebsiteMainContactUsForm"). */
export type FormBlock = Extract<PageBlock, { type: 'form' }>;

/** A way to reach the office. */
export interface ContactRoute {
  /** Their label: 'Phone', 'Email', 'Address'; the homepage's 'License' */
  label: string;
  /** As shown */
  value: string;
  /** tel:, mailto:, the CSLB record */
  href?: string;
  /** A separate text link after the value (the address: "Open in Google Maps") */
  link?: { href: string; label: string };
  /** The record can be checked: the Verify tag and its screen-reader text */
  verify?: 'cslb';
}

export interface ContactSheetProps {
  /** The label line above the H1 (r2 "Get in Touch with Us") */
  eyebrow: string;
  /** Their H1 (r0 "Contact us!") and the word of it set in orange ("us!") */
  h1: string;
  h1Em?: string;
  /** The script slogan, two lines; words in capitals are set in DM Sans capitals */
  slogan: readonly [string, string];
  /** Their standfirst (r3, the whole paragraph; the LCP) */
  lead: string;
  /** The form card's heading (r1 "Reach Our Expert Team"), its H2 */
  heading: string;
  form: FormBlock;
  routes: { phone: ContactRoute; email: ContactRoute; address: ContactRoute; license: ContactRoute };
  /** The steps the success state shows (content.ts process) */
  steps: readonly { title: string; text: string }[];
  /** The page, sent with the request at migration (a hidden field) */
  page: string;
}
