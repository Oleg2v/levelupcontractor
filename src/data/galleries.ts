/**
 * The six sub-galleries (design spec 5): the curated order, what is left out and why, the
 * before/after pairs and the "On site" strips, plus the gallery hub's tabs. Read by the gallery
 * hub (src/pages/gallery.astro), the sub-gallery template (src/pages/[subgallery].astro) and,
 * for the "{N} photos" counts, the service pages.
 *
 * - `order`: media ids in display order (tile 1 first: the hub's doorway lands on it); the build
 *   packer (components/galleries/pack.ts) may move a tile up to 2 places and crop a landscape to
 *   4:5 so that every row closes flush. `wide`: landscapes marked W in the spec, never cropped.
 * - The counts are the curated lists' lengths (the hub tiles, the fact row, "See all {N} photos").
 * - Photos are the repo copies in src/assets/photos/site/ (one file per media id), except the
 *   redactions in src/assets/photos/redacted/, which always replace their originals (spec 1.14).
 * - `PHOTOS`: what each photo shows (alt text: only what is visible, spec 1.14; the migration's
 *   keyword alts are never used) and where its crops center. A gallery can be built only when
 *   every photo it shows is described here: this review round builds Kitchens (BUILT below, the
 *   list src/data/scope.ts keeps so that routes.ts can mark the page built).
 */
import type { ImageMetadata } from 'astro';
import { pairs as homePairs, type Pair, type Shot } from '../components/work/data';
import { href, route } from './routes';
import { GALLERIES_BUILT } from './scope';
import { seriesItem, type SeriesItem, type SeriesKey } from './series';

// ——— Photos ———
const files = import.meta.glob<ImageMetadata>(['../assets/photos/site/**/*.jpg', '../assets/photos/redacted/*.jpg'], { import: 'default' });
/** media id → its file (a redacted copy wins over the original) */
const loaders = new Map<number, () => Promise<ImageMetadata>>();
for (const [file, load] of Object.entries(files)) {
  const id = Number(/\/(\d+)-[^/]+\.jpg$/.exec(file)?.[1]);
  if (!id) continue;
  if (file.includes('/redacted/') || !loaders.has(id)) loaders.set(id, load);
}

/** The image of a media id. */
export async function media(id: number): Promise<ImageMetadata> {
  const load = loaders.get(id);
  if (!load) throw new Error(`src/data/galleries.ts: no photo for media ${id} in src/assets/photos/site/`);
  return load();
}

export interface PhotoNote {
  /** What is visible (spec 1.14) */
  alt: string;
  /** object-position in its tile (default '50% 50%') */
  fp?: string;
  /** object-position of its 4:5 crop when the packer shows a landscape as a tall tile */
  fpP?: string;
}

