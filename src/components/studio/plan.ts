/**
 * ADU Studio: the floor plan and the site plan, as SVG strings drawn from the same layout as
 * the 3D model. Units are feet (1 SVG unit = 1 ft), so font sizes are in feet too: given the box
 * the drawing is fitted into, they are set so that no text is smaller than MIN_PX on screen. A
 * room's label that does not fit at that size loses its dimensions first, then takes a shorter
 * name, then goes on two lines, then turns along the room, then takes the plan's abbreviation
 * (BR, BA, CL...); a room too small even for that is named in the margin, with a leader.
 *
 * Pure string building: no DOM, no three.js. Only the full studio loads this.
 */
import type { State } from './data';
import { LEGAL_NOTES } from './rules-notes';
import { roomKey, type FloorLayout, type Room } from './layout';
import { openingsFor, openingsGarage, type Level, type Opening } from './openings';
import { furnishFloor, furnishGarage, zoneLabels } from './furnish';
import { LOT, type Project } from './site';

/** Outside wall thickness, ft (the 3D model uses the same). */
const T = 0.45;

export const ftIn = (v: number) => { const i = Math.round(v * 12); return `${Math.floor(i / 12)}′${i % 12 ? ` ${i % 12}″` : ''}`; };
export const esc = (t: unknown) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
const FILL: Record<string, string> = { bed: '#f3ebdf', bath: '#e3ecee', half: '#e3ecee', laundry: '#e9e8e3', closet: '#ece8e1', wic: '#ece8e1', hall: '#f8f6f2' };
const n2 = (v: number) => +v.toFixed(2);

interface Box { x: number; y: number; w: number; h: number }
/** The box (px) the drawing is fitted into ("meet"). */
export interface Fit { w: number; h: number }
/** The smallest text on screen, px. */
const MIN_PX = 11;
/** The smallest size in feet at k px a foot (a little over, as sizes are written to 1/100 ft). */
const minFt = (k: number) => MIN_PX / k + 0.005;
/** Screen px per foot for a viewBox of vw × vh ft fitted into `fit` (16 without one: a desktop sheet). */
const pxPerFt = (vw: number, vh: number, fit?: Fit | null) => (fit && fit.w > 0 && fit.h > 0 ? Math.min(fit.w / vw, fit.h / vh) : 16);
/**
 * Advance widths of the plan's face (DM Sans), in hundredths of an em, measured in the browser
 * and rounded up: regular (400), and bold (700; also used for the 500 and 600 weights, which are
 * a little narrower). A character not listed counts as wide as a W.
 */
const GLYPHS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789 +/·′″×-.,()&';
const advances = (row: string) => { const a = row.split(' ').map(Number); return new Map([...GLYPHS].map((c, i) => [c, a[i] / 100])); };
const ADV = {
  regular: advances('67 61 72 69 57 54 76 69 24 51 59 53 85 70 78 58 78 60 58 57 66 67 97 61 58 55 55 63 58 63 57 34 56 58 24 25 51 23 90 58 60 63 63 37 51 40 58 53 77 50 56 46 69 32 58 60 61 61 63 54 61 63 27 55 40 20 19 36 55 55 20 19 38 38 74'),
  bold: advances('71 64 74 71 59 56 78 72 28 55 66 56 89 73 79 62 79 63 61 60 69 71 102 67 64 58 59 66 61 66 61 38 60 62 28 28 58 27 95 62 61 66 66 41 54 44 62 57 82 58 61 49 71 37 58 61 65 63 64 54 64 64 24 58 43 26 19 36 58 58 26 25 41 41 79'),
};
/** Text width (ft) at font size fs (ft): bold for names and notes, regular for room sizes. */
const tw = (t: string, fs: number, bold = true) => {
  const a = bold ? ADV.bold : ADV.regular;
  let w = 0;
  for (const c of t) w += a.get(c) ?? 1.02;
  return w * fs;
};
/** A name, then the shorter ones to try when it does not fit. */
const SHORT: Record<string, string[]> = {
  'Primary bedroom': ['Primary', 'Bed'], Bedroom: ['Bed'], 'Primary bath': ['Bath'], 'Powder room': ['Powder'],
  Laundry: ['W/D'], 'Living + sleeping': ['Living'], 'Two-car garage': ['Garage'], 'Your house': ['House'],
  'Existing house': ['House'], 'Existing house + JADU': ['House + JADU'], 'New home': ['Home'], 'Lot 1 ADU': ['ADU'], 'Lot 2 ADU': ['ADU'],
};
/** The plan's abbreviations: the last names a room's label tries. */
const ABBR: Record<string, string> = {
  Bedroom: 'BR', 'Primary bedroom': 'BR', Bath: 'BA', 'Primary bath': 'BA', 'Powder room': 'WC', Closet: 'CL', WIC: 'CL', Storage: 'STO',
  Laundry: 'W/D', Kitchen: 'KIT', Kitchenette: 'KIT', Dining: 'DIN', Living: 'LIV', 'Living + sleeping': 'LIV', Loft: 'LFT',
};
const NUMBERED = /^(Bedroom|Bath) (\d)$/;
/** The name, then shorter ones that keep its number ("Bedroom 2", "Bed 2"). */
const namesFor = (n: string): string[] => {
  const m = NUMBERED.exec(n);
  return m ? (m[1] === 'Bedroom' ? [n, `Bed ${m[2]}`] : [n]) : [n, ...(SHORT[n] || [])];
};
/** Shorter names that drop the number ("Bath" for "Bath 2"). */
const looseFor = (n: string): string[] => { const m = NUMBERED.exec(n); return m ? [m[1] === 'Bedroom' ? 'Bed' : 'Bath'] : []; };
const abbrFor = (n: string): string[] => {
  const m = NUMBERED.exec(n);
  return m ? [`${m[1] === 'Bedroom' ? 'BR' : 'BA'} ${m[2]}`] : ABBR[n] && ABBR[n] !== n ? [ABBR[n]] : [];
};
/** A name on two lines ("Bedroom" / "2", "House" / "+ JADU"), or null for one word. */
const stack = (t: string): string[] | null => {
  const plus = t.indexOf(' + ');
  if (plus > 0) return [t.slice(0, plus), t.slice(plus + 1)];
  const i = t.lastIndexOf(' ');
  return i > 0 ? [t.slice(0, i), t.slice(i + 1)] : null;
};
/** Line height of a name on two lines, in font sizes. */
const LH = 1.12;
/** The height of a line of text's box on screen (the heading font's ascent and descent), in font sizes. */
const EM = 1.28;
/**
 * The margin (ft) on the sides with the overall dimensions, which must hold their text: `at` is
 * the dimension line's distance from the drawing, `gap` its text's, `min` the font size's floor.
 * On a small screen the text is tall in feet, the margin grows, and with it (a little) the
 * smallest size in feet: a few rounds settle it. Returns the margin and the smallest size.
 */
