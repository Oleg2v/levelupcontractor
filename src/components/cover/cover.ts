/**
 * The Cover's contracts (design spec 1.2, 2.1): the prop types of cover/Cover.astro,
 * cover/FactRow.astro and cover/Crumbs.astro, the fact cells the spec fixes, the crumb trails of
 * the service pages and sub-galleries, and the first-screen image preload. Tracks import the
 * shapes from here (`import type { CoverProps } from '../components/cover/cover'`).
 */
import type { ImageMetadata } from 'astro';
import { company } from '../../data/site';
import { links } from '../../data/content';
import { href, route } from '../../data/routes';
import type { Crumb } from '../../data/seo';
import type { SeriesItem } from '../../data/series';
import { type Span, avifSrcset, sizesFor, widthsFor } from '../image';

/** One cell of the fact row. */
export interface FactCell {
  /** .label text: 'License', 'Photos' */
  label: string;
  /** The value as shown: 'CSLB #1053375', '4.9', '24' */
  value: string;
  /** The whole cell is the link; external links (https:) open in a new tab */
  href?: string;
  /** A record the visitor can check: the Verify tag and its screen-reader text */
  verify?: 'cslb' | 'yelp';
  /** Five stars after the value (Stars.astro, decorative) */
  stars?: boolean;
}

export interface FactRowProps {
  cells: readonly FactCell[];
  /** Cells per row where the column is wide enough (default: all in one row); 2 keeps 2 × 2 */
  cols?: 2 | 4;
}

/** A breadcrumb: a link, or the current page when it has no href. `plain`: a step whose page is
 *  not built yet, set as text (no link, and not the current page). */
export interface CrumbItem {
  label: string;
  href?: string;
  plain?: boolean;
}

export interface CrumbsProps {
  items: CrumbItem[];
}

/** The cover photo of a Bleed or Plate cover. */
export interface CoverPlate {
  src: ImageMetadata;
  /** What is visible (spec 1.14: no keywords, no place names) */
  alt: string;
  /** Width in source pixels of what the frame shows (the sizing caps) */
  cropW: number;
  /** Focal points (object-position) on phones and from 900 px */
  fpM: string;
  fpD: string;
  /** About: the caption under the print ("Ray Kalini") */
  caption?: string;
  /** About: the label line under the caption ("CEO and Founder") */
  captionLabel?: string;
  /** A matted print beside the text (About); otherwise an article's 3:2 plate under it */
  mat?: boolean;
}

export interface CoverProps {
  /** bleed: service pages with a cover photo · plate: About, articles with an eligible photo ·
   *  type: no photo (Garage, hubs, blog list, contact, legal, 404) · short: sub-galleries, categories */
  variant: 'bleed' | 'plate' | 'type' | 'short';
  /** graphite only on /contact-us/ (nav light, theme dark) */
  tone?: 'limestone' | 'graphite';
  /** The visible trail (spec 1.6): the current page last, without href. Give Base the same list as
   *  `breadcrumbs` (the `seo` list of crumbTrail / seriesTrail) so the JSON-LD matches it. */
  crumbs?: CrumbItem[];
  /** A label line above the H1 (Contact "Get in Touch with Us", 404 "Error 404") */
  eyebrow?: string;
  /** Their H1 after the section-4 trims, verbatim otherwise */
  h1: string;
  /** A word of the H1 set in <em> (orange, spec 1.3): only a word already in their heading,
   *  "us!" in "Contact us!" (its first occurrence; the accessible text is unchanged) */
  h1Em?: string;
  /** label: the small uppercase H1 over a series word · cover: the cover line (--fs-cover) ·
   *  chapter: Short covers · article · legal (--fs-h2) */
  h1Style: 'label' | 'cover' | 'chapter' | 'article' | 'legal';
  /** Category pages: the H1 in capitals (evens out their casing without editing it) */
  h1Upper?: boolean;
  /** The series word ('Kitchens'), with h1Style 'label' */
  word?: string;
  /** The decorative orange full stop after the word, or after a cover line that does not end in
   *  punctuation (default true; the accessible H1 never changes) */
  stop?: boolean;
  /** Type covers: one paragraph of their copy (never a meta description) */
  standfirst?: string;
  /** Articles: "{byline} · {date} · {n} min read" */
  meta?: string;
  facts?: readonly FactCell[];
  /** FactRow `cols` */
  factCols?: 2 | 4;
  /** consult+phone: "Book a free consultation" (→ #contact) and, from 900 px, the phone ·
   *  go-home+phone: "Go Back Home" (→ /) and the phone (404) · none (default) */
  actions?: 'consult+phone' | 'go-home+phone' | 'none';
  plate?: CoverPlate;
  /** What sits beside or under the text on a Type cover: roof (the roof mark, cols 8–12; Garage,
   *  404) · index (slot "aside", cols 7–12: the services hub) · routes (slot "text" for the routes,
   *  slot "aside" for the form card: /contact-us/) · blog, tiles (slot "below", full width) · none */
  aside?: 'roof' | 'index' | 'routes' | 'blog' | 'tiles' | 'none';
  /** aside 'roof': the first-frame draw's duration in seconds (default 1.6, Garage; the 404: 1.2) */
  roofDur?: number;
  /** View-transition targets (spec 1.12; default true): data-vt-target="word" on the series word
   *  (else the H1) and "plate" on the plate */
  vt?: boolean;
  /** peek (default for bleed): desktop clamp(560px, 100svh − 7.5rem, 1100px), so chapter 01's
   *  hairline and label show in the first screen; content height on phones · screen: min-height
   *  100svh at every width (chapter 01 holds more than Chapter + Prose: About, Backyards, 404) ·
   *  auto (default otherwise): as tall as its content */
  height?: 'peek' | 'screen' | 'auto';
  /** An extra class on the section (a page's own first-screen CSS hook, e.g. the contact sheet) */
  class?: string;
  /** data-* attributes for the section: data-review-name, data-hide-sticky (/contact-us/)… */
  [key: `data-${string}`]: string | undefined;
}

