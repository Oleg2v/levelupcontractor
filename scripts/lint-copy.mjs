#!/usr/bin/env node
/**
 * Copy lint (inner-pages spec 1.15): reads every built page in dist/ and fails the build on
 * ranking claims and prices. Runs after `astro build` in `npm run build`; on its own:
 * `npm run lint:copy` (or `node scripts/lint-copy.mjs [--dist <dir>] [--verbose]`).
 *
 * What it reads, per page: the visible text (every text node outside <script>, <style> and
 * <template>, <noscript> included; inline elements joined, block elements kept apart), the
 * document <title>, the attributes alt, title, aria-label, aria-description, placeholder and
 * the value of button-like inputs, every <meta> that carries words (description, og:*, twitter:*;
 * URLs and technical values skipped) and every string of the JSON-LD (URLs, @ids and @types
 * skipped, inline HTML stripped). Text is normalized first (NFKC, typographic quotes and dashes
 * to ASCII, whitespace collapsed), so "top–rated" and "top-rated" are the same.
 *
 * The patterns (case-insensitive):
 * - always fail, on every page: \$\s?\d, \bno\.?\s?1\b, \bnumber one\b, \btop[- ]rated\b,
 *   \btop-(notch|quality)\b, \bpremier\b, \bfinest\b;
 * - fail unless allowed: #\s?1\b, \bone of the (best|top|finest|leading)\b, \b(a|the) leading\b,
 *   \bbest\b, \btop\b, \bleading\b, \bhighest\b. The UI phrase "back to top" is allowed here.
 *   - Site pages (everything but the blog): a hit passes only when the page's holds file,
 *     src/data/holds/<slug>.ts, exports an `allow` entry whose sentence covers it.
 *   - Blog pages (/blog/…, /category/…, and the posts of src/content/blog): a hit fails only
 *     when its sentence also names the company (Level Up, Ray, Kalini, we, us, our…) and no
 *     `allow` entry covers it; every other hit is a superlative about things, which passes and
 *     is listed in the report (spec 1.15, Ray's question Q18). Titles split at " - ", " | ",
 *     " – " first, so the " - LEVEL UP" suffix of a post's <title> is not the headline's sentence.
 *
 * Allow lists: src/data/holds/<slug>.ts (schema in src/data/holds/index.ts) exports `allow`,
 * an array of entries `{ sentence, reason }` (also accepted: a plain string, or the text under
 * `text`, `exact`, `quote` or `match`; the reason under `why` or `note`). The file's slug is the
 * page path without slashes ('/about-us/' → about-us, '/blog/page/2/' → blog-page-2, then its
 * shorter prefixes blog-page and blog; '/' → home; '/404.html' → 404); an entry may name its page
 * itself with `page` (a path or a slug). An entry passes a hit when its text (normalized as above,
 * case-insensitive, at least three words) occurs around the hit. The files are read without Astro
 * or Vite: TypeScript is stripped with Node's own stripTypeScriptTypes and the module is run in a
 * sandbox where imports are inert stubs, so keep holds files plain data.
 *
 * Text that is in the HTML but not shown (held parts shipped for the ?review layer) must sit in a
 * <template> or a non-JSON-LD <script>: everything else counts as rendered copy.
 */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import * as nodeModule from 'node:module';

const t0 = performance.now();
const ROOT = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
const args = process.argv.slice(2);
const opt = (name, def) => {
  const i = args.indexOf(`--${name}`);
  return i < 0 ? def : args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : true;
};
const DIST = path.resolve(ROOT, String(opt('dist', 'dist')));
const VERBOSE = !!opt('verbose', false);
const HOLDS = path.join(ROOT, 'src/data/holds');
const BLOG = path.join(ROOT, 'src/content/blog');
const TAG = '[lint-copy]';