// prettier-ignore
const PHOTOS: Record<number, PhotoNote> = {
  // — Kitchens —
  1979: { alt: 'Kitchen with a white waterfall island, three walnut swivel stools and three glass teardrop pendants, white slab upper cabinets and wood-grain lowers.', fp: '50% 100%' },
  1969: { alt: 'Kitchen with matte black upper cabinets, light oak lowers and tall panels, a white island with four upholstered stools and a sculptural wood chandelier.', fp: '50% 30%', fpP: '45% 50%' },
  1968: { alt: 'Kitchen with wood-grain lower cabinets, white uppers, a white herringbone backsplash, a black range under a chimney hood and glass pendants over the island.', fp: '50% 50%', fpP: '60% 50%' },
  1819: { alt: 'Kitchen with a white waterfall island and three walnut swivel stools under three glass teardrop pendants, a black window over the sink beyond.', fp: '50% 50%', fpP: '30% 50%' },
  5430: { alt: 'A stainless gas range set into white quartz counters between gray shaker cabinets, a black faucet and a white subway tile wall.', fp: '50% 55%' },
  1977: { alt: 'White shaker kitchen with cabinets to the ceiling, a quartz peninsula under two orange pendants, a ring chandelier and a wood dining table.', fp: '50% 5%' },
  2341: { alt: 'Olive green shaker lower cabinets with bar pulls, white uppers, a white subway tile backsplash and a stainless range and hood.', fp: '50% 50%' },
  4950: { alt: 'View across a white marble-look island with a sink toward white shaker cabinets, a stainless refrigerator and two orange pendants.', fp: '50% 45%' },
  1972: { alt: 'Kitchen with cream raised-panel cabinets, a granite island, a stainless farmhouse sink and a chimney hood over a stone herringbone backsplash.', fp: '45% 50%' },
  1978: { alt: 'The kitchen before the remodel: espresso cabinets, a counter bar on black brackets and floating wood shelves, paper protecting the floor.', fp: '60% 50%' },
  // — Bathrooms (before and after) —
  2195: { alt: 'The bathroom before: a tub with a shower rod, a toilet, a pedestal sink and white square floor tile.', fp: '50% 60%' },
  1992: { alt: 'Bathroom with a floating oak double vanity, round backlit mirrors, a frameless glass walk-in shower and large gray stone-look tile.', fp: '50% 50%' },
  // — ADUs —
  2562: { alt: 'A garage shell during an ADU conversion: new ceiling joists, stud walls and a concrete slab with tools and ladders.', fp: '50% 50%' },
  2076: { alt: 'The finished ADU: a gray sofa, a wall-mounted TV, a white peninsula with two stools and a zigzag pendant.', fp: '50% 50%' },
  2079: { alt: 'A narrow side yard staged for construction: stacked lumber, trash bins and cardboard beside a stucco wall.', fp: '50% 50%' },
  1823: { alt: 'A finished ADU in gray stucco with a shed roof, two windows and a slatted door, a white car parked beside it.', fp: '60% 60%' },
  2547: { alt: 'A hand pointing at the electrical plan of a stamped permit set, the Level Up logo on its title blocks.' },
  2561: { alt: 'New window openings cut into a stucco wall, the framing and lath exposed, a plywood sheet leaning against it.' },
  // — Room additions —
  2464: { alt: 'Framers in hard hats on a ladder and up on the new walls, sheathing an addition with plywood.' },
  2465: { alt: 'The framed inside of an addition at rough-in: exposed rafters, plywood walls, wiring and a new window.' },
  // — Backyards —
  2008: { alt: 'The backyard before: an above-ground oval pool on a wood deck with patio furniture, seen from an upper deck.', fp: '55% 50%' },
  2009: { alt: 'A covered patio with stucco arches, wood ceiling fans and a wicker sectional facing a kidney-shaped pool, turf and block retaining walls.', fp: '50% 55%' },
  2010: { alt: 'The backyard before: bark mulch, a small lawn and a paver patio behind a two-story white stucco house.', fp: '50% 60%' },
  2011: { alt: 'A backyard with a concrete slab and turf strips, a black pergola, a black privacy wall, a hammock and wicker seating.', fp: '50% 55%' },
  2429: { alt: 'Crew members installing an outdoor kitchen under a black louvered pergola with ceiling fans.' },
};

/** A described photo, ready for a tile, a pair or a print. */
export interface Photo extends PhotoNote {
  media: number;
  src: ImageMetadata;
}

export async function photo(id: number): Promise<Photo> {
  const note = PHOTOS[id];
  if (!note) throw new Error(`src/data/galleries.ts: media ${id} has no alt text yet (PHOTOS): describe what is visible before it is shown`);
  return { media: id, src: await media(id), ...note };
}

// ——— The six sub-galleries (spec 5.1) ———
/** A before/after pair: a slider pair registered for the homepage (work/data.ts), or a
 *  picture-in-picture of two photos (the small "before" becomes the inset). */
type PairDef = { home: 'kitchen' | 'bath' | 'addition' } | { before: number; after: number };

interface GalleryDef {
  key: SeriesKey;
  /** The homepage's compare-tab label for this service (Kitchen, Bath…) */
  tab?: string;
  order: number[];
  wide?: number[];
  out: { ids: number[]; why: string }[];
  pairs: PairDef[];
  onSite: number[];
}