const margin = (base: number, at: number, gap: number, min: number, mFor: (pad: number) => number) => {
  let pad = base;
  for (let i = 0; i < 4; i++) pad = Math.max(base, at + gap + Math.max(min, mFor(pad)) * (0.5 + EM / 2) + 0.25);
  return { pad, m: mFor(pad) };
};
/** A name on one or more lines, centred on x, the first line's middle at y. */
const linesSVG = (x: number, y: number, lines: string[], fs: number, attrs: string) => (lines.length === 1
  ? `<text x="${n2(x)}" y="${n2(y)}" ${attrs}>${esc(lines[0])}</text>`
  : `<text ${attrs}>${lines.map((t, i) => `<tspan x="${n2(x)}" y="${n2(y + i * fs * LH)}">${esc(t)}</tspan>`).join('')}</text>`);
const hit = (a: Box, b: Box) => Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > 0.05 && Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > 0.05;
const overlap = (a: Box, b: Box) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));

export function planSVG(level: Level, s: State, fit?: Fit | null): string {
  if (level.kind === 'garage' || level.kind === 'house' || !level.lay) return planSimple(level, fit);
  // A label with no room left in its room goes in the margin under the plan or to its right. On a
  // small screen the smallest text is tall in feet: a margin then widens until it fits. Where the
  // box has width to spare (a phone's short, wide box), the right one does, for names written
  // across, which costs the drawing nothing; else the bottom one, a row of names at a time (the
  // drawing gets a little smaller, and the smallest size in feet a little taller with it).
  const { W, D } = level.lay;
  /** the smallest size (ft) with these margins */
  const mAt = (b: number, r: number) => margin(5, 2.6, 0.45, 0.9, (p) => minFt(pxPerFt(W + p + r, D + p + b, fit))).m;
  let rb = 5, rr = 5, r = drawPlan(level, s, fit, rb, rr);
  for (let i = 0; i < 6 && r.lost; i++) {
    const wr = r.want + 0.2;
    if (fit && wr > rr + 0.01 && fit.w / (W + r.pad + wr) >= fit.h / (D + r.pad + rb)) rr = wr;
    else {
      // (room for one more row of names than now, at the size they will have then)
      let nb = rb;
      for (let n = 1; n <= 4 && nb <= rb + 0.01; n++) {
        nb = rb;
        for (let k = 0; k < 4; k++) nb = T / 2 + 0.6 + n * (mAt(nb, rr) * EM + 0.35);
      }
      rb = Math.max(rb + 0.5, nb);
    }
    r = drawPlan(level, s, fit, rb, rr);
  }
  return r.svg;
}

/**
 * The plan with `rb` ft of margin at the bottom and `rr` at the right. Also returns how many names
 * found no place, the smallest size and the top and left margin (ft), and the right margin the
 * shortest of those names would need, written across.
 */
