/**
 * The blog's data (design spec 2.3, 3.7, 3.8): which posts are listed and built, the featured
 * post, the list's pages, the topics, each article's related service, related articles and next
 * article, the band's preselect, the photos the blog places (with alt text that describes what is
 * visible, spec 1.14) and where a link from a post may go while the site is partly built.
 *
 * The rules themselves are pure functions in src/components/blog/rules.ts (unit-tested with plain
 * Node: `node --test src/components/blog/rules.test.ts`); this file applies them to the collection.
 *
 * - Listed (and, once built, live): every post that is not `draft` and not held whole by its holds
 *   file (Q8: src/data/holds/hire-the-best-…ts). 86 today, 10 per page, 9 pages.
 * - The featured post (page 1 of /blog/ only): the newest post with no price edits, no ranking
 *   word in the title, and a featured photo that is landscape, at least 1,600 px wide and not a
 *   replacement. Page 1 shows it and the next nine.
 * - The review round (December 2026): the client reviews one finished page of each type before the
 *   rest is built from the same templates, so this round builds /blog/ (page 1) and the articles it
 *   lists. What is built is src/data/routes.ts `built` (the one rule of src/data/scope.ts: the list
 *   pages up to LIST_PAGES_BUILT and the posts they list, a service once its fill exists, the
 *   sub-galleries GALLERIES_BUILT lists); every link the blog writes goes through it (pagination,
 *   chips, related and next articles, related service, the links in a post's copy), so none leads
 *   to a page that is not there. Raise LIST_PAGES_BUILT to 9 when every page is built.
 */
import type { ImageMetadata } from 'astro';
import { getCollection, type CollectionEntry } from 'astro:content';
import { holdsFor, holdsOf, holdsWhole, isHeldPage, sentenceSpans, type Hold } from './holds';
import { href, route, routes, type Route } from './routes';
import { LIST_PAGES_BUILT } from './scope';
import { seriesItem, seriesOfCategory, type Chip, type SeriesItem } from './series';
import {
  byNewest,
  featurable,
  formatDate,
  isoDate,
  listOrder,
  nextOf,
  pad2,
  pageCount,
  pageSlice,
  pickFeatured,
  plateable,
  relatedOf,
  shown,
  textOf,
} from '../components/blog/rules';

// (design review, Dec 2026: replacement photos for four articles, see PHOTO_FIX)
import r2483 from '../assets/photos/site/gallery/general-remodeling/2483-room-addition-gallery-2-1.jpg';
import r2504 from '../assets/photos/site/gallery/general-remodeling/2504-room-addition-gallery-23.jpg';
import r2437 from '../assets/photos/site/gallery/backyard-remodeling/2437-backyard-gallery-33.jpg';
import crop2548 from '../assets/photos/crops/2548-adu-gallery-8-3x2.jpg';

export type BlogEntry = CollectionEntry<'blog'>;
/** A post's data (the collection entry's `data`). */
export type Post = BlogEntry['data'];
export type PostBlock = Post['blocks'][number];
type CollectionPhoto = Post['featured'];

// — The review round's build scope (src/data/scope.ts, applied by routes.ts `built`) —
/** List pages built this round: /blog/ only (/blog/page/2/–/9/ and the category pages come next). */
export { LIST_PAGES_BUILT };

/** The services hub, or the homepage's services section while the hub is not built. */
export const hubHref = (): string => href('/our-services/', '/#services');

/** A service page, or the hub while that page is not built. */
export const serviceHref = (s: SeriesItem): string => href(s.path, hubHref());

/** The path of list page `n` (1 → /blog/). */
export const listPath = (n: number): string => (n === 1 ? '/blog/' : `/blog/page/${n}/`);

/** A list page's link, or null while it is not built (or does not exist). */
export const listHref = (n: number): string | null => (routes.find((r) => r.path === listPath(n))?.built ? listPath(n) : null);

/** A category page's link, or null while it is not built (routes.ts knows: no page file yet). */
export const categoryHref = (path: string): string | null => {
  const at = href(path, '');
  return at || null;
};

// — The collection —
export interface Topic {
  /** Their category name ('Full Home Remodeling'); the chips set it in capitals */
  label: string;
  /** /category/<slug>/ */
  path: string;
  /** Listed posts in it */
  count: number;
}

export interface Blog {
  /** Every listed post, newest first */
  posts: Post[];
  /** The featured post (undefined: page 1 shows ten plain rows) */
  featured: Post | undefined;
  /** The list's order: the featured post first, then the rest newest first */
  list: Post[];
  /** List pages (9 today) */
  pages: number;
  /** The posts built this round (those on the list pages built), newest first */
  built: Post[];
  /** Their categories with counts, most posts first */
  topics: Topic[];
}

