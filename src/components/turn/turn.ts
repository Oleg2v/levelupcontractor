/**
 * The Page Turn's contract (design spec 1.9, 2.1). Tracks import the shapes from here.
 */
import type { ImageMetadata } from 'astro';

/** The next page's photo in the plate slot: a 4:5 crop (the next cover's, a gallery's tile 1, an
 *  article's featured photo). series.ts coverPortrait(item) has this shape. */
export interface TurnPlate {
  src: ImageMetadata;
  /** Width in source pixels of what the frame shows (the sizing caps) */
  cropW: number;
  /** Focal points (default '50% 50%') */
  fpM?: string;
  fpD?: string;
}

export interface TurnNext {
  /** The next page (a stand-in while it is not built: give `door: false`) */
  href: string;
  /** The series word (service, gallery, page: "Services"); shown with the orange stop */
  word?: string;
  /** An article's title (instead of a word), at --fs-article-title */
  title?: string;
  /** The plate: a photo, 'roof' (the roof mark on an orange tile: Garage as next, About's turn),
   *  or none (an article without an eligible photo: typographic) */
  plate?: TurnPlate | 'roof';
  /** '02' and '07': the counter "02 / 07" (none on articles) */
  index?: string;
  total?: string;
  /** A doorway (spec 1.12): the plate and the word carry the view-transition names (default true;
   *  false when `href` is a stand-in for a page that is not built yet) */
  door?: boolean;
}

/** One word of the "All services" index above the turn (service pages). */
export interface TurnSeriesItem {
  href: string;
  word: string;
  /** This page: --c-ink-3, aria-current, not a link */
  current?: boolean;
}

export interface TurnProps {
  /** service: "Next service" · gallery: "Next gallery" · article: "Next article" · page: "Next" */
  kind: 'service' | 'gallery' | 'article' | 'page';
  next: TurnNext;
  /** The "All services" index (service pages) */
  series?: TurnSeriesItem[];
  /** The block id (default 'next') */
  id?: string;
}

/** The turn's label (spec 9). */
export const turnLabel = (kind: TurnProps['kind']): string =>
  ({ service: 'Next service', gallery: 'Next gallery', article: 'Next article', page: 'Next' })[kind];