function drawPlan(level: Level, s: State, fit: Fit | null | undefined, rb: number, rr: number): { svg: string; lost: number; m: number; pad: number; want: number } {
  const lay: FloorLayout = level.lay!, { W, D } = lay;
  /** the margin at the top and the left (the dimensions), and the smallest font, ft */
  const { pad, m } = margin(5, 2.6, 0.45, 0.9, (p) => minFt(pxPerFt(W + p + rr, D + p + rb, fit)));
  const out: string[] = [];
  /** what a label must stay off: door swings and the furniture */
  const swings: Box[] = [], things: Box[] = [];
  out.push(`<svg data-plan-floor="${level.i}" class="st-plan__svg" viewBox="${n2(-pad)} ${n2(-pad)} ${n2(W + pad + rr)} ${n2(D + pad + rb)}" role="img" aria-label="Floor plan, ${Math.round(W)} by ${Math.round(D)} feet">`);
  out.push(`<rect data-part="floor" x="0" y="0" width="${W}" height="${D}" fill="#fbfaf7"/>`);
  for (const r of lay.rooms) out.push(`<rect data-part="room-${esc(roomKey(r.name, r.kind))}" x="${r.x}" y="${r.z}" width="${r.w}" height="${r.d}" fill="${FILL[r.kind] || '#f7f5f1'}"/>`);
  if (lay.hall) out.push(`<rect data-part="hall" x="${lay.hall.x}" y="${lay.hall.z}" width="${lay.hall.w}" height="${lay.hall.d}" fill="${FILL.hall}"/>`);

  // furniture
  for (const it of furnishFloor(lay, s, { entry: level.entry, shared: level.shared })) {
    if (!it.plan) continue;
    out.push(`<g data-part="fixture-${esc(it.key!)}">`);
    const r = it.planRect || it;
    things.push({ x: r.x, y: r.z, w: r.w, h: r.d });
    const rx = it.label === 'tub' ? 0.8 : it.label === 'wc' ? 0.7 : 0.25;
    out.push(`<rect x="${n2(r.x)}" y="${n2(r.z)}" width="${n2(r.w)}" height="${n2(r.d)}" rx="${rx}" fill="${it.m === 'void' ? '#e6e1d9' : '#fff'}" stroke="#b9b1a4" stroke-width="0.09"/>`);
    if (it.label === 'bed') {
      const horiz = r.w > r.d; // studio bed runs along x
      if (horiz) out.push(`<line x1="${n2(r.x + 1.3)}" y1="${n2(r.z + 0.3)}" x2="${n2(r.x + 1.3)}" y2="${n2(r.z + r.d - 0.3)}" stroke="#b9b1a4" stroke-width="0.08"/>`);
      else out.push(`<line x1="${n2(r.x + 0.3)}" y1="${n2(r.z + 1.4)}" x2="${n2(r.x + r.w - 0.3)}" y2="${n2(r.z + 1.4)}" stroke="#b9b1a4" stroke-width="0.08"/>`);
    }
    if (it.label === 'stair') for (let i = 1; i < 12; i++) out.push(`<line x1="${n2(r.x)}" y1="${n2(r.z + i)}" x2="${n2(r.x + r.w)}" y2="${n2(r.z + i)}" stroke="#c9c1b4" stroke-width="0.07"/>`);
    out.push('</g>');
  }

  // interior walls
  for (const w of lay.walls) {
    const [x1, y1, x2, y2] = w.axis === 'h' ? [w.a, w.c, w.b, w.c] : [w.c, w.a, w.c, w.b];
    out.push(`<line data-part="partition-${esc(w.key)}" x1="${n2(x1)}" y1="${n2(y1)}" x2="${n2(x2)}" y2="${n2(y2)}" stroke="#2b2926" stroke-width="0.38" stroke-linecap="square"/>`);
  }
  // door swings
  for (const d of lay.doors) {
    out.push(`<g data-part="door-${esc(roomKey(d.room.name, d.room.kind))}-${d.axis}-${d.into}">`);
    const r = d.b - d.a;
    if (d.axis === 'h') {
      const y = d.c, dy = d.into * r;
      swings.push({ x: d.a, y: Math.min(y, y + dy), w: r, h: r });
      out.push(`<path d="M${n2(d.a)} ${n2(y)} L${n2(d.a)} ${n2(y + dy)} A${n2(r)} ${n2(r)} 0 0 ${d.into > 0 ? 0 : 1} ${n2(d.b)} ${n2(y)}" fill="none" stroke="#9a9286" stroke-width="0.07"/>`);
    } else {
      const x = d.c, dx = d.into * r;
      swings.push({ x: Math.min(x, x + dx), y: d.a, w: r, h: r });
      out.push(`<path d="M${n2(x)} ${n2(d.a)} L${n2(x + dx)} ${n2(d.a)} A${n2(r)} ${n2(r)} 0 0 ${d.into > 0 ? 1 : 0} ${n2(x)} ${n2(d.b)}" fill="none" stroke="#9a9286" stroke-width="0.07"/>`);
    }
    out.push('</g>');
  }
  // outside walls + openings
  out.push(`<rect data-part="envelope" x="0" y="0" width="${W}" height="${D}" fill="none" stroke="#1d1b19" stroke-width="${T}"/>`);
  for (const o of openingsFor(lay, s, level.entry, level.shared)) {
    out.push(`<g data-part="opening-${esc(o.id)}-${o.side}-${o.kind}">${openingSVG(o, W, D)}</g>`);
    if (o.kind === 'door') {
      const a = o.at - o.w / 2, r = o.w;
      swings.push(o.side === 's' ? { x: a, y: D - r, w: r, h: r } : o.side === 'w' ? { x: 0, y: a, w: r, h: r } : { x: W - r, y: a, w: r, h: r });
    }
  }

  // Labels. Font sizes shrink to fit narrow rooms, down to the smallest size (m). A label never
  // sits on a wall or another label; it stays off the door swings and, where the room has a free
  // spot, off the furniture: several spots are tried, the preferred one first. Then come the
  // other ways to write it (see the top of the file): a later way wins only where it keeps a good
  // deal more of the label off the furniture. A room where nothing fits takes a label over a
  // door's swing, and failing that one in the margin, with a leader to the room.
  interface Way { lines: string[]; up: boolean; dim: boolean; tier: number }
  /** what a later way of writing a label costs (against the share of it on the furniture, ×2) */
  const TIER = [0, 1, 2, 3, 4];
  const placed: Box[] = [];
  const share = (b: Box, list: Box[]) => Math.min(1, list.reduce((a, q) => a + overlap(b, q), 0) / (b.w * b.h));
  const label = (bounds: Box, spots: [number, number][], name: string, dim: string, big: boolean, overSwings = false): boolean => {
    const names = namesFor(name), ways: Way[] = [];
    names.forEach((n, i) => {
      if (i === 0 && dim) ways.push({ lines: [n], up: false, dim: true, tier: 0 });
      ways.push({ lines: [n], up: false, dim: false, tier: 0 });
    });
    for (const n of names) { const l = stack(n); if (l) ways.push({ lines: l, up: false, dim: false, tier: 1 }); }
    for (const n of names) ways.push({ lines: [n], up: true, dim: false, tier: 2 });
    for (const n of looseFor(name)) ways.push({ lines: [n], up: false, dim: false, tier: 3 }, { lines: [n], up: true, dim: false, tier: 3 });
    for (const n of abbrFor(name)) {
      const l = stack(n);
      ways.push({ lines: [n], up: false, dim: false, tier: 4 }, ...(l ? [{ lines: l, up: false, dim: false, tier: 4 }] : []), { lines: [n], up: true, dim: false, tier: 4 });
    }
    const droom = bounds.w - 0.6;
    let best: { x: number; y: number; way: Way; fs: number; dfs: number; H: number; box: Box; cost: number; over: number } | null = null;
    for (let wi = 0; wi < ways.length; wi++) {
      const v = ways[wi], n = v.lines.length;
      // (along the text, and across it: a turned label runs along the room's depth)
      const along = (v.up ? bounds.h : bounds.w) - 0.7, across = (v.up ? bounds.w : bounds.h) - 0.6;
      const long = Math.max(...v.lines.map((t) => tw(t, 1)));
      if (long * m > along || (v.dim && tw(dim, m) > droom)) continue;
      let fs = Math.max(m, Math.min(big ? 1.05 : 0.78, along / long));
      const dfs = v.dim ? Math.max(m, Math.min(0.72, droom / tw(dim, 1))) : 0;
      // (two lines that are too tall at this size take a smaller one, down to m)
      if (!v.dim && fs * (EM + (n - 1) * LH) > across) fs = across / (EM + (n - 1) * LH);
      if (fs < m - 1e-9) continue;
      const H = v.dim ? fs * 1.3 + dfs : fs * (1 + (n - 1) * LH);
      const len = Math.max(long * fs, v.dim ? tw(dim, dfs) : 0) + 0.3;
      // (the box is the text's box on screen, a line's full height: what must stay off the walls)
      const thick = H + (EM - 1) * Math.max(fs, dfs) + 0.1;
      const [bw, bh] = v.up ? [thick, len] : [len, thick];
      for (const [x, y] of spots) {
        const b = { x: x - bw / 2, y: y - bh / 2, w: bw, h: bh };
        if (!(b.x >= bounds.x + 0.15 && b.x + b.w <= bounds.x + bounds.w - 0.15 && b.y >= bounds.y + 0.2 && b.y + b.h <= bounds.y + bounds.h - 0.2)) continue;
        if (placed.some((q) => hit(b, q)) || (!overSwings && swings.some((q) => hit(b, q)))) continue;
        const over = share(b, things) + (overSwings ? share(b, swings) : 0), cost = over * 2 + wi * 0.01 + TIER[v.tier];
        if (!best || cost < best.cost - 1e-6) best = { x, y, way: v, fs, dfs, H, box: b, cost, over };
        if (over === 0) break;
      }
      // (done when it is off the furniture, or when no later way can do better)
      if (best && (best.over < 0.01 || wi + 1 >= ways.length || best.cost <= TIER[ways[wi + 1].tier])) break;
    }
    if (!best) return false;
    placed.push(best.box);
    const { x, y, way, fs, H } = best;
    const at = `class="st-plan__name" font-size="${fs.toFixed(2)}" text-anchor="middle" dominant-baseline="central"`;
    if (way.up) {
      out.push(`<text transform="translate(${n2(x)} ${n2(y)}) rotate(-90)" ${at}>${esc(way.lines[0])}</text>`);
      return true;
    }
    const top = y - H / 2;
    out.push(linesSVG(x, top + fs / 2, way.lines, fs, at));
    if (way.dim) out.push(`<text x="${n2(x)}" y="${n2(top + H - best.dfs / 2)}" class="st-plan__dim" font-size="${best.dfs.toFixed(2)}" text-anchor="middle" dominant-baseline="central">${dim}</text>`);
    return true;
  };
  /** the preferred spot, then a grid over the room, nearest to the preferred spot first */
  const spotsIn = (b: Box, px: number, py: number): [number, number][] => {
    const pts: [number, number][] = [];
    for (let i = 1; i < 8; i++) for (let j = 1; j < 10; j++) pts.push([b.x + b.w * i / 8, b.y + b.h * j / 10]);
    pts.sort((p, q) => Math.hypot(p[0] - px, p[1] - py) - Math.hypot(q[0] - px, q[1] - py));
    return [[px, py], ...pts];
  };
  /** rooms whose label goes in the margin */
  const later: { room: Box; name: string }[] = [];
  const place = (b: Box, spots: [number, number][], name: string, dim: string, big: boolean) => {
    out.push(`<g data-part="label-${esc(roomKey(name))}">`);
    if (!label(b, spots, name, dim, big) && !label(b, spots, name, '', big, true)) later.push({ room: b, name });
    out.push('</g>');
  };
  for (const r of lay.rooms as Room[]) {
    const big = r.kind === 'bed';
    const dim = (r.w >= 6 && r.d >= 5.5) ? `${ftIn(r.w)} × ${ftIn(r.d)}` : '';
    const name = r.kind === 'wic' ? 'WIC' : r.name;
    if ((r.kind === 'closet' || r.kind === 'wic') && r.w * r.d < 26) continue;
    // bedrooms label toward the door side, away from the bed
    const cy = r.kind === 'bed' ? (r.back === 'n' ? r.z + r.d - 2.2 : r.z + 2.4) : r.z + r.d / 2;
    const b = { x: r.x, y: r.z, w: r.w, h: r.d };
    place(b, spotsIn(b, r.x + r.w / 2, cy), name, dim, big);
  }
  const pub = { x: 0, y: 0, w: lay.Wpub, h: D };
  for (const z of zoneLabels(lay)) {
    const near: [number, number][] = [[z.x, z.z], [z.x, z.z - 1.2], [z.x, z.z + 1.2], [z.x - 1.5, z.z], [z.x + 1.5, z.z], [z.x, z.z - 2.4], [z.x, z.z + 2.4], [z.x - 3, z.z], [z.x + 3, z.z]];
    place(pub, near, z.name, '', true);
  }
  // In the margin: under the plan, or to the right of it, written across or turned (the
  // dimensions are on the other two sides), as near the room as it goes, at the smallest size; a
  // leader runs from the room's middle to it.
  // (the names in full where they all fit so, else the shortest way of writing each)
  type Spot = { box: Box; t: string; up: boolean; d: number; cx: number; cy: number };
  const formsOf = (name: string) => [...namesFor(name), ...looseFor(name), ...abbrFor(name)];
  const inRooms = placed.length, fs = m, th = fs * EM + 0.1;
  const inMargin = (short: boolean) => {
    placed.length = inRooms;
    const spots: Spot[] = [];
    let lost = 0, want = 0;
    for (const { room, name } of later) {
      const cx = room.x + room.w / 2, cy = room.y + room.h / 2;
      const best = marginSpot(cx, cy, name, short);
      if (best) { placed.push(best.box); spots.push(best); continue; }
      lost++;
      want = Math.max(want, T / 2 + 0.6 + Math.min(...formsOf(name).map((t) => tw(t, fs) + 0.3)));
    }
    return { spots, lost, want };
  };
  const marginSpot = (cx: number, cy: number, name: string, short: boolean) => {
    let best = null as Spot | null;
    const forms = formsOf(name);
    if (short) forms.sort((a, b) => tw(a, 1) - tw(b, 1));
    for (const t of forms) {
      const len = tw(t, fs) + 0.3;
      for (let i = 0; i <= 40; i++) {
        // (steps of a quarter of a line: the whole margin, however tall the text is in feet)
        const off = (i % 2 ? 1 : -1) * Math.ceil(i / 2) * Math.max(0.75, th / 4);
        const tries: [Box, boolean][] = [];
        const x1 = W + T / 2 + 0.5;
        if (x1 + len <= W + rr - 0.1) {
          const y = Math.max(-pad + 0.3 + th / 2, Math.min(D + rb - 0.3 - th / 2, cy + off));
          tries.push([{ x: x1, y: y - th / 2, w: len, h: th }, false]);
        }
        // (rows under the plan, columns to its right, the nearest first)
        for (let row = 0; row < 3; row++) {
          const y0 = D + T / 2 + 0.5 + row * (th + 0.25), x0 = x1 + row * (th + 0.25);
          if (y0 + th <= D + rb - 0.1) {
            const x = Math.max(-pad + 0.3 + len / 2, Math.min(W + rr - 0.3 - len / 2, cx + off));
            tries.push([{ x: x - len / 2, y: y0, w: len, h: th }, false]);
          }
          if (x0 + th <= W + rr - 0.1) {
            const y = Math.max(-pad + 0.3 + len / 2, Math.min(D + rb - 0.3 - len / 2, cy + off));
            tries.push([{ x: x0, y: y - len / 2, w: th, h: len }, true]);
          }
        }
        for (const [b, up] of tries) {
          if (placed.some((q) => hit(b, q))) continue;
          // (written across reads better: a turned name only where it is a good deal nearer)
          const d = Math.hypot(b.x + b.w / 2 - cx, b.y + b.h / 2 - cy) + (up ? 2 * th : 0);
          if (!best || d < best.d - 1e-6) best = { box: b, t, up, d, cx, cy };
        }
      }
      if (best) break;
    }
    return best;
  };
  let mg = inMargin(false);
  if (mg.lost) { const sh = inMargin(true); if (sh.lost < mg.lost) mg = sh; }
  const { lost, want } = mg;
  for (const { box: b, t, up, cx, cy } of mg.spots) {
    // (the leader ends at the label's nearest edge)
    const ex = Math.max(b.x, Math.min(b.x + b.w, cx)), ey = Math.max(b.y, Math.min(b.y + b.h, cy));
    out.push(`<path class="st-plan__lead" d="M${n2(cx)} ${n2(cy)} L${n2(ex)} ${n2(ey)}"/><circle class="st-plan__dot" cx="${n2(cx)}" cy="${n2(cy)}" r="${n2(Math.max(0.22, m * 0.09))}"/>`);
    const at = `class="st-plan__name" font-size="${fs.toFixed(2)}" text-anchor="middle" dominant-baseline="central"`;
    const mx = b.x + b.w / 2, my = b.y + b.h / 2;
    out.push(up ? `<text transform="translate(${n2(mx)} ${n2(my)}) rotate(-90)" ${at}>${esc(t)}</text>` : `<text x="${n2(mx)}" y="${n2(my)}" ${at}>${esc(t)}</text>`);
  }

  // overall dimensions
  const dfs = Math.max(0.9, m);
  out.push(dimLine(0, -2.6, W, -2.6, ftIn(W), 'above', dfs));
  out.push(dimLine(-2.6, 0, -2.6, D, ftIn(D), 'left', dfs));
  out.push('</svg>');
  return { svg: out.join(''), lost, m, pad, want };
}

