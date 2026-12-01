/**
 * Checks the migrated content collections (src/content/pages, src/content/blog).
 *
 *   node scripts/content/verify.ts [--source <scrape dir>]
 *
 * 1. Every JSON validates against the collection schema (src/content/schemas.ts); every image path exists.
 * 2. Every photo under src/assets/photos/site/ is referenced (no orphans); reports the total size.
 * 3. No dollar figure or other price pattern remains in any visible text.
 * 4. No ranking word (best, top, #1, leading, premier, finest, highest, ...) in a sentence about the company.
 * 5. No other company's name, no personal phone number, no link to the live site's files.
 * 6. With --source (the WordPress scrape: content/<slug>.json, blog/posts.json, blog/html/<slug>.html,
 *    media/media.json, media/_work/resolved.json): every kept text string equals a source string once the
 *    entry's logged `edits` are applied (or, for derived fields like FAQ questions, appears in it).
 * Exits with status 1 when any check fails. Text in `edits` is the record of what was removed, so it is
 * not scanned.
 */
import fs from 'node:fs';
import path from 'node:path';
import { z } from 'astro/zod';
import { pageSchema, postSchema } from '../../src/content/schemas.ts';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const PAGES = path.join(ROOT, 'src/content/pages');
const BLOG = path.join(ROOT, 'src/content/blog');
const PHOTOS = path.join(ROOT, 'src/assets/photos/site');
const args = process.argv.slice(2);
const SOURCE = args.includes('--source') ? path.resolve(args[args.indexOf('--source') + 1]) : null;

type Json = any; // eslint-disable-line @typescript-eslint/no-explicit-any
const failures: string[] = [];
const fail = (file: string, msg: string) => failures.push(`${file}: ${msg}`);
const rel = (p: string) => path.relative(ROOT, p);

// ------------------------------------------------------------------ patterns
export const PRICE_RE = /\$\s?\d|\b\d[\d,.]*\s?k\b(?=[^a-z]|$)|\b\d[\d,.]*\s?K\b|\b(?:dollars?|USD)\b|\bper (?:square foot|sq\.? ?ft\.?)\b|\bstart(?:ing|s)? at (?:around |about )?\$?\d/;
export const RANK_RE = /#\s?1\b|\bNo\.?\s?1\b|\bnumber[- ]one\b|\bbest\b|\btop[- ]rated\b|\btop[- ]notch\b|\btop[- ]quality\b|\btop\b|\bleading\b|\bleaders?\b|\bpremier\b|\bfinest\b|\bhighest\b|\bunmatched\b|\bunrivaled\b|\baward[- ]winning\b|\bmost (?:trusted|reliable|experienced)\b|\bthe name to trust\b/i;
const COMPANY_RE = /\b(?:Level[ -]Up|we|we[’']re|we[’']ve|our|us|Ray)\b/i;
const OTHER_COMPANY_RE = /Energy Star Remodeling|\bUdi\b|Pool & Patio|Amit Ovadia|rollac\.com|Built2order/i;

/** Matches that are not prices (reviewed one by one). */
const PRICE_OK: Record<string, string> = {
  'That is not a dollar for dollar return.': 'idiom, no figure',
  'measured in real dollars': 'idiom, no figure',
  'The cost per square foot in this city makes idle space a luxury': 'no figure',
  'every dollar from your insurance claim': 'idiom, no figure',
};
/** Sentences with a ranking word next to a company word where the superlative is about something else. */
const RANK_OK: Record<string, string> = {
  'Your satisfaction is our top priority': '"top priority" is about priorities, not a ranking',
  'which renovations deliver the best results in this market': 'about renovations',
  'an informed homeowner is the best partner for a successful project': 'about the homeowner',
  'into your home’s best features': 'about the home',
  'so you can make the best decision for your home': 'about the reader’s decision',
  'recommend the best solution': 'about the solution for the reader',
  'before recommending the best material for your lifestyle': 'about the material',
  'meets the city’s highest standards': 'about the city’s building standards',
  'Learn which renovations deliver the highest ROI': 'about renovations',
  'with insights from Level Up Contractor': 'the ranking word ("top trends") is about trends',
  'the very best of LA living': 'about LA living',
  'Top 5 Reasons To Choose Level Up for Your Kitchen Remodel': '"Top 5" counts reasons; not a ranking of the company',
  'to help you decide your best course for your ADU project': 'about the reader’s course of action',
};