let loading: Promise<Blog> | null = null;

/** The blog, read once per build. */
export function blog(): Promise<Blog> {
  loading ??= (async () => {
    const entries = await getCollection('blog', (p) => !p.data.draft && !isHeldPage(p.data.path));
    const posts = entries.map((e) => withPhotoFix(e.data)).sort(byNewest);
    const featured = pickFeatured(posts);
    const list = listOrder(posts, featured);
    const pages = pageCount(list.length);
    // the posts built: routes.ts says (scope.ts); they must be the ones the built list pages show
    const built = posts.filter((p) => route(p.path).built);
    const onBuilt = new Set(Array.from({ length: Math.min(LIST_PAGES_BUILT, pages) }, (_, i) => pageSlice(list, i + 1)).flat());
    const drift = [...built.filter((p) => !onBuilt.has(p)), ...[...onBuilt].filter((p) => !built.includes(p))];
    if (drift.length) throw new Error(`blog: routes.ts and the built list pages disagree on ${drift.map((p) => p.path).join(', ')}`);
    const counts = new Map<string, number>();
    for (const p of posts) for (const c of p.categories) counts.set(c, (counts.get(c) ?? 0) + 1);
    const topics = [...counts]
      .map(([label, count]) => ({ label, path: categoryOf(label).path, count }))
      .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
    return { posts, featured, list, pages, built, topics };
  })();
  return loading;
}

/** The category page of a category name (routes.ts: label = their category name). */
export function categoryOf(name: string): Route {
  const r = routes.find((x) => x.template === 'category' && !x.page && x.label === name);
  if (!r) throw new Error(`blog: no category page for "${name}" in src/data/routes.ts`);
  return r;
}

/** The slug of a category page ('/category/kitchen-remodeling/' → kitchen-remodeling). */
const categorySlug = (r: Route) => r.path.split('/').filter(Boolean).at(-1) as string;

/** getStaticPaths of src/pages/blog/[...page].astro: the list pages built this round. */
export async function listPaths() {
  const { pages } = await blog();
  return Array.from({ length: pages }, (_, i) => i + 1)
    .filter((n) => listHref(n))
    .map((n) => ({ params: { page: n === 1 ? undefined : `page/${n}` }, props: { page: n } }));
}

/** getStaticPaths of src/pages/category/[category]/[...page].astro: every topic with listed posts
 *  and its pages (10 per page, newest first; no featured row on a category page). */
export async function categoryPaths() {
  const { posts, topics } = await blog();
  return topics.flatMap((t) => {
    const inIt = posts.filter((p) => p.categories.includes(t.label));
    const slug = t.path.split('/').filter(Boolean).at(-1) as string;
    return Array.from({ length: pageCount(inIt.length) }, (_, i) => ({
      params: { category: slug, page: i === 0 ? undefined : `page/${i + 1}` },
      props: { topic: t, page: i + 1, pages: pageCount(inIt.length), posts: pageSlice(inIt, i + 1) },
    }));
  });
}

/** getStaticPaths of src/pages/[post].astro: the articles built this round. */
export async function postPaths() {
  const { built } = await blog();
  return built.map((p) => ({ params: { post: p.slug }, props: { route: route(p.path) } }));
}

// — An article's neighbours —
/** The next article (the turn): the next older built post; the oldest wraps to the newest. */
export async function nextArticle(post: Post): Promise<Post | undefined> {
  return nextOf((await blog()).built, post.slug);
}

/** Related articles (built ones only): the same first category, then shared categories. */
export async function relatedArticles(post: Post): Promise<Post[]> {
  return relatedOf((await blog()).built, post);
}

// — The category → service map (spec 3.7) —
/** Categories that map per post by a keyword of the title. */
const BY_TITLE = new Set(['Adu / Room Addition / Garage conversion', 'Home Renovation Tips', 'Sustainability in Construction', 'Design Inspiration', 'Construction Trends']);
/** The title keywords, in precedence order (a garage-to-ADU conversion is a garage conversion). */
const KEYWORDS: [RegExp, Parameters<typeof seriesItem>[0]][] = [
  [/\bkitchens?\b/i, 'kitchens'],
  [/\bbath(?:room)?s?\b/i, 'bathrooms'],
  [/\bgarages?\b/i, 'garage'],
  [/\badditions?\b/i, 'additions'],
  [/\badus?\b/i, 'adus'],
  [/\b(?:backyards?|patios?|pools?)\b/i, 'backyards'],
];