function openingSVG(o: Opening, W: number, D: number): string {
  const t = T + 0.04, a = n2(o.at - o.w / 2);
  let x = 0, y = 0, w = 0, h = 0, horiz = true;
  if (o.side === 's') { x = a; y = D - t / 2; w = o.w; h = t; }
  if (o.side === 'n') { x = a; y = -t / 2; w = o.w; h = t; }
  if (o.side === 'e') { x = W - t / 2; y = a; w = t; h = o.w; horiz = false; }
  if (o.side === 'w') { x = -t / 2; y = a; w = t; h = o.w; horiz = false; }
  x = n2(x); y = n2(y); w = n2(w); h = n2(h);
  let s = `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#fbfaf7"/>`;
  if (o.kind === 'window' || o.kind === 'slider') {
    if (horiz) s += `<line x1="${x}" y1="${n2(y + h / 2)}" x2="${n2(x + w)}" y2="${n2(y + h / 2)}" stroke="#2b2926" stroke-width="0.08"/><line x1="${x}" y1="${y}" x2="${x}" y2="${n2(y + h)}" stroke="#2b2926" stroke-width="0.12"/><line x1="${n2(x + w)}" y1="${y}" x2="${n2(x + w)}" y2="${n2(y + h)}" stroke="#2b2926" stroke-width="0.12"/>`;
    else s += `<line x1="${n2(x + w / 2)}" y1="${y}" x2="${n2(x + w / 2)}" y2="${n2(y + h)}" stroke="#2b2926" stroke-width="0.08"/><line x1="${x}" y1="${y}" x2="${n2(x + w)}" y2="${y}" stroke="#2b2926" stroke-width="0.12"/><line x1="${x}" y1="${n2(y + h)}" x2="${n2(x + w)}" y2="${n2(y + h)}" stroke="#2b2926" stroke-width="0.12"/>`;
  }
  if (o.kind === 'door') {
    const r = o.w;
    if (o.side === 's') s += `<path d="M${a} ${D} L${a} ${n2(D - r)} A${r} ${r} 0 0 1 ${n2(a + r)} ${D}" fill="none" stroke="#e8650d" stroke-width="0.1"/>`;
    if (o.side === 'w') s += `<path d="M0 ${n2(a + r)} L${r} ${n2(a + r)} A${r} ${r} 0 0 0 0 ${a}" fill="none" stroke="#e8650d" stroke-width="0.1"/>`;
    if (o.side === 'e') s += `<path d="M${W} ${n2(a + r)} L${n2(W - r)} ${n2(a + r)} A${r} ${r} 0 0 1 ${W} ${a}" fill="none" stroke="#e8650d" stroke-width="0.1"/>`;
  }
  if (o.kind === 'garage') s += `<line x1="${x}" y1="${n2(y + h / 2)}" x2="${n2(x + w)}" y2="${n2(y + h / 2)}" stroke="#2b2926" stroke-width="0.1" stroke-dasharray="0.5 0.4"/>`;
  return s;
}