// prettier-ignore
const DEFS: GalleryDef[] = [
  { key: 'kitchens', tab: 'Kitchen',
    order: [1979, 1969, 1968, 1819, 5430, 2341, 4950, 1972],
    out: [{ ids: [1971], why: 'profanity magnet, until retouched' }, { ids: [1970], why: 'lived-in clutter' },
          { ids: [1977], why: 'the Before & after "after" already (design review: its fridge magnets, at most twice a page)' }],
    pairs: [{ home: 'kitchen' }, { before: 1978, after: 1977 }], onSite: [] },
  { key: 'bathrooms', tab: 'Bath',
    order: [4569, 2351, 4568, 2348, 2363, 2367, 2373, 2374, 2375, 2196, 1992, 4860, 4587, 2353, 2350, 2357, 2368, 2364, 2365, 2349, 2359, 2372, 124, 125], wide: [4569],
    out: [{ ids: [2355, 2356], why: 'child portraits' }, { ids: [2366], why: 'bath-mat text' }, { ids: [2354], why: 'smeared' },
          { ids: [2358, 2361, 2362, 767], why: 'video frames / Tier 4' }, { ids: [850], why: 'upscaled' }, { ids: [2360], why: 'tape in the mirror' }, { ids: [2371], why: 'pre-clean' }],
    pairs: [{ home: 'bath' }, { before: 2195, after: 1992 }], onSite: [] },
  { key: 'adus', tab: 'ADU',
    order: [2553, 4785, 3759, 2551, 2550, 2548, 1823, 2554, 2558, 2555, 2557, 2556, 2559, 2544, 2545, 2546, 2076, 2542], wide: [2553],
    out: [{ ids: [2543], why: 'near-duplicate of 2542' }, { ids: [2560], why: 'appliance label' }, { ids: [2562, 2561, 2563, 2547], why: 'in Before & after / On site' }],
    pairs: [{ before: 2562, after: 2076 }, { before: 2079, after: 1823 }], onSite: [2547, 2561, 2563] },
  { key: 'additions', tab: 'Addition',
    order: [2467, 2461, 2462, 2464, 2465, 2466, 1822, 2468, 2056, 2469], wide: [2467],
    out: [{ ids: [2057, 2463], why: 'roofer without fall protection; crew consent' }, { ids: [2470], why: 'safe, fingertip' }],
    pairs: [], onSite: [] },
  { key: 'backyards', tab: 'Backyard',
    order: [2418, 1821, 2408, 2405, 2406, 2407, 4217, 2447, 2441, 2431, 2435, 2409, 2410, 2411, 2412, 2413, 2414, 2415, 2417, 2419, 2420, 2421, 2422, 2423, 2424, 2425, 2426, 2427, 2428, 2430, 2429, 2433, 2434, 2436, 2437, 2438, 2439, 2440, 2442, 2443, 2444, 2448, 2009, 2011, 2037], wide: [2418],
    out: [{ ids: [2445], why: '320 px' }, { ids: [2446], why: '600 × 800; ask for the original first' }, { ids: [929, 936, 937, 938, 939], why: 'soft video frames' }, { ids: [2008], why: 'the "before", in the pair' }],
    pairs: [{ before: 2008, after: 2009 }, { before: 2010, after: 2011 }], onSite: [] },
  { key: 'general',
    order: [2486, 2483, 2482, 2488, 2474, 2484, 2487, 1824, 2502, 2504, 2505, 2506, 2507, 2508, 2509, 2510], wide: [2486],
    out: [{ ids: [2097], why: '948 px, over-compressed (Q9)' }, { ids: [2095, 2489, 2494], why: 'listing shoot (Q9)' }, { ids: [2491, 2496, 2497, 2498, 2499], why: '800-px frames' },
          { ids: [2492], why: 'family photo, pet' }, { ids: [2485], why: 'distorted duplicate of 2486' }, { ids: [2470], why: 'safe' },
          { ids: [2501], why: 'the yard sign: proof on About and Contact, not work' }, { ids: [4785], why: 'an ADU photo' }, { ids: [2503], why: 'colour cast' },
          { ids: [2462, 2463, 2464, 2465, 2466, 2467, 2468, 2469], why: 'room-addition build photos (moved to Room additions)' }],
    pairs: [], onSite: [] },
];

