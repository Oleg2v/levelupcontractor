/**
 * The content gate's render-time layer (design spec 1.15): what the collection keeps verbatim but
 * the pages do not show until Ray confirms it (holds), the deletions the spec makes (trims, never
 * rewording), and the sentences the copy lint lets pass (allow).
 *
 * One file per page, src/data/holds/<slug>.ts, so parallel tracks never edit the same file. The
 * slug (slugOf below, the rule scripts/lint-copy.mjs uses too) is the page's path segments joined
 * by '-': '/kitchen-remodeling-los-angeles/' → kitchen-remodeling-los-angeles.ts, a post
 * '/<slug>/' → <slug>.ts, '/category/kitchen-remodeling/' → category-kitchen-remodeling.ts,
 * '/blog/page/2/' → blog-page-2.ts; '/' → home.ts; the 404 page → 404.ts. A file exports plain
 * data only (scripts/lint-copy.mjs reads it without Astro or Vite; `import type` is fine):
 *
 *   import type { Hold, Allow } from './index';
 *   export const holds: Hold[] = [
 *     { block: 5, sentences: [2], reason: 'stray "Kitchen Remodels" + in-house architects', ask: 'Q5' },
 *     { block: 6, clause: 'Top ', reason: 'ranking word', ask: 'Q14' },          // a trim
 *     { faq: [3, 5], reason: 'reads backwards; garbled', ask: 'Q13' },
 *   ];
 *   export const allow: Allow[] = [{ sentence: '…Your satisfaction is our top priority…', reason: 'the client’s satisfaction, not a ranking' }];
 *
 * What an entry targets (the units of the collection entry the page renders):
 * - `block: n`: blocks[n] of the page (pages: the spec's r<n>; posts: their `blocks`);
 *   with `rows: [i…]` (1-based) the items of that list block instead;
 * - `faq: [q…]` (1-based: q1 is faq[0]): items of the page's `faq` (sentences: of the answer);
 * - neither: the whole page (a held post: not built, not listed; spec Q8).
 * What it does to them:
 * - nothing more, or `sentences: 'all'`: the whole unit is held (a list item disappears and the
 *   indices close up; a chapter left empty disappears);
 * - `sentences: [s…]` (1-based, as the spec's s1, s2, numbered by sentenceSpans below): those
 *   sentences are held;
 * - `part: 'text'` (rows): the item's text after its title is held, the title stays;
 * - `clause: '…'`: a trim, that exact substring (first occurrence) is deleted; `capitalize` then
 *   upper-cases the letter that now starts the text (room additions q4, "However, ").
 * `page` may be given (a path or a slug), else the file's page. Allow entries also apply to the
 * pages under their page, as the lint applies them (blog.ts covers /blog/page/2/ too); holds and
 * trims apply to their page only. `reason` is for Ray (the ?review layer),
 * `ask` the open question that decides it. When Ray confirms, the entry is deleted and the text
 * appears in place. FAQPage JSON-LD is built only from the items shown.
 *
 * The ?review layer shows held and trimmed parts struck through with their reason. They must not
 * count as rendered copy: ship them inside a <template> (scripts/lint-copy.mjs reads everything
 * else as visible text).
 */
import { route, routes } from '../routes';

/** An open question for Ray (spec 11): 'Q1'…'Q18' */
export type Question = `Q${number}`;

export interface Hold {
  /** The page, as a path ('/kitchen-remodeling-los-angeles/') or a slug; default: the file's page */
  page?: string;
  /** blocks[block] of the page's collection entry */
  block?: number;
  /** FAQ items, 1-based (q1 = faq[0]) */
  faq?: number[];
  /** List items of `block`, 1-based */
  rows?: number[];
  /** Held sentences of the unit (1-based), or 'all' */
  sentences?: number[] | 'all';
  /** rows: hold the item's text after its title (the title stays) */
  part?: 'text';
  /** A trim: the exact substring deleted (its first occurrence) */
  clause?: string;
  /** After the trim, upper-case the letter that now starts the text */
  capitalize?: boolean;
  /** Why (shown to Ray in the ?review layer) */
  reason: string;
  /** The question that decides it */
  ask?: Question;
}

/** A sentence the copy lint lets pass on this page (spec 1.15: the exact sentence + why). */
export interface Allow {
  /** The exact sentence (at least three words) */
  sentence: string;
  reason: string;
  /** The page, as a path or a slug (default: the file's page); the entry also covers the pages
   *  under it ('/blog/' covers '/blog/page/2/') */
  page?: string;
}

