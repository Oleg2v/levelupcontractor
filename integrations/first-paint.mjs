// @ts-check
/**
 * Build step that keeps the first paint lean, for every page (runs after `astro build` has
 * written the pages). A page built with Base.astro (it has the inline boot script,
 * <script id="lu-boot">) goes through these steps; any page it cannot handle fails the build
 * with the reason, it is never skipped silently.
 *
 * 1. Only the first screen's CSS stays inline (split by ownership).
 *
 * Astro inlines every stylesheet of the page into <style> in <head> (build.inlineStylesheets:
 * 'always'), in an order decided by its CSS chunking, which changes as soon as pages share
 * components. So the split does not depend on position: CSS that only styles what is below the
 * first screen is marked where it is written, wrapped once in `@supports (--lu-later: 1) { … }`
 * (see integrations/css-split.mjs), and every such block of the page's CSS is unwrapped into one
 * cacheable file in /_a/ (pages with the same deferred CSS share it). Everything else stays
 * inline, byte for byte in its original order. The inline boot script (Base.astro) requests the
 * file at the first contentful paint, and the sections it styles (.cv[data-sheet]) join the page
 * only once it has applied (base.css .cv): until then they are not rendered at all. Without JS,
 * the <noscript> link loads it as a normal stylesheet. The file applies after the inline rules,
 * so an inline rule never overrides a deferred one of the same specificity (overrides of a
 * deferred component must be deferred too).
 *   Fallback (documented, not the norm): a page with no wrapped CSS at all but with the legacy
 * marker (`positional`, the ADU studio's `.cfg` rules by default) is split positionally at the
 * first rule that matches, with a warning. Remove it once nothing depends on it.
 *   Fails on: a <style> in <body> or with attributes, @import, a wrapper nested in another rule.
 *
 * 2. The page's one module script (scripts/app.ts) is not needed for the first paint: its
 * <script> tag is removed and its URL handed to the inline boot script (data-app), which
 * requests it once the first contentful paint has happened and the document is parsed. (In
 * dev, where this step does not run, the normal module <script> stays and loads it.) The boot
 * script also gets the deferred stylesheet's URL (data-css), and moves to just after the
 * inline styles: landing on a #fragment or coming back to the page, it inserts the stylesheet
 * render-blocking while the head is parsed, and there it follows the inline rules as the
 * cascade requires.
 *   Fails on: more than one external module script (behavior belongs in a data-init module, see
 * scripts/main.ts), a missing or duplicated boot script. (A tiny import-free component <script>,
 * which Astro inlines, is left where it is.)
 *
 * 3. The app's start-up chain (app.ts → boot.ts → GSAP → ScrollTrigger → main.ts) is handed to
 * the boot script as well (data-pre: modulepreload, so a slow connection pays one round trip
 * for it, not five). Computed once per entry module.
 *
 * 4. Inside a <picture> that offers AVIF and WebP, the fallback <img> keeps only its `src`: its
 * srcset of JPEG widths can only be used by a browser that supports neither format. Images in
 * /_a/ that nothing references any more (those JPEG widths, mostly) are then deleted, so they are
 * never uploaded.
 *
 * 5. The inline boot script ships minified (once per source; it is the same on every page).
 *
 * 6. Budget: a table of every page's HTML (raw, brotli-4, brotli-11, gzip-6, and brotli-4 with
 * the short asset names deploy/pack-upload.mjs gives /_a/ files) is printed at the end. Brotli-4
 * is the closest proxy for what Cloudflare sends for this zone. Pages over `budget` are flagged;
 * `line` marks Lighthouse's two-round-trip line on mobile (about 43.8 KB on the wire).
 *
 * 7. Lints (integrations/page-lint.mjs): the page contract, reported per page; `lint: 'warn'`
 * (now) or 'error' (once every page is green) or 'off'.
 */
import { createHash } from 'node:crypto';
import { readFile, writeFile, readdir, rm, stat } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import zlib from 'node:zlib';
import { minifySync } from 'rolldown/experimental';
import { splitByOwnership, positionalSplit } from './css-split.mjs';
import { lintPage } from './page-lint.mjs';
import { shortNames } from '../deploy/asset-names.mjs';

/** The legacy positional marker: the first rule of the ADU studio (fallback only, see 1.). */
const LEGACY_MARKER = /(^|[}\s,>~+(])\.cfg(?![\w-])|^\s*@property\s+--cfg-/;

class PageError extends Error {}

/** Minified JS, or the source as it is if the minifier is unavailable or fails. */
function minifyJs(code, logger) {
  try {
    const out = minifySync('lu-boot.js', code, { compress: { target: 'es2017' }, mangle: { toplevel: false } }).code.trim();
    return out || code;
  } catch (e) {
    logger.warn(`boot script left unminified: ${e instanceof Error ? e.message : e}`);
    return code;
  }
}