// ------------------------------------------------------------------ helpers
const norm = (s: string) => s.replace(/ /g, ' ').replace(/\s+/g, ' ').trim();
const decode = (s: string) =>
  s.replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#0?39;|&#8217;/g, '’').replace(/&#8216;/g, '‘').replace(/&#8220;/g, '“').replace(/&#8221;/g, '”').replace(/&#8211;/g, '–').replace(/&#8212;/g, '—').replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)));
const text = (html: string) => norm(decode(html.replace(/<[^>]+>/g, '')));
const sentences = (s: string) => s.split(/(?<=[.!?])["”’)]?\s+(?=[A-Z“"‘(0-9])/).filter((x) => x.trim());
const okBy = (s: string, table: Record<string, string>) => Object.keys(table).some((k) => s.includes(k));

function listJson(dir: string) {
  return fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith('.json')).sort().map((f) => path.join(dir, f)) : [];
}

/** Visible text of an entry (no edits, no paths). Returns [where, text]. */
function visibleText(d: Json, kind: 'page' | 'post'): [string, string][] {
  const out: [string, string][] = [];
  const add = (w: string, s: unknown) => typeof s === 'string' && s && out.push([w, kind === 'post' ? text(s) : norm(s)]);
  add('title', d.title);
  add('h1', d.h1);
  add('seo.title', d.seo?.title);
  add('seo.description', d.seo?.description);
  add('excerpt', d.excerpt);
  add('hero.alt', d.hero?.alt);
  add('featured.alt', d.featured?.alt);
  (d.backgrounds || []).forEach((b: Json, i: number) => add(`backgrounds[${i}].alt`, b.image.alt));
  (d.blocks || []).forEach((b: Json, i: number) => {
    const w = `blocks[${i}]`;
    for (const k of ['text', 'html', 'cite', 'caption', 'alt', 'title', 'submitText']) add(`${w}.${k}`, b[k]);
    (b.items || []).forEach((it: Json, j: number) => (Array.isArray(it) ? it : [it]).forEach((x: string) => add(`${w}.items[${j}]`, x)));
    (b.rows || []).forEach((r: string[], j: number) => r.forEach((c, k) => add(`${w}.rows[${j}][${k}]`, c)));
    (b.images || []).forEach((im: Json, j: number) => add(`${w}.images[${j}].alt`, im.alt));
    (b.fields || []).forEach((f: Json, j: number) => {
      add(`${w}.fields[${j}].label`, f.label);
      add(`${w}.fields[${j}].text`, f.text);
    });
    if (b.image) add(`${w}.image.alt`, b.image.alt);
    if (b.poster) add(`${w}.poster.alt`, b.poster.alt);
  });
  (d.faq || []).forEach((f: Json, i: number) => {
    add(`faq[${i}].q`, f.q);
    add(`faq[${i}].a`, f.a);
  });
  (d.ctas || []).forEach((c: Json, i: number) => add(`ctas[${i}].label`, c.label));
  if (d.cta) add('cta.label', d.cta.label);
  (d.photos || []).forEach((p: Json, i: number) => add(`photos[${i}].alt`, p.alt));
  return out;
}

function hrefs(d: Json): string[] {
  const out: string[] = [];
  const walk = (v: Json, key = '') => {
    if (Array.isArray(v)) v.forEach((x) => walk(x, key));
    else if (v && typeof v === 'object') {
      if (key === 'edits') return;
      for (const [k, x] of Object.entries(v)) walk(x, k);
    } else if (typeof v === 'string') {
      if (['href', 'link', 'target', 'src', 'submitTo'].includes(key)) out.push(v);
      for (const m of v.matchAll(/href="([^"]*)"/g)) out.push(m[1]);
    }
  };
  walk(d);
  return out;
}

