/**
 * The seven services as one series (design spec 2.3, 4.0): the order, words and links that the
 * menu, the services panel and overlay, the footer, the services hub, the page turn, the crumbs,
 * the gallery hub, the contact band's preselect and the blog's related service all read. The
 * labels here are the homepage's sentence case; their WordPress labels ("Our Services", "Garage
 * Conversion Contractor"…) stay in routes.ts for the SEO head and never reach the UI.
 *
 * Series order and loop: 01 Kitchens → 02 Bathrooms → 03 ADUs → 04 Garage conversions →
 * 05 Room additions → 06 Backyards → 07 General remodeling → 01.
 *
 * Cover crops (shared file convention of phase 0, cut once by scripts/crop-covers.mjs):
 *   src/assets/photos/covers/<key>-1x1.jpg  the square master (the cover plate)
 *   src/assets/photos/covers/<key>-4x5.jpg  the 4:5 crop (menu preview, hub, page turn, gallery tile)
 * They are read through a glob, so a crop that is not there yet (before that script has run)
 * leaves `cover` / `coverP` null instead of breaking the build; coverPlate() and coverPortrait()
 * then fall back to the repo copy the crop is cut from, framed on the same box, and the build
 * warns. Garage conversions has no photo (Q1): both are null and the roof mark stands in.
 */
import type { ImageMetadata } from 'astro';
import type { services } from './content';
import { route } from './routes';

import kitchensSrc from '../assets/photos/site/gallery/kitchen-remodeling/1979-1-after.jpg';
import bathroomsSrc from '../assets/photos/site/blog/featured/4569-dsc0397.jpg';
import adusSrc from '../assets/photos/site/gallery/adu/2553-adu-gallery-13.jpg';
import additionsSrc from '../assets/photos/site/gallery/room-addition/2467-room-addition-gallery-7.jpg';
import backyardsSrc from '../assets/photos/site/gallery/backyard-remodeling/2418-backyard-gallery-14.jpg';
import generalSrc from '../assets/photos/site/gallery/general-remodeling/2486-room-addition-gallery-5-1.jpg';

/** The series keys; also the file names of the cover crops (covers/<key>-1x1.jpg, -4x5.jpg). */
export type SeriesKey = 'kitchens' | 'bathrooms' | 'adus' | 'garage' | 'additions' | 'backyards' | 'general';

/** The homepage service card a service corresponds to (src/components/services/data.ts). */
export type HomeCardKey = (typeof services)[number]['key'];

/** The project chips of the contact band (sections/Contact.astro `types`), one per service. */
export type Chip = 'Kitchen' | 'Bath' | 'ADU' | 'Garage conversion' | 'Addition' | 'Backyard' | 'Whole home';

/** Where a cover crop is cut from (spec 4.0): the repo copy and the two boxes, in source pixels, as
 *  scripts/crop-covers.mjs cuts them (keep the two in step). */
export interface CoverCrop {
  /** WordPress media id of the photo */
  media: number;
  /** The repo copy in src/assets/photos/site/ */
  from: ImageMetadata;
  /** The square master's box */
  square: { x: number; y: number; side: number };
  /** The 4:5 crop's box */
  portrait: { x: number; y: number; w: number; h: number };
}

export interface SeriesItem {
  key: SeriesKey;
  /** '01'…'07' (series order) */
  index: string;
  /** The series word, without the decorative stop: 'Kitchens', 'Garage conversions' */
  word: string;
  /** The service page */
  path: string;
  /** The contact band's project chip for this service (`preselect`) */
  chip: Chip;
  /** covers/<key>-1x1.jpg (null until cut, and for Garage) */
  cover: ImageMetadata | null;
  /** covers/<key>-4x5.jpg (null until cut, and for Garage) */
  coverP: ImageMetadata | null;
  /** Focal point (CSS object-position) of the cover on phones (1:1 frame) */
  fpM: string;
  /** Focal point of the cover on desktop (the bleed plate, about 696 × 712 at 1440) */
  fpD: string;
  /** The sub-gallery, or null (Garage has none) */
  gallery: string | null;
  /** Blog category slugs mapped directly to this service (spec 3.7). The keyword-mapped
   *  categories (ADU / Room Addition / Garage conversion, Home Renovation Tips, Sustainability in
   *  Construction, Design Inspiration, Construction Trends) map per post in src/data/blog.ts. */
  categories: string[];
  /** The homepage service card, or null (General remodeling has none) */
  homeCard: HomeCardKey | null;
  /** The photo the crops are cut from; null for Garage (Q1) */
  crop: CoverCrop | null;
}

