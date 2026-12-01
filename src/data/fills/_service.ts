/**
 * Service page fills (design spec 2.3, 3.3, 4): what each slot of src/pages/[service].astro
 * renders, transcribed from the spec's section 4 per page, one file per page:
 * src/data/fills/<slug>.ts exporting `fill: ServiceFill`. A service is built once its fill
 * exists (getStaticPaths), so the template never renders a page nobody has filled.
 *
 * A fill names blocks of the page's collection entry (r<n> = blocks[n] of
 * src/content/pages/<slug>.json) and places them; it never holds copy itself (only alt text,
 * which describes what is visible, spec 1.14). What is not shown yet is the holds file's
 * business (src/data/holds/<slug>.ts): the template applies every hold and trim to every block
 * it renders, a slot left empty disappears and the chapter numbers close up.
 * (The leading underscore keeps this file out of the page fills.)
 */
import type { ImageMetadata } from 'astro';

/** A block of text: its index, or some of its sentences (1-based, holds/index.ts sentenceSpans). */
export type TextRef = number | { block: number; sentences: number[] };

/** A photo placed by the page. */
export interface PhotoFill {
  src: ImageMetadata;
  /** What is visible (no keywords, place names or ranking words) */
  alt: string;
  /** Width in source pixels of what the frame shows (the sizing caps, spec 1.14) */
  cropW: number;
  /** Focal point on phones, and from 900 px */
  fp: string;
  fpD?: string;
}

/** A plate in a chapter (Plate.astro). */
export interface PlateFill extends PhotoFill {
  ratio: '3:2' | '4:5' | '21:9' | '4:3' | 'native';
}

/** Rows (Rows.astro): their bold-led list items split at the lead, or H3 + paragraph pairs. */
export type RowsFill =
  | { list: number; /** a row's title links to a page: { item number (1-based): path } */ links?: Record<number, string> }
  | { items: { title: number; text?: TextRef[]; href?: string }[] };

/** A before/after pair (Compare layout "stack"). */
export interface PairFill {
  mode: 'slider' | 'pip';
  before: PhotoFill;
  after: PhotoFill;
}

export interface ServiceFill {
  /** The cover's photo is the series' square crop (src/data/series.ts): its alt */
  cover: { alt: string };
  /** 01 Overview: no H2 of theirs (the label names it); the first paragraph is the standfirst */
  overview?: { lead: TextRef; prose?: TextRef[] };
  /** Why us: their H2, standfirst, rows, prose, their video */
  why?: { title: number; lead?: TextRef; rows?: RowsFill; prose?: TextRef[]; video?: { block: number; card?: boolean } };
  /** Services: their H2 (or none: the label names it), standfirst, rows (or groups), the plate
   *  after row `after` (paper when it carries one) */
  services?: { title?: number; lead?: TextRef; rows: RowsFill; plate?: PlateFill & { after: number }; prose?: TextRef[] };
  /** Before & after: their H2 and the pairs, stacked */
  beforeAfter?: { title: number; pairs: PairFill[] };
  /** Process: their H2, intro, steps (heading + paragraph), visual, coda, and the CTA band's line
   *  (their sentence, spec 1.10) */
  process?: {
    title: number;
    lead?: TextRef;
    steps: { title: number; text: TextRef }[];
    visual: 'kitchen' | (PhotoFill & { cropW: number }) | null;
    coda?: TextRef;
    band: TextRef;
  };
  /** Gallery: their H2, one wide plate and two halves, the sub-gallery's photo count */
  gallery?: { title: number; wide: PlateFill; halves: [PlateFill, PlateFill]; count: number };
  /** Reviews: their H2 (a block, or another page's: { page, block }), the reviewers (content.ts) */
  reviews?: { title: number | { page: string; block: number }; lead?: TextRef | { page: string; block: number }; names: string[] };
  /** FAQ: their H2; the items are the page's `faq` minus its holds */
  faq?: { title: number; max?: number };
  /** The contact band: the service's photo (spec 4.0 "Band preselect · photo") */
  band?: { photo?: PhotoFill };
}

// — The fills that exist (lazy: other pages' fills live in this folder too, never loaded here) —
const loaders = import.meta.glob<{ fill: ServiceFill }>(['./*.ts', '!./_*.ts', '!./index.ts']);
const keyOf = (path: string) => `./${path.split('/').filter(Boolean).join('-')}.ts`;

/** Does the service page at `path` ('/kitchen-remodeling-los-angeles/') have a fill (is it built)? */
export const hasServiceFill = (path: string): boolean => keyOf(path) in loaders;

/** A service page's fill, by its path, if it has one. */
export async function serviceFill(path: string): Promise<ServiceFill | undefined> {
  const load = loaders[keyOf(path)];
  return load ? (await load()).fill : undefined;
}
