/**
 * The blog's rules as pure functions (design spec 3.7, 3.8, 1.14): no Astro or Vite imports, so
 * plain Node runs their unit test (rules.test.ts, `node --test src/components/blog/rules.test.ts`).
 * src/data/blog.ts applies them to the blog collection.
 */

/** A photo as the blog collection stores it (the fields the rules read). */
export interface PhotoLike {
  width: number;
  height: number;
  /** WordPress media id */
  wpId: number;
  /** true: the migration chose this real photo to replace an excluded one (pending Ray) */
  replacement?: boolean;
}

/** A post as the blog collection stores it (the fields the rules read). */
export interface PostLike {
  slug: string;
  title: string;
  date: Date;
  categories: string[];
  featured: PhotoLike;
  /** The migration's edit log: rule "2" is a price deletion */
  edits: { rule: string }[];
}

/** Posts per list page (spec 3.7: 10, so every WordPress /blog/page/<n>/ keeps its place). */
export const PER_PAGE = 10;

/** A ranking word in a title (the copy lint's terms, spec 1.15): such a post never features. */
export const RANKING = /\b(?:best|top|leading|highest|finest|premier|number one)\b|#\s?1\b|\bno\.?\s?1\b/i;

/**
 * Photos that never render (spec 1.14, "Out until Ray decides"), by WordPress media id: stock and
 * AI images, watermarks, privacy, clutter, video frames, listing-shoot rights, near-duplicates, and
 * the ADU photos 4785 and 2500 outside the ADU pages (the blog is outside them).
 */
export const OUT: ReadonlySet<number> = new Set([
  4545, 366, 367, 983, 961, 5320, 5330, 7435, 7543, 8380, 8476, 8510, 8563, 8648, 4291, 2355, 2356, 2470, 2492,
  2366, 1971, 1970, 2354, 2358, 2361, 2362, 767, 929, 936, 937, 938, 939, 2445, 850, 2360, 2371, 2543, 2560,
  2057, 2463, 2096, 2095, 2489, 2494, 2097, 2098, 2491, 2496, 2497, 2498, 2499, 2503, 4785, 2500,
]);

/** The documentary proof photos (crew, permit sheets, job sites: m2547, m2501, m1169, m2138,
 *  m2429), which spec 1.14 limits to the pages it lists; no blog page is one of them. */
export const PROOF: ReadonlySet<number> = new Set([2547, 2501, 1169, 2138, 2429]);

/** May the blog show this photo at all? Not an excluded one, not a documentary proof one. */
export const shown = (p: Pick<PhotoLike, 'wpId'>): boolean => !OUT.has(p.wpId) && !PROOF.has(p.wpId);

/** Landscape and at least 1,600 px wide, and allowed to render (the article plate's test,
 *  spec 1.2: replacements are allowed there and marked in ?review). */
export const plateable = (p: PhotoLike): boolean => p.width > p.height && p.width >= 1600 && shown(p);

/** The featured rule's image test (spec 3.7): plateable and not a replacement. The blog list's
 *  featured row and its row previews show a post's photo only when it passes. */
export const featurable = (p: PhotoLike): boolean => plateable(p) && !p.replacement;

/** Can this post be the featured row (spec 3.7)? No price edits (rule "2"), no ranking word in
 *  the title, and a featurable photo. */
export const canFeature = (p: PostLike): boolean =>
  !p.edits.some((e) => e.rule === '2') && !RANKING.test(p.title) && featurable(p.featured);

/** Newest first (ties: by slug, so the order never depends on the file system). */
export const byNewest = <T extends Pick<PostLike, 'date' | 'slug'>>(a: T, b: T): number =>
  b.date.getTime() - a.date.getTime() || a.slug.localeCompare(b.slug);

/** The featured post: the newest that can feature, or undefined (page 1 then shows ten plain rows). */
export function pickFeatured<T extends PostLike>(posts: readonly T[]): T | undefined {
  return [...posts].sort(byNewest).find(canFeature);
}

/** The list's order: the featured post first, then every other post, newest first. Page 1 holds
 *  the featured row and the next nine, so it shows the ten newest posts whenever the featured
 *  post is one of them (as it is today), and every later page keeps WordPress's posts. */
export function listOrder<T extends PostLike>(posts: readonly T[], featured?: T): T[] {
  const rest = [...posts].sort(byNewest).filter((p) => p !== featured);
  return featured ? [featured, ...rest] : rest;
}

/** Number of list pages. */
export const pageCount = (n: number): number => Math.max(1, Math.ceil(n / PER_PAGE));

/** The posts of list page `page` (1-based). */
export const pageSlice = <T>(list: readonly T[], page: number): T[] => list.slice((page - 1) * PER_PAGE, page * PER_PAGE);

/** The next article (spec 1.9): the next older post; the oldest wraps to the newest. `list` is
 *  newest first. */
export function nextOf<T extends Pick<PostLike, 'slug'>>(list: readonly T[], slug: string): T | undefined {
  const i = list.findIndex((p) => p.slug === slug);
  if (i < 0 || list.length < 2) return undefined;
  return list[(i + 1) % list.length];
}

/**
 * Related articles (spec 3.8: "3 rows from the same first category, newest first, excluding this
 * post"). Where the first category has fewer than `n` others, the rows fill up with the newest
 * posts that share any of its categories, so the block always has its rows. `list` is newest first.
 */
export function relatedOf<T extends Pick<PostLike, 'slug' | 'categories'>>(list: readonly T[], post: T, n = 3): T[] {
  const others = list.filter((p) => p.slug !== post.slug);
  const first = others.filter((p) => p.categories[0] === post.categories[0]);
  const shared = others.filter((p) => !first.includes(p) && p.categories.some((c) => post.categories.includes(c)));
  return [...first, ...shared].slice(0, n);
}

/** "Jul 24, 2026". Dates are formatted in UTC: the WordPress site runs on UTC (its JSON-LD dates
 *  carry +00:00), so this is the date it shows. */
export const formatDate = (d: Date): string =>
  d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });

/** "2026-07-24" (the <time datetime>). */
export const isoDate = (d: Date): string => d.toISOString().slice(0, 10);

/** Two digits: 1 → "01". */
export const pad2 = (n: number): string => String(n).padStart(2, '0');

/** The width in source pixels a frame of `ratio` (width / height) shows of a photo, object-fit
 *  cover (the sizing rule's cropW, spec 1.14). */
export const cropWidth = (p: Pick<PhotoLike, 'width' | 'height'>, ratio: number): number => Math.min(p.width, Math.floor(p.height * ratio));

/** Inline HTML → its text (the copy is the collection's: <a>, <strong>, <em> only). */
export const textOf = (html: string): string =>
  html
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");

/** A title set for display: a one-letter word ("A", "a", "&") is bound to the word after it with
 *  a no-break space, so it never ends a line ("…in Los Angeles: A / Complete Guide"), and a short
 *  last word (6 characters at most) to the word before it, when the two stay short (under 16
 *  characters), so it never stands alone on the last line ("…You Need to / Know"), whether or not
 *  the browser balances the lines. Display only: JSON-LD, meta and the accessible text keep the
 *  title as written (a no-break space reads the same). */
export const bindShort = (title: string): string =>
  title
    .replace(/(^|\s)([\p{L}\p{N}&])\s+(?=\S)/gu, '$1$2\u00a0')
    .replace(/(^|\s)(\S+)\s+(\S{1,6})$/u, (m, sp: string, a: string, b: string) => (a.length + b.length < 16 ? `${sp}${a}\u00a0${b}` : m));
