/**
 * The static map's build-time geometry (design spec 3.6 "02 Service area", 2.1 `map/StaticMap`):
 * the areas of site.ts projected (equirectangular, x scaled by cos of the mean latitude) into the
 * map's 4:3 frame, and a place for every label that keeps it clear of the other labels and pins.
 * No map library, no tiles, no request: percentages and a label side per pin, in the HTML.
 */

/** A pin: an area (or the office) with its coordinates. */
export interface MapPoint {
  name: string;
  lat: number;
  lng: number;
}

/** StaticMap.astro's props (spec 2.1: `{areas: site.ts areas, office}`). */
export interface StaticMapProps {
  /** The areas served (site.ts `areas`); the one marked `home` is where the office is */
  areas: readonly (MapPoint & { home?: boolean })[];
  /** The office: its coordinates (site.ts company.geo) and the area it is in */
  office: { lat: number; lng: number; area: string };
  /** "Open in Google Maps" target (content.ts links.maps) */
  mapsHref: string;
}

/** Label sides: right, left, above, below, then the diagonals (in that order of preference). */
export const SIDES = ['r', 'l', 'a', 'b', 'ar', 'al', 'br', 'bl'] as const;
export type Side = (typeof SIDES)[number];

/** Pins as percentages of a frame of aspect `ar`, with a margin (fractions of the frame). */
export function project(points: MapPoint[], ar: number, pad = { x: 0.1, y: 0.12 }): [number, number][] {
  const lat0 = points.reduce((s, p) => s + p.lat, 0) / points.length;
  const k = Math.cos((lat0 * Math.PI) / 180);
  const xy = points.map((p) => [p.lng * k, -p.lat] as const);
  const xs = xy.map((v) => v[0]);
  const ys = xy.map((v) => v[1]);
  const [minX, maxX, minY, maxY] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  let w = (maxX - minX) / (1 - 2 * pad.x);
  let h = (maxY - minY) / (1 - 2 * pad.y);
  if (w / h > ar) h = w / ar;
  else w = h * ar;
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  return xy.map(([x, y]) => [50 + ((x - cx) / w) * 100, 50 + ((y - cy) / h) * 100]);
}

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}
const overlap = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/**
 * A side for every label at a frame `width` px wide (labels are fixed-size text, so a placement
 * that fits at this width fits at any wider one): the first labelling, in order of preference,
 * that names every pin; else the one that names the most (null: that pin's label is left out).
 * `chars` are the labels' lengths; `charW` the average width of one character in px. Pin 0 is the
 * office (a larger ring, always labelled).
 */
export function placeLabels(pos: [number, number][], chars: number[], width: number, ar: number, charW: number): (Side | null)[] {
  const height = width / ar;
  const LH = 13;
  const P = pos.map(([x, y]) => [(x / 100) * width, (y / 100) * height] as const);
  const dots: Box[] = P.map(([x, y], i) => {
    const r = i === 0 ? 10 : 6;
    return { x: x - r, y: y - r, w: 2 * r, h: 2 * r };
  });
  const options = P.map(([x, y], i) => {
    const w = chars[i] * charW;
    const g = i === 0 ? 14 : 10;
    const d = g * 0.6;
    const at: Record<Side, [number, number]> = {
      r: [x + g, y - LH / 2],
      l: [x - g - w, y - LH / 2],
      a: [x - w / 2, y - g - LH],
      b: [x - w / 2, y + g],
      ar: [x + d, y - d - LH],
      al: [x - d - w, y - d - LH],
      br: [x + d, y + d],
      bl: [x - d - w, y + d],
    };
    return SIDES.map((s) => ({ s, x: at[s][0], y: at[s][1], w, h: LH })).filter(
      (c) => c.x >= 4 && c.x + c.w <= width - 4 && c.y >= 4 && c.y + c.h <= height - 4 && !dots.some((dot, j) => j !== i && overlap(dot, c)),
    );
  });
  let best: { n: number; pick: (Side | null)[] } = { n: -1, pick: [] };
  const pick: (Side | null)[] = [];
  let complete = false;
  const walk = (i: number, n: number, used: Box[]) => {
    if (complete || n + (P.length - i) <= best.n) return;
    if (i === P.length) {
      best = { n, pick: [...pick] };
      complete = n === P.length;
      return;
    }
    for (const c of options[i]) {
      if (used.some((u) => overlap(u, c))) continue;
      pick[i] = c.s;
      walk(i + 1, n + 1, [...used, c]);
      if (complete) return;
    }
    if (i > 0) {
      pick[i] = null;
      walk(i + 1, n, used);
    }
  };
  walk(0, 0, []);
  return best.pick;
}