export interface PostService {
  /** The related service, or undefined: the services hub ("Services.") */
  service: SeriesItem | undefined;
  /** The contact band's project chip, or undefined (no preselect) */
  chip: Chip | undefined;
}

/** A post's service (fact row, related service, band preselect; spec 3.7), by its first category. */
export function serviceOf(post: Post): PostService {
  const first = post.categories[0];
  const direct = seriesOfCategory(categorySlug(categoryOf(first)));
  if (direct) return { service: direct, chip: direct.chip };
  if (!BY_TITLE.has(first)) return { service: undefined, chip: undefined };
  if (first === 'Adu / Room Addition / Garage conversion') {
    const s = seriesItem(/\bgarages?\b/i.test(post.title) ? 'garage' : /\badditions?\b/i.test(post.title) ? 'additions' : 'adus');
    return { service: s, chip: s.chip };
  }
  // the tips categories: the service by keyword, no preselect
  const hit = KEYWORDS.find(([re]) => re.test(post.title));
  return { service: hit ? seriesItem(hit[1]) : undefined, chip: undefined };
}

// — Labels —
/** "Jul 24, 2026" */
export const dateOf = (p: Post): string => formatDate(p.date);
/** "2026-07-24" */
export const isoOf = (p: Post): string => isoDate(p.date);
/** "4 min read" (spec 9) */
export const readOf = (p: Post): string => `${p.readingMinutes} min read`;

// — Photos (spec 1.14) —
/**
 * What each photo the blog places shows, by WordPress media id: alt text that describes only what
 * is visible (no keywords, place names or ranking words; the collection's alts are keyword or
 * generated alts and are never carried over). A photo the blog places without an entry here
 * fails the build. (Ray's portrait in the author block is decorative: his name is beside it.)
 */
