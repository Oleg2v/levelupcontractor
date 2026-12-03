/**
 * What this round builds of the pages a dynamic route could render (design spec 10). A template
 * renders a page only when its data is ready: until then href() sends its links elsewhere and the
 * hosting check (integrations/hosting.mjs) expects no file for it. src/data/routes.ts applies the
 * one rule to the URL map (`built`), so every hub row, tile, chip, turn, related link and crumb
 * follows it:
 * - a service page is built when its fill exists, src/data/fills/<slug>.ts (no list here: adding
 *   the fill builds the page);
 * - a sub-gallery when GALLERIES_BUILT lists it (galleries.ts re-exports it as BUILT): every photo
 *   it shows needs its alt text in galleries.ts PHOTOS first;
 * - the blog list's pages 1…LIST_PAGES_BUILT, and the posts those pages list (the featured post
 *   first, then newest first: components/blog/rules.ts); drafts and held posts are never listed.
 * Plain data, no imports: routes.ts loads this file in the hosting check too.
 */

/** The sub-galleries built this round (track C): raise as their photos are described. */
export const GALLERIES_BUILT: readonly string[] = [
  '/kitchen-remodeling-gallery/',
  '/bathroom-remodeling-gallery/',
  '/adu-gallery/',
  '/room-addition-gallery/',
  '/backyard-remodeling-gallery/',
  '/general-remodeling-gallery/',
];

/** The blog list pages built (track D): all nine since the owner's review (Dec 2026), so every
 *  listed post and every category page is built too. */
export const LIST_PAGES_BUILT = 9;