// — The crops, read by glob (a missing file is simply absent) —
const crops = import.meta.glob<ImageMetadata>('../assets/photos/covers/*.jpg', { eager: true, import: 'default' });
const cropOf = (key: SeriesKey, shape: '1x1' | '4x5'): ImageMetadata | null => crops[`../assets/photos/covers/${key}-${shape}.jpg`] ?? null;

type Entry = Omit<SeriesItem, 'index' | 'cover' | 'coverP'>;

// prettier-ignore
const entries: Entry[] = [
  { key: 'kitchens', word: 'Kitchens', path: '/kitchen-remodeling-los-angeles/', chip: 'Kitchen',
    fpM: '50% 60%', fpD: '50% 55%', gallery: '/kitchen-remodeling-gallery/', categories: ['kitchen-remodeling'], homeCard: 'kitchen',
    crop: { media: 1979, from: kitchensSrc, square: { x: 0, y: 588, side: 1800 }, portrait: { x: 0, y: 150, w: 1800, h: 2250 } } },
  { key: 'bathrooms', word: 'Bathrooms', path: '/bathroom-remodeling-los-angeles/', chip: 'Bath',
    fpM: '50% 60%', fpD: '50% 55%', gallery: '/bathroom-remodeling-gallery/', categories: ['bathroom-remodeling'], homeCard: 'bath',
    crop: { media: 4569, from: bathroomsSrc, square: { x: 35, y: 0, side: 1611 }, portrait: { x: 196, y: 0, w: 1289, h: 1611 } } },
  { key: 'adus', word: 'ADUs', path: '/adu-contractor-los-angeles/', chip: 'ADU',
    fpM: '60% 50%', fpD: '55% 50%', gallery: '/adu-gallery/', categories: [], homeCard: 'adu',
    crop: { media: 2553, from: adusSrc, square: { x: 800, y: 0, side: 1600 }, portrait: { x: 1040, y: 0, w: 1280, h: 1600 } } },
  // Type cover with the roof mark until Ray names a garage photo (Q1)
  { key: 'garage', word: 'Garage conversions', path: '/garage-conversion-los-angeles/', chip: 'Garage conversion',
    fpM: '50% 50%', fpD: '50% 50%', gallery: null, categories: [], homeCard: 'garage', crop: null },
  { key: 'additions', word: 'Room additions', path: '/room-addition-los-angeles/', chip: 'Addition',
    fpM: '55% 50%', fpD: '55% 50%', gallery: '/room-addition-gallery/', categories: [], homeCard: 'addition',
    // (not the spec's boxes, which keep folding chairs, tools and a planter: scripts/crop-covers.mjs)
    crop: { media: 2467, from: additionsSrc, square: { x: 1008, y: 83, side: 1392 }, portrait: { x: 1133, y: 108, w: 1267, h: 1584 } } },
  { key: 'backyards', word: 'Backyards', path: '/backyard-remodeling/', chip: 'Backyard',
    fpM: '50% 45%', fpD: '50% 45%', gallery: '/backyard-remodeling-gallery/', categories: ['backyard-remodeling'], homeCard: 'backyard',
    crop: { media: 2418, from: backyardsSrc, square: { x: 520, y: 0, side: 1600 }, portrait: { x: 680, y: 0, w: 1280, h: 1600 } } },
  { key: 'general', word: 'General remodeling', path: '/general-contractor-los-angeles/', chip: 'Whole home',
    fpM: '50% 55%', fpD: '50% 55%', gallery: '/general-remodeling-gallery/', categories: ['general-remodeling', 'full-home-remodeling', 'bedroom-remodeling'], homeCard: null,
    crop: { media: 2486, from: generalSrc, square: { x: 300, y: 0, side: 1800 }, portrait: { x: 480, y: 0, w: 1440, h: 1800 } } },
];