const ALTS: Record<number, string> = {
  1819: 'Kitchen with a white waterfall island, three glass pendant lights, three wood swivel stools and wood-grain lower cabinets',
  1824: 'Open living room with light wood floors, a cream sofa, a slatted wood fireplace wall and a black sliding door to the patio',
  2467: 'Tan stucco addition with a white-trimmed roof, a large window and white French doors onto a paver patio',
  2482: 'Front entry with vertical oak slat walls on both sides of a wide oak double door, behind concrete pavers set in turf',
  2546: 'Kitchen peninsula with a white quartz top and two light gray bar chairs, a stainless hood over the stove',
  2437: 'Covered patio with a gray sectional around a wicker coffee table, a fireplace and a TV in a built-in wall, two wood ceiling fans, and a pool beyond the arch',
  2483: 'Single-story house with white stucco over a black board-and-batten base, black-framed windows, an oak slat entry and a black garage, behind large concrete pavers set in turf',
  2504: 'White shaker kitchen with glass-front upper cabinets to the ceiling, a white range hood, a gray brick-mosaic backsplash and a stainless range under a marble-look counter',
  2548: 'Single-story gray stucco unit with two windows and a gray door with frosted glass bands, beside a tree',
  2551: 'White kitchenette with a peninsula, two upholstered bar chairs, a stainless hood and a black zigzag pendant light',
  7865: 'White shaker kitchen with two orange pendant lights over a marble-look counter and a black sink, a stainless fridge and range beyond',
  8338: 'Backyard with a curved pool, artificial turf and a black steel patio cover over an outdoor sofa, beside a white single-story house',
  // (the rest of the blog, Dec 2026: every listed post built)
  923: 'Living room with a cream sofa, a glass coffee table on a patterned rug, a gray fur accent chair, a ribbed accent wall and a black sliding door',
  1968: 'Kitchen with white upper cabinets, wood-grain lower cabinets, white quartz counters, a stainless range under a dark chimney hood and two glass pendant lights',
  2340: 'Kitchen with white raised-panel cabinets, granite counters, a farmhouse sink under a window, a stainless chimney hood over stone tile and a granite island',
  2341: 'Kitchen with olive green shaker lower cabinets, white upper cabinets, white subway tile with dark grout, white counters and a stainless range under a hood',
  2349: 'Bathroom with a marble-look tiled tub and shower behind a sliding glass door, a tiled niche, a white toilet, a glass shelf and a marble vanity counter',
  2350: 'Bathroom with a white double vanity under two white-framed mirrors, a marble counter, a glass pendant light and a marble-look tiled tub with a glass panel',
  2373: 'Bathroom with a light wood double vanity, black faucets, a long mirror with bar lights, gray floor tile and a glass-walled shower room with a black tub',
  2374: 'Walk-in shower with gray stone-look tile, a wood-look tile wall with recessed niches, a black rain head and handheld sprayer, beside a black freestanding tub',
  2375: 'Bathroom with a light wood double vanity, a white counter, black faucets, a wide mirror under clerestory windows, a white toilet and gray floor tile',
  2465: 'Room under construction with exposed wood studs and ceiling joists, plywood sheathing, a new white vinyl window and a bare concrete slab floor',
  2474: 'Bedroom with a vaulted ceiling, a wood platform bed with white bedding, a gray tufted chaise, wood plank floors and a sliding glass door to a lawn',
  2488: 'Bedroom with a wall-mounted TV, a low wood platform bed with a gray headboard, a gray chaise, a clerestory window and a glass door to the yard',
  2550: 'Small living area seen through a glass-panel door, with a gray sofa and yellow pillow, a gray counter stool, wood plank floors and a door to a patio',
  2553: 'Rear yard beside a gray stucco unit with a sliding window and a wall lantern, a gas grill on the patio and an orange tree full of fruit',
  2554: 'Bedroom with a gray upholstered bed topped with folded white towels, a white nightstand with a table lamp and a mirrored sliding closet door',
  2561: 'Stucco wall with two window openings cut back to the wood framing and wire lath, a plywood sheet leaning against it and a narrow concrete driveway',
  2562: 'Open room under construction with exposed ceiling joists, bare stud walls, a concrete floor, ladders, power tools and a worker at the far end',
  3759: 'Compact kitchen with white cabinets, a stainless range under a chimney hood, a white peninsula with two gray stools, wood plank floors and a wall-mounted TV',
  4217: 'Covered outdoor kitchen with a clay tile roof on stucco columns, a stone-clad bar with a built-in grill, five white bar stools and a paver patio',
  4221: 'Covered patio with a stained wood plank ceiling, recessed lights, a ceiling fan, black posts, a stacked stone wall with a TV and a teal outdoor sofa',
  4229: 'Patio with a white solid cover and rafter tails on square posts, a ceiling fan, a stained concrete slab, an outdoor dining set and French doors',
  4233: 'Freestanding patio cover with a clay tile roof on stucco columns over a stone-clad outdoor kitchen with a grill and vent hood on a paver patio',
  4247: 'Red-brown lattice patio cover with ceiling fans over a seating area, edged by a row of boulders and a green lawn in the foreground',
  4251: 'Patio with a dark gray solid cover on square posts, a ceiling fan, a wood dining table with woven chairs, gray pavers and the edge of a pool',
  4459: 'Courtyard with a hot tub set in a horizontal wood surround with built-in benches and steps, two wood loungers with cushions and a concrete paver floor',
  4471: 'Patio under a dark slatted pergola with a cream outdoor sofa, a wood coffee table, a rattan chair, a black and white rug and a stainless grill station',
  4503: 'Pool deck with a gray resurfaced concrete coating along a curved pool edge, a white water slide and a light blue house with sliding windows',
  4504: 'Pool deck of gray concrete pavers with brick coping, a raised spa finished in blue tile, a black metal fence and palm trees beyond',
  4568: 'Double vanity with two white vessel sinks on a marble counter, black wall-mounted faucets, two lighted mirrors and a light wood cabinet base',
  4569: 'Bathroom with a white freestanding tub and black floor-mounted filler in front of a large wood-framed window overlooking hills, with dark floor tile and a shower',
  4578: 'Bathroom with a white freestanding tub by a large window, a floating light wood double vanity with vessel sinks, lighted mirrors and a dark tiled shower',
  4587: 'Bathroom with a floating light wood vanity, a long white sink, two round mirrors, large white wall tile and a frameless glass walk-in shower',
  4619: 'Galley kitchen with white shaker cabinets, a stainless refrigerator, range and microwave, a white marble-look backsplash, two orange pendant lights and dark wood-look floors',
  4631: 'Kitchen with olive green lower cabinets, white upper cabinets, a stainless French-door refrigerator, a white island with an undermount sink and a subway tile backsplash',
  4635: 'Kitchen wall of white upper cabinets over gray-green lower cabinets, a stainless range and vent hood, white counters and white subway tile with dark grout',
  4776: 'Kitchen with honey oak cabinets, a stainless gas range under a chimney hood, a marble mosaic backsplash, a white-painted brick wall oven surround and marble-look floor tile',
  4778: 'Bathroom with a gray marble-look tiled shower behind a sliding glass door, a recessed niche, a corner bench, a high window and a white toilet',
  4809: 'Backyard with curved turf beds edged in pavers, a white freestanding pergola, a tiered fountain, a white lamp post and a white patio cover on the house',
  4810: 'Outdoor kitchen island clad in stacked stone with a stainless grill, side burner, sink and storage doors, beside white pergolas, turf and a paver patio',
  4811: 'Paver patio under a white arched patio cover looking out to a stone-clad grill island, a tiered fountain, white pergolas and curved turf strips',
  4838: 'Open living area with a cream sofa facing a glass coffee table, a fireplace in a white ribbed wall, a wall-mounted TV and a kitchen island beyond',
  4839: 'Open dining and kitchen area with a glass dining table and cream chairs, a gray plaster accent wall, a waterfall island with stools and a black sliding door',
  4841: 'Dining room with a glass table, six cream upholstered chairs on a gray rug, a gray plaster accent wall, a brass linear pendant and two tall windows',
  4844: 'Bedroom with a gray tufted headboard, cream bedding, a wood bench at the foot of the bed, black nightstands with hanging pendant lights and a gray rug',
  4860: 'Bathroom with a light wood floating vanity, a white sink, a backlit round mirror, a wall-hung toilet and a white tiled tub behind a sliding glass door',
  4861: 'Two-story stucco house with a rooftop deck and white railings above an arched covered patio with gray wicker seating, ceiling fans and French doors',
  4863: 'Outdoor kitchen with a stainless grill and side burner set in a white stucco island with a dark concrete counter, stainless storage doors and a mini fridge',
  4867: 'Living room wall clad in gray reclaimed wood planks with a linear electric fireplace, a rustic beam mantel, a TV and speakers, beside a white staircase',
  4881: 'Kitchen with honey oak shaker cabinets, a stainless gas range under a chimney hood, a marble mosaic backsplash, white counters and marble-look floor tile',
  4883: 'Bathroom with a marble vanity counter and undermount sink, a round wood-framed mirror, two glass sconces and a gray tiled shower behind a sliding glass door',
  4898: 'Low view along a pool deck to a brown composite deck under a slatted pergola with wicker sofas, striped cushions and two chaise loungers',
  4899: 'Backyard with a brown composite deck under a long slatted pergola, wicker sofas with striped cushions, dark privacy fence panels and a rectangular pool',
  4900: 'Brown composite deck platform beside a pool with two dark wicker chaise loungers and a red umbrella, with a slatted pergola and dark fence behind',
  4924: 'Single-story gray stucco backyard unit with a dark entry door and small windows, a concrete block wall, a rooftop condenser and a white car parked alongside',
  4949: 'Kitchen peninsula with white shaker cabinets, black bar pulls, a white marble-look counter with a black undermount sink and two orange pendant lights overhead',
  4950: 'Kitchen with white shaker cabinets, black bar pulls, marble-look counters, a black undermount sink, two orange pendant lights and a stainless refrigerator and range',
  5044: 'Bedroom with a charcoal upholstered bed, white and gray bedding, white nightstands with gray lamps, a gray fur rug and a black-framed window',
  5067: 'Two-story stucco house with rooftop solar panels and a deck over an arched covered patio, behind a curved pool, a turf lawn and an outdoor kitchen',
  5190: 'Six crew members standing in front of an orange and white work van parked on a residential street, with single-story houses behind',
  5192: 'Single-story house with a white patio cover on square posts, French doors, a kidney-shaped pool, white lounge chairs and striped patio umbrellas',
  5429: 'Close view of a black pull-down faucet over a black undermount sink in a white quartz counter, beside a window, white subway tile and a gas range',
  5430: 'Kitchen with a stainless gas range, white quartz counters, white subway tile, gray shaker cabinets with black pulls and a black sink below a window',
  5465: 'Bathroom with a white freestanding tub, a gold floor-mounted tub filler, sage green stacked wall tile, a black towel shelf and a black-framed interior window',
  5471: 'Bathroom with sage green stacked tile wainscot, white walls and floor tile, gold fixtures, a fluted glass shower panel, a white toilet and a wood stump stool',
  5626: 'Backyard with long white pergolas on square posts over curved turf and paver paths, a stone-clad grill island, a tiered fountain and lamp posts',
  6976: 'Kitchen with white flat-panel uppers, wood-grain lower cabinets, white herringbone tile around a black-framed window, a black range under a black hood and two glass pendants',
  6977: 'Dining room with a glass table, six cream upholstered chairs on a gray rug, a gray plaster accent wall, a brass linear pendant and tall black-framed windows',
  6979: 'Kitchen with a white waterfall island, three glass pendant lights, three wood swivel stools, wood-grain lower cabinets, a black refrigerator and a black range',
  7024: 'Two-story tan stucco unit with white trim, tall cypress trees behind, a gravel front yard, a concrete driveway and a small sign near the entry',
  7026: 'Two-story tan stucco unit with a white front door, a paver walkway through a gravel yard, a brick-edged planter and a small sign by the driveway',
  7421: 'Orange work pickup towing a black dump trailer, parked on a residential street in front of a single-story house with rooftop solar panels',
  7422: 'Kitchen with white shaker cabinets, a white peninsula, a stainless refrigerator, range and microwave, light wood-look plank floors and a window over the sink',
};

