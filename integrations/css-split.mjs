// @ts-check
/**
 * A small CSS reader for the first-paint step (integrations/first-paint.mjs): top-level
 * statements, the split between first-screen and deferred CSS, and the class names used in
 * selectors (for the page lints). The input is the minified CSS that Astro inlines (lightningcss
 * output), but comments and strings are handled too.
 *
 * Deferred CSS is marked where it is written: a file (or a component's <style>) that styles
 * only what is below the first screen wraps its rules once in
 *
 *   @supports (--lu-later: 1) { … }
 *
 * The condition is always true, so the wrapper has no effect on the cascade, specificity or
 * layers, and `astro dev` (which does not split) shows the page exactly as built. lightningcss
 * keeps the wrapper (only whitespace changes), Astro scopes the selectors inside it as it does
 * inside @media. At build time every such top-level block is unwrapped into the page's
 * deferred stylesheet, wherever Astro's CSS chunking placed it; everything else stays inline in
 * its original order.
 */

export class CssSplitError extends Error {}

/** Index of the quote that closes the string opening at `i`. */
function skipString(css, i) {
  const q = css[i];
  for (i++; i < css.length && css[i] !== q; i++) if (css[i] === '\\') i++;
  return i;
}

/** Index of the last character of the comment opening at `i`. */
function skipComment(css, i) {
  const end = css.indexOf('*/', i + 2);
  if (end < 0) throw new CssSplitError('unterminated comment');
  return end + 1;
}

/** Index of the brace that closes the one at `open`. */
export function matchBrace(css, open) {
  let depth = 0;
  for (let i = open; i < css.length; i++) {
    const c = css[i];
    if (c === '"' || c === "'") i = skipString(css, i);
    else if (c === '/' && css[i + 1] === '*') i = skipComment(css, i);
    else if (c === '{') depth++;
    else if (c === '}' && --depth === 0) return i;
  }
  throw new CssSplitError('unbalanced braces');
}

/** Text without comments, trimmed (for matching preludes). */
const bare = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').trim();

/**
 * The top-level statements of `css`, in order. Each covers css.slice(start, end) exactly, so
 * concatenating any subset in order reproduces those bytes unchanged.
 * @returns {{ start: number, end: number, prelude: string, block: string | null }[]}
 *   prelude: the text before `{` or `;` (comments removed, trimmed); block: the text between the
 *   braces, or null for a statement that ends with `;`.
 */
export function statements(css) {
  const out = [];
  let start = 0;
  for (let i = 0; i < css.length; i++) {
    const c = css[i];
    if (c === '"' || c === "'") i = skipString(css, i);
    else if (c === '/' && css[i + 1] === '*') i = skipComment(css, i);
    else if (c === '{') {
      const end = matchBrace(css, i);
      out.push({ start, end: end + 1, prelude: bare(css.slice(start, i)), block: css.slice(i + 1, end) });
      i = end;
      start = end + 1;
    } else if (c === ';') {
      out.push({ start, end: i + 1, prelude: bare(css.slice(start, i)), block: null });
      start = i + 1;
    } else if (c === '}') throw new CssSplitError('unbalanced braces');
  }
  if (bare(css.slice(start))) out.push({ start, end: css.length, prelude: bare(css.slice(start)), block: null });
  else if (out.length && start < css.length) out[out.length - 1].end = css.length; // (trailing whitespace/comments)
  return out;
}

/** The deferred-CSS wrapper, as written or as minified. */
export const LATER = /^@supports\s*\(\s*--lu-later\s*:\s*1\s*\)$/i;

/**
 * Split by ownership: every top-level `@supports (--lu-later: 1) { … }` block is unwrapped into
 * `deferred` (in document order), everything else stays in `inline` (in its order, byte for byte
 * except the whitespace between top-level rules).
 * Fails on `@import` (Astro does not merge it into the inline styles) and on a wrapper that is not
 * at the top level (nested in @media, say: it would stay inline unnoticed).
 * @param {string} css
 * @returns {{ inline: string, deferred: string, blocks: number }}
 */
export function splitByOwnership(css) {
  let inline = '';
  let deferred = '';
  let blocks = 0;
  for (const s of statements(css)) {
    if (/^@import\b/i.test(s.prelude)) throw new CssSplitError(`@import is not supported in page CSS ("${s.prelude.slice(0, 80)}"): import the file from the component instead`);
    if (s.block !== null && LATER.test(s.prelude)) {
      deferred += s.block;
      blocks++;
    } else inline += css.slice(s.start, s.end).replace(/^\s+/, ''); // (whitespace between rules means nothing: Astro joins its CSS assets with a newline)
  }
  const stray = inline.search(/@supports\s*\(\s*--lu-later\b/i);
  if (stray >= 0) {
    throw new CssSplitError(
      `a @supports (--lu-later: 1) wrapper is nested inside another rule (near "${inline.slice(Math.max(0, stray - 60), stray + 40)}"): wrap the whole file or <style> block at its top level`,
    );
  }
  return { inline, deferred, blocks };
}

/** Preludes of the rules directly inside a block (for grouping at-rules). */
function nestedPreludes(block) {
  return statements(block)
    .filter((s) => s.block !== null)
    .map((s) => s.prelude);
}

/**
 * The legacy positional split (fallback only): the index of the first top-level statement whose
 * prelude, or for @media/@supports/@container/@layer the prelude of a rule inside it, matches `re`.
 * @param {string} css
 * @param {RegExp} re tested against ' ' + prelude
 * @returns {number} -1 when nothing matches
 */
export function positionalSplit(css, re) {
  for (const s of statements(css)) {
    if (s.block === null) continue;
    const hit = /^@(media|supports|container|layer)\b/i.test(s.prelude) ? nestedPreludes(s.block).some((p) => re.test(' ' + p)) : re.test(' ' + s.prelude);
    if (hit) return s.start;
  }
  return -1;
}

const GROUPING = /^@(media|supports|container|layer|scope|document|starting-style)\b/i;
const STRINGS = /"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'/g;

/**
 * The class names used in the selectors of `css` (style rules at any depth, CSS nesting
 * included; not the contents of @keyframes, @font-face, @property…).
 * @param {string} css
 * @param {Set<string>} [into]
 */
export function selectorClasses(css, into = new Set()) {
  for (const s of statements(css)) {
    if (s.block === null) continue;
    if (s.prelude.startsWith('@')) {
      if (GROUPING.test(s.prelude)) selectorClasses(s.block, into);
      continue;
    }
    for (const m of s.prelude.replace(STRINGS, '""').matchAll(/\.(-?[_a-zA-Z][\w-]*)/g)) into.add(m[1]);
    if (s.block.includes('{')) selectorClasses(s.block, into);
  }
  return into;
}