/** A horizontal or vertical dimension line, its text (font fs) on `side`, gap + fs/2 off the line. */
function dimLine(x1: number, y1: number, x2: number, y2: number, text: string, side: 'above' | 'below' | 'left' | 'right', fs: number, tick = 0.6, gap = 0.45): string {
  const vertical = x1 === x2, off = gap + fs / 2;
  let s = `<g data-part="dimension-${side}" class="st-plan__dimline"><line x1="${n2(x1)}" y1="${n2(y1)}" x2="${n2(x2)}" y2="${n2(y2)}"/>`;
  if (vertical) {
    s += `<line x1="${n2(x1 - tick)}" y1="${n2(y1)}" x2="${n2(x1 + tick)}" y2="${n2(y1)}"/><line x1="${n2(x2 - tick)}" y1="${n2(y2)}" x2="${n2(x2 + tick)}" y2="${n2(y2)}"/>`;
    s += `<text transform="translate(${n2(side === 'left' ? x1 - off : x1 + off)} ${n2((y1 + y2) / 2)}) rotate(-90)" font-size="${fs.toFixed(2)}" text-anchor="middle" dominant-baseline="central">${text}</text>`;
  } else {
    s += `<line x1="${n2(x1)}" y1="${n2(y1 - tick)}" x2="${n2(x1)}" y2="${n2(y1 + tick)}"/><line x1="${n2(x2)}" y1="${n2(y2 - tick)}" x2="${n2(x2)}" y2="${n2(y2 + tick)}"/>`;
    s += `<text x="${n2((x1 + x2) / 2)}" y="${n2(side === 'above' ? y1 - off : y1 + off)}" font-size="${fs.toFixed(2)}" text-anchor="middle" dominant-baseline="central">${text}</text>`;
  }
  return s + '</g>';
}