/** The sub-galleries built this review round (src/data/scope.ts GALLERIES_BUILT, which routes.ts
 *  applies: their `built` is true); the others link to the hub meanwhile. */
export const BUILT: readonly string[] = GALLERIES_BUILT;

export interface SubGallery {
  key: SeriesKey;
  service: SeriesItem;
  /** '/kitchen-remodeling-gallery/' */
  path: string;
  /** The homepage's compare-tab label (Kitchen, Bath, ADU, Addition, Backyard) */
  tab?: string;
  /** "{N} photos" after curation */
  count: number;
  order: readonly number[];
  wide: readonly number[];
  out: readonly { ids: number[]; why: string }[];
  built: boolean;
}

/** The six sub-galleries, in series order (Garage conversions has none). */
export const subGalleries: readonly SubGallery[] = DEFS.map((d) => {
  const service = seriesItem(d.key);
  if (!service.gallery) throw new Error(`src/data/galleries.ts: ${service.word} has no sub-gallery in series.ts`);
  const dup = d.order.find((id, i) => d.order.indexOf(id) !== i);
  if (dup) throw new Error(`src/data/galleries.ts: media ${dup} twice in ${service.word}`);
  return Object.freeze({
    key: d.key,
    service,
    path: service.gallery,
    tab: d.tab,
    count: d.order.length,
    order: d.order,
    wide: d.wide ?? [],
    out: d.out,
    built: route(service.gallery).built,
  });
});

const byPath = new Map(subGalleries.map((g) => [g.path, g]));
const byKey = new Map(subGalleries.map((g) => [g.key, g]));
const defOf = (key: SeriesKey) => DEFS.find((d) => d.key === key)!;

/** The sub-gallery at a path ('/adu-gallery/'), or undefined. */
export const galleryOfPath = (path: string): SubGallery | undefined => byPath.get(path);

/** The sub-gallery of a service, or undefined (Garage conversions). */
export const galleryOf = (key: SeriesKey): SubGallery | undefined => byKey.get(key);

/** "{N} photos" of a service's sub-gallery (0 when it has none). */
export const galleryCount = (key: SeriesKey): number => byKey.get(key)?.count ?? 0;

/** Where a link to a sub-gallery goes: the page once it is built, the hub until then. */
export const galleryHref = (g: SubGallery): string => href(g.path, href('/gallery/', '/#work'));

/** The "Next gallery" loop (spec 1.9): Kitchens → Bathrooms → ADUs → Room additions → Backyards →
 *  General remodeling → Kitchens. */
export function nextGallery(g: SubGallery): { next: SubGallery; index: string; total: string } {
  const i = subGalleries.indexOf(g);
  const next = subGalleries[(i + 1) % subGalleries.length];
  return { next, index: String(subGalleries.indexOf(next) + 1).padStart(2, '0'), total: String(subGalleries.length).padStart(2, '0') };
}

// ——— Tiles, pairs, prints ———
/** The photos of a sub-gallery in curated order (Gallery.astro packs them). */
export async function galleryPhotos(g: SubGallery): Promise<(Photo & { keepWide: boolean })[]> {
  return Promise.all(g.order.map(async (id) => ({ ...(await photo(id)), keepWide: g.wide.includes(id) })));
}

/** A shot of a pair (the homepage's Shot, plus the width of the photo for the sizing rule). */
export type PairShot = Shot & { cropW: number };
/** A before/after pair for work/Compare.astro on the inner pages: the homepage's Pair shape, its
 *  `tab` the homepage tab label, its title the series word; no text (showText false). */
export type GalleryPair = Pair & { before: PairShot; after: PairShot };