/** Where a frame crops a photo (CSS object-position), phones and desktop: by media id. */
const FOCUS: Record<number, [string, string]> = {
  2467: ['50% 15%', '50% 15%'], // the roofline and the French doors, the folding chairs cut lower
  2483: ['50% 65%', '50% 65%'], // the house and the pavers, less sky
  2504: ['50% 35%', '50% 35%'], // the cabinets and the hood, the range at the foot
  2546: ['50% 60%', '50% 60%'],
  7865: ['50% 55%', '50% 55%'],
  8338: ['50% 70%', '50% 70%'], // the pool and the patio cover, less sky
  2374: ['50% 60%', '50% 60%'],
  2554: ['50% 65%', '50% 65%'],
  2561: ['40% 55%', '40% 55%'],
  4459: ['50% 45%', '50% 45%'],
  4471: ['50% 55%', '50% 55%'],
  4838: ['50% 62%', '50% 62%'],
  4841: ['50% 60%', '50% 60%'],
  4844: ['45% 58%', '45% 58%'],
  4881: ['50% 55%', '50% 55%'],
  4883: ['50% 55%', '50% 55%'],
  4949: ['50% 55%', '50% 55%'],
  5190: ['50% 60%', '50% 60%'],
  5465: ['50% 60%', '50% 60%'],
  5471: ['50% 60%', '50% 60%'],
  7024: ['50% 60%', '50% 60%'],
  7026: ['40% 55%', '40% 55%'],
  7421: ['50% 55%', '50% 55%'],
};