function planSimple(level: Level, fit?: Fit | null): string {
  const { W, D } = level.size;
  const garage = level.kind === 'garage';
  const { pad, m } = margin(5, 2.6, 0.45, 0.9, (p) => minFt(pxPerFt(W + p * 2, D + p * 2, fit)));
  const out = [`<svg class="st-plan__svg" viewBox="${-pad} ${-pad} ${n2(W + pad * 2)} ${n2(D + pad * 2)}" role="img" aria-label="${garage ? 'Garage' : 'House'} plan">`];
  out.push(`<rect x="0" y="0" width="${W}" height="${D}" fill="#f1eee8"/>`);
  if (garage) {
    for (const it of furnishGarage(W, D)) if (it.plan) out.push(`<rect x="${n2(it.x)}" y="${n2(it.z)}" width="${n2(it.w)}" height="${n2(it.d)}" rx="${it.label === 'car' ? 1.6 : 0.2}" fill="#fff" stroke="#b9b1a4" stroke-width="0.09"/>`);
  }
  out.push(`<rect x="0" y="0" width="${W}" height="${D}" fill="none" stroke="#1d1b19" stroke-width="${T}"/>`);
  if (garage) for (const o of openingsGarage(W, D)) out.push(openingSVG(o, W, D));
  // (in the garage the label sits between the back shelf and the cars, as far as there is room)
  const fs = Math.max(1.05, m), name = namesFor(garage ? 'Two-car garage' : 'Your house').find((n) => tw(n, fs) <= W - 1);
  if (name) out.push(`<text x="${n2(W / 2)}" y="${garage ? n2(Math.max(2.4 + fs / 2, (2.3 + D - 16.3) / 2)) : n2(D / 2)}" class="st-plan__name" font-size="${fs.toFixed(2)}" text-anchor="middle" dominant-baseline="central">${name}</text>`);
  const dfs = Math.max(0.9, m);
  out.push(dimLine(0, -2.6, W, -2.6, ftIn(W), 'above', dfs));
  out.push(dimLine(-2.6, 0, -2.6, D, ftIn(D), 'left', dfs));
  out.push('</svg>');
  return out.join('');
}

/**
 * Site plan for two ADUs / SB 9. A lot is deep and narrow: where the box is wider than tall the
 * plan is turned a quarter, the street on the right, and drawn larger. Text stays upright.
 */