// ------------------------------------------------------------------ 1-5: schema, files, rules
const referenced = new Set<string>();
const entries: { file: string; kind: 'page' | 'post'; data: Json }[] = [];
for (const [dir, kind] of [[PAGES, 'page'], [BLOG, 'post']] as const) {
  for (const file of listJson(dir)) {
    const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
    const base = path.dirname(file);
    const image = () =>
      z.string().refine((p) => {
        const abs = path.resolve(base, p);
        referenced.add(abs);
        return fs.existsSync(abs);
      }, 'image file does not exist');
    const schema = kind === 'page' ? pageSchema(image) : postSchema(image);
    const res = schema.safeParse(raw);
    if (!res.success) {
      for (const issue of res.error.issues.slice(0, 8)) fail(rel(file), `schema: ${issue.path.join('.')}: ${issue.message}`);
    }
    if (path.basename(file, '.json') !== raw.slug) fail(rel(file), 'file name and slug differ');
    entries.push({ file, kind, data: raw });

    for (const [where, s0] of visibleText(raw, kind)) {
      // " - LEVEL UP" is the Rank Math site-name suffix of SEO titles, not a statement about the company
      const s = where === 'seo.title' ? s0.replace(/ - LEVEL UP$/, '') : s0;
      for (const sent of sentences(s)) {
        if (PRICE_RE.test(sent) && !okBy(sent, PRICE_OK)) fail(rel(file), `price pattern in ${where}: "${sent}"`);
        if (RANK_RE.test(sent) && COMPANY_RE.test(sent) && !okBy(sent, RANK_OK)) fail(rel(file), `ranking word about the company in ${where}: "${sent}"`);
        if (OTHER_COMPANY_RE.test(sent)) fail(rel(file), `other company in ${where}: "${sent}"`);
      }
      if (/561[-. )]*962[-. ]*2319/.test(s)) fail(rel(file), `personal phone number in ${where}`);
    }
    for (const h of hrefs(raw)) {
      if (/levelupcontractor\.com/i.test(h) && !/^mailto:/.test(h)) fail(rel(file), `link to the live site: ${h}`);
      if (/561[-. )]*962[-. ]*2319/.test(h)) fail(rel(file), `personal phone number in a link: ${h}`);
      if (/^(?:ttps?:|http:\/\/[^/]*\s)/.test(h) || /\s/.test(h)) fail(rel(file), `malformed link: ${h}`);
      if (/cost-estimate|cost-calculator|cost-estimator/.test(h)) fail(rel(file), `cost-calculator link: ${h}`);
      if (h.startsWith('/') && !h.startsWith('//') && !/^\/(?:[^?#]*\/)?(?:[?#].*)?$/.test(h)) fail(rel(file), `own-site link without trailing slash: ${h}`);
      if (/energy\.ca\.gov\/programs-and-topics\/programs\/building-energy-efficiency-standards\/title-24/.test(h)) fail(rel(file), `dead Title 24 link: ${h}`);
    }
  }
}

// orphans and size
let bytes = 0;
let files = 0;
const walkFiles = (dir: string): string[] =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walkFiles(path.join(dir, e.name)) : [path.join(dir, e.name)]));
if (fs.existsSync(PHOTOS)) {
  for (const f of walkFiles(PHOTOS)) {
    files += 1;
    bytes += fs.statSync(f).size;
    if (!referenced.has(f)) fail(rel(f), 'photo is not referenced by any entry');
  }
}

// ------------------------------------------------------------------ 6: verbatim against the source
const TEXT_KINDS = new Set(['delete-words', 'delete-sentence', 'fix-typo', 'fix-space', 'fix-spelling']);
const LINK_KINDS = new Set(['drop-link', 'remap-link', 'root-relative-link']);
const DROP_KINDS = new Set(['delete-block', 'delete-faq', 'drop-image', 'skip-image', 'drop-cta', 'delete-item']);

function applyOnce(s: string, before: string, after: string) {
  const i = s.indexOf(before);
  if (i < 0) return null;
  return s.slice(0, i) + after + s.slice(i + before.length);
}

