/**
 * The sub-gallery grid's build packer (design spec 2.2, 5.3): rows always close flush, at 4
 * columns (from 700 px) and at 2 columns (phones), in the curated order as far as possible.
 *
 * Tiles: W (wide) spans 2 columns and shows a landscape; P (tall, 4:5) spans 1 and shows a
 * portrait. Every row is one 4:5 column high, so a W tile lands at about 1.65:1.
 *
 * One order serves both grids, with no `dense` re-flow (the visual order, the tab order and the
 * lightbox order stay the DOM order): the tiles form units two columns wide, a W or two Ps side
 * by side. Units fill a phone row exactly; two units fill a desktop row. So the packer looks for
 * an order in which the Ps come in adjacent pairs and the units are even in number, with:
 * - no tile more than `maxMove` places (2) from its curated place, and a pinned tile (tile 1:
 *   the hub's doorway lands on it) not moved at all;
 * - as few landscapes as possible demoted to a 4:5 crop (each costs far more than a move, and a
 *   late demotion costs a little less than an early one: "to close the last row");
 * - on phones, the collapsed view (the first `collapse` tiles) ending on a unit boundary too.
 * Exact search (dynamic programming over a five-tile window), so the result is deterministic.
 * No layout is possible only when the moves and demotions allowed cannot pair the portraits: the
 * build fails and says so.
 *
 * Pure TypeScript (no DOM): Gallery.astro runs it at build time.
 */

export type Shape = 'P' | 'W';

/** The tile frames' aspect ratios (width ÷ height): a P tile is 4:5; a W tile two columns and a gap
 *  wide, one P high, which is 1.6 plus the gap's share (galleries/grid.css): at least 1.63 at
 *  every width the grid has (1.635 on a 412-px phone, 1.67 at 1440, 1.65 at 1920). */
export const RATIO_P = 0.8;
export const RATIO_W_MIN = 1.63;

/** Phones: tiles shown before "Show all {N} photos" (the one constant: Gallery.astro writes it
 *  into the markup for gallery.ts and marks the tiles after it for the CSS). */
export const COLLAPSE = 11;

export interface PackInput {
  /** The photo's size in pixels */
  w: number;
  h: number;
  /** A landscape that must stay wide (never a 4:5 crop) */
  keepWide?: boolean;
  /** Stays at its curated place */
  pin?: boolean;
}

export interface PackedTile<T> {
  item: T;
  shape: Shape;
  /** A landscape shown as a 4:5 tall tile */
  demoted: boolean;
  /** Its place in the curated order */
  from: number;
}

/** The natural shape of a photo. */
export const shapeOf = (w: number, h: number): Shape => (w > h ? 'W' : 'P');

/**
 * The width in source pixels of what a tile shows (the sizing rule's `cropW`, spec 1.14), at the
 * narrowest it gets: a photo wider than its frame is cropped at the sides.
 */
export function tileCropW(w: number, h: number, shape: Shape): number {
  const ratio = shape === 'P' ? RATIO_P : RATIO_W_MIN;
  return w / h > ratio ? Math.floor(h * ratio) : w;
}

const DEMOTE = 100; // a demotion costs more than any number of moves
const LATE = 0.001; // per place from the end: an earlier demotion costs a little more

/**
 * The flush order: the items with their shapes, in display order.
 * @param items the curated order
 */
export function pack<T extends PackInput>(items: readonly T[], opts: { collapse?: number; maxMove?: number; label?: string } = {}): PackedTile<T>[] {
  const n = items.length;
  const D = opts.maxMove ?? 2;
  const C = opts.collapse ?? COLLAPSE;
  const SIZE = 2 * D + 1;
  const FULL = (1 << SIZE) - 1;
  const natural = items.map((it) => shapeOf(it.w, it.h));
  const pinnedAt = new Map<number, number>();
  items.forEach((it, i) => it.pin && pinnedAt.set(i, i));

  // The window at place p covers curated indices p-D … p+D; bit k = index p-D+k is placed (or
  // does not exist).
  const exists = (j: number) => j >= 0 && j < n;
  const windowAt = (p: number) => {
    let m = 0;
    for (let k = 0; k < SIZE; k++) if (!exists(p - D + k)) m |= 1 << k;
    return m;
  };

  type Choice = { j: number; shape: Shape; demoted: boolean; next: string };
  const memo = new Map<string, { cost: number; choice: Choice | null }>();
  const key = (p: number, mask: number, open: boolean, odd: boolean) => `${p}|${mask}|${+open}|${+odd}`;

  // open: a P waits for its partner · odd: the units so far are odd in number
  function best(p: number, mask: number, open: boolean, odd: boolean): number {
    const k0 = key(p, mask, open, odd);
    const hit = memo.get(k0);
    if (hit) return hit.cost;
    let cost = Infinity;
    let choice: Choice | null = null;
    if (p === n) {
      cost = !open && !odd && mask === FULL ? 0 : Infinity;
    } else {
      for (let k = 0; k < SIZE; k++) {
        if (mask & (1 << k)) continue;
        const j = p - D + k;
        // a pinned tile keeps its place, and its place is its own
        if (items[j].pin && j !== p) continue;
        if (pinnedAt.has(p) && j !== p) continue;
        const shapes: [Shape, boolean][] = natural[j] === 'P' ? [['P', false]] : items[j].keepWide ? [['W', false]] : [['W', false], ['P', true]];
        for (const [shape, demoted] of shapes) {
          if (open && shape !== 'P') continue; // the pending P needs a P beside it
          const nOpen = shape === 'P' ? !open : false;
          const nOdd = shape === 'W' || open ? !odd : odd; // a W or a closed pair completes a unit
          if (n > C && p + 1 === C && nOpen) continue; // the collapsed view ends on a unit boundary
          const placed = mask | (1 << k);
          if (!(placed & 1)) continue; // index p-D would move more than D places
          const nMask = (placed >> 1) | (exists(p + 1 + D) ? 0 : 1 << (SIZE - 1));
          const c = Math.abs(j - p) + (demoted ? DEMOTE + (n - p) * LATE : 0) + best(p + 1, nMask, nOpen, nOdd);
          if (c < cost) {
            cost = c;
            choice = { j, shape, demoted, next: key(p + 1, nMask, nOpen, nOdd) };
          }
        }
      }
    }
    memo.set(k0, { cost, choice });
    return cost;
  }

  const start = windowAt(0);
  if (!Number.isFinite(best(0, start, false, false))) {
    throw new Error(
      `galleries/pack: no flush layout for ${opts.label ?? 'this gallery'} (${n} photos, ${natural.filter((s) => s === 'P').length} portraits): ` +
        'its portraits cannot be paired within the moves and demotions allowed. Reorder the curated list or allow a demotion.',
    );
  }
  const out: PackedTile<T>[] = [];
  let at: string | null = key(0, start, false, false);
  while (at) {
    const c: Choice | null = memo.get(at)?.choice ?? null;
    if (!c) break;
    out.push({ item: items[c.j], shape: c.shape, demoted: c.demoted, from: c.j });
    at = c.next;
  }
  return out;
}