// — Fact cells (spec 1.2: values only from site.ts, content.ts and page data) —
/** The license record on the Contractors State License Board site: the short form opens the record
 * itself (LicenseDetail.aspx redirects to the CAPTCHA search page; checked Dec 4, 2026). */
export const CSLB_RECORD = `https://www.cslb.ca.gov/${company.licenseNumber}`;

export const factLicense: FactCell = { label: 'License', value: company.license, href: CSLB_RECORD, verify: 'cslb' };
export const factOwnership: FactCell = { label: 'Ownership', value: 'Family-owned' };
export const factYelp: FactCell = { label: 'Yelp', value: company.yelpRating, href: links.yelp, verify: 'yelp', stars: true };
export const factSince: FactCell = { label: 'In construction', value: `Since ${company.since}` };

/** Service pages, the services hub and the gallery hub: LICENSE · OWNERSHIP · YELP · IN CONSTRUCTION. */
export const serviceFacts: readonly FactCell[] = [factLicense, factOwnership, factYelp, factSince];

/** Sub-galleries: PHOTOS {N} · SERVICE {word} → · LICENSE · YELP. */
export const galleryFacts = (count: number, service: SeriesItem): FactCell[] => [
  { label: 'Photos', value: String(count) },
  { label: 'Service', value: service.word, href: href(service.path, '/#services') },
  factLicense,
  factYelp,
];

// — Crumbs (spec 1.6) —
/** A step of a trail: its label (series vocabulary) and its real path; `fallback` is where the
 *  crumb links while that page is not built yet (routes.ts href), or null to set it as plain text
 *  meanwhile (a blog category: its page is the only right target). */
export interface TrailStep {
  label: string;
  path: string;
  fallback?: string | null;
}

const builtPath = (path: string): boolean => {
  try {
    return route(path).built;
  } catch {
    return false;
  }
};

/** A trail from real paths: the visible crumbs (`current`, when given, is the last crumb: the page
 *  itself, not linked) and the same trail for Base `breadcrumbs`, home first, on the real paths
 *  (the JSON-LD BreadcrumbList uses the visible labels). `current.visible: false` keeps the page
 *  out of the visible crumbs but ends the JSON-LD trail with it (spec 1.6: a category page shows
 *  the one crumb "BLOG", an article "BLOG / {category}"; their H1 names the page). */
export function crumbTrail(
  steps: TrailStep[],
  current?: { label: string; path: string; visible?: boolean },
): { items: CrumbItem[]; seo: Crumb[] } {
  const item = (s: TrailStep): CrumbItem =>
    s.fallback === null ? (builtPath(s.path) ? { label: s.label, href: s.path } : { label: s.label, plain: true }) : { label: s.label, href: s.fallback ? href(s.path, s.fallback) : s.path };
  return {
    items: [...steps.map(item), ...(current && current.visible !== false ? [{ label: current.label }] : [])],
    // (the JSON-LD names only pages that exist: a step not built yet is left out)
    seo: [
      { label: route('/').label, path: '/' },
      ...steps.filter((s) => builtPath(s.path)).map((s) => ({ label: s.label, path: s.path })),
      ...(current ? [{ label: current.label, path: current.path }] : []),
    ],
  };
}

/** The trail of a service page ('SERVICES / KITCHENS') or a sub-gallery ('GALLERY / KITCHENS').
 *  A hub not built yet is linked to its homepage section meanwhile. */
export function seriesTrail(item: SeriesItem, kind: 'service' | 'gallery'): { items: CrumbItem[]; seo: Crumb[] } {
  const here = kind === 'service' ? item.path : item.gallery;
  if (!here) throw new Error(`cover: ${item.word} has no sub-gallery`);
  const hub: TrailStep = kind === 'service' ? { label: 'Services', path: '/our-services/', fallback: '/#services' } : { label: 'Gallery', path: '/gallery/', fallback: '/#work' };
  return crumbTrail([hub], { label: item.word, path: here });
}

// — The first-screen image (the LCP) —
/** The span of a cover's plate. */
export const plateSpan = (variant: CoverProps['variant'], plate: CoverPlate): Span => (variant === 'bleed' ? 'bleed' : plate.mat ? 'print' : 'article');

/** What a page puts in Base's head slot for its cover photo: the AVIF candidates and sizes the
 *  Cover's <img> uses (cover/CoverPreload.astro writes the <link rel=preload>). */
export async function coverPreload(variant: CoverProps['variant'], plate: CoverPlate): Promise<{ srcset: string; sizes: string }> {
  return { srcset: await avifSrcset(plate.src, widthsFor(plate.src)), sizes: sizesFor(plateSpan(variant, plate), plate.cropW) };
}
