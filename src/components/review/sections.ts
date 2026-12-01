/**
 * Where review comments pin, on any page.
 *
 * Page: a thread belongs to the page it was left on. Its `section` is stored as
 * - the block's bare id on the homepage ("top", "services"…, exactly as before, so every
 *   existing homepage thread keeps working), and
 * - "<path>#<id>" on any other page ("/about-us/#top", "/<post>/#top").
 * The page's path is the one its canonical link names (Base.astro writes one for every page in
 * src/data/routes.ts), else <html data-page> (pages outside the map, such as the 404 page, which
 * answers at any address), else the address bar. So /about-us, /about-us/index.html and
 * /about-us/?review all share the threads of /about-us/.
 *
 * Sections: the blocks of the current page, read from the DOM in page order: every direct child
 * of <main> that has an id, then the page footer (body > footer, stored as "footer"). A block
 * without an id takes no comments. The names reviewers see: data-review-name on the block, else
 * the homepage's own short names, else "Hero" for #top, else the text of the heading its
 * aria-labelledby names (or its first heading), else the id in words.
 *
 * The worker (deploy/_worker.js) accepts the same shapes, up to 200 characters.
 */

export const HOME = '/';

/** The ids a section key may carry (the worker checks the same). */
const ID = /^[A-Za-z][\w-]*$/;
const MAX_KEY = 200;

/** The homepage's sections, by the names reviewers have used since the first round. */
const HOME_NAMES: Record<string, string> = {
  top: 'Hero',
  services: 'Services',
  'design-your-adu': 'Design your ADU',
  work: 'Our work',
  process: 'Process',
  ray: 'Meet Ray',
  reviews: 'Reviews',
  area: 'Service area',
  faq: 'FAQ',
  contact: 'Contact',
  footer: 'Footer',
};

/** '/About-Us' → '/about-us/' (the shape of the paths in src/data/routes.ts). */
function normalizePath(p: string): string {
  let s = p.toLowerCase().replace(/\/index\.html$/, '/').replace(/\.html$/, '/');
  s = s.replace(/[^a-z0-9/-]+/g, '-').replace(/\/{2,}/g, '/');
  if (!s.startsWith('/')) s = '/' + s;
  if (!s.endsWith('/')) s += '/';
  return s;
}

let here: string | null = null;

/** The current page's path ('/' for the homepage, '/about-us/'…). */
export function pagePath(): string {
  if (here) return here;
  let p = '';
  const canonical = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (canonical) {
    try {
      p = new URL(canonical.href, location.href).pathname;
    } catch {
      p = '';
    }
  }
  if (!p) p = document.documentElement.getAttribute('data-page') || '';
  if (!p) {
    try {
      p = decodeURIComponent(location.pathname);
    } catch {
      p = location.pathname;
    }
  }
  return (here = normalizePath(p));
}

export interface Key {
  /** '/' or '/about-us/' */
  page: string;
  /** The block id ('top', 'footer'…) */
  id: string;
}

/** The stored `section` of a thread on `page`. */
export const keyOf = (page: string, id: string): string => (page === HOME ? id : `${page}#${id}`);

/** A stored `section` back to its page and block: a leading '/' is a page path up to the first '#'. */
export function parseKey(section: string): Key {
  const s = String(section || '');
  if (s.charAt(0) !== '/') return { page: HOME, id: s };
  const i = s.indexOf('#');
  return i < 0 ? { page: normalizePath(s), id: '' } : { page: normalizePath(s.slice(0, i)), id: s.slice(i + 1) };
}

/** How the panel names a page: 'Home' for the homepage, else its path. */
export const pageName = (page: string): string => (page === HOME ? 'Home' : page);

export interface SectionHit {
  /** Block id ('footer' for the page footer) */
  id: string;
  el: HTMLElement;
}

/** The commentable blocks of this page, in page order. */
export function sections(): SectionHit[] {
  const out: SectionHit[] = [];
  const main = document.querySelector('main');
  if (main) {
    for (const el of Array.from(main.children)) {
      if (!(el instanceof HTMLElement) || !el.id || !ID.test(el.id)) continue;
      if (keyOf(pagePath(), el.id).length > MAX_KEY) continue;
      out.push({ id: el.id, el });
    }
  }
  const footer = document.querySelector<HTMLElement>('body > footer');
  if (footer) out.push({ id: 'footer', el: footer });
  return out;
}

/** The element of a block of this page (null when the page has no such block). */
export function sectionEl(id: string): HTMLElement | null {
  if (!id) return null;
  return sections().find((s) => s.id === id)?.el || null;
}

const words = (id: string) => (id ? id.replace(/[-_]+/g, ' ').replace(/^./, (c) => c.toUpperCase()) : 'Page');
const short = (t: string) => {
  const s = t.replace(/\s+/g, ' ').trim();
  return s.length > 42 ? s.slice(0, 40).trimEnd() + '…' : s;
};

/** The name reviewers see for a block. `page` defaults to this page; other pages get the plain names. */
export function sectionName(id: string, page = pagePath()): string {
  const el = page === pagePath() ? sectionEl(id) : null;
  const own = el?.getAttribute('data-review-name');
  if (own) return short(own);
  if (page === HOME && HOME_NAMES[id]) return HOME_NAMES[id];
  if (id === 'top') return 'Hero';
  if (id === 'footer') return 'Footer';
  if (el) {
    const ref = (el.getAttribute('aria-labelledby') || '').split(/\s+/)[0];
    const head = (ref && document.getElementById(ref)) || el.querySelector('h1, h2, h3');
    const text = head?.textContent?.trim();
    if (text) return short(text);
  }
  return words(id);
}

/** Page order of a block of this page (unknown blocks last). */
export function sectionOrder(id: string): number {
  const list = sections();
  const i = list.findIndex((s) => s.id === id);
  return i < 0 ? list.length : i;
}

/** The block under a viewport point (blocks stack, so the first whose box holds it). */
export function sectionAt(x: number, y: number): SectionHit | null {
  for (const s of sections()) {
    const r = s.el.getBoundingClientRect();
    if (r.height > 0 && y >= r.top && y < r.bottom && x >= r.left && x < r.right) return s;
  }
  return null;
}

/** The block that contains a node. */
export function sectionOf(node: Element): SectionHit | null {
  return sections().find((s) => s.el.contains(node)) || null;
}
