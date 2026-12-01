// @ts-check
/**
 * Page lints for the first-paint step (integrations/first-paint.mjs): the page contract that
 * keeps every page fast and consistent (see the "page contract" in the step's notes). They run on
 * the built HTML, after the CSS split, and report; integrations/first-paint.mjs decides whether a
 * finding warns or fails the build.
 *
 * The HTML reader below is deliberately small: Astro's output is regular (quoted attributes,
 * closed elements), and an end tag closes everything opened inside it, so a missing </p> or
 * </li> cannot misplace what follows.
 */
import { selectorClasses } from './css-split.mjs';

const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);
const RAW = new Set(['script', 'style', 'textarea', 'title']);
const TAG = /<!--[\s\S]*?-->|<![^>]*>|<\/([a-zA-Z][\w:-]*)\s*>|<([a-zA-Z][\w:-]*)((?:\s+[^\s"'>/=]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'=<>`]+))?)*)\s*(\/?)>/g;
const ATTR = /([^\s"'>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;

/**
 * @typedef {{ name: string, attrs: Record<string, string>, children: El[], parent: El | null, text?: string }} El
 */

/** @returns {El} the document (name '#document') */
export function parseHtml(html) {
  /** @type {El} */
  const root = { name: '#document', attrs: {}, children: [], parent: null };
  let cur = root;
  TAG.lastIndex = 0;
  let m;
  while ((m = TAG.exec(html))) {
    if (m[1]) {
      const name = m[1].toLowerCase();
      let n = cur;
      while (n !== root && n.name !== name) n = /** @type {El} */ (n.parent);
      if (n !== root) cur = /** @type {El} */ (n.parent);
      continue;
    }
    if (!m[2]) continue; // comment, doctype
    const name = m[2].toLowerCase();
    /** @type {Record<string, string>} */
    const attrs = {};
    for (const a of (m[3] || '').matchAll(ATTR)) attrs[a[1].toLowerCase()] = a[2] ?? a[3] ?? a[4] ?? '';
    /** @type {El} */
    const el = { name, attrs, children: [], parent: cur };
    cur.children.push(el);
    if (VOID.has(name) || m[4] === '/') continue;
    if (RAW.has(name)) {
      const end = new RegExp(`</${name}\\s*>`, 'ig');
      end.lastIndex = TAG.lastIndex;
      const e = end.exec(html);
      el.text = html.slice(TAG.lastIndex, e ? e.index : html.length);
      TAG.lastIndex = e ? e.index + e[0].length : html.length;
      continue;
    }
    cur = el;
  }
  return root;
}

/** Elements of the subtree (document order), the root excluded. */
function* descendants(el) {
  for (const c of el.children) {
    yield c;
    yield* descendants(c);
  }
}
const find = (el, test) => {
  for (const d of descendants(el)) if (test(d)) return d;
  return null;
};
const classes = (el) => (el.attrs.class || '').split(/\s+/).filter(Boolean);
const has = (el, a) => Object.prototype.hasOwnProperty.call(el.attrs, a);
const label = (el) => `<${el.name}${el.attrs.id ? `#${el.attrs.id}` : ''}${classes(el).length ? '.' + classes(el).join('.') : ''}>`;

/** Classes used in a subtree. */
function usedClasses(el) {
  const out = new Set(classes(el));
  for (const d of descendants(el)) for (const c of classes(d)) out.add(c);
  return out;
}

/**
 * The page contract, checked on the final HTML.
 * @param {object} o
 * @param {string} o.html the processed page
 * @param {string} o.inline the CSS left inline
 * @param {string} o.deferred the CSS moved to the deferred stylesheet ('' when none)
 * @param {Set<string>} o.initModules names of the data-init modules that exist (src/components/**\/<name>.init.ts)
 * @returns {string[]} findings
 */
export function lintPage({ html, inline, deferred, initModules }) {
  const out = [];
  const doc = parseHtml(html);
  const body = find(doc, (e) => e.name === 'body');
  const main = body && find(body, (e) => e.name === 'main');
  if (!body || !main) return ['no <main>: every page renders its blocks inside Base (<main id="main">)'];

  // (main > .contents, the contents rail of the inner pages, is fixed UI rather than a block: no
  // data-nav-tone, not .cv, no review id; design spec 1.1)
  const blocks = main.children.filter((e) => !['script', 'style', 'template', 'noscript', 'link'].includes(e.name) && !classes(e).includes('contents'));
  const footer = body.children.find((e) => e.name === 'footer') || null;
  const first = blocks[0];
  const inlineCls = selectorClasses(inline);
  const deferredCls = deferred ? selectorClasses(deferred) : new Set();
  const deferredOnly = (set) => [...set].filter((c) => deferredCls.has(c) && !inlineCls.has(c));

  // 1. The first block is the first screen: id="top" (chrome.ts, the review layer, Back to top).
  if (!first) out.push('<main> is empty');
  else if (first.attrs.id !== 'top') out.push(`the first block of <main> should carry id="top" (it is ${label(first)})`);
  // Review comments pin to blocks by id (src/components/review/sections.ts): a block without
  // one cannot take a comment.
  for (const b of blocks) {
    if (!b.attrs.id) out.push(`${label(b)} has no id: review comments cannot pin to it`);
    else if (!/^[A-Za-z][\w-]*$/.test(b.attrs.id)) out.push(`${label(b)}: review comments need an id that starts with a letter (letters, digits, - or _)`);
  }

  // 2. Every block and the footer says which nav tone it needs (chrome.ts follows it).
  for (const b of [...blocks, ...(footer ? [footer] : [])]) if (!has(b, 'data-nav-tone')) out.push(`${label(b)} has no data-nav-tone`);

  // 3. The header's first-paint tone matches the first screen (no flash of the wrong tone).
  const nav = find(body, (e) => e.name === 'header' && classes(e).includes('nav'));
  if (nav && first && has(first, 'data-nav-tone') && nav.attrs['data-tone'] !== first.attrs['data-nav-tone']) {
    out.push(`the header starts with data-tone="${nav.attrs['data-tone']}" but the first screen asks for data-nav-tone="${first.attrs['data-nav-tone']}" (Base prop)`);
  }

  // 4. The first screen is styled by the inline CSS alone.
  if (first) {
    const missing = classes(first).filter((c) => !inlineCls.has(c) && c !== 'cv');
    if (missing.length && classes(first).length && missing.length === classes(first).filter((c) => c !== 'cv').length) {
      out.push(`the first screen ${label(first)} has no rules in the inline CSS (its CSS is wrapped as deferred?)`);
    }
    const late = deferredOnly(usedClasses(first));
    if (late.length) out.push(`the first screen uses classes styled only by the deferred sheet: ${late.slice(0, 8).join(', ')}${late.length > 8 ? '…' : ''}`);
    if (classes(first).includes('cv')) out.push('the first screen must not be a .cv block (it would be hidden until it joins)');
  }

  // 5. Blocks after the first screen (.cv) wait for the deferred sheet when they need it.
  const cvs = [...descendants(body)].filter((e) => classes(e).includes('cv'));
  for (const s of cvs) {
    if (s.parent !== main && s !== footer) out.push(`${label(s)} is a .cv block but not a direct child of <main> (or the page footer)`);
    const late = deferredOnly(usedClasses(s));
    if (late.length && !has(s, 'data-sheet')) {
      out.push(`${label(s)} is styled by the deferred sheet (${late.slice(0, 5).join(', ')}${late.length > 5 ? '…' : ''}) but has no data-sheet: it would show unstyled until the sheet applies`);
    }
  }
  if (deferred && cvs.length && !cvs.some((s) => has(s, 'data-sheet'))) {
    out.push('there is deferred CSS and there are .cv blocks, but none waits for the sheet (data-sheet)');
  }
  for (const b of blocks.slice(1)) {
    if (!classes(b).includes('cv')) out.push(`${label(b)} follows the first screen but is not a .cv block (it is laid out with the first frame)`);
  }

  // 6. One <h1>; ids unique.
  const h1 = [...descendants(body)].filter((e) => e.name === 'h1').length;
  if (h1 !== 1) out.push(`${h1} <h1> elements (one per page)`);
  const ids = new Map();
  for (const e of descendants(doc)) if (e.attrs.id) ids.set(e.attrs.id, (ids.get(e.attrs.id) || 0) + 1);
  const dup = [...ids].filter(([, n]) => n > 1).map(([id]) => id);
  if (dup.length) out.push(`duplicate ids: ${dup.join(', ')}`);

  // 7. Behaviour is declared with data-init="<name>" and lives in src/components/**/<name>.init.ts.
  for (const e of descendants(body)) {
    if (!has(e, 'data-init')) continue;
    for (const n of e.attrs['data-init'].split(/\s+/).filter(Boolean)) {
      if (!initModules.has(n)) out.push(`${label(e)} asks for data-init="${n}" but there is no src/components/**/${n}.init.ts`);
    }
  }
  return out;
}