/**
 * The app's start-up chain, which it imports one module after another (app.ts → boot.ts →
 * GSAP → ScrollTrigger → main.ts): boot's chunk, the chunks it imports dynamically, and the
 * static imports of all of them. The features loaded on demand further down (map, 3D scene,
 * review layer, data-init modules…) are dynamic imports of those chunks and stay out.
 * @param {string} out dist directory
 * @param {string} entryUrl the entry module's URL ('/_a/….js')
 * @returns {Promise<string[]>} URLs, in the order they are needed
 */
async function startChain(out, entryUrl) {
  const read = (u) => readFile(path.join(out, u), 'utf8');
  const abs = (rel, from) => path.posix.join(path.posix.dirname(from), rel);
  const dynamic = (code) => [...code.matchAll(/\bimport\(\s*[`'"](\.\/[^`'"]+\.js)[`'"]\s*\)/g)].map((m) => m[1]);
  const statics = (code) => [...code.matchAll(/(?:\bfrom|\bimport)\s*[`'"](\.\/[^`'"]+\.js)[`'"]/g)].map((m) => m[1]);
  const bootRel = dynamic(await read(entryUrl)).find((r) => /^\.\/boot\.[^/]+\.js$/.test(r));
  if (!bootRel) return [];
  const bootUrl = abs(bootRel, entryUrl);
  const seen = new Set([entryUrl]);
  const list = [];
  const visit = async (u) => {
    if (seen.has(u)) return;
    seen.add(u);
    list.push(u);
    for (const r of statics(await read(u))) await visit(abs(r, u));
  };
  await visit(bootUrl);
  for (const r of dynamic(await read(bootUrl))) await visit(abs(r, bootUrl));
  return list;
}

/** Names of the data-init modules (src/components/**\/<name>.init.ts). */
async function initModules(root) {
  const dir = path.join(root, 'src/components');
  if (!existsSync(dir)) return new Set();
  const files = await readdir(dir, { recursive: true });
  return new Set(files.map((f) => path.basename(String(f))).filter((f) => f.endsWith('.init.ts')).map((f) => f.slice(0, -'.init.ts'.length)));
}

/** URL path of a built page ('index.html' → '/', 'about-us/index.html' → '/about-us/'). */
const pagePath = (rel) => '/' + rel.split(path.sep).join('/').replace(/(^|\/)index\.html$/, '$1');

/** Apply [start, end, text] edits (non-overlapping) to a string. */
function edit(s, edits) {
  let out = s;
  for (const [a, b, t] of [...edits].sort((x, y) => y[0] - x[0])) out = out.slice(0, a) + t + out.slice(b);
  return out;
}

const br = (buf, q) => zlib.brotliCompressSync(buf, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: q, [zlib.constants.BROTLI_PARAM_SIZE_HINT]: buf.length } }).length;
const kb = (n) => (n / 1000).toFixed(1);

/**
 * @param {{ budget?: number, line?: number, lint?: 'warn' | 'error' | 'off', positional?: RegExp | false, ignore?: string[] }} [options]
 *   budget: flag pages whose HTML is over this many bytes at brotli-4 (default 40,000);
 *   line: mark pages over this as-served size (default 43,800, two round trips);
 *   ignore: dist-relative HTML files the step must leave alone (each one is listed in the table).
 * @returns {import('astro').AstroIntegration}
 */
export default function firstPaint(options = {}) {
  const { budget = 40_000, line = 43_800, lint = 'warn', positional = LEGACY_MARKER, ignore = [] } = options;
  let root = process.cwd();
  return {
    name: 'lu-first-paint',
    hooks: {
      'astro:config:done': ({ config }) => {
        root = fileURLToPath(config.root);
      },
      'astro:build:done': async ({ dir, logger }) => {
        const out = fileURLToPath(dir);
        const pages = (await readdir(out, { recursive: true }))
          .map(String)
          .filter((f) => f.endsWith('.html'))
          .sort((a, b) => (pagePath(a) < pagePath(b) ? -1 : 1));
        const inits = await initModules(root);
        const boots = new Map(); // boot source → minified
        const chains = new Map(); // entry URL → start-up chain
        const sheets = new Map(); // deferred CSS → href
        const rows = [];
        const errors = [];
        const findings = [];

        for (const rel of pages) {
          if (ignore.includes(rel.split(path.sep).join('/'))) {
            rows.push({ rel, note: 'ignored (firstPaint ignore option)' });
            continue;
          }
          const file = path.join(out, rel);
          const html = await readFile(file, 'utf8');
          try {
            const r = await processPage(rel, html);
            await writeFile(file, r.html);
            rows.push({ rel, html: r.html, inline: r.inline.length, deferred: r.deferred.length, note: r.note });
            if (lint !== 'off') for (const f of lintPage({ html: r.html, inline: r.inline, deferred: r.deferred, initModules: inits })) findings.push(`${rel}: ${f}`);
          } catch (e) {
            if (e instanceof PageError) errors.push(`${rel}: ${e.message}`);
            else errors.push(`${rel}: ${e instanceof Error ? e.message : e}`);
          }
        }
        if (errors.length) throw new Error(`lu-first-paint: ${errors.length} page(s) cannot be processed:\n  ${errors.join('\n  ')}`);

        // — 4b. Images nothing references (searched by file name in every text file) —
        const referenced = new Set();
        for (const f of (await readdir(out, { recursive: true })).map(String).filter((f) => /\.(html|css|js|json|svg|xml|txt|webmanifest)$/.test(f))) {
          for (const m of (await readFile(path.join(out, f), 'utf8')).matchAll(/[\w.-]+\.(?:avif|webp|png|jpe?g|gif)\b/g)) referenced.add(m[0]);
        }
        let pruned = 0;
        let prunedBytes = 0;
        for (const n of await readdir(path.join(out, '_a'))) {
          if (!/\.(avif|webp|png|jpe?g|gif)$/.test(n) || referenced.has(n)) continue;
          prunedBytes += (await stat(path.join(out, '_a', n))).size;
          await rm(path.join(out, '_a', n));
          pruned++;
        }
        if (pruned) logger.info(`${pruned} unreferenced image(s) removed from /_a/ (${(prunedBytes / 1e6).toFixed(1)} MB)`);

        /** @param {string} rel @param {string} html */
        async function processPage(rel, html) {
          const bootTags = [...html.matchAll(/<script id="lu-boot">([\s\S]*?)<\/script>/g)];
          if (bootTags.length !== 1) {
            throw new PageError(
              bootTags.length
                ? 'the inline boot script (<script id="lu-boot">) appears more than once'
                : 'no inline boot script (<script id="lu-boot">): build the page with layouts/Base.astro, or list it in firstPaint({ ignore })',
            );
          }
          const headEnd = html.indexOf('</head>');
          if (headEnd < 0) throw new PageError('no </head>');

          // — 1. CSS —
          const styles = [...html.matchAll(/<style\b([^>]*)>([\s\S]*?)<\/style>/g)];
          const inBody = styles.filter((m) => /** @type {number} */ (m.index) > headEnd);
          if (inBody.length) throw new PageError(`${inBody.length} <style> element(s) in <body> (a component <style is:inline>?): component styles must be bundled (plain <style> or an imported .css file)`);
          const odd = styles.filter((m) => m[1].trim());
          if (odd.length) throw new PageError(`a <style> with attributes (${odd[0][1].trim()}): only Astro's plain inline <style> can be split`);
          const css = styles.map((m) => m[2]).join('');
          let { inline, deferred, blocks } = splitByOwnership(css);
          let note = '';
          if (!blocks && positional) {
            const at = positionalSplit(css, positional);
            if (at > 0) {
              inline = css.slice(0, at);
              deferred = css.slice(at);
              note = 'positional split (fallback)';
              logger.warn(`${rel}: no wrapped (@supports (--lu-later: 1)) CSS; split positionally at the legacy marker instead. Wrap the below-the-fold CSS.`);
            }
          }
          let href = '';
          if (deferred) {
            href = sheets.get(deferred) || '';
            if (!href) {
              href = `/_a/sections.${createHash('sha256').update(deferred).digest('base64url').slice(0, 10)}.css`;
              await writeFile(path.join(out, href), deferred);
              sheets.set(deferred, href);
            }
          }

          // — 2./3. Scripts —
          // (A small component <script> without imports is inlined by Astro as an inline module
          // script, e.g. Ray.astro's: it costs no request and runs after parsing, so it stays where
          // it is. A component <script> that imports anything becomes a second external module
          // script, which would load next to the first paint: that fails below.)
          const modules = [...html.matchAll(/<script\b(?=[^>]*\btype="module")(?=[^>]*\bsrc=")([^>]*)>([\s\S]*?)<\/script>/g)];
          if (modules.length > 1) {
            const srcs = modules.map((m) => (m[1].match(/\bsrc="([^"]+)"/) || [])[1]);
            throw new PageError(`${modules.length} module scripts (${srcs.join(', ')}): the page may only load the app entry; a component <script> belongs in a data-init module (src/components/<name>/<name>.init.ts)`);
          }
          const entry = modules.length ? /** @type {string} */ ((modules[0][1].match(/\bsrc="([^"]+)"/) || [])[1]) : '';
          let pre = '';
          if (entry) {
            if (!chains.has(entry)) {
              const chain = await startChain(out, entry);
              if (!chain.length) logger.warn(`the start-up chain of ${entry} was not found (no data-pre)`);
              chains.set(entry, chain);
            }
            const chain = chains.get(entry);
            pre = chain.length ? ` data-pre="${chain.join(' ')}"` : '';
          } else logger.warn(`${rel}: no module script; the page runs without the app (no data-app)`);
          const src = bootTags[0][1];
          if (!boots.has(src)) boots.set(src, minifyJs(src, logger));
          const boot = `<script id="lu-boot"${entry ? ` data-app="${entry}"` : ''}${pre}${href ? ` data-css="${href}"` : ''}>${boots.get(src)}</script>`;

          // The boot script moves right after the inline styles: a stylesheet it inserts while the
          // head is still being parsed (landing on a #fragment) then follows them, as in the
          // original cascade.
          const head = `<style>${inline}</style>${href ? `<noscript data-css="${href}"><link rel="stylesheet" href="${href}"></noscript>` : ''}${boot}`;
          /** @type {[number, number, string][]} */
          const edits = [];
          const at = (m) => /** @type {number} */ (m.index);
          if (styles.length) {
            edits.push([at(styles[0]), at(styles[0]) + styles[0][0].length, head]);
            for (const m of styles.slice(1)) edits.push([at(m), at(m) + m[0].length, '']);
            edits.push([at(bootTags[0]), at(bootTags[0]) + bootTags[0][0].length, '']);
          } else edits.push([at(bootTags[0]), at(bootTags[0]) + bootTags[0][0].length, boot]);
          if (entry) edits.push([at(modules[0]), at(modules[0]) + modules[0][0].length, '']);
          let page = edit(html, edits);

          // — 4. Picture fallbacks —
          page = page.replace(/<picture\b[^>]*>[\s\S]*?<\/picture>/g, (pic) =>
            /type="image\/avif"/.test(pic) && /type="image\/webp"/.test(pic) ? pic.replace(/(<img\b[^>]*?) srcset="[^"]*"/, '$1') : pic,
          );
          return { html: page, inline, deferred, note };
        }

        // — 6. Budget table —
        const names = (await readdir(path.join(out, '_a'))).filter((n) => !n.startsWith('.'));
        const { map } = shortNames(names, 'v99-');
        const served = (html) => html.replace(/\/_a\/([^"' )\s,>]+)/g, (m, n) => (map.has(n) ? `/_a/${map.get(n)}` : m));
        const head = ['page', 'raw', 'br-4', 'br-11', 'gz-6', 'served br-4', 'css inline', 'css deferred', ''];
        const table = [head];
        let flagged = 0;
        for (const r of rows) {
          if (!r.html) {
            table.push([r.rel, '', '', '', '', '', '', '', r.note]);
            continue;
          }
          const buf = Buffer.from(r.html);
          const b4 = br(buf, 4);
          const s4 = br(Buffer.from(served(r.html)), 4);
          const flags = [b4 > budget ? `over ${kb(budget)} KB br-4` : '', s4 > line ? `over the ${kb(line)} KB line as served` : '', r.note].filter(Boolean).join('; ');
          if (b4 > budget) flagged++;
          table.push([r.rel, kb(buf.length), kb(b4), kb(br(buf, 11)), kb(zlib.gzipSync(buf, { level: 6 }).length), kb(s4), kb(r.inline), r.deferred ? kb(r.deferred) : '-', flags]);
        }
        const widths = head.map((_, i) => Math.max(...table.map((row) => String(row[i]).length)));
        logger.info(`HTML budget (KB = 1000 bytes; "served" = with the short /_a/ names of deploy/pack-upload.mjs):`);
        for (const row of table) logger.info(row.map((c, i) => (i === 0 || i === row.length - 1 ? String(c).padEnd(widths[i]) : String(c).padStart(widths[i]))).join('  ').trimEnd());
        if (flagged) logger.warn(`${flagged} page(s) over ${kb(budget)} KB at brotli-4`);

        // — 7. Lints —
        if (findings.length) {
          for (const f of findings) logger.warn(`lint: ${f}`);
          if (lint === 'error') throw new Error(`lu-first-paint: ${findings.length} lint finding(s)`);
        }
        logger.info(`${rows.filter((r) => r.html).length} page(s) processed, ${sheets.size} deferred stylesheet(s), ${findings.length} lint finding(s)`);
      },
    },
  };
}
