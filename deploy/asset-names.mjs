// @ts-check
/**
 * The short names pack-upload.mjs gives the files in /_a/ when it deploys: `<PREFIX><n>.<ext>`,
 * numbered in one deterministic order (by type, then name). Shared with the build's budget table
 * (integrations/first-paint.mjs), which measures each page as it will be served.
 */
import { extname } from 'node:path';

/** Upload order of the types (the manifest is rebuilt from (type, count) groups). */
export const ORDER = ['avif', 'webp', 'png', 'jpg', 'jpeg', 'js', 'mjs', 'css', 'svg', 'woff2', 'json'];

export const ext = (/** @type {string} */ n) => extname(n).slice(1).toLowerCase();
const rank = (/** @type {string} */ e) => (ORDER.indexOf(e) === -1 ? 99 : ORDER.indexOf(e));

/**
 * @param {string[]} names file names in /_a/
 * @param {string} prefix e.g. 'v13-'
 * @returns {{ map: Map<string, string>, groups: [string, number][] }} old name → short name, and
 *   the (extension, count) groups in upload order
 */
export function shortNames(names, prefix = '') {
  const sorted = [...names].sort((a, b) => rank(ext(a)) - rank(ext(b)) || (ext(a) < ext(b) ? -1 : ext(a) > ext(b) ? 1 : 0) || (a < b ? -1 : 1));
  /** @type {Map<string, string>} */
  const map = new Map();
  /** @type {[string, number][]} */
  const groups = [];
  sorted.forEach((n, i) => {
    const e = ext(n);
    map.set(n, `${prefix}${i}.${e}`);
    if (!groups.length || groups[groups.length - 1][0] !== e) groups.push([e, 0]);
    groups[groups.length - 1][1]++;
  });
  return { map, groups };
}