// ——— patterns (spec 1.15) ———
const ALWAYS = [/\$\s?\d/gi, /\bno\.?\s?1\b/gi, /\bnumber one\b/gi, /\btop[- ]rated\b/gi, /\btop-(?:notch|quality)\b/gi, /\bpremier\b/gi, /\bfinest\b/gi];
const UNLESS = [/#\s?1\b/gi, /\bone of the (?:best|top|finest|leading)\b/gi, /\b(?:a|the) leading\b/gi, /\bbest\b/gi, /\btop\b/gi, /\bleading\b/gi, /\bhighest\b/gi];
const UI_ALLOWED = /\bback to top\b/gi;
const NAMES_COMPANY = /\b(?:level\s?up|levelup|ray|kalini|we|we'(?:re|ve|ll|d)|us|our|ours|ourselves)\b/i;

// ——— text normalization ———
const NAMED = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ensp: ' ', emsp: ' ', thinsp: ' ', hairsp: ' ',
  rsquo: '’', lsquo: '‘', sbquo: '‚', rdquo: '”', ldquo: '“', bdquo: '„', ndash: '–', mdash: '—', hellip: '…',
  middot: '·', bull: '•', copy: '©', reg: '®', trade: '™', times: '×', divide: '÷', deg: '°', frac12: '½',
  frac14: '¼', frac34: '¾', rarr: '→', larr: '←', uarr: '↑', darr: '↓', harr: '↔', nearr: '↗', laquo: '«',
  raquo: '»', prime: '′', Prime: '″', sect: '§', para: '¶', dagger: '†', zwj: '', zwnj: '', shy: '', star: '☆',
  starf: '★', check: '✓', minus: '−', plusmn: '±', le: '≤', ge: '≥', num: '#', dollar: '$', excl: '!',
  quest: '?', lpar: '(', rpar: ')', comma: ',', period: '.', colon: ':', semi: ';', sol: '/', bsol: '\\',
  verbar: '|', vert: '|', ast: '*', plus: '+', equals: '=', percnt: '%', commat: '@', lowbar: '_', grave: '`',
  Hat: '^', lsqb: '[', rsqb: ']', lcub: '{', rcub: '}', eacute: 'é', egrave: 'è', aacute: 'á', ntilde: 'ñ',
  oacute: 'ó', uacute: 'ú', iacute: 'í', uuml: 'ü', ouml: 'ö', auml: 'ä', ccedil: 'ç',
};
function decode(s) {
  if (!s.includes('&')) return s;
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z][a-z0-9]*);?/gi, (m, e) => {
    if (e[0] === '#') {
      const cp = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(cp) && cp > 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : m;
    }
    return e in NAMED ? NAMED[e] : m;
  });
}
function norm(s) {
  return s
    .normalize('NFKC')
    .replace(/[‘’‚‛′`´]/g, "'")
    .replace(/[“”„‟″«»]/g, '"')
    .replace(/[‐‑‒–—―−]/g, '-')
    .replace(/[​-‍﻿­]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

// ——— HTML → segments ———
const INLINE = new Set(['a', 'abbr', 'b', 'bdi', 'bdo', 'cite', 'code', 'data', 'del', 'dfn', 'em', 'i', 'ins', 'kbd', 'mark', 'q', 's', 'samp', 'small', 'span', 'strong', 'sub', 'sup', 'time', 'u', 'var', 'wbr', 'font', 'nobr', 'ruby', 'rt', 'rp']);
const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr', 'param', 'keygen']);
const TEXT_ATTRS = ['alt', 'title', 'aria-label', 'aria-description', 'aria-roledescription', 'placeholder'];
const META_SKIP = /^(viewport|robots|googlebot|bingbot|theme-color|color-scheme|referrer|format-detection|generator|google-site-verification|msvalidate\.01|twitter:card|twitter:site|twitter:creator|og:type|og:locale|og:url|og:image|og:image:(?:secure_url|url|type|width|height)|og:video.*|twitter:image|twitter:player.*|article:(?:published_time|modified_time|author)|fb:.*|apple-mobile-web-app-(?:capable|status-bar-style)|mobile-web-app-capable|msapplication-.*)$/i;
const URLISH = /^(?:[a-z][a-z0-9+.-]*:|\/|#|\.{0,2}\/|www\.)\S*$/i;
const TAG_RE = /<!--[\s\S]*?(?:-->|$)|<!\[CDATA\[[\s\S]*?\]\]>|<![^>]*>|<\?[^>]*>|<\/?([a-zA-Z][\w:.-]*)((?:\s+[^\s"'>/=]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'=<>`]+))?)*)\s*\/?>/g;
const ATTR_RE = /([^\s"'>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;

function attrsOf(src) {
  const out = {};
  if (!src) return out;
  ATTR_RE.lastIndex = 0;
  let m;
  while ((m = ATTR_RE.exec(src))) {
    const k = m[1].toLowerCase();
    if (!(k in out)) out[k] = decode(m[2] ?? m[3] ?? m[4] ?? '');
  }
  return out;
}

/**
 * One page's copy as segments { kind, text, title? }. kind: text, <title>, alt, title,
 * aria-label…, meta[name], JSON-LD <path>. Also returns og:type for the blog test.
 */
function extract(html) {
  const segs = [];
  let ogType = '';
  let buf = '';
  let inHead = false;
  let docTitle = null; // collecting <title>
  const flush = () => {
    const t = norm(buf);
    if (t) segs.push({ kind: 'text', text: t });
    buf = '';
  };
  const push = (kind, value, title = false) => {
    const t = norm(decode(value));
    if (t && !URLISH.test(t)) segs.push({ kind, text: t, title });
  };
  TAG_RE.lastIndex = 0;
  let last = 0;
  let m;
  let afterInlineEnd = false; // sibling inline elements with nothing between (`</a><a>`) are separate words
  while ((m = TAG_RE.exec(html))) {
    const text = html.slice(last, m.index);
    if (text) {
      if (docTitle !== null) docTitle += text;
      else if (!inHead) buf += decode(text);
      afterInlineEnd = false;
    }
    last = TAG_RE.lastIndex;
    const name = m[1] && m[1].toLowerCase();
    if (!name) continue; // comment, doctype, CDATA
    const closing = m[0][1] === '/';
    if (closing) {
      if (name === 'head') inHead = false;
      if (name === 'title' && docTitle !== null) {
        push('<title>', docTitle, true);
        docTitle = null;
      } else if (!INLINE.has(name)) flush();
      afterInlineEnd = INLINE.has(name);
      continue;
    }
    if (afterInlineEnd && INLINE.has(name)) buf += ' ';
    afterInlineEnd = false;
    const a = attrsOf(m[2]);
    if (name === 'head') inHead = true;
    if (name === 'body') inHead = false;
    // raw-text elements: skip their content (JSON-LD is read as data)
    if (name === 'script' || name === 'style' || name === 'template' || name === 'textarea') {
      const end = findClose(html, name, last);
      const body = html.slice(last, end.start);
      last = TAG_RE.lastIndex = end.end;
      if (name === 'script' && /^application\/ld\+json$/i.test((a.type || '').trim())) jsonLd(body, segs);
      if (name === 'textarea' && body.trim()) {
        flush();
        buf += decode(body);
        flush();
      }
      if (name !== 'textarea') flush();
      continue;
    }
    if (name === 'title' && inHead) {
      docTitle = '';
      continue;
    }
    if (name === 'meta') {
      const key = (a.name || a.property || a.itemprop || '').trim();
      if (key.toLowerCase() === 'og:type') ogType = (a.content || '').trim();
      if (key && 'content' in a && !META_SKIP.test(key)) push(`meta[${key}]`, a.content, /title$/i.test(key));
      continue;
    }
    for (const k of TEXT_ATTRS) if (k in a) push(k, a[k]);
    if (name === 'input' && /^(submit|button|reset)$/i.test(a.type || '') && a.value) push('value', a.value);
    if (name === 'br') {
      buf += '\n';
      continue;
    }
    if (VOID.has(name)) {
      // an image inside a sentence does not end it; a rule or a field does
      if (name === 'hr' || name === 'input') flush();
      continue;
    }
    if (!INLINE.has(name) && !inHead) flush();
  }
  if (docTitle === null) buf += decode(html.slice(last));
  flush();
  return { segs, ogType };
}

function findClose(html, name, from) {
  const re = new RegExp(`</${name}\\s*>`, 'ig');
  re.lastIndex = from;
  if (name === 'template') {
    // templates may nest
    const open = new RegExp(`<template\\b[^>]*>`, 'ig');
    let depth = 1;
    let pos = from;
    while (depth > 0) {
      re.lastIndex = pos;
      open.lastIndex = pos;
      const c = re.exec(html);
      if (!c) return { start: html.length, end: html.length };
      const o = open.exec(html);
      if (o && o.index < c.index) {
        depth++;
        pos = open.lastIndex;
      } else {
        depth--;
        pos = re.lastIndex;
        if (depth === 0) return { start: c.index, end: re.lastIndex };
      }
    }
  }
  const c = re.exec(html);
  return c ? { start: c.index, end: re.lastIndex } : { start: html.length, end: html.length };
}

const LD_SKIP_KEYS = new Set(['@id', '@type', '@context', 'url', 'sameAs', 'image', 'logo', 'contentUrl', 'thumbnailUrl', 'embedUrl', 'mainEntityOfPage', 'item', 'email', 'telephone', 'faxNumber', 'datePublished', 'dateModified', 'uploadDate', 'priceRange', 'postalCode', 'latitude', 'longitude', 'inLanguage', 'encodingFormat', 'identifier']);
const LD_TITLE_KEYS = new Set(['name', 'headline', 'alternativeHeadline', 'alternateName']);
function jsonLd(body, segs) {
  let data;
  try {
    data = JSON.parse(body);
  } catch {
    segs.push({ kind: 'JSON-LD (does not parse: scanned as text)', text: norm(body.replace(/\\u003c/gi, '<').replace(/<[^>]+>/g, ' ')), title: false });
    return;
  }
  const walk = (v, where, key) => {
    if (typeof v === 'string') {
      if (LD_SKIP_KEYS.has(key)) return;
      const t = norm(decode(v.replace(/<[^>]+>/g, ' ')));
      if (t && !URLISH.test(t)) segs.push({ kind: `JSON-LD ${where}`, text: t, title: LD_TITLE_KEYS.has(key) });
    } else if (Array.isArray(v)) v.forEach((x, i) => walk(x, `${where}[${i}]`, key));
    else if (v && typeof v === 'object') {
      const type = typeof v['@type'] === 'string' ? v['@type'] : '';
      for (const [k, x] of Object.entries(v)) if (!LD_SKIP_KEYS.has(k)) walk(x, `${type || where}.${k}`, k);
    }
  };
  walk(data, '', '');
}

// ——— sentences ———
const ABBR = /(?:\b(?:Ave|St|Blvd|Rd|Dr|Mr|Mrs|Ms|Inc|Co|Corp|Ltd|Jr|Sr|No|vs|etc|approx|Ste|Apt|Hwy|Mt|Ft|Sq|sq|ft|Dept|Est|min|max|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)|\b[A-Z]|\be\.g|\bi\.e|\bU\.S|\ba\.m|\bp\.m)$/;
/** [start, end) spans of the sentences of a segment (titles also split at " - ", " | ", " – "). */
function sentenceSpans(text, isTitle) {
  const spans = [];
  let start = 0;
  const cut = (end, next) => {
    if (end > start) spans.push([start, end]);
    start = next;
  };
  const re = isTitle ? /([.!?…]+["')\]]*)(\s+)(?=["'(\[]?[A-Z0-9])|\n+|\s+[|·•]\s+|\s+-\s+/g : /([.!?…]+["')\]]*)(\s+)(?=["'(\[]?[A-Z0-9])|\n+|\s+\|\s+/g;
  let m;
  while ((m = re.exec(text))) {
    if (m[1]) {
      const before = text.slice(Math.max(0, m.index - 12), m.index);
      if (m[1] === '.' && ABBR.test(before)) continue;
      cut(m.index + m[1].length, m.index + m[0].length);
    } else cut(m.index, m.index + m[0].length);
  }
  cut(text.length, text.length);
  return spans;
}
const sentenceAt = (text, at, isTitle) => {
  for (const [s, e] of sentenceSpans(text, isTitle)) if (at >= s && at < e) return text.slice(s, e).trim();
  return text;
};

// ——— pages ———
function htmlFiles(dir) {
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true, recursive: true })) {
    if (!e.isFile() || !e.name.endsWith('.html')) continue;
    const abs = path.join(e.parentPath ?? e.path, e.name);
    const rel = path.relative(dir, abs).split(path.sep).join('/');
    if (rel.startsWith('_a/')) continue;
    out.push({ abs, rel, path: rel === 'index.html' ? '/' : rel.endsWith('/index.html') ? `/${rel.slice(0, -'index.html'.length)}` : `/${rel}` });
  }
  return out.sort((a, b) => a.path.localeCompare(b.path));
}
function postPaths() {
  const set = new Set();
  let files = [];
  try {
    files = fs.readdirSync(BLOG).filter((f) => f.endsWith('.json'));
  } catch {
    return set;
  }
  for (const f of files) {
    try {
      const d = JSON.parse(fs.readFileSync(path.join(BLOG, f), 'utf8'));
      set.add(typeof d.path === 'string' ? d.path : `/${d.slug || f.slice(0, -5)}/`);
    } catch {
      set.add(`/${f.slice(0, -5)}/`);
    }
  }
  return set;
}
/** holds-file slugs that apply to a page path, most specific first */
function slugsOf(p) {
  if (p === '/') return ['home', 'index'];
  const parts = p.replace(/\.html$/, '').split('/').filter(Boolean);
  const out = [];
  for (let n = parts.length; n > 0; n--) out.push(parts.slice(0, n).join('-'), parts.slice(0, n).join('/'));
  return [...new Set(out)];
}