/** The seven services, in series order. */
export const series: readonly SeriesItem[] = entries.map((e, i) =>
  Object.freeze({ ...e, index: String(i + 1).padStart(2, '0'), cover: cropOf(e.key, '1x1'), coverP: cropOf(e.key, '4x5') }),
);

/** '07' */
export const seriesTotal = String(series.length).padStart(2, '0');

// — Checks (a broken series fails the build) —
for (const s of series) {
  route(s.path); // throws on a path that is not in the URL map
  if (s.gallery) route(s.gallery);
  for (const c of s.categories) route(`/category/${c}/`);
  for (const [shape, img] of [['1x1', s.cover], ['4x5', s.coverP]] as const) {
    if (s.crop && !img) console.warn(`[series] src/assets/photos/covers/${s.key}-${shape}.jpg is missing: ${s.word} falls back to the source photo (run scripts/crop-covers.mjs)`);
  }
}

const byKey = new Map(series.map((s) => [s.key, s]));
const byPath = new Map(series.map((s) => [s.path, s]));

/** The service of a key. */
export function seriesItem(key: SeriesKey): SeriesItem {
  const s = byKey.get(key);
  if (!s) throw new Error(`src/data/series.ts: no service ${key}`);
  return s;
}

/** The service whose page is `path` ('/backyard-remodeling/'), or undefined. */
export const seriesOfPath = (path: string): SeriesItem | undefined => byPath.get(path);

/** The service whose sub-gallery is `path` ('/adu-gallery/'), or undefined. */
export const seriesOfGallery = (path: string): SeriesItem | undefined => series.find((s) => s.gallery === path);

/** The service a blog category slug maps to directly, or undefined (keyword-mapped categories). */
export const seriesOfCategory = (slug: string): SeriesItem | undefined => series.find((s) => s.categories.includes(slug));

/** The next volume (the page turn): 07 loops to 01. */
export function nextInSeries(key: SeriesKey): SeriesItem {
  const i = series.findIndex((s) => s.key === key);
  return series[(i + 1) % series.length];
}

/** The services that have a sub-gallery, in series order (the gallery hub, the "Next gallery" loop). */
export const galleries = (): SeriesItem[] => series.filter((s) => s.gallery);

/** A cover image as a plate takes it: the file, the width in source pixels of what a frame of the
 *  crop's shape shows (`cropW`, for the sizing caps), and the focal points. */
export interface CoverImage {
  src: ImageMetadata;
  cropW: number;
  fpM: string;
  fpD: string;
  /** false while the crop file is missing and the source photo stands in */
  cut: boolean;
}

/** Percent position that frames a box of `size` at `at` inside a source of `full` pixels. */
const pos = (at: number, size: number, full: number) => (full > size ? `${Math.round((at / (full - size)) * 1000) / 10}%` : '50%');

/** The square cover (Bleed plate) of a service: the 1x1 crop, else its source framed on the same
 *  box. null for Garage (no photo, Q1). */
export function coverPlate(s: SeriesItem): CoverImage | null {
  if (s.cover) return { src: s.cover, cropW: s.cover.width, fpM: s.fpM, fpD: s.fpD, cut: true };
  if (!s.crop) return null;
  const { from, square: b } = s.crop;
  const at = `${pos(b.x, b.side, from.width)} ${pos(b.y, b.side, from.height)}`;
  return { src: from, cropW: b.side, fpM: at, fpD: at, cut: false };
}

/** The 4:5 cover (menu preview, hub thumbnail, page turn, gallery hub tile): the 4x5 crop, else
 *  its source framed on the same box. null for Garage (the roof mark tile stands in). */
export function coverPortrait(s: SeriesItem): CoverImage | null {
  if (s.coverP) return { src: s.coverP, cropW: s.coverP.width, fpM: '50% 50%', fpD: '50% 50%', cut: true };
  if (!s.crop) return null;
  const { from, portrait: b } = s.crop;
  const at = `${pos(b.x, b.w, from.width)} ${pos(b.y, b.h, from.height)}`;
  return { src: from, cropW: b.w, fpM: at, fpD: at, cut: false };
}