/** A page's holds file. */
export interface HoldsFile {
  holds?: Hold[];
  allow?: Allow[];
}

/** A link of a paragraph in the collection: wrap the n-th occurrence of `text` (1 by default). */
export interface TextLink {
  text: string;
  href: string;
  occurrence?: number;
}

// — Loader —
const files = import.meta.glob<HoldsFile>(['./*.ts', '!./index.ts', '!./_*.ts'], { eager: true });

const fail = (where: string, msg: string): never => {
  throw new Error(`src/data/holds/${where}: ${msg}`);
};

/** The 404 page: outside the URL map, at /404/ inside Astro (dist/404.html). */
const NOT_FOUND = '/404/';

/** The holds-file slug of a page (shared with scripts/lint-copy.mjs): its path segments joined by
 *  '-' ('/blog/page/2/' → 'blog-page-2'), 'home' for '/', '404' for the 404 page. */
export const slugOf = (path: string): string =>
  path === '/' ? 'home' : path.replace(/\.html$/, '').split('/').filter(Boolean).join('-');

// slug → page, over the URL map (a slug two paths share is refused when a file uses it)
const bySlug = new Map<string, string | null>([['404', NOT_FOUND]]);
for (const r of routes) {
  const k = slugOf(r.path);
  bySlug.set(k, bySlug.has(k) && bySlug.get(k) !== r.path ? null : r.path);
}

/** A page given as a path or a slug → its path ('/404.html', '/404', '404' → '/404/'). */
function pageOf(p: string, where: string): string {
  if (p.startsWith('/')) return /^\/404(?:\.html|\/)?$/.test(p) ? NOT_FOUND : p;
  const page = bySlug.get(p);
  if (page === undefined) fail(where, `no page has the slug "${p}" (its path segments joined by "-"; "home" is /)`);
  if (page === null) fail(where, `the slug "${p}" names two pages: give \`page\` as a path`);
  return page as string;
}

const isIndexList = (v: unknown) => Array.isArray(v) && v.length > 0 && v.every((n) => Number.isInteger(n) && n > 0);

function check(h: Hold, where: string) {
  if (!h.reason?.trim()) fail(where, 'every entry needs a reason');
  if (h.ask !== undefined && !/^Q\d+$/.test(h.ask)) fail(where, `ask "${h.ask}" is not a question number (Q1…)`);
  if (h.block !== undefined && h.faq !== undefined) fail(where, 'an entry targets a block or FAQ items, not both');
  if (h.block !== undefined && !(Number.isInteger(h.block) && h.block >= 0)) fail(where, `block ${h.block} is not a block index`);
  if (h.faq !== undefined && !isIndexList(h.faq)) fail(where, 'faq: 1-based item numbers');
  if (h.rows !== undefined && (h.block === undefined || !isIndexList(h.rows))) fail(where, 'rows: 1-based item numbers of a list block');
  if (h.sentences !== undefined && h.sentences !== 'all' && !isIndexList(h.sentences)) fail(where, "sentences: 1-based sentence numbers, or 'all'");
  if (h.part !== undefined && (h.part !== 'text' || !h.rows)) fail(where, "part: 'text' applies to rows");
  if (h.clause !== undefined && (!h.clause || h.sentences !== undefined)) fail(where, 'clause: a non-empty substring, without sentences');
  if (h.capitalize && h.clause === undefined) fail(where, 'capitalize goes with a clause');
  const units = (h.faq?.length ?? 0) + (h.rows?.length ?? 0);
  if ((h.clause !== undefined || Array.isArray(h.sentences)) && units > 1) fail(where, 'sentences and clauses apply to one unit at a time');
  if (h.block === undefined && h.faq === undefined && (h.sentences ?? 'all') !== 'all') fail(where, 'an entry without block or faq holds the whole page');
}

