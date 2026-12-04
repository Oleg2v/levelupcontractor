/**
 * The image rules of the inner pages (design spec 1.14 and 7), shared by Img.astro and the
 * first-screen preloads so the two always agree:
 * - `span`: where an image sits in the layout; it gives the `sizes` attribute;
 * - `cropW`: the width, in source pixels, of what the frame shows. The rendered width may be at
 *   most cropW ÷ 2 from 900 px and cropW ÷ 3 below (tests/sizing.spec.ts fails the build
 *   otherwise): Img writes the caps as --cap-d / --cap-m (on the <picture>) and data-crop-w (on
 *   the <img>); the frame components apply them (max-inline-size). `sizes` is capped the same way;
 * - widths: [320 … 2000] up to the source's width;
 * - the dominant-colour placeholder (--ph), from src/data/placeholders.json when it exists
 *   (scripts/placeholders.mjs: the image path relative to src/assets/ → "#rrggbb").
 */
import type { ImageMetadata } from 'astro';
import { getImage } from 'astro:assets';

/** Layout spans (spec 7, "sizes before the cap"). */
export type Span =
  | 'bleed' // the Bleed cover plate: col 7 to the viewport's right edge; phones 1:1 full width
  | 'print' // the About cover's matted print
  | 'article' // an article's cover plate (cols 4–12; phones full width)
  | 'text' // the text column (cols 4–9, ≤ 38rem)
  | 'wide' // cols 4–12
  | 'half' // half of the wide zone
  | 'margin' // cols 10–12
  | 'process' // the Process chapter's visual
  | 'band' // the contact band's photo
  | 'tileP' // a sub-gallery grid tile, 1 column
  | 'tileW' // a sub-gallery grid tile, 2 columns
  | 'hubTile' // a gallery hub tile
  | 'featured' // the blog's featured row
  | 'turn' // the page turn's plate
  | 'thumb' // the services hub thumbnail (touch)
  | 'preview' // the pointer-following preview (hub, panel, blog)
  | 'videoCard' // a /video/ card, 16:9: three a row (4 columns each), two from 480 px, one below
  | 'shortCard'; // a /video/ Short, 9:16: six a row, four 900–1199, three from 480 px, two below

/** Each span as [min-width, size] from the widest; 0 = the default. */
const SPANS: Record<Span, readonly [number, string][]> = {
  // (from 900 px the square photo covers a frame from col 7 to the edge and from under the nav to
  // the cover's foot, 100vh − 188 px tall: on a tall screen, a portrait iPad, it is drawn as wide
  // as the frame is high)
  bleed: [[900, 'max(50vw, 100vh - 188px)'], [0, '100vw']],
  print: [[900, '448px'], [0, '298px']],
  article: [[900, '800px'], [0, '100vw']],
  text: [[1200, '608px'], [900, '66vw'], [0, 'calc(100vw - 40px)']],
  wide: [[1200, 'min(996px, 69vw)'], [900, '92vw'], [0, 'calc(100vw - 40px)']],
  half: [[1200, 'min(474px, 33vw)'], [900, '45vw'], [0, 'calc(100vw - 40px)']],
  margin: [[1200, '300px'], [900, '30vw'], [0, 'calc(100vw - 40px)']],
  process: [[1200, '416px'], [900, '30vw'], [0, 'calc(100vw - 40px)']],
  band: [[1200, '26vw'], [900, '30vw'], [0, '72vw']],
  tileP: [[700, '25vw'], [0, '50vw']],
  tileW: [[700, '50vw'], [0, '100vw']],
  hubTile: [[900, '416px'], [0, 'calc(100vw - 40px)']],
  featured: [[900, 'min(41vw, 1200px)'], [0, 'calc(100vw - 40px)']],
  turn: [[900, '416px'], [0, 'calc(100vw - 40px)']],
  thumb: [[0, '88px']],
  preview: [[0, '240px']],
  // (the container's width less its gutters, clamp(20px, 0.9rem + 1.6vw, 48px), split in columns)
  videoCard: [[1680, '496px'], [900, 'calc(31.2vw - 19px)'], [480, 'calc(47.6vw - 22px)'], [0, 'calc(96.8vw - 29px)']],
  shortCard: [[1680, '224px'], [1200, 'calc(14.8vw - 17px)'], [900, 'calc(23vw - 18px)'], [480, 'calc(31.2vw - 19px)'], [0, 'calc(47.6vw - 22px)']],
};

/** The breakpoint of the sizing rule: ÷ 2 from here, ÷ 3 below. */
const DESKTOP = 900;

/** The caps of a crop, in CSS px: [desktop, phones]. */
export const capsOf = (cropW: number): [number, number] => [Math.floor(cropW / 2), Math.floor(cropW / 3)];

/** "--cap-d:900px;--cap-m:600px" */
export const capVars = (cropW: number): string => {
  const [d, m] = capsOf(cropW);
  return `--cap-d:${d}px;--cap-m:${m}px`;
};