// ——— allow lists from src/data/holds/*.ts ———
function stripTypes(code, file) {
  if (!/\.(m|c)?ts$/.test(file)) return code;
  if (typeof nodeModule.stripTypeScriptTypes !== 'function') throw new Error(`Node ${process.version} has no module.stripTypeScriptTypes (needs >= 22.13)`);
  const emit = process.emitWarning;
  process.emitWarning = () => {}; // (its ExperimentalWarning, once per process)
  try {
    try {
      return nodeModule.stripTypeScriptTypes(code, { mode: 'strip' });
    } catch {
      return nodeModule.stripTypeScriptTypes(code, { mode: 'transform' });
    }
  } finally {
    process.emitWarning = emit;
  }
}
/** Evaluates a plain-data ES module (imports become inert stubs) and returns its exports. */
function evalModule(code, file) {
  const exported = [];
  const stubs = [];
  let src = code
    // import x, { a, b as c } from '…'; import * as ns from '…'; import '…';
    .replace(/^\s*import\s+(?:type\s+)?([\s\S]*?)\s+from\s+(['"])[^'"]*\2\s*;?/gm, (_, clause) => {
      for (const part of clause.replace(/[{}]/g, ',').split(',')) {
        const t = part.trim().replace(/^type\s+/, '');
        if (!t) continue;
        const name = t.includes(' as ') ? t.split(/\s+as\s+/)[1] : t.replace(/^\*\s*as\s+/, '');
        if (/^[A-Za-z_$][\w$]*$/.test(name)) stubs.push(name);
      }
      return '';
    })
    .replace(/^\s*import\s+(['"])[^'"]*\1\s*;?/gm, '')
    .replace(/^\s*export\s+\*\s+from\s+(['"])[^'"]*\1\s*;?/gm, '')
    .replace(/^\s*export\s+\{[^}]*\}\s+from\s+(['"])[^'"]*\1\s*;?/gm, '')
    .replace(/^(\s*)export\s+default\s+/m, '$1__exports.default = ')
    .replace(/^(\s*)export\s+(const|let|var|function\*?|async\s+function|class)\s+([A-Za-z_$][\w$]*)/gm, (_, sp, kw, name) => {
      exported.push([name, name]);
      return `${sp}${kw} ${name}`;
    })
    .replace(/^\s*export\s+\{([^}]*)\}\s*;?/gm, (_, list) => {
      for (const part of list.split(',')) {
        const [local, as = local] = part.trim().split(/\s+as\s+/).map((x) => x.trim());
        if (local) exported.push([local, as]);
      }
      return '';
    });
  const stub = new Proxy(function () {}, { apply: (_t, _this, a) => a[0], get: (_t, k) => (k === Symbol.toPrimitive ? () => '' : stub), construct: () => ({}) });
  src = `${stubs.map((n) => `var ${n} = __stub;`).join('\n')}\n${src}\n;${exported.map(([l, as]) => `__exports[${JSON.stringify(as)}] = ${l};`).join('\n')}`;
  const sandbox = { __exports: {}, __stub: stub };
  vm.runInNewContext(src, sandbox, { filename: file, timeout: 2000 });
  return sandbox.__exports;
}
function loadAllow() {
  const lists = []; // { slug, file, entries, error }
  let files = [];
  try {
    files = fs.readdirSync(HOLDS).filter((f) => /\.(ts|mts|js|mjs|json)$/.test(f) && !/^index\./.test(f) && !f.startsWith('_') && !/\.d\.ts$/.test(f));
  } catch {
    return lists;
  }
  for (const f of files.sort()) {
    const file = path.join(HOLDS, f);
    const rel = path.relative(ROOT, file);
    const slug = f.replace(/\.(ts|mts|js|mjs|json)$/, '');
    try {
      const code = fs.readFileSync(file, 'utf8');
      const mod = f.endsWith('.json') ? { allow: JSON.parse(code).allow } : evalModule(stripTypes(code, f), file);
      const raw = mod.allow ?? mod.default?.allow ?? [];
      if (!Array.isArray(raw)) throw new Error('`allow` is not an array');
      const entries = raw.map((e, i) => {
        const text = typeof e === 'string' ? e : e && (e.sentence ?? e.text ?? e.exact ?? e.quote ?? e.match);
        const reason = typeof e === 'string' ? '' : e && (e.reason ?? e.why ?? e.note ?? '');
        const page = e && typeof e === 'object' ? e.page ?? e.path : undefined;
        return { i, text: typeof text === 'string' ? norm(text) : '', reason: String(reason || ''), page: typeof page === 'string' ? page : undefined, used: 0 };
      });
      lists.push({ slug, file: rel, entries });
    } catch (err) {
      lists.push({ slug, file: rel, entries: [], error: String(err && err.message ? err.message : err).split('\n')[0] });
    }
  }
  return lists;
}

// ——— run ———
if (!fs.existsSync(DIST)) {
  console.error(`${TAG} ${path.relative(ROOT, DIST) || DIST} does not exist: build first (npm run build).`);
  process.exit(1);
}
const pages = htmlFiles(DIST);
const posts = postPaths();
const DUMP = opt('dump', '');
if (DUMP) {
  // --dump <path>: the segments the lint reads on one page, with their sentences
  const pg = pages.find((p) => p.path === DUMP);
  if (!pg) {
    console.error(`${TAG} no built page ${DUMP} (pages: ${pages.map((p) => p.path).join(' ')})`);
    process.exit(1);
  }
  const { segs, ogType } = extract(fs.readFileSync(pg.abs, 'utf8'));
  console.log(`${TAG} ${pg.path}: ${segs.length} segment(s), og:type ${ogType || '-'}`);
  for (const s of segs) for (const [a, b] of sentenceSpans(s.text, s.title)) console.log(`${s.kind}\t${s.text.slice(a, b).trim()}`);
  process.exit(0);
}
const allowLists = loadAllow();
const failures = [];
const blogPassed = [];
const warnings = [];
for (const l of allowLists) {
  if (l.error) warnings.push(`${l.file} could not be read (${l.error}); its allow entries are not applied`);
  for (const e of l.entries) {
    if (!e.text) warnings.push(`${l.file} allow[${e.i}] has no sentence (expected { sentence, reason })`);
    else if (e.text.split(' ').length < 3) warnings.push(`${l.file} allow[${e.i}] "${e.text}" is shorter than three words: not applied (an entry is the exact sentence)`);
    if (!e.reason) warnings.push(`${l.file} allow[${e.i}] has no reason`);
  }
}
const pageNorm = (p) => (p.startsWith('/') ? p : `/${p}`).replace(/([^/])$/, (x) => (/\.html$/.test(p) ? x : `${x}/`));

let blogPages = 0;
for (const pg of pages) {
  const html = fs.readFileSync(pg.abs, 'utf8');
  const { segs, ogType } = extract(html);
  const blog = pg.path.startsWith('/blog/') || pg.path.startsWith('/category/') || posts.has(pg.path) || ogType === 'article';
  if (blog) blogPages++;
  const slugs = slugsOf(pg.path);
  const allow = [];
  for (const l of allowLists) {
    for (const e of l.entries) {
      if (!e.text || e.text.split(' ').length < 3) continue;
      const applies = e.page ? e.page === pg.path || pageNorm(e.page) === pg.path || slugsOf(pg.path).includes(e.page.replace(/^\/|\/$/g, '')) : slugs.includes(l.slug);
      if (applies) allow.push(e);
    }
  }
  const seen = new Set();
  const report = (list, item) => {
    const key = `${item.term.toLowerCase()}|${item.sentence}`;
    const prev = seen.has(key) && list.find((x) => x.page === pg.path && `${x.term.toLowerCase()}|${x.sentence}` === key);
    if (prev) {
      if (!prev.kinds.includes(item.kind)) prev.kinds.push(item.kind);
      return;
    }
    seen.add(key);
    list.push({ page: pg.path, term: item.term, sentence: item.sentence, kinds: [item.kind], why: item.why, holds: item.holds });
  };
  for (const seg of segs) {
    const text = seg.text;
    const lower = text.toLowerCase();
    const okUi = [];
    UI_ALLOWED.lastIndex = 0;
    for (let u; (u = UI_ALLOWED.exec(text)); ) okUi.push([u.index, u.index + u[0].length]);
    const covered = (at, len) => {
      for (const e of allow) {
        let from = 0;
        for (let i; (i = lower.indexOf(e.text.toLowerCase(), from)) >= 0; from = i + 1) {
          if (i <= at && at + len <= i + e.text.length) {
            e.used++;
            return true;
          }
        }
      }
      return false;
    };
    const hits = new Map(); // start → [term, always]
    for (const re of ALWAYS) {
      re.lastIndex = 0;
      for (let m; (m = re.exec(text)); ) hits.set(m.index, [m[0], true]);
    }
    // (phrases before single words: "one of the best" is one hit, not two; "top" inside
    // "top-rated" is the always-fail hit)
    for (const re of UNLESS) {
      re.lastIndex = 0;
      for (let m; (m = re.exec(text)); ) {
        const end = m.index + m[0].length;
        if (![...hits.entries()].some(([s, [t]]) => m.index < s + t.length && s < end)) hits.set(m.index, [m[0], false]);
      }
    }
    for (const [at, [term, always]] of [...hits.entries()].sort((a, b) => a[0] - b[0])) {
      if (!always && okUi.some(([s, e]) => at >= s && at + term.length <= e)) continue;
      const sentence = sentenceAt(text, at, seg.title);
      const holdsFile = `src/data/holds/${slugs[0]}.ts`;
      if (always) {
        report(failures, { term, sentence, kind: seg.kind, why: 'never allowed (spec 1.15: always fail)' });
        continue;
      }
      if (covered(at, term.length)) continue;
      if (blog && !NAMES_COMPANY.test(sentence)) {
        report(blogPassed, { term, sentence, kind: seg.kind });
        continue;
      }
      report(failures, {
        term,
        sentence,
        kind: seg.kind,
        why: blog ? 'the sentence names the company: file it as `allow` or hold it' : 'needs an `allow` entry (exact sentence + reason) or a hold',
        holds: holdsFile,
      });
    }
  }
}

// ——— report ———
const ms = Math.round(performance.now() - t0);
const short = (s, n = 160) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);
const holdsNote = (page) => {
  const bad = allowLists.filter((l) => l.error && slugsOf(page).includes(l.slug));
  return bad.length ? ` (note: ${bad.map((l) => l.file).join(', ')} could not be read)` : '';
};
for (const w of warnings) console.warn(`${TAG} warning: ${w}`);
for (const l of allowLists)
  for (const e of l.entries)
    if (e.text && !e.used && e.text.split(' ').length >= 3) {
      const built = pages.some((p) => (e.page ? e.page === p.path || pageNorm(e.page) === p.path : slugsOf(p.path).includes(l.slug)));
      if (built) console.warn(`${TAG} warning: ${l.file} allow[${e.i}] matched nothing on its built page: delete it if the sentence is gone ("${short(e.text, 90)}")`);
    }
if (blogPassed.length) {
  const byPage = new Map();
  for (const h of blogPassed) byPage.set(h.page, [...(byPage.get(h.page) || []), h]);
  console.log(`${TAG} blog: ${blogPassed.length} superlative(s) about things (not naming the company) passed on ${byPage.size} page(s), kept for Ray's question Q18${VERBOSE ? ':' : ' (npm run lint:copy -- --verbose lists the sentences):'}`);
  for (const [page, list] of byPage) {
    const terms = new Map();
    for (const h of list) terms.set(h.term.toLowerCase(), (terms.get(h.term.toLowerCase()) || 0) + 1);
    console.log(`${TAG}   ${page}  ${[...terms].map(([t, n]) => (n > 1 ? `"${t}" ×${n}` : `"${t}"`)).join(', ')}`);
    if (VERBOSE) for (const h of list) console.log(`${TAG}     "${h.term}" (${h.kinds.join(', ')}): ${short(h.sentence)}`);
  }
}
for (const f of failures) {
  console.error(`${TAG} FAIL ${f.page}  "${f.term}" in ${f.kinds.join(', ')}: ${f.why}${f.holds ? ` (${f.holds})` : ''}${holdsNote(f.page)}`);
  console.error(`${TAG}      ${short(f.sentence, 240)}`);
}
const entries = allowLists.reduce((n, l) => n + l.entries.length, 0);
console.log(`${TAG} ${pages.length} page(s) (${pages.length - blogPages} site, ${blogPages} blog), ${entries} allow entr${entries === 1 ? 'y' : 'ies'} from ${allowLists.length} holds file(s): ${failures.length ? `${failures.length} failure(s)` : 'no ranking claims or prices'} (${ms} ms)`);
if (failures.length) process.exit(1);