const byPage = new Map<string, { holds: Hold[]; allow: Allow[] }>();
for (const [file, mod] of Object.entries(files)) {
  const name = file.slice(2);
  const own = pageOf(name.replace(/\.ts$/, ''), name);
  const add = (given: string | undefined, where: string) => {
    const page = given === undefined ? own : pageOf(given, where);
    if (page !== NOT_FOUND) route(page); // (throws on a path that is not in src/data/routes.ts)
    if (!byPage.has(page)) byPage.set(page, { holds: [], allow: [] });
    return { page, lists: byPage.get(page)! };
  };
  (mod.holds ?? []).forEach((h, i) => {
    const where = `${name} holds[${i}]`;
    check(h, where);
    const { page, lists } = add(h.page, where);
    lists.holds.push(Object.freeze({ ...h, page }));
  });
  (mod.allow ?? []).forEach((a, i) => {
    const where = `${name} allow[${i}]`;
    if (!a.sentence || a.sentence.trim().split(/\s+/).length < 3) fail(where, 'an allow entry is the exact sentence (three words or more)');
    if (!a.reason?.trim()) fail(where, 'every allow entry needs a reason');
    const { page, lists } = add(a.page, where);
    lists.allow.push(Object.freeze({ ...a, page }));
  });
}

/** Every hold and trim, all pages. */
export const holds: readonly Hold[] = [...byPage.values()].flatMap((p) => p.holds);
/** Every allow entry, all pages. */
export const allow: readonly Allow[] = [...byPage.values()].flatMap((p) => p.allow);

/** The holds and trims of a page. */
export const holdsFor = (path: string): Hold[] => byPage.get(path)?.holds ?? [];
/** The allow entries that apply to a page: its own, then those of the pages above it in its path
 *  ('/blog/page/2/' also takes those of '/blog/'), as scripts/lint-copy.mjs applies them. */
export function allowFor(path: string): Allow[] {
  const segs = path.split('/').filter(Boolean);
  const pages = segs.length ? segs.map((_, i) => `/${segs.slice(0, segs.length - i).join('/')}/`) : ['/'];
  return pages.flatMap((p) => byPage.get(p)?.allow ?? []);
}

/** Is the whole page held (not built, not listed)? */
export const isHeldPage = (path: string): boolean => holdsFor(path).some((h) => h.block === undefined && h.faq === undefined);

/** The entries that apply to one unit of a page: a block (`row` for one item of a list block) or
 *  an FAQ item (1-based). */
export function holdsOf(path: string, unit: { block: number; row?: number } | { faq: number }): Hold[] {
  return holdsFor(path).filter((h) =>
    'faq' in unit
      ? h.faq?.includes(unit.faq)
      : h.block === unit.block && (unit.row === undefined ? !h.rows : !!h.rows?.includes(unit.row)),
  );
}

/** Does one of these entries hold the whole unit (it is not rendered at all)? */
export const holdsWhole = (entries: Hold[]): boolean =>
  entries.some((h) => h.sentences === 'all' || (h.sentences === undefined && h.clause === undefined && h.part === undefined));

/** Does one of these entries hold a row's text (its title stays)? */
export const holdsRowText = (entries: Hold[]): boolean => entries.some((h) => h.part === 'text');

// — Sentences —
/** Abbreviations whose period never ends a sentence (lower-cased, without the period). */
const ABBR = new Set(['mr', 'mrs', 'ms', 'dr', 'st', 'ave', 'blvd', 'rd', 'ste', 'inc', 'co', 'ltd', 'jr', 'sr', 'vs', 'etc', 'e.g', 'i.e', 'u.s', 'a.m', 'p.m', 'no', 'approx', 'sq', 'ft', 'mt']);

/**
 * The sentences of a text as [start, end) spans, each with the whitespace that follows it (so
 * dropping one leaves the others spaced as they were). A sentence ends at . ! ? or … (and any
 * closing quote or bracket) followed by whitespace and a capital letter, a digit or an opening
 * quote; not after an abbreviation (St., e.g.) or a single capital (an initial). This numbering is
 * what the spec's s1, s2… and `sentences` mean.
 */