export function sitePlanSVG(P: Project, fit?: Fit | null): string {
  const { lot } = P, W = lot.W, D = lot.D;
  const bottom = 16;
  // (the margin holds the dimensions: on the top and the left, or turned, the left and the bottom)
  let side = false;
  const { pad, m } = margin(12, 4.5, 0.9, 3, (p) => {
    const kUp = pxPerFt(W + p * 2, D + p + bottom, fit), kSide = pxPerFt(D + p + bottom, W + p * 2, fit);
    side = !!fit && kSide > kUp * 1.05;
    return minFt(side ? kSide : kUp);
  });
  const vw = W + pad * 2, vh = D + pad + bottom;
  // lot coordinates (x across the lot, z from the back fence to the street) → the drawing's
  const R = (x: number, z: number, w: number, d: number): Box => (side ? { x: z, y: W - x - w, w: d, h: w } : { x, y: z, w, h: d });
  const Pt = (x: number, z: number) => (side ? [z, W - x] : [x, z]).map(n2).join(' ');
  const o: string[] = [];
  o.push(`<svg class="st-plan__svg st-plan__svg--site" viewBox="${-pad} ${-pad} ${n2(side ? vh : vw)} ${n2(side ? vw : vh)}" role="img" aria-label="Site plan, lot ${Math.round(W)} by ${Math.round(D)} feet">`);
  const rect = (b: Box, attrs: string) => o.push(`<rect x="${n2(b.x)}" y="${n2(b.y)}" width="${n2(b.w)}" height="${n2(b.h)}" ${attrs}/>`);
  /** the boxes of the texts drawn so far (and of the dimension lines), which later texts keep off */
  const taken: Box[] = [];
  /** draws a text (middle at x, y; `up`: turned) and notes its box; `w` is its width */
  const text = (x: number, y: number, t: string, cls: string, fs: number, anchor = 'middle', up = false, w = tw(t, fs)) => {
    o.push(`<text ${up ? `transform="translate(${n2(x)} ${n2(y)}) rotate(-90)"` : `x="${n2(x)}" y="${n2(y)}"`} class="${cls}" font-size="${fs.toFixed(2)}" text-anchor="${anchor}" dominant-baseline="central">${esc(t)}</text>`);
    const x0 = anchor === 'middle' ? -w / 2 : anchor === 'end' ? -w : 0, h = fs * EM;
    taken.push(up ? { x: x - h / 2, y: y - x0 - w, w: h, h: w } : { x: x + x0, y: y - h / 2, w, h });
  };

  // street and sidewalk
  rect(R(-pad, D + 1, vw, 3.2), 'fill="#e4e1da"');
  rect(R(-pad, D + 4.2, vw, bottom - 4.2), 'fill="#cfccc5"');
  const sfs = Math.max(3.2, m);
  // (spaced out by 0.15em a letter)
  if (sfs <= (bottom - 4.2) * 0.8) { const c = R(W / 2, D + 10.1, 0, 0); text(c.x, c.y, 'STREET', 'st-site__street', sfs, 'middle', side, tw('STREET', sfs) + 0.9 * sfs); }
  // overall dimensions (drawn last, over everything): what their lines and texts cover
  const dfs = Math.max(3, m);
  const dims: [number, number, number, number, string, 'above' | 'left' | 'below'][] = side
    ? [[-4.5, 0, -4.5, W, ftIn(W), 'left'], [0, W + 4.5, D, W + 4.5, ftIn(D), 'below']]
    : [[0, -4.5, W, -4.5, ftIn(W), 'above'], [-4.5, 0, -4.5, D, ftIn(D), 'left']];
  for (const [x1, y1, x2, y2, t, at] of dims) {
    const tl = tw(t, dfs), th = dfs * EM, off = 0.9 + dfs / 2;
    if (x1 === x2) taken.push({ x: x1 - 1.8, y: y1, w: 3.6, h: y2 - y1 }, { x: x1 - off - th / 2, y: (y1 + y2) / 2 - tl / 2, w: th, h: tl });
    else taken.push({ x: x1, y: y1 - 1.8, w: x2 - x1, h: 3.6 }, { x: (x1 + x2) / 2 - tl / 2, y: (at === 'above' ? y1 - off : y1 + off) - th / 2, w: tl, h: th });
  }
  // lot and setbacks
  rect(R(0, 0, W, D), 'fill="#e6ebdc" stroke="#4b4740" stroke-width="0.4"');
  o.push(`<path d="M${Pt(LOT.side, D - LOT.front)} L${Pt(LOT.side, LOT.rear)} L${Pt(W - LOT.side, LOT.rear)} L${Pt(W - LOT.side, D - LOT.front)}" fill="none" stroke="#9aa08e" stroke-width="0.18" stroke-dasharray="0.9 0.6"/>`);
  // driveways / access easement (its note runs along it)
  for (const d of P.drives) {
    const b = R(d.x, d.z, d.w, d.d);
    rect(b, 'fill="#d9d5cd"');
    if (d.kind !== 'access') continue;
    const fs = Math.max(2.3, m), t = ['Access to lot 2', 'Access'].find((x) => tw(x, fs) <= d.d - 2 && fs <= d.w * 0.7);
    if (t) text(b.x + b.w / 2, b.y + b.h / 2, t, 'st-site__note', fs, 'middle', !side);
  }
  // SB 9 split line
  if (P.splitZ != null) o.push(`<path d="M${Pt(0, P.splitZ)} L${Pt(W, P.splitZ)}" stroke="#ff6e00" stroke-width="0.55" stroke-dasharray="1.6 0.9"/>`);
  // buildings: the longest name that fits, on one line, else on two ("House" / "+ JADU"), and
  // the line under it where there is room
  const boxes: Box[] = [];
  /** buildings too small on screen for their name: named beside them, after all are drawn */
  const outside: { b: Box; name: string }[] = [];
  /** the height of n lines' box at font f */
  const hOf = (n: number, f: number) => f * (EM + (n - 1) * LH);
  const forms = (name: string) => { const names = namesFor(name); return [...names.map((t) => [t]), ...names.map(stack).filter((l): l is string[] => !!l)]; };
  const bld = (x: number, z: number, w: number, d: number, fill: string, stroke: string, name: string, subs: string[]) => {
    const b = R(x, z, w, d), room = b.w - 2, tall = b.h - 1;
    boxes.push(b);
    rect(b, `fill="${fill}" stroke="${stroke}" stroke-width="0.5"`);
    const fit = forms(name).filter((l) => Math.max(...l.map((t) => tw(t, m))) <= room && hOf(l.length, m) <= tall);
    if (!fit.length) { outside.push({ b, name }); return; }
    // (as large as the building lets it be, up to 4.2 ft; the longest name, unless a shorter one
    // is a good deal larger)
    const size = (l: string[]) => {
      const f = Math.max(m, Math.min(4.2, room / Math.max(...l.map((t) => tw(t, 1)))));
      return hOf(l.length, f) > tall ? Math.max(m, tall / hOf(l.length, 1)) : f;
    };
    const big = Math.max(...fit.map(size)), lines = fit.find((l) => size(l) >= big * 0.75)!, fs = size(lines);
    const NH = hOf(lines.length, fs);
    let st = '', ss = 0;
    for (const t of subs) {
      const f = Math.max(m, Math.min(2.6, room / tw(t, 1)));
      if (tw(t, f) <= room && NH + fs * 0.2 + f * EM <= tall) { st = t; ss = f; break; }
    }
    const H = st ? NH + fs * 0.2 + ss * EM : NH, top = b.y + b.h / 2 - H / 2;
    o.push(linesSVG(b.x + b.w / 2, top + fs * EM / 2, lines, fs, `class="st-site__name" font-size="${fs.toFixed(2)}" text-anchor="middle" dominant-baseline="central"`));
    if (st) text(b.x + b.w / 2, top + H - ss * EM / 2, st, 'st-site__sub', ss);
  };
  for (const h of P.existing) bld(h.x, h.z, h.W, h.D, '#d9d3c7', '#7b7468', h.jadu ? 'Existing house + JADU' : h.name, []);
  for (const u of P.units) {
    const area = `${u.st.sqft.toLocaleString('en-US')} sq ft`, rooms = `${area} · ${u.st.beds ? `${u.st.beds} bed` : 'studio'}`;
    bld(u.x, u.z, u.W, u.D, '#ffffff', '#1d1b19', u.name, u.levels.length > 1 ? [`${rooms} · 2 stories`, rooms, area] : [rooms, area]);
  }
  const free = (b: Box) => !boxes.some((q) => hit(b, q)) && !taken.some((q) => hit(b, q));
  // a name beside its building, at the smallest size, as near as it goes, with a leader to it
  const [VW, VH] = side ? [vh, vw] : [vw, vh];
  for (const { b, name } of outside) {
    const cx = b.x + b.w / 2, cy = b.y + b.h / 2;
    type Spot = { box: Box; lines: string[]; d: number };
    let best = null as Spot | null;
    // (off the buildings if it goes, else only off the other texts)
    for (const loose of [false, true]) {
      for (const lines of forms(name)) {
        const w = Math.max(...lines.map((t) => tw(t, m))) + 0.6, h = hOf(lines.length, m) + 0.2;
        for (let i = -12; i <= 12; i++) {
          const along = i * Math.max(1.5, h / 3);
          for (const q of [
            { x: cx + along - w / 2, y: b.y - 0.8 - h }, { x: cx + along - w / 2, y: b.y + b.h + 0.8 },
            { x: b.x - 0.8 - w, y: cy + along - h / 2 }, { x: b.x + b.w + 0.8, y: cy + along - h / 2 },
          ]) {
            const box = { x: q.x, y: q.y, w, h };
            if (box.x < -pad + 0.3 || box.y < -pad + 0.3 || box.x + w > VW - pad - 0.3 || box.y + h > VH - pad - 0.3) continue;
            if (loose ? taken.some((t) => hit(box, t)) : !free(box)) continue;
            const d = Math.hypot(box.x + w / 2 - cx, box.y + h / 2 - cy);
            if (!best || d < best.d - 1e-6) best = { box, lines, d };
          }
        }
        if (best) break;
      }
      if (best) break;
    }
    if (!best) continue;
    const { box: q, lines } = best;
    taken.push(q);
    const ex = Math.max(q.x, Math.min(q.x + q.w, cx)), ey = Math.max(q.y, Math.min(q.y + q.h, cy));
    o.push(`<path class="st-plan__lead" d="M${n2(cx)} ${n2(cy)} L${n2(ex)} ${n2(ey)}"/><circle class="st-plan__dot" cx="${n2(cx)}" cy="${n2(cy)}" r="${n2(Math.max(0.5, m * 0.09))}"/>`);
    o.push(linesSVG(q.x + q.w / 2, q.y + 0.1 + m * EM / 2, lines, m, `class="st-site__name" font-size="${m.toFixed(2)}" text-anchor="middle" dominant-baseline="central"`));
  }
  // SB 9 lot names, on both sides of the split line, by the lot's left edge (the bottom, turned),
  // or further along the line: off the buildings where they can be (else on a halo over one),
  // and always off the other texts
  if (P.splitZ != null && P.lots) {
    const fs = Math.max(3.2, m);
    P.lots.forEach((l, i) => {
      const back = i === 1, avail = side ? (back ? P.splitZ! : D - P.splitZ!) - 0.4 * fs - 1 : W - 2.8;
      // turned: to the left of the line for the back lot, to the right for the front one
      const gap = 0.4 * fs, x = side ? (back ? P.splitZ! - gap : P.splitZ! + gap) : 1.4, anchor = side && back ? 'end' : 'start';
      const y = side ? W - 1.2 - fs / 2 : back ? P.splitZ! - gap - fs / 2 : P.splitZ! + gap + fs / 2;
      const box = (t: string, dx: number, dy: number) => { const w = tw(t, fs); return { x: (anchor === 'end' ? x - w : x) + dx, y: y + dy - fs * EM / 2, w, h: fs * EM }; };
      const fits = [`${l.name} · ${l.area.toLocaleString('en-US')} sq ft`, l.name].filter((t) => tw(t, fs) <= avail);
      const moves: [number, number][] = [];
      for (let k = 0; k < 40; k++) {
        if (side) { if (y - k * 2 - fs * EM / 2 >= 0.5) moves.push([0, -k * 2]); } else if (x + k * 2 + tw(fits[fits.length - 1] || '', fs) <= W - 1.4) moves.push([k * 2, 0]);
      }
      let pick: [string, number, number] | null = null;
      // (the nearest spot first; at each, the full line, else the name)
      for (const ok of [free, (b: Box) => !taken.some((q) => hit(b, q))]) {
        for (const [dx, dy] of moves) for (const t of fits) if (!pick && ok(box(t, dx, dy))) pick = [t, dx, dy];
        if (pick) break;
      }
      if (pick) text(x + pick[1], y + pick[2], pick[0], 'st-site__lot', fs, anchor);
    });
  }
  // the setback note: in the back corner, or by the front setback, where no building is
  const nfs = Math.max(2.3, m), note = LEGAL_NOTES.setbacks, nw = tw(note, nfs);
  const spots = side
    ? [[LOT.rear + 0.8, W - LOT.side - 0.8 - nfs / 2], [D - LOT.front + 1, W - LOT.side - 0.8 - nfs / 2], [LOT.rear + 0.8, LOT.side + 0.8 + nfs / 2]]
    : [[LOT.side + 0.8, LOT.rear + 1 + nfs / 2], [LOT.side + 0.8, D - LOT.front + 1 + nfs / 2]];
  const lotBox = side ? { x: 0, y: 0, w: D, h: W } : { x: 0, y: 0, w: W, h: D };
  for (const [x, y] of spots) {
    const b = { x, y: y - nfs / 2, w: nw, h: nfs };
    if (b.x + b.w > lotBox.w - 0.5 || b.y < 0.5 || b.y + b.h > lotBox.h - 0.5 || !free(b)) continue;
    text(x, y, note, 'st-site__note', nfs, 'start');
    break;
  }
  for (const [x1, y1, x2, y2, t, at] of dims) o.push(dimLine(x1, y1, x2, y2, t, at, dfs, 1.8, 0.9));
  o.push('</svg>');
  return o.join('');
}