const shotOf = (p: Photo): PairShot => ({ src: p.src, alt: p.alt, fp: p.fp ?? '50% 50%', cropW: p.src.width });
const homeShot = (s: Shot): PairShot => ({ ...s, cropW: s.src.width });

async function pairOf(def: PairDef, tab: string, word: string): Promise<GalleryPair> {
  if ('home' in def) {
    const h = homePairs.find((p) => p.id === def.home);
    if (!h) throw new Error(`src/data/galleries.ts: no homepage pair "${def.home}"`);
    return { ...h, tab, title: word, text: '', before: homeShot(h.before), after: homeShot(h.after) };
  }
  const [before, after] = await Promise.all([photo(def.before), photo(def.after)]);
  return { id: homePairs.find((p) => p.tab === tab)?.id ?? 'kitchen', tab, title: word, text: '', mode: 'pip', before: shotOf(before), after: shotOf(after) };
}

/** A sub-gallery's before/after pairs, stacked (Compare layout="stack"). */
export async function galleryPairs(g: SubGallery): Promise<GalleryPair[]> {
  return Promise.all(defOf(g.key).pairs.map((d) => pairOf(d, g.tab ?? g.service.word, g.service.word)));
}

/** The gallery hub's Before & after (spec 5.2): the homepage tabs, each with its service's pairs
 *  stacked; Addition is the homepage's registered pair (m2461 → m2467). */
export const HUB_TABS = ['Kitchen', 'Bath', 'ADU', 'Backyard', 'Addition'] as const;
export async function hubPairs(): Promise<GalleryPair[]> {
  const out: GalleryPair[] = [];
  for (const tab of HUB_TABS) {
    const g = subGalleries.find((x) => x.tab === tab)!;
    const defs: PairDef[] = tab === 'Addition' ? [{ home: 'addition' }] : defOf(g.key).pairs;
    out.push(...(await Promise.all(defs.map((d) => pairOf(d, tab, g.service.word)))));
  }
  return out;
}

/** The contact band's photo on a service's pages (spec 4.0, "Band preselect · photo"), never the
 *  gallery's tile 1; Garage conversions and General remodeling keep the band's default door. */
// (Kitchens: m1968, as on the Kitchens page, centered on its range and hood; design review)
const BAND: Partial<Record<SeriesKey, { id: number; fp?: string; alt?: string }>> = {
  kitchens: {
    id: 1968,
    fp: '58% 50%',
    // (what the band's 4:5 window shows: the pendants stay outside it)
    alt: 'Kitchen with wood-grain lower cabinets, white upper cabinets, a white herringbone backsplash and a black range under a chimney hood, beside a white quartz island',
  },
  bathrooms: { id: 2374 },
  adus: { id: 2551 },
  additions: { id: 2056 },
  backyards: { id: 2441 },
};

/** The band photo of a sub-gallery's service, for sections/Contact.astro `photo` (its 4:5 frame
 *  shows `cropW` pixels of the width), or undefined for the default. */
export async function bandPhoto(g: SubGallery): Promise<{ src: ImageMetadata; alt: string; cropW: number; fp: string } | undefined> {
  const band = BAND[g.key];
  if (!band) return undefined;
  const p = await photo(band.id);
  const w = p.src.width / p.src.height > 0.8 ? Math.floor(p.src.height * 0.8) : p.src.width;
  return { src: p.src, alt: band.alt ?? p.alt, cropW: w, fp: band.fp ?? p.fp ?? '50% 50%' };
}

/** A print of an "On site" strip. */
export interface OnSiteShot {
  src: ImageMetadata;
  alt: string;
  cropW: number;
}
const printOf = (p: Photo): OnSiteShot => ({ src: p.src, alt: p.alt, cropW: p.src.width });

/** A sub-gallery's "On site" strip (ADUs only), or the hub's (spec 3.4: in build order). */
export async function onSite(g: SubGallery | 'hub'): Promise<OnSiteShot[]> {
  const ids = g === 'hub' ? [2547, 2561, 2464, 2465, 2429] : defOf(g.key).onSite;
  return (await Promise.all(ids.map(photo))).map(printOf);
}
