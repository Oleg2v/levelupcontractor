# Inner pages: media files and the two build checks

Phase 0 of the inner-pages spec ("The Drawing Set", section 10). Four scripts cut or fetch media once and commit the results; two checks keep every page within the copy rules (1.15) and the image sizing rule (1.14).

## Media (committed outputs)

| Output | Made by | What |
|---|---|---|
| `src/assets/photos/covers/<key>-1x1.jpg` | `node scripts/crop-covers.mjs` | the square master of each cover (Bleed plate) |
| `src/assets/photos/covers/<key>-4x5.jpg` | same | the 4:5 crop: services panel preview, hub thumbnail and preview, page turn plate, gallery hub tile, article "Related service", homepage Room additions card |
| `src/assets/photos/redacted/<mediaId>-<name>.jpg` | `node scripts/redact-photos.mjs` | m2547, m2501, m1169: always use these instead of the originals |
| `src/assets/photos/video/<youtubeId>.jpg` | `NODE_USE_ENV_PROXY=1 node scripts/video-posters.mjs` | the six service videos' own stills, fetched once from i.ytimg.com |
| `src/data/placeholders.json` | `node scripts/placeholders.mjs` | `"photos/…/file.jpg": "#rrggbb"` (sharp `stats().dominant`) for every photo under `src/assets/photos/` |

All JPEGs are mozjpeg quality 82, sRGB, without metadata (the settings of `src/assets/photos/site/`), except the posters YouTube served at full size, which are kept byte for byte. Each script's header documents its boxes and choices; `crop-covers` and `redact-photos` take `--preview <dir>` to draw their rectangles on the sources for checking by eye.

Re-run order after a change: `redact-photos` → `crop-covers` → `video-posters` → `placeholders` (it measures the others' outputs). After adding or removing any photo, run `node scripts/placeholders.mjs` (or `--missing` to measure only new files).

### Covers (`key` = the series key of `src/data/series.ts`)

| key | Source | 1x1 | 4x5 | Caps 1x1 (÷2 / ÷3) |
|---|---|---|---|---|
| kitchens | m1979 | 1800 | 1800 × 2250 | 900 / 600 |
| bathrooms | m4569 | 1611 | 1289 × 1611 | 805 / 537 |
| adus | m2553 | 1600 | 1280 × 1600 | 800 / 533 |
| additions | m2467 | 1392 | 1267 × 1584 | 696 / 464 |
| backyards | m2418 | 1600 | 1280 × 1600 | 800 / 533 |
| general | m2486 | 1800 | 1440 × 1800 | 900 / 600 |

Garage conversions has no cover photo (Type cover with the roof mark, Q1). Room additions departs from the spec's boxes, which keep folding chairs, tools and a planter in frame: its square is exactly the Bleed minimum (1392). The Cover caps every Bleed frame at `--cap-d ÷ 1.08` so that the plate's 1.08 parallax overscale stays inside the ÷ 2 rule: at 1440 px the Room additions frame is 644 px wide (right-aligned at the viewport edge, about 57 px short of col 7) and the photo renders at its 696-px cap.

### Video posters

| Page | id | Still | Use |
|---|---|---|---|
| Kitchens | `yumPprcj0Bs` | 480 × 270 (YouTube has no larger still) | too small for the 608-px facade: graphite card (spec 1.8) |
| Bathrooms | `3eJkGdbNQW4` | 1280 × 720 | logo baked in, spelled right |
| ADUs | `SxCofXe_Qww` | 1280 × 720 | watermark "855-665-0708" |
| Room additions | `Vgm_8lvmVVs` | 1280 × 720 | watermark "(855) 665-0708" |
| Backyards | `iSw2djQVVd8` | 1280 × 720 | logo watermark |
| General remodeling | `BYyjSGqeG1A` | 1280 × 720 | watermark reads "(855) 665-07-08": accept, or the graphite card (a crop without it is under 1216 px) |

## Copy lint (fails the build)

`npm run build` runs `astro build`, then `node scripts/lint-copy.mjs` on `dist/`. On its own: `npm run lint:copy`; `-- --verbose` lists every passing blog sentence; `-- --dump /about-us/` prints what the lint reads on one page (segment kind and sentence).

It reads the visible text, the `<title>`, `alt`, `title`, `aria-label` (and `aria-description`, `placeholder`, button values), the meta tags that carry words and the JSON-LD strings. Patterns and rules are those of spec 1.15:

- always fail: `$` + digit, No.1, number one, top-rated, top-notch, top-quality, premier, finest;
- fail unless allowed: #1, one of the best/top/finest/leading, a/the leading, best, top, leading, highest ("back to top" is allowed by the lint itself);
- site pages (everything outside `/blog/`, `/category/` and the posts): each hit needs an `allow` entry in that page's holds file;
- blog pages: a hit fails only when its sentence names the company (Level Up, Ray, Kalini, we, us, our…); the others pass and are listed in the build output (Q18). Today's collection has 10 such sentences (8 in the text, 2 in meta descriptions) for the blog track to file.

Allow entries live in `src/data/holds/<slug>.ts` next to the holds (schema in `src/data/holds/index.ts`):

```ts
export const allow = [
  { sentence: 'Your satisfaction is our top priority, and we’re here to ensure the remodeling experience is as smooth, enjoyable, and rewarding as possible.', reason: 'the client’s satisfaction, not a ranking' },
];
```

The slug is the page path without slashes (`/about-us/` → `about-us`, `/blog/page/2/` → `blog-page-2`, then `blog-page`, `blog`; `/` → `home`; `/404.html` → `404`); an entry may also name its page with `page`. The sentence is matched exactly (quotes, dashes and spaces normalized, case ignored) around the hit, and must be at least three words. The lint reads these files without Astro: keep them plain data (type imports and helper calls are fine).

Text that ships in the HTML but is not shown, such as held parts for the `?review` layer, must sit in a `<template>` or a non-JSON-LD `<script>`; anything else counts as rendered copy.

## Sizing check (before every merge)

```
npm run build && npm run test:sizing
```

Every track runs it before merging; it is not part of `npm run build`. `tests/sizing.spec.ts` serves `dist/` itself and loads every built page at 390 × 844 and 412 × 823 (phone) and 1440 × 900 and 1920 × 1080 (desktop). After the page settles (sections joined, scripts started, the cover's parallax applied, first-frame animations finished) it fails when:

- an `img[data-crop-w]` renders wider than `data-crop-w ÷ 2` (from 900 px) or `÷ 3` (below), + 0.5 px, measured with `getBoundingClientRect()` (transforms count);
- an `img` inside `<main>` has no `data-crop-w` (the homepage's existing photos and SVG images are exempt);
- a section never joined the page.

Options: `SIZING_PAGES=/about-us/,/gallery/` checks only those pages, `SIZING_VERBOSE=1` prints what was measured, `SIZING_DIST=<dir>` reads another build, and `-- --workers=1` spares a busy machine. It runs on the Playwright installed globally in this environment (`playwright test`), or on `@playwright/test` once the project adds it. The script scopes Playwright to `tests/` (`-c tests`), so copies of the spec in other worktrees under `.claude/worktrees/` never run with it. Every inner page but `/contact-us/` ends with the contact band (`sections/Contact.astro`), so none of them passes until the band's photo carries `cropW`; the default photo (the open door, 853 px wide) also needs its frame capped: measured on the homepage it renders 430 px at 1440 and 500 px at 1920 (cap 426), and 272 px at 412 (cap 284), 299 px once its own 1.1 parallax applies.
