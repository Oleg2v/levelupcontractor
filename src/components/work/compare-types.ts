/**
 * The Compare contract (design spec 2.2, 1.14 "Before/after"). Tracks import the shapes from here.
 * The homepage's own pairs (./data.ts `pairs`) have this shape too.
 */
import type { ImageMetadata } from 'astro';

/** One photo of a pair. */
export interface CompareShot {
  src: ImageMetadata;
  /** What is visible (spec 1.14) */
  alt: string;
  /** Focal point (object-position) on phones */
  fp: string;
  /** Focal point from 900 px (default fp) */
  fpD?: string;
  /** Width in source pixels of what the frame shows (default: the file's width); inner pages
   *  write the sizing caps from it (spec 1.14) */
  cropW?: number;
}

/** A before/after pair: "slider" only for viewpoint-matched (registered) pairs, else "pip" (the
 *  after fills the frame, the before is the inset; a tap swaps them). */
export interface ComparePair {
  mode: 'slider' | 'pip';
  before: CompareShot;
  after: CompareShot;
  /** The tab it belongs to (layout "tabs": the homepage label: Kitchen, Bath, ADU, Backyard, Addition) */
  tab?: string;
  /** The homepage caption (shown with showText only; concept copy, never on inner pages) and the
   *  slider's accessible name ("Compare before and after: {title}") */
  title?: string;
  text?: string;
  id?: string;
}

export interface CompareProps {
  /** The pairs (default: the homepage's, ./data.ts) */
  pairs?: readonly ComparePair[];
  /** tabs: the homepage stage (one pair per tab) or, with `tabs`, one panel of stacked pairs per
   *  tab (the gallery hub) · stack: each pair its own frame, one under the other (service pages,
   *  sub-galleries) */
  layout?: 'tabs' | 'stack';
  /** The homepage captions (default true; false on inner pages: image labels only) */
  showText?: boolean;
  /** layout "tabs": the tab labels, in order; each tab shows the pairs whose `tab` it is */
  tabs?: string[];
  /** The page's word, for the sliders' accessible names when the pairs carry no title */
  word?: string;
}