let verbatimChecked = 0;
if (SOURCE) {
  const resolved = JSON.parse(fs.readFileSync(path.join(SOURCE, 'media/_work/resolved.json'), 'utf8'));
  const libAlt = (id: number) => ((resolved.media[String(id)] || {}).alt || '').trim();
  const mediaJson: Json[] = JSON.parse(fs.readFileSync(path.join(SOURCE, 'media/media.json'), 'utf8'));
  const cluster = new Map<number, Set<number>>();
  for (const m of mediaJson) {
    const ids = [m.id, m.bestVersionId, ...(m.sameImageAs || [])];
    for (const a of ids) {
      if (!cluster.has(a)) cluster.set(a, new Set());
      for (const b of ids) cluster.get(a)!.add(b);
    }
  }
  const altPool = (id: number) => [...(cluster.get(id) || new Set([id]))].map(libAlt).filter(Boolean);
  const posts: Json[] = JSON.parse(fs.readFileSync(path.join(SOURCE, 'blog/posts.json'), 'utf8'));
  const postBySlug = new Map(posts.map((p) => [p.slug, p]));

  for (const { file, kind, data } of entries) {
    const f = rel(file);
    const edits: Json[] = data.edits;
    if (kind === 'page') {
      const src = JSON.parse(fs.readFileSync(path.join(SOURCE, 'content', `${data.slug}.json`), 'utf8'));
      // inventory: locator -> string
      const inv = new Map<string, string>();
      inv.set('title', src.title);
      inv.set('seo.title', src.seo.title);
      inv.set('seo.description', src.seo.description || '');
      src.blocks.forEach((b: Json, i: number) => {
        const w = `blocks[${i}]`;
        for (const k of ['text', 'cite', 'alt', 'title', 'submitText']) if (typeof b[k] === 'string') inv.set(`${w}.${k}`, b[k]);
        if (b.type === 'faq') b.items.forEach((it: Json, j: number) => { inv.set(`${w}.items[${j}].q`, it.q); inv.set(`${w}.items[${j}].a`, it.a); });
        else (b.items || []).forEach((it: string, j: number) => inv.set(`${w}.items[${j}]`, it));
        (b.rows || []).forEach((r: string[], j: number) => r.forEach((c, k) => inv.set(`${w}.rows[${j}][${k}]`, c)));
        (b.images || []).forEach((im: Json, j: number) => inv.set(`${w}.images[${j}].alt`, im.alt || ''));
        (b.fields || []).forEach((fl: Json, j: number) => { inv.set(`${w}.fields[${j}].label`, fl.label); if (fl.text) inv.set(`${w}.fields[${j}].text`, fl.text); });
      });
      const extraAlts: string[] = [];
      for (const e of edits) {
        const w: string = e.where;
        if (TEXT_KINDS.has(e.kind)) {
          if (inv.has(w)) {
            const n = applyOnce(inv.get(w)!, e.before, e.after);
            if (n === null) fail(f, `edit "${e.before}" not found at ${w}`);
            else inv.set(w, n);
          } else if (w.endsWith('.alt')) extraAlts.push(e.after);
          else fail(f, `edit location ${w} not in the source`);
        } else if (DROP_KINDS.has(e.kind) || e.kind === 'drop-duplicate') {
          for (const k of [...inv.keys()]) if (k === w || k.startsWith(`${w}.`)) inv.delete(k);
        } else if (e.kind === 'delete-column') {
          const m = w.match(/^(blocks\[\d+\])\.rows\[\*\]\[(\d+)\]$/);
          if (m) for (const k of [...inv.keys()]) if (k.startsWith(`${m[1]}.rows[`) && k.endsWith(`][${m[2]}]`)) inv.delete(k);
        }
      }
      const pool = new Set([...inv.values()].map(norm));
      // table rows are stored per cell; items of tables are the joined rows
      const check = (w: string, s: string) => {
        verbatimChecked += 1;
        if (!pool.has(norm(s))) fail(f, `not in the edited source: ${w}: "${s.slice(0, 140)}"`);
      };
      if (data.title !== norm(inv.get('title') || '')) fail(f, `title differs from the source: "${data.title}"`);
      if (norm(data.seo.title) !== norm(inv.get('seo.title') || '')) fail(f, 'seo.title differs from the edited source');
      if (norm(data.seo.description) !== norm(inv.get('seo.description') || '')) fail(f, 'seo.description differs from the edited source');
      data.blocks.forEach((b: Json, i: number) => {
        const w = `blocks[${i}]`;
        if (['heading', 'paragraph', 'button', 'quote'].includes(b.type)) check(`${w}.text`, b.text);
        if (b.type === 'quote') check(`${w}.cite`, b.cite);
        if (b.type === 'list') {
          if (b.rows) b.rows.forEach((r: string[]) => r.forEach((c) => check(`${w}.rows`, c)));
          else b.items.forEach((it: string, j: number) => check(`${w}.items[${j}]`, it));
        }
        if (b.type === 'form') b.fields.forEach((fl: Json, j: number) => { check(`${w}.fields[${j}].label`, fl.label); if (fl.text) check(`${w}.fields[${j}].text`, fl.text); });
        if (b.type === 'embed') check(`${w}.title`, b.title);
        for (const l of b.links || []) {
          const t = b.type === 'list' ? b.items.join(' ') : b.text;
          if (!t.includes(l.text)) fail(f, `${w}: link text "${l.text}" not in the block`);
        }
      });
      (data.faq || []).forEach((it: Json, j: number) => { check(`faq[${j}].q`, it.q); check(`faq[${j}].a`, it.a); });
      // alts written by WordPress: page alt or media-library alt of the same photo, after the logged edits
      const altOk = (alt: string, wpId: number) => pool.has(norm(alt)) || altPool(wpId).map(norm).includes(norm(alt)) || extraAlts.map(norm).includes(norm(alt));
      const imgs: [string, Json][] = [];
      if (data.hero) imgs.push(['hero', data.hero]);
      (data.backgrounds || []).forEach((b: Json, i: number) => imgs.push([`backgrounds[${i}]`, b.image]));
      (data.photos || []).forEach((p: Json, i: number) => imgs.push([`photos[${i}]`, p]));
      data.blocks.forEach((b: Json, i: number) => {
        if (b.type === 'image') imgs.push([`blocks[${i}]`, b]);
        (b.images || []).forEach((im: Json, j: number) => imgs.push([`blocks[${i}].images[${j}]`, im]));
        if (b.image) imgs.push([`blocks[${i}].image`, b.image]);
        if (b.poster) imgs.push([`blocks[${i}].poster`, b.poster]);
      });
      for (const [w, im] of imgs) {
        if (im.altSource !== 'wordpress') continue;
        verbatimChecked += 1;
        if (!altOk(im.alt, im.wpId)) fail(f, `${w}.alt "${im.alt}" is marked wordpress but is not a WordPress alt`);
      }
    } else {
      const p = postBySlug.get(data.slug);
      if (!p) { fail(f, 'no source post'); continue; }
      const html = fs.readFileSync(path.join(SOURCE, 'blog/html', `${data.slug}.html`), 'utf8');
      const inv = new Map<string, string[]>();
      let i = 0;
      for (const m of html.matchAll(/<(p|h2|h3|h4|ul|ol|figure)\b[^>]*>([\s\S]*?)<\/\1>/g)) {
        const [, tag, inner] = m;
        if (tag === 'ul' || tag === 'ol') {
          [...inner.matchAll(/<li>([\s\S]*?)<\/li>/g)].forEach((li, j) => {
            const ps = [...li[1].matchAll(/<p>([\s\S]*?)<\/p>/g)].map((x) => x[1].trim());
            inv.set(`body[${i}].li[${j}]`, ps.length ? ps : [li[1].trim()]);
          });
        } else if (tag !== 'figure') inv.set(`body[${i}]`, [inner.trim()]);
        i += 1;
      }
      const scalars = new Map<string, string>([
        ['title', p.title], ['seo.title', p.seo.title || p.title], ['seo.description', p.seo.description || ''], ['excerpt', p.excerpt],
      ]);
      const extraAlts: string[] = [];
      for (const e of data.edits as Json[]) {
        const w: string = e.where;
        if (TEXT_KINDS.has(e.kind) || LINK_KINDS.has(e.kind)) {
          if (scalars.has(w)) {
            const n = applyOnce(scalars.get(w)!, e.before, e.after);
            if (n === null) fail(f, `edit "${e.before}" not found at ${w}`);
            else scalars.set(w, n);
          } else if (inv.has(w)) {
            const arr = inv.get(w)!;
            const k = arr.findIndex((x) => x.includes(e.before));
            if (k < 0) fail(f, `edit "${e.before.slice(0, 80)}" not found at ${w}`);
            else arr[k] = applyOnce(arr[k], e.before, e.after)!;
          } else if (w.endsWith('.alt')) extraAlts.push(e.after);
          else fail(f, `edit location ${w} not in the source`);
        } else if (DROP_KINDS.has(e.kind)) {
          for (const k of [...inv.keys()]) if (k === w || k.startsWith(`${w}.`)) inv.delete(k);
        }
      }
      const pool = new Set<string>();
      for (const arr of inv.values()) for (const x of arr) { pool.add(norm(x)); pool.add(norm(x.replace(/^A\s*:\s*/, ''))); }
      const poolText = [...inv.values()].flat().map(text).join(' \n ');
      const check = (w: string, s: string) => {
        verbatimChecked += 1;
        if (!pool.has(norm(s))) fail(f, `not in the edited source: ${w}: "${s.slice(0, 140)}"`);
      };
      for (const k of ['title', 'excerpt'] as const) if (norm(data[k]) !== norm(scalars.get(k) || '')) fail(f, `${k} differs from the edited source: "${data[k]}"`);
      if (norm(data.seo.title) !== norm(scalars.get('seo.title') || '')) fail(f, 'seo.title differs from the edited source');
      if (norm(data.seo.description) !== norm(scalars.get('seo.description') || '')) fail(f, 'seo.description differs from the edited source');
      if (!poolText.includes(norm(data.excerpt).slice(0, 60)) && !norm(text(html)).includes(norm(data.excerpt).slice(0, 60))) fail(f, 'excerpt not found in the body');
      data.blocks.forEach((b: Json, k: number) => {
        if (b.html !== undefined) check(`blocks[${k}]`, b.html);
        (b.items || []).forEach((it: Json, j: number) => (Array.isArray(it) ? it : [it]).forEach((x: string) => check(`blocks[${k}].items[${j}]`, x)));
      });
      (data.faq || []).forEach((it: Json, j: number) => {
        verbatimChecked += 1;
        if (!poolText.includes(norm(it.q))) fail(f, `faq[${j}].q not in the edited source: "${it.q}"`);
        it.a.split('\n\n').forEach((x: string) => check(`faq[${j}].a`, x));
      });
      if (JSON.stringify(data.categories) !== JSON.stringify(p.categories)) fail(f, 'categories differ from the source');
      if (data.byline !== p.author.visibleByline) fail(f, 'byline differs from the live byline');
      if (p.cta?.length && data.cta?.label !== p.cta[0].text) fail(f, 'CTA label differs from the source');
      const srcAlts = [p.featuredImage?.alt, ...(p.images || []).map((x: Json) => x.alt)].filter(Boolean).map((x: string) => norm(x.replace(/ /g, ' ')));
      const imgs: [string, Json][] = [['featured', data.featured]];
      data.blocks.forEach((b: Json, k: number) => b.type === 'img' && imgs.push([`blocks[${k}]`, b]));
      for (const [w, im] of imgs) {
        if (im.altSource !== 'wordpress') continue;
        verbatimChecked += 1;
        const ok = srcAlts.includes(norm(im.alt)) || altPool(im.wpId).map(norm).includes(norm(im.alt)) || extraAlts.map(norm).includes(norm(im.alt));
        if (!ok) fail(f, `${w}.alt "${im.alt}" is marked wordpress but is not a WordPress alt`);
      }
    }
  }
}

// ------------------------------------------------------------------ report
const pages = entries.filter((e) => e.kind === 'page').length;
const postsN = entries.filter((e) => e.kind === 'post').length;
const drafts = entries.filter((e) => e.kind === 'post' && e.data.draft).length;
const editsN = entries.reduce((n, e) => n + e.data.edits.length, 0);
console.log(`entries: ${pages} pages, ${postsN} posts (${drafts} draft), ${editsN} logged edits`);
console.log(`photos: ${files} files, ${(bytes / 1e6).toFixed(1)} MB, ${referenced.size} distinct paths referenced`);
console.log(SOURCE ? `verbatim: ${verbatimChecked} strings checked against ${rel(SOURCE) || SOURCE}` : 'verbatim: skipped (pass --source <scrape dir>)');
if (failures.length) {
  console.log(`\nFAILED: ${failures.length} problem(s)`);
  for (const x of failures.slice(0, 200)) console.log(`  - ${x}`);
  process.exit(1);
}
console.log('OK: schema, image paths, prices, ranking words, other companies, links' + (SOURCE ? ', verbatim text' : ''));
