// @ts-check
/**
 * Build steps that keep the first paint lean (run after `astro build` writes the pages).
 *
 * 1. Keep only the first screen's CSS inline.
 *
 * Astro inlines every stylesheet of the page into one <style> (build.inlineStylesheets:
 * 'always'), in page order: tokens, base, chrome, hero, services, then the sections further
 * down. Everything from the first rule of the first below-the-fold section on (the ADU studio,
 * `.cfg`) moves to a cacheable file in /_a/. The inline boot script (Base.astro) requests that
 * file at the first contentful paint, and the sections it styles (.cv[data-sheet]) join the page
 * only once it has applied (base.css .cv): until then they are not rendered at all. Without JS,
 * the <noscript> link loads it as a normal stylesheet. Cascade order is unchanged: the file
 * applies after the inline rules, exactly where those rules sat in the original stylesheet.
 *
 * 2. The page's one module script (scripts/app.ts) is not needed for the first paint: its
 * <script> tag is removed and its URL handed to the inline boot script (data-app on
 * <script id="lu-boot">, Base.astro), which requests it once the first contentful paint has
 * happened and the document is parsed. It never competes with the document, the fonts or the
 * hero photo, and its evaluation never lands in the task that paints. (In dev, where this step
 * does not run, the normal module <script> stays and loads it.) The boot script also gets the
 * below-the-fold stylesheet's URL (data-css), and moves to just after the inline styles: landing
 * on a #fragment or coming back to the page, it inserts the stylesheet render-blocking while the
 * head is parsed (so the browser's jump uses the real layout), and there it follows the inline
 * rules as the cascade requires.
 *
 * 3. Inside a <picture> that offers AVIF and WebP, the fallback <img> keeps only its `src`:
 * its srcset of JPEG/PNG widths can only be used by a browser that supports neither format
 * (none of the ones this site targets), yet it was ~2 KB of every page view.
 *
 * 4. The inline boot script ships minified (it is in every page view, and the document has to
 * stay within two of Lighthouse's simulated round trips on mobile). Its source in Base.astro
 * stays readable.
 *
 * 5. The app imports its start-up modules one after another (app.ts → boot.ts → GSAP →
 * ScrollTrigger → main.ts), which costs a round trip each. Their URLs go to the boot script as
 * well (data-pre), which preloads them all together with the entry module once the first paint
 * has happened (rel=modulepreload: fetched, not run); boot.ts still runs them one per task.
 */
import { createHash } from 'node:crypto';
import { readFile, writeFile, readdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { minifySync } from 'rolldown/experimental';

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
 * review layer…) are dynamic imports of those chunks and stay out.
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

/** The first rule of the first section that is not on the first screen. */
const FIRST_DEFERRED = /(^|[}\s,>~+(])\.cfg[^a-zA-Z0-9_]/;

/** Index of the first top-level rule (or at-rule block) whose prelude matches `re`. */
function splitIndex(css, re) {
  let depth = 0;
  let start = 0; // start of the current top-level statement
  for (let i = 0; i < css.length; i++) {
    const c = css[i];
    if (c === '"' || c === "'") {
      const q = c;
      for (i++; i < css.length && css[i] !== q; i++) if (css[i] === '\\') i++;
      continue;
    }
    if (c === '/' && css[i + 1] === '*') {
      i = css.indexOf('*/', i + 2) + 1;
      continue;
    }
    if (c === '{') {
      if (depth === 0) {
        // a top-level block: its prelude, or for @media/@supports the first nested prelude
        const end = matchBrace(css, i);
        const prelude = css.slice(start, i);
        const block = css.slice(i + 1, end);
        const hit = /^\s*@(media|supports|container|layer)/.test(prelude)
          ? firstNestedPrelude(block).some((p) => re.test(' ' + p))
          : re.test(' ' + prelude);
        if (hit) return start;
        i = end;
        start = end + 1;
        continue;
      }
      depth++;
    } else if (c === '}') depth--;
    else if (c === ';' && depth === 0) start = i + 1;
  }
  return -1;
}
function matchBrace(css, open) {
  let d = 0;
  for (let i = open; i < css.length; i++) {
    const c = css[i];
    if (c === '"' || c === "'") {
      const q = c;
      for (i++; i < css.length && css[i] !== q; i++) if (css[i] === '\\') i++;
      continue;
    }
    if (c === '{') d++;
    else if (c === '}' && --d === 0) return i;
  }
  throw new Error('split-css: unbalanced braces');
}
function firstNestedPrelude(block) {
  const out = [];
  let start = 0;
  for (let i = 0; i < block.length; i++) {
    if (block[i] === '{') {
      out.push(block.slice(start, i));
      i = matchBrace(block, i);
      start = i + 1;
    }
  }
  return out;
}

/** @returns {import('astro').AstroIntegration} */
export default function firstPaint() {
  return {
    name: 'lu-first-paint',
    hooks: {
      'astro:build:done': async ({ dir, logger }) => {
        const out = fileURLToPath(dir);
        const pages = (await readdir(out, { recursive: true })).filter((f) => f.endsWith('.html'));
        for (const rel of pages) {
          const file = path.join(out, rel);
          const html = await readFile(file, 'utf8');
          const m = html.match(/<style>([\s\S]*?)<\/style>/);
          if (!m || (html.match(/<style>/g) || []).length !== 1) continue;
          const css = m[1];
          const at = splitIndex(css, FIRST_DEFERRED);
          if (at <= 0) {
            logger.warn(`${rel}: no below-the-fold CSS found, left as is`);
            continue;
          }
          const critical = css.slice(0, at);
          const rest = css.slice(at);
          const hash = createHash('sha256').update(rest).digest('base64url').slice(0, 10);
          const href = `/_a/sections.${hash}.css`;
          await writeFile(path.join(out, href), rest);
          const entries = [...html.matchAll(/<script type="module" src="(\/_a\/[^"]+\.js)"><\/script>/g)];
          const boots = html.match(/<script id="lu-boot">[\s\S]*?<\/script>/g) || [];
          if (entries.length !== 1 || boots.length !== 1) throw new Error(`first-paint: expected one entry module script and the inline boot script in ${rel}`);
          // The boot script moves right after the inline styles: a stylesheet it inserts while the
          // head is still being parsed (landing on a #fragment) then follows them, as in the
          // original cascade.
          const bootJs = boots[0].slice('<script id="lu-boot">'.length, -'</script>'.length);
          const chain = await startChain(out, entries[0][1]);
          if (!chain.length) logger.warn(`${rel}: the app's start-up chain was not found (no data-pre)`);
          const pre = chain.length ? ` data-pre="${chain.join(' ')}"` : '';
          const boot = `<script id="lu-boot" data-app="${entries[0][1]}"${pre} data-css="${href}">${minifyJs(bootJs, logger)}</script>`;
          const tag = `<style>${critical}</style><noscript data-css="${href}"><link rel="stylesheet" href="${href}"></noscript>${boot}`;
          const page = html
            .replace(boots[0], '')
            .replace(m[0], () => tag)
            .replace(entries[0][0], '')
            .replace(/<picture\b[^>]*>[\s\S]*?<\/picture>/g, (pic) =>
              /type="image\/avif"/.test(pic) && /type="image\/webp"/.test(pic) ? pic.replace(/(<img\b[^>]*?) srcset="[^"]*"/, '$1') : pic,
            );
          await writeFile(file, page);
          logger.info(`${rel}: ${(critical.length / 1024).toFixed(1)} KB CSS inline, ${(rest.length / 1024).toFixed(1)} KB → ${href}`);
        }
      },
    },
  };
}
