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
};

/** Where a frame crops a photo (CSS object-position), phones and desktop: by media id. */
const FOCUS: Record<number, [string, string]> = {
  2467: ['50% 15%', '50% 15%'], // the roofline and the French doors, the folding chairs cut lower
  2483: ['50% 65%', '50% 65%'], // the house and the pavers, less sky
  2504: ['50% 35%', '50% 35%'], // the cabinets and the hood, the range at the foot
  2546: ['50% 60%', '50% 60%'],
  7865: ['50% 55%', '50% 55%'],
  8338: ['50% 70%', '50% 70%'], // the pool and the patio cover, less sky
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