/** A size, capped at `max` px. */
function cap(size: string, max: number): string {
  const px = /^(\d+(?:\.\d+)?)px$/.exec(size);
  if (px) return `${Math.min(Number(px[1]), max)}px`;
  if (/^min\(/.test(size)) return `${size.slice(0, -1)}, ${max}px)`;
  return `min(${size}, ${max}px)`;
}

/**
 * How much wider than its frame a photo is drawn when the frame crops it (object-fit: cover): a
 * landscape photo in a portrait frame shows only a slice of its width, so the file must be wider
 * than the frame by the ratio of the two (a 3:2 photo in a 4:5 frame: 1.875). 1 when the frame
 * is as wide as the photo or wider (it then crops the height, not the width).
 */
export const frameFactor = (src: ImageMetadata, frame: number): number => Math.max(1, Math.round(((src.width / src.height) / frame) * 1000) / 1000);

/** A `sizes` string with every size multiplied: `kd` for the conditions from 900 px, `km` for the
 *  others (the frame's crop factor at each width, frameFactor). */
export function scaleSizes(sizes: string, kd: number, km: number): string {
  if (kd === 1 && km === 1) return sizes;
  // (split at the commas between entries, not inside min() / calc())
  const entries: string[] = [];
  let depth = 0;
  let from = 0;
  for (let i = 0; i < sizes.length; i++) {
    const c = sizes[i];
    if (c === '(') depth++;
    else if (c === ')') depth--;
    else if (c === ',' && depth === 0) {
      entries.push(sizes.slice(from, i).trim());
      from = i + 1;
    }
  }
  entries.push(sizes.slice(from).trim());
  return entries
    .map((e) => {
      // "(min-width: 900px) min(26vw, 426px)" → the condition and the size
      const m = /^(\((?:[^()]|\([^()]*\))*\)(?:\s+and\s+\((?:[^()]|\([^()]*\))*\))*)\s+(.+)$/.exec(e);
      const cond = m ? m[1] : '';
      const size = m ? m[2] : e;
      const min = /min-width:\s*(\d+)px/.exec(cond);
      const k = min && Number(min[1]) >= DESKTOP ? kd : km;
      const scaled = k === 1 ? size : `calc(${size} * ${k})`;
      return cond ? `${cond} ${scaled}` : scaled;
    })
    .join(', ');
}

/**
 * The `sizes` of a span, capped by the crop (spec 7): min(<span>, cropW ÷ 2 px) from 900 px,
 * min(<span>, cropW ÷ 3 px) below. E.g. sizesFor('bleed', 1800) =
 * "(min-width: 900px) min(50vw, 900px), min(100vw, 600px)".
 */
export function sizesFor(span: Span, cropW?: number): string {
  let list = [...SPANS[span]];
  if (cropW) {
    // (900 px must be a boundary: a size that runs across it is split there)
    const split: [number, string][] = [];
    list.forEach(([min, size], i) => {
      const upper = i === 0 ? Infinity : list[i - 1][0];
      if (min < DESKTOP && upper > DESKTOP) split.push([DESKTOP, size]);
      split.push([min, size]);
    });
    const [d, m] = capsOf(cropW);
    list = split.map(([min, size]) => [min, cap(size, min >= DESKTOP ? d : m)]);
    // (an entry the next one repeats adds nothing)
    list = list.filter(([, size], i) => i === list.length - 1 || size !== list[i + 1][1]);
  }
  return list.map(([min, size]) => (min ? `(min-width: ${min}px) ${size}` : size)).join(', ');
}

/** The widths the inner pages generate (spec 7), up to the source's width. */
export const WIDTHS = [320, 480, 640, 800, 960, 1200, 1600, 2000];

/** `widths` filtered to the source's width (never an upscale). */
export function widthsFor(src: ImageMetadata, widths: number[] = WIDTHS): number[] {
  const usable = widths.filter((w) => w <= src.width);
  return usable.length ? usable : [src.width];
}

/** The AVIF srcset Img.astro renders for these widths and quality: the very URLs, for a
 *  <link rel=preload as=image imagesrcset> of a first-screen image. */
export async function avifSrcset(src: ImageMetadata, widths: number[], quality = 62): Promise<string> {
  const img = await getImage({ src, widths, format: 'avif', quality });
  return img.srcSet.attribute;
}

// — Placeholders (src/data/placeholders.json, when the media script has written it) —
const files = import.meta.glob<Record<string, string>>('/src/data/placeholders.json', { eager: true, import: 'default' });
const placeholders: Record<string, string> = Object.values(files)[0] ?? {};

/** An imported image's path relative to src/assets/ ("photos/site/gallery/adu/2553-….jpg"), the
 *  key of placeholders.json; undefined outside src/assets/. (Astro gives imported images a
 *  non-enumerable fsPath.) */
export function assetPathOf(src: ImageMetadata): string | undefined {
  const fsPath = (src as ImageMetadata & { fsPath?: string }).fsPath;
  return fsPath ? /\/src\/assets\/([^?#]+)/.exec(fsPath.replace(/\\/g, '/'))?.[1] : undefined;
}

/** The dominant colour of an imported image ("#rrggbb"), if placeholders.json has it. */
export function placeholderOf(src: ImageMetadata): string | undefined {
  const rel = assetPathOf(src);
  const c = rel ? placeholders[rel] : undefined;
  return c && /^#[0-9a-f]{6}$/i.test(c) ? c : undefined;
}