/** A photo as the blog places it. */
export interface BlogPhoto {
  src: ImageMetadata;
  alt: string;
  width: number;
  height: number;
  wpId: number;
  /** The migration chose it in place of an excluded one (pending Ray; shown, marked in ?review) */
  replacement: boolean;
  /** object-position on phones / from 900 px */
  fpM: string;
  fpD: string;
}

/** A collection photo as placed, with its alt; null when the blog may not show it (spec 1.14: an
 *  excluded photo, or a documentary proof one; the three redacted photos are among those, so the
 *  blog never needs their redacted copies). */
export function placed(p: CollectionPhoto): BlogPhoto | null {
  if (!shown(p)) return null;
  const alt = ALTS[p.wpId];
  if (!alt) throw new Error(`blog: photo m${p.wpId} has no visible-description alt: add it to ALTS in src/data/blog.ts (spec 1.14)`);
  const src = p.src as ImageMetadata;
  const [fpM, fpD] = FOCUS[p.wpId] ?? ['50% 50%', '50% 50%'];
  return { src, alt, width: src.width, height: src.height, wpId: p.wpId, replacement: !!p.replacement, fpM, fpD };
}

/**
 * Design review (Dec 2026; spec 1.2 "never a weak photo", 1.14 crops without clutter): article
 * photos replaced, re-cut or dropped, each new one a replacement (marked in ?review, never in the
 * list's featured row or previews), and no two posts sharing a photo:
 * - the kitchen-contractor post: m7865 (a magnet-covered fridge and a rice cooker mid-frame) →
 *   m2504, a white shaker kitchen;
 * - the home-value post: m1824 (shared with the patio post) → m2483, a remodeled ranch house;
 * - the patio post: m1824 (an interior, no patio) → m2437, a covered patio;
 * - the ADU ROI post: m2548 re-cut to 3:2 right of the block wall (the car edge, the leaning
 *   mattress and the bin left out), 1,640 px wide (src/assets/photos/crops/);
 * - the room-addition post: a Type cover ('type': no 3:2 frame of m2467 drops the folding chairs).
 */
const PHOTO_FIX: Record<string, { src: ImageMetadata; wpId: number } | 'type'> = {
  'choosing-a-kitchen-remodel-contractor-in-los-angeles-what-you-need-to-know': { src: r2504, wpId: 2504 },
  'how-to-increase-home-value-with-a-full-remodel-in-los-angeles': { src: r2483, wpId: 2483 },
  'best-patio-remodeling-ideas-for-your-los-angeles-home': { src: r2437, wpId: 2437 },
  'how-to-maximize-roi-with-an-adu-in-los-angeles': { src: crop2548, wpId: 2548 },
  'is-a-room-addition-worth-it-in-los-angeles': 'type',
};

