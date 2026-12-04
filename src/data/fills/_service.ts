/**
 * Service page fills (design spec 2.3, 3.3, 4): what each slot of src/pages/[service].astro
 * renders, transcribed from the spec's section 4 per page, one file per page:
 * src/data/fills/<slug>.ts exporting `fill: ServiceFill`. A service is built once its fill
 * exists (src/data/routes.ts `built`, the rule of src/data/scope.ts, which the template's
 * getStaticPaths follows), so the template never renders a page nobody has filled.
 *
 * A fill names blocks of the page's collection entry (r<n> = blocks[n] of
 * src/content/pages/<slug>.json) and places them; it never holds copy itself (only alt text,
 * which describes what is visible, spec 1.14). What is not shown yet is the holds file's
 * business (src/data/holds/<slug>.ts): the template applies every hold and trim to every block
 * it renders, a slot left empty disappears and the chapter numbers close up.
 * (The leading underscore keeps this file out of the page fills.)
 */
import type { ImageMetadata } from 'astro';

/** A block of text: its index, or some of its sentences (1-based, holds/index.ts sentenceSpans),
 *  or one item of a list block (1-based: Backyards' one-item lists that title a row). */
export type TextRef = number | { block: number; sentences: number[] } | { block: number; item: number };

/** The CTA band's line (spec 1.10): a sentence of the page's blocks, of one of its FAQ answers
 *  (General: q1 s2; the item itself may be held from the FAQ), or of the homepage FAQ in
 *  content.ts (the fallback: faqs[0] s3). */
export type BandRef = TextRef | { faq: number; sentences: number[] } | { homeFaq: number; sentences: number[] };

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

/** A small list under a row (Room additions' "Process:" sub-steps): the label (a heading block),
 *  the items of a bold-led list block split at the lead (its row holds apply), then more
 *  bold-led paragraphs that continue it (r22). */
export interface SubFill {
  label: number;
  list: number;
  more?: number[];
}

/** Rows (Rows.astro): their bold-led list items split at the lead, or H3 + paragraph pairs. */
export type RowsFill =
  | { list: number; /** a row's title links to a page: { item number (1-based): path } */ links?: Record<number, string> }
  | { items: { title: TextRef; text?: TextRef[]; href?: string; sub?: SubFill }[] };

/** A group of the Services chapter under an H3 of theirs (Backyards, General remodeling): rows
 *  (counted from 01), or their prose around a bulleted list (General: r13, r14, r15). */
export interface GroupFill {
  title: TextRef;
  rows?: RowsFill;
  intro?: TextRef[];
  /** A plain bulleted list block (its row holds apply; its links kept) */
  bullets?: number;
  outro?: TextRef[];
}

/** A before/after pair (Compare layout "stack"). */
export interface PairFill {
  mode: 'slider' | 'pip';
  before: PhotoFill;
  after: PhotoFill;
}

export interface ServiceFill {
  /** The cover's photo is the series' square crop (src/data/series.ts): its alt. Garage
   *  conversions has none (the Type cover with the roof mark, Q1). The H1 is r0 with its trims. */
  cover: { alt?: string };
  /** 01 Overview: no H2 of theirs (the label names it); the first paragraph is the standfirst */
  overview?: { lead: TextRef; prose?: TextRef[] };
  /** Why us: their H2, standfirst, rows, prose, their video */
  why?: { title: number; lead?: TextRef; rows?: RowsFill; prose?: TextRef[]; video?: { block: number; card?: boolean } };
  /** Services: their H2 (or none: the label names it), standfirst, rows (or groups), the plate
   *  after row `after` (after group `after` when grouped; paper when it carries one), their
   *  timeline table after the rows (ADU: a "a | b | c" list block, SpecTable), closing prose */
  services?: {
    title?: number;
    lead?: TextRef;
    rows?: RowsFill;
    groups?: GroupFill[];
    plate?: PlateFill & { after: number };
    table?: number;
    prose?: TextRef[];
  };
  /** Design your ADU (spec 3.3, 4.0): the homepage's 3D studio, starting on `start`, right after
   *  the chapter `after` (ADU: Services; Garage: Why us) */
  studio?: { start: 'detached' | 'conversion'; after: 'why-us' | 'services' };
  /** Before & after: their H2 and the pairs, stacked; or the build sequence (Room additions,
   *  spec 3.3.1: 4:3 frames in build order); `link`: "See all {N} photos" closes the chapter
   *  (once the sub-gallery is built) when the page has no Gallery chapter */
  beforeAfter?: { title: number; pairs?: PairFill[]; sequence?: PhotoFill[]; link?: boolean };
  /** The CTA band standing alone after Before & after (ADU, which has no Process) */
  cta?: BandRef;
  /** Process: their H2, intro, steps (heading + paragraph), visual, coda, and the CTA band's line
   *  (their sentence, spec 1.10) */
  process?: {
    title: number;
    lead?: TextRef;
    steps: { title: number; text: TextRef }[];
    visual: 'kitchen' | (PhotoFill & { cropW: number }) | null;
    coda?: TextRef;
    band: BandRef;
  };
  /** Permits (ADU, Garage) / Local knowledge (General): their H2 (an H3 promoted), their prose
   *  (a heading block in it renders as an H3), a print in the margin (ADU: m2547, redacted) */
  local?: { label: 'Permits' | 'Local knowledge'; title: number; prose: TextRef[]; print?: PhotoFill };
  /** Gallery: their H2, one wide plate and two halves; the "{N} photos" count is the sub-gallery's
   *  (src/data/galleries.ts), `count` only where it has none */
  gallery?: { title: number; wide: PlateFill; halves: [PlateFill, PlateFill]; count?: number };
  /** Reviews: their H2 (a block, or another page's: { page, block }), the reviewers (content.ts) */
  reviews?: { title: number | { page: string; block: number }; lead?: TextRef | { page: string; block: number }; names: string[] };
  /** FAQ: their H2; the items are the page's `faq` minus its holds; `max`: the first `max`, then
   *  "Show all {N} questions" */
  faq?: { title: number; max?: number };
  /** The contact band: the service's photo (spec 4.0 "Band preselect · photo") */
  band?: { photo?: PhotoFill };
}

// — The fills that exist (lazy: other pages' fills live in this folder too, never loaded here) —
const loaders = import.meta.glob<{ fill: ServiceFill }>(['./*.ts', '!./_*.ts', '!./index.ts']);
const keyOf = (path: string) => `./${path.split('/').filter(Boolean).join('-')}.ts`;

/** A service page's fill, by its path, if it has one. */
export async function serviceFill(path: string): Promise<ServiceFill | undefined> {
  const load = loaders[keyOf(path)];
  return load ? (await load()).fill : undefined;
}
