/**
 * The Rows contract (design spec 1.8, 2.1): their bold-led lists ("Title: text") and their H3
 * sub-services, set as numbered rows. Tracks import the shapes from here.
 */

/** A small list under a row (Room additions: their "Process" sub-steps). */
export interface RowSub {
  /** A .label above the list ("Process") */
  label: string;
  items: { title?: string; text: string }[];
}

/** One row: their lead (the title) and the text after it. */
export interface Row {
  /** The row's title (their bold lead or H3, after trims) */
  title: string;
  /** The text after the title, plain (escaped when rendered) */
  text?: string;
  /** …or as inline HTML (escaped text, <a>, <strong>, <em>); wins over `text` */
  html?: string;
  /** The title links here (a service page) */
  href?: string;
  sub?: RowSub;
}

/** A group of rows under an H3 of theirs (Backyards, General remodeling): its rows count from 01. */
export interface RowGroup {
  title: string;
  items: Row[];
}

export interface RowsProps {
  items: Row[];
  /** The first index (default 1): a list split by a plate goes on at the next number */
  start?: number;
  /** Rows over 80 words become <details> (open by default); no page needs it today */
  details?: boolean;
  /** Grouped rows, after `items` (if any): an H3 group title, then rows counted from 01 */
  groups?: RowGroup[];
}

/** Split a list item at its lead: the first colon, else the first spaced dash ("Title – text"; an
 *  en or em dash also when only the space after it is there: "Solutions– Ideal…", Bathrooms r12).
 *  The text after it is unchanged; an item without a lead is all text (no title). */
const LEAD_DASH = /\s[–—-]\s|[–—]\s/;
export function splitLead(item: string): { title: string; text: string } | null {
  const colon = item.indexOf(':');
  const dash = item.search(LEAD_DASH);
  const at = colon >= 0 && (dash < 0 || colon < dash) ? colon : dash;
  if (at <= 0) return null;
  const sep = at === colon ? 1 : (LEAD_DASH.exec(item.slice(at))?.[0].length ?? 3);
  const title = item.slice(0, at).trim();
  const text = item.slice(at + sep).trim();
  return title ? { title, text } : null;
}
