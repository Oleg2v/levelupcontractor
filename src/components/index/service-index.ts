/**
 * The services index's contract (design spec 2.1: `index/ServiceIndex`
 * `{title, rows: {href, word, blurb, thumb: ImageMetadata | 'roof', cropW}[]}`), plus two optional
 * fields: a row's focal point and the page the index sits on (a row that links there, a service
 * whose page is not built yet, is not a door).
 */
import type { ImageMetadata } from 'astro';

export interface ServiceIndexRow {
  /** The service page, or the hub while that page is not built (routes.ts href) */
  href: string;
  /** The series word: 'Kitchens' */
  word: string;
  /** Their blurb, verbatim */
  blurb: string;
  /** The service's 4:5 cover crop, or 'roof' (Garage conversions: the roof mark on an orange tile) */
  thumb: ImageMetadata | 'roof';
  /** Width in source pixels of what the 4:5 frame shows (the sizing caps) */
  cropW: number;
  /** Focal point of the thumbnail and preview (object-position; default centered) */
  fp?: string;
}

export interface ServiceIndexProps {
  /** Their heading, set as a label-style <h2> */
  title: string;
  rows: ServiceIndexRow[];
  /** The page the index is on ('/our-services/') */
  current?: string;
}