/** A post with its PHOTO_FIX applied (its featured photo swapped for the replacement). */
function withPhotoFix(post: Post): Post {
  const fix = PHOTO_FIX[post.slug];
  if (!fix || fix === 'type') return post;
  const featured = { ...post.featured, src: fix.src, width: fix.src.width, height: fix.src.height, wpId: fix.wpId, replacement: true } as CollectionPhoto;
  return { ...post, featured };
}

/** The article's cover plate (spec 3.8): the featured photo when it is landscape, at least 1,600 px
 *  wide and not excluded (replacements allowed); else the article gets a Type cover. */
export const plateOf = (post: Post): BlogPhoto | null => (PHOTO_FIX[post.slug] !== 'type' && plateable(post.featured) ? placed(post.featured) : null);

/** The list's photo of a post (featured row, row preview): only when it passes the featured
 *  rule's image test (no replacements). */
export const listPhotoOf = (post: Post): BlogPhoto | null => (featurable(post.featured) ? placed(post.featured) : null);

/** The photo a post's og:image may be cut from: its featured photo, never one the blog may not
 *  show (undefined: the page passes another). */
export const ogImageOf = (post: Post): ImageMetadata | undefined => (shown(post.featured) ? (post.featured.src as ImageMetadata) : undefined);

// — Links in a post's copy —
/**
 * Where a link in a post's copy may go: its own target when that page is built, else the nearest
 * page that is (an unbuilt post → /blog/, a service → the hub, a sub-gallery → the gallery,
 * /contact-us/ → this page's contact band). External links and anchors are kept.
 */
export function linkFor(target: string, built: ReadonlySet<string>): string {
  if (!target.startsWith('/')) return target;
  const r = routes.find((x) => x.path === target);
  if (!r) return target;
  switch (r.template) {
    case 'post':
      return built.has(r.path) ? r.path : '/blog/';
    case 'blog':
      return listHref(r.page ?? 1) ?? '/blog/';
    case 'category':
      return categoryHref(r.path) ?? '/blog/';
    case 'service':
      return href(r.path, hubHref());
    case 'subgallery':
      return href(r.path, href('/gallery/', '/#work'));
    case 'contact':
      return href(r.path, '#contact');
    default:
      return href(r.path, '/');
  }
}

/** The built posts' paths (for linkFor). */
export async function builtPaths(): Promise<Set<string>> {
  return new Set((await blog()).built.map((p) => p.path));
}

/** Every internal href of inline HTML pointed at a page that exists (linkFor). */
const mapLinks = (html: string, built: ReadonlySet<string>): string => html.replace(/href="([^"]+)"/g, (_, to: string) => `href="${linkFor(to, built)}"`);

// — An article's body (spec 3.8) —
/** A part of a post the holds layer keeps out (shipped in a <template> for the ?review layer). */
export interface HeldPart {
  text: string;
  reason: string;
  ask?: string;
}

export interface ArticleBody {
  /** The body to render: the FAQ blocks, an image repeating the featured photo and held parts
   *  taken out; links pointed at pages that exist */
  blocks: PostBlock[];
  /** The FAQ (rendered by the Faq component after the body), or null */
  faq: { id: string; title: string; items: { q: string; a: string }[] } | null;
  /** The contents: the body's H2s, then the FAQ (its last entry) */
  chapters: { id: string; index: string; label: string }[];
  /** Bold Glacial text within the body's first 1,200 characters (preload its face) */
  boldEarly: boolean;
  held: HeldPart[];
}

/** Removes sentences (1-based, numbered as holds/index.ts sentenceSpans numbers the text) from
 *  inline HTML, keeping its tags balanced. */
export function dropSentences(html: string, nums: readonly number[]): string {
  const at: number[] = []; // text offset → HTML offset
  let text = '';
  for (let i = 0; i < html.length; i++) {
    if (html[i] === '<') {
      i = html.indexOf('>', i);
      continue;
    }
    at.push(i);
    text += html[i];
  }
  at.push(html.length);
  const spans = sentenceSpans(text);
  let out = html;
  for (const n of [...nums].sort((a, b) => b - a)) {
    const s = spans[n - 1];
    if (!s) throw new Error(`holds: sentence ${n} does not exist in "${text.slice(0, 80)}…" (${spans.length} sentences)`);
    const [a, b] = [at[s[0]], at[s[1]]];
    out = out.slice(0, a) + (out.slice(a, b).match(/<[^>]+>/g) ?? []).join('') + out.slice(b);
  }
  return out.replace(/<(strong|em|a)\b[^>]*>\s*<\/\1>/g, '').trim();
}