export function sentenceSpans(text: string): [number, number][] {
  const out: [number, number][] = [];
  const re = /[.!?…]+["'”’)\]]*(\s+)(?=["'“‘(\[]?[A-Z0-9])/g;
  let start = 0;
  for (let m; (m = re.exec(text)); ) {
    const word = /([A-Za-z.]+)\.$/.exec(text.slice(start, m.index + 1))?.[1]?.toLowerCase() ?? '';
    if (text[m.index] === '.' && (ABBR.has(word) || /^[a-z]$/.test(word))) continue;
    const end = m.index + m[0].length;
    out.push([start, end]);
    start = end;
  }
  if (start < text.length) out.push([start, text.length]);
  return out;
}

/** The sentences of a text (trimmed). */
export const sentencesOf = (text: string): string[] => sentenceSpans(text).map(([a, b]) => text.slice(a, b).trim());

// — Applying holds to a text —
/** A run of a text: plain or linked, kept or held. */
export interface Segment {
  text: string;
  href?: string;
  /** The hold or trim that removes it (undefined: rendered) */
  held?: Hold;
}

/**
 * A text cut into runs by its links and by the entries that apply to it (sentence holds and
 * clause trims; whole-unit holds are the renderer's: holdsWhole). Link occurrences and sentence
 * numbers refer to the text as the collection has it. Throws when a sentence number or a clause
 * no longer matches the text (the copy changed under the entry).
 */
export function segments(text: string, links: TextLink[] = [], entries: Hold[] = []): Segment[] {
  const cuts: { a: number; b: number; hold: Hold }[] = [];
  const spans = sentenceSpans(text);
  for (const h of entries) {
    if (Array.isArray(h.sentences)) {
      for (const n of h.sentences) {
        const s = spans[n - 1];
        if (!s) throw new Error(`holds: ${h.page} sentence ${n} does not exist in "${text.slice(0, 80)}…" (${spans.length} sentences)`);
        cuts.push({ a: s[0], b: s[1], hold: h });
      }
    } else if (h.clause !== undefined) {
      const a = text.indexOf(h.clause);
      if (a < 0) throw new Error(`holds: ${h.page} clause "${h.clause}" is not in "${text.slice(0, 80)}…"`);
      cuts.push({ a, b: a + h.clause.length, hold: h });
    }
  }
  const anchors: { a: number; b: number; href: string }[] = [];
  for (const l of links) {
    let at = -1;
    for (let k = 0; k < (l.occurrence ?? 1); k++) {
      at = text.indexOf(l.text, at + 1);
      if (at < 0) break;
    }
    if (at >= 0) anchors.push({ a: at, b: at + l.text.length, href: l.href });
  }
  const marks = [...new Set([0, text.length, ...cuts.flatMap((c) => [c.a, c.b]), ...anchors.flatMap((l) => [l.a, l.b])])].sort((x, y) => x - y);
  const out: Segment[] = [];
  for (let i = 0; i < marks.length - 1; i++) {
    const [a, b] = [marks[i], marks[i + 1]];
    if (a === b) continue;
    const held = cuts.find((c) => c.a <= a && b <= c.b)?.hold;
    const href = anchors.find((l) => l.a <= a && b <= l.b)?.href;
    let t = text.slice(a, b);
    // (a trim with `capitalize`: the text that now starts upper-cases its first letter)
    if (!held && cuts.some((c) => c.b === a && c.hold.capitalize)) t = t.replace(/[a-z]/, (ch) => ch.toUpperCase());
    const last = out[out.length - 1];
    if (last && last.href === href && last.held === held) last.text += t;
    else out.push({ text: t, ...(href ? { href } : {}), ...(held ? { held } : {}) });
  }
  return out;
}

const ESC: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
/** HTML-escaped text (for text and attribute values). */
export const escapeHtml = (s: string): string => s.replace(/[&<>"]/g, (c) => ESC[c]);

/**
 * The rendered HTML of a text's runs: held runs dropped, the spaces around them tidied, links as
 * <a href>. `href` maps a link target (e.g. through routes.ts href() for pages not built yet).
 */
export function segmentsHtml(segs: Segment[], opts: { href?: (href: string) => string } = {}): string {
  const kept = segs.filter((s) => !s.held).map((s) => ({ ...s }));
  for (let i = 0; i < kept.length; i++) {
    const prev = kept[i - 1];
    if (i === 0) kept[i].text = kept[i].text.replace(/^\s+/, '');
    else if (/\s$/.test(prev.text)) kept[i].text = kept[i].text.replace(/^\s+/, '');
  }
  if (kept.length) kept[kept.length - 1].text = kept[kept.length - 1].text.replace(/\s+$/, '');
  return kept
    .filter((s) => s.text)
    .map((s) => (s.href ? `<a href="${escapeHtml(opts.href ? opts.href(s.href) : s.href)}">${escapeHtml(s.text)}</a>` : escapeHtml(s.text)))
    .join('');
}

/** A text with its links and the entries that apply, as rendered HTML (held parts removed). */
export const textHtml = (text: string, links: TextLink[] = [], entries: Hold[] = [], opts: { href?: (href: string) => string } = {}): string =>
  segmentsHtml(segments(text, links, entries), opts);