/** The article body of a post: its blocks after the holds, the FAQ, the contents, the faces. */
export async function articleBody(post: Post): Promise<ArticleBody> {
  const built = await builtPaths();
  const entries = holdsFor(post.path);
  const held: HeldPart[] = [];
  const keep = (text: string, h: Hold) => held.push({ text: textOf(text), reason: h.reason, ask: h.ask });
  // a block's or an answer's inline HTML after sentence holds and clause trims
  const trimmed = (html: string, hs: Hold[]) =>
    hs.reduce((out, h) => {
      if (h.clause !== undefined) {
        if (!out.includes(h.clause)) throw new Error(`holds: ${post.path} clause "${h.clause}" is not in "${textOf(out).slice(0, 80)}…"`);
        keep(h.clause, h);
        return out.replace(h.clause, '');
      }
      if (Array.isArray(h.sentences)) {
        keep(out, h);
        return dropSentences(out, h.sentences);
      }
      return out;
    }, html);

  const [f0, f1] = post.faqRange ?? [-1, -2];
  const blocks: PostBlock[] = [];
  post.blocks.forEach((b, i) => {
    if (i >= f0 && i <= f1) return; // (the FAQ: rendered by the Faq component)
    if (b.type === 'img' && (b.wpId === post.featured.wpId || b.src === post.featured.src)) return; // (it repeats the featured photo)
    const own = holdsOf(post.path, { block: i });
    if (holdsWhole(own)) return void own.forEach((h) => keep('html' in b ? b.html : b.type === 'img' ? b.alt : b.items.flat().join(' '), h));
    if (b.type === 'ul' || b.type === 'ol') {
      const items = b.items.filter((it, k) => {
        const rowHolds = holdsOf(post.path, { block: i, row: k + 1 });
        if (rowHolds.some((h) => h.part)) throw new Error(`holds: ${post.path} block ${i}: part 'text' is for page rows, not post lists`);
        if (!holdsWhole(rowHolds)) return true;
        rowHolds.forEach((h) => keep([it].flat().join(' '), h));
        return false;
      });
      if (items.length) blocks.push({ ...b, items: items.map((it) => (Array.isArray(it) ? it.map((p) => mapLinks(trimmed(p, own), built)) : mapLinks(trimmed(it, own), built))) });
      return;
    }
    if ('html' in b) {
      const html = mapLinks(trimmed(b.html, own), built);
      if (html) blocks.push({ ...b, html });
      return;
    }
    blocks.push(b);
  });

  // The FAQ: their heading (the first block of its range) and the items shown
  let faq: ArticleBody['faq'] = null;
  if (post.faq?.length && post.faqRange) {
    const head = post.blocks[post.faqRange[0]];
    const titled = head.type === 'h2' || head.type === 'h3' || head.type === 'h4';
    const items = post.faq.flatMap((f, k) => {
      const own = holdsOf(post.path, { faq: k + 1 });
      if (holdsWhole(own)) return own.forEach((h) => keep(`${f.q} ${f.a}`, h)), [];
      const a = mapLinks(trimmed(f.a, own), built);
      return a ? [{ q: f.q, a }] : [];
    });
    if (items.length) faq = { id: titled ? head.id : 'faq', title: titled ? textOf(head.html) : 'Frequently Asked Questions', items };
  }

  const chapters = blocks.flatMap((b) => (b.type === 'h2' ? [{ id: b.id, label: textOf(b.html) }] : []));
  if (faq) chapters.push({ id: faq.id, label: faq.title });

  // Glacial bold in the first 1,200 characters (run-in subheads and row leads are DM Sans)
  let seen = 0;
  let boldEarly = false;
  for (const b of blocks) {
    if (seen >= 1200) break;
    const parts = 'html' in b ? [b.html] : b.type === 'ul' || b.type === 'ol' ? b.items.flat() : [];
    if (b.type === 'p' && !/^\s*<strong>[^<]*<\/strong>\s*$/.test(b.html) && b.html.includes('<strong>')) boldEarly = true;
    if ((b.type === 'ul' || b.type === 'ol') && b.items.some((it) => [it].flat().join('').replace(/^\s*<strong>[^<]*<\/strong>/, '').includes('<strong>'))) boldEarly = true;
    seen += parts.reduce((n, h) => n + textOf(h).length, 0);
  }

  return { blocks, faq, chapters: chapters.map((c, k) => ({ ...c, index: pad2(k + 1) })), boldEarly, held };
}
