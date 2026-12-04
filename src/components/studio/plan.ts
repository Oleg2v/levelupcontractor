/**
 * ADU Studio: the floor plan and the site plan, as SVG strings drawn from the same layout as
 * the 3D model. Units are feet (1 SVG unit = 1 ft), so font sizes are in feet too: given the box
 * the drawing is fitted into, they are set so that no text is smaller than MIN_PX on screen. A
 * label that does not fit at that size loses its dimensions first, then takes a shorter name,
 * and is left out only when even that does not fit.
 *
 * Pure string building: no DOM, no three.js. Only the full studio loads this.
 */
import type { State } from './data';
import { LEGAL_NOTES } from './rules-notes';
import type { FloorLayout, Room } from './layout';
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
  'Primary bedroom': ['Primary', 'Bed'], Bedroom: ['Bed'], 'Primary bath': ['Bath'], 'Powder room': ['Powder', 'WC'],
  Laundry: ['W/D'], 'Living + sleeping': ['Living'], 'Two-car garage': ['Garage'], 'Your house': ['House'],
  'Existing house': ['House'], 'Existing house + JADU': ['House + JADU', 'House'], 'New home': ['Home'], 'Lot 1 ADU': ['ADU'], 'Lot 2 ADU': ['ADU'],
};
const namesFor = (n: string): string[] => {
  const m = /^(Bedroom|Bath) (\d)$/.exec(n);
  return m ? [n, m[1] === 'Bedroom' ? `Bed ${m[2]}` : 'Bath'] : [n, ...(SHORT[n] || [])];
};
const hit = (a: Box, b: Box) => Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > 0.05 && Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > 0.05;
const overlap = (a: Box, b: Box) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));

export function planSVG(level: Level, s: State, fit?: Fit | null): string {
  if (level.kind === 'garage' || level.kind === 'house' || !level.lay) return planSimple(level, fit);
  const lay: FloorLayout = level.lay, { W, D } = lay;
  const pad = 5;
  /** the smallest font, ft */
  const m = MIN_PX / pxPerFt(W + pad * 2, D + pad * 2, fit);
  const out: string[] = [];
  /** what a label must stay off: door swings and the furniture */
  const swings: Box[] = [], things: Box[] = [];
  out.push(`<svg class="st-plan__svg" viewBox="${-pad} ${-pad} ${n2(W + pad * 2)} ${n2(D + pad * 2)}" role="img" aria-label="Floor plan, ${Math.round(W)} by ${Math.round(D)} feet">`);
  out.push(`<rect x="0" y="0" width="${W}" height="${D}" fill="#fbfaf7"/>`);
  for (const r of lay.rooms) out.push(`<rect x="${r.x}" y="${r.z}" width="${r.w}" height="${r.d}" fill="${FILL[r.kind] || '#f7f5f1'}"/>`);
  if (lay.hall) out.push(`<rect x="${lay.hall.x}" y="${lay.hall.z}" width="${lay.hall.w}" height="${lay.hall.d}" fill="${FILL.hall}"/>`);

  // furniture
  for (const it of furnishFloor(lay, s, { entry: level.entry, shared: level.shared })) {
    if (!it.plan) continue;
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
  }

  // interior walls
  for (const w of lay.walls) {
    const [x1, y1, x2, y2] = w.axis === 'h' ? [w.a, w.c, w.b, w.c] : [w.c, w.a, w.c, w.b];
    out.push(`<line x1="${n2(x1)}" y1="${n2(y1)}" x2="${n2(x2)}" y2="${n2(y2)}" stroke="#2b2926" stroke-width="0.38" stroke-linecap="square"/>`);
  }
  // door swings
  for (const d of lay.doors) {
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
  }
  // outside walls + openings
  out.push(`<rect x="0" y="0" width="${W}" height="${D}" fill="none" stroke="#1d1b19" stroke-width="${T}"/>`);
  for (const o of openingsFor(lay, s, level.entry, level.shared)) {
    out.push(openingSVG(o, W, D));
    if (o.kind === 'door') {
      const a = o.at - o.w / 2, r = o.w;
      swings.push(o.side === 's' ? { x: a, y: D - r, w: r, h: r } : o.side === 'w' ? { x: 0, y: a, w: r, h: r } : { x: W - r, y: a, w: r, h: r });
    }
  }

  // Labels. Font sizes shrink to fit narrow rooms, down to the smallest size (m). A label never
  // sits on a door swing, and it stays off the furniture where the room has a free spot: several
  // spots are tried, the preferred one first; then the label without its dimensions, then the
  // shorter names.
  const placed: Box[] = [];
  const label = (bounds: Box, spots: [number, number][], name: string, dim: string, big: boolean) => {
    const room = bounds.w - 0.7, droom = bounds.w - 0.6;
    const variants: { name: string; dim: boolean }[] = [];
    namesFor(name).forEach((n, i) => {
      if (tw(n, m) > room) return;
      if (i === 0 && dim && tw(dim, m, false) <= droom) variants.push({ name: n, dim: true });
      variants.push({ name: n, dim: false });
    });
    let best: { x: number; y: number; name: string; dim: boolean; fs: number; dfs: number; H: number; box: Box; cost: number; over: number } | null = null;
    for (let vi = 0; vi < variants.length; vi++) {
      const v = variants[vi];
      const fs = Math.max(m, Math.min(big ? 1.05 : 0.78, room / tw(v.name, 1)));
      const dfs = v.dim ? Math.max(m, Math.min(0.72, droom / tw(dim, 1, false))) : 0;
      const H = v.dim ? fs * 1.3 + dfs : fs;
      const w = Math.max(tw(v.name, fs), v.dim ? tw(dim, dfs, false) : 0) + 0.3;
      for (const [x, y] of spots) {
        const b = { x: x - w / 2, y: y - H / 2 - 0.1, w, h: H + 0.2 };
        if (!(b.x >= bounds.x + 0.15 && b.x + b.w <= bounds.x + bounds.w - 0.15 && b.y >= bounds.y + 0.2 && b.y + b.h <= bounds.y + bounds.h - 0.2)) continue;
        if (swings.some((q) => hit(b, q)) || placed.some((q) => hit(b, q))) continue;
        const over = things.reduce((a, q) => a + overlap(b, q), 0), cost = over + vi * 0.01;
        if (!best || cost < best.cost - 1e-6) best = { x, y, name: v.name, dim: v.dim, fs, dfs, H, box: b, cost, over };
        if (over === 0) break;
      }
      if (best && best.over < 0.02) break;
    }
    if (!best) return;
    placed.push(best.box);
    const top = best.y - best.H / 2;
    out.push(`<text x="${n2(best.x)}" y="${n2(top + best.fs / 2)}" class="st-plan__name" font-size="${best.fs.toFixed(2)}" text-anchor="middle" dominant-baseline="central">${esc(best.name)}</text>`);
    if (best.dim) out.push(`<text x="${n2(best.x)}" y="${n2(top + best.H - best.dfs / 2)}" class="st-plan__dim" font-size="${best.dfs.toFixed(2)}" text-anchor="middle" dominant-baseline="central">${dim}</text>`);
  };
  /** the preferred spot, then a grid over the room, nearest to the preferred spot first */
  const spotsIn = (b: Box, px: number, py: number): [number, number][] => {
    const pts: [number, number][] = [];
    for (let i = 1; i < 8; i++) for (let j = 1; j < 10; j++) pts.push([b.x + b.w * i / 8, b.y + b.h * j / 10]);
    pts.sort((p, q) => Math.hypot(p[0] - px, p[1] - py) - Math.hypot(q[0] - px, q[1] - py));
    return [[px, py], ...pts];
  };
  for (const r of lay.rooms as Room[]) {
    if (r.w < 3.2 || r.d < 3) continue;
    const big = r.kind === 'bed';
    const dim = (r.w >= 6 && r.d >= 5.5) ? `${ftIn(r.w)} × ${ftIn(r.d)}` : '';
    const name = r.kind === 'wic' ? 'WIC' : r.name;
    if ((r.kind === 'closet' || r.kind === 'wic') && r.w * r.d < 26) continue;
    // bedrooms label toward the door side, away from the bed
    const cy = r.kind === 'bed' ? (r.back === 'n' ? r.z + r.d - 2.2 : r.z + 2.4) : r.z + r.d / 2;
    const b = { x: r.x, y: r.z, w: r.w, h: r.d };
    label(b, spotsIn(b, r.x + r.w / 2, cy), name, dim, big);
  }
  const pub = { x: 0, y: 0, w: lay.Wpub, h: D };
  for (const z of zoneLabels(lay)) label(pub, [[z.x, z.z], [z.x, z.z - 1.2], [z.x, z.z + 1.2], [z.x - 1.5, z.z], [z.x + 1.5, z.z], [z.x, z.z - 2.4], [z.x, z.z + 2.4], [z.x - 3, z.z], [z.x + 3, z.z]], z.name, '', true);

  // overall dimensions
  const dfs = Math.max(0.9, m);
  out.push(dimLine(0, -2.6, W, -2.6, ftIn(W), 'above', dfs));
  out.push(dimLine(-2.6, 0, -2.6, D, ftIn(D), 'left', dfs));
  out.push('</svg>');
  return out.join('');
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
  let s = `<g class="st-plan__dimline"><line x1="${n2(x1)}" y1="${n2(y1)}" x2="${n2(x2)}" y2="${n2(y2)}"/>`;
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
  const { W, D } = level.size, pad = 5;
  const garage = level.kind === 'garage';
  const m = MIN_PX / pxPerFt(W + pad * 2, D + pad * 2, fit);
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
  const pad = 12, bottom = 16;
  const vw = W + pad * 2, vh = D + pad + bottom;
  const kUp = pxPerFt(vw, vh, fit), kSide = pxPerFt(vh, vw, fit);
  const side = !!fit && kSide > kUp * 1.05;
  const m = MIN_PX / (side ? kSide : kUp);
  // lot coordinates (x across the lot, z from the back fence to the street) → the drawing's
  const R = (x: number, z: number, w: number, d: number): Box => (side ? { x: z, y: W - x - w, w: d, h: w } : { x, y: z, w, h: d });
  const Pt = (x: number, z: number) => (side ? [z, W - x] : [x, z]).map(n2).join(' ');
  const o: string[] = [];
  o.push(`<svg class="st-plan__svg st-plan__svg--site" viewBox="${-pad} ${-pad} ${n2(side ? vh : vw)} ${n2(side ? vw : vh)}" role="img" aria-label="Site plan, lot ${Math.round(W)} by ${Math.round(D)} feet">`);
  const rect = (b: Box, attrs: string) => o.push(`<rect x="${n2(b.x)}" y="${n2(b.y)}" width="${n2(b.w)}" height="${n2(b.h)}" ${attrs}/>`);
  const text = (x: number, y: number, t: string, cls: string, fs: number, anchor = 'middle', up = false) =>
    o.push(`<text ${up ? `transform="translate(${n2(x)} ${n2(y)}) rotate(-90)"` : `x="${n2(x)}" y="${n2(y)}"`} class="${cls}" font-size="${fs.toFixed(2)}" text-anchor="${anchor}" dominant-baseline="central">${esc(t)}</text>`);

  // street and sidewalk
  rect(R(-pad, D + 1, vw, 3.2), 'fill="#e4e1da"');
  rect(R(-pad, D + 4.2, vw, bottom - 4.2), 'fill="#cfccc5"');
  const sfs = Math.max(3.2, m);
  if (sfs <= (bottom - 4.2) * 0.8) { const c = R(W / 2, D + 10.1, 0, 0); text(c.x, c.y, 'STREET', 'st-site__street', sfs, 'middle', side); }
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
  // buildings: the longest name that fits, and the line under it where there is room
  const boxes: Box[] = [];
  const bld = (x: number, z: number, w: number, d: number, fill: string, stroke: string, name: string, subs: string[]) => {
    const b = R(x, z, w, d), room = b.w - 2;
    boxes.push(b);
    rect(b, `fill="${fill}" stroke="${stroke}" stroke-width="0.5"`);
    const nm = namesFor(name).find((t) => tw(t, m) <= room && m <= b.h - 1);
    if (!nm) return;
    const fs = Math.max(m, Math.min(4.2, room / tw(nm, 1)));
    let st = '', ss = 0;
    for (const t of subs) {
      const f = Math.max(m, Math.min(2.6, room / tw(t, 1)));
      if (tw(t, f) <= room && fs * 1.35 + f <= b.h - 1) { st = t; ss = f; break; }
    }
    const H = st ? fs * 1.35 + ss : fs, top = b.y + b.h / 2 - H / 2;
    text(b.x + b.w / 2, top + fs / 2, nm, 'st-site__name', fs);
    if (st) text(b.x + b.w / 2, top + H - ss / 2, st, 'st-site__sub', ss);
  };
  for (const h of P.existing) bld(h.x, h.z, h.W, h.D, '#d9d3c7', '#7b7468', h.jadu ? 'Existing house + JADU' : h.name, []);
  for (const u of P.units) {
    const area = `${u.st.sqft.toLocaleString('en-US')} sq ft`, rooms = `${area} · ${u.st.beds ? `${u.st.beds} bed` : 'studio'}`;
    bld(u.x, u.z, u.W, u.D, '#ffffff', '#1d1b19', u.name, u.levels.length > 1 ? [`${rooms} · 2 stories`, rooms, area] : [rooms, area]);
  }
  // SB 9 lot names, on both sides of the split line, by the lot's left edge (the bottom, turned)
  /** text boxes already placed (the lot names), which the setback note keeps off as well */
  const taken: Box[] = [];
  const free = (b: Box) => !boxes.some((q) => hit(b, q)) && !taken.some((q) => hit(b, q));
  if (P.splitZ != null && P.lots) {
    const fs = Math.max(3.2, m);
    P.lots.forEach((l, i) => {
      const back = i === 1, avail = side ? (back ? P.splitZ! : D - P.splitZ!) - 0.4 * fs - 1 : W - 2.8;
      // turned: to the left of the line for the back lot, to the right for the front one
      const gap = 0.4 * fs, x = side ? (back ? P.splitZ! - gap : P.splitZ! + gap) : 1.4, anchor = side && back ? 'end' : 'start';
      const y = side ? W - 1.2 - fs / 2 : back ? P.splitZ! - gap - fs / 2 : P.splitZ! + gap + fs / 2;
      const box = (t: string) => { const w = tw(t, fs) + 0.6; return { x: anchor === 'end' ? x - w : x, y: y - fs / 2, w, h: fs }; };
      // the full line where it stays off the buildings, else the lot's name (on a halo: its 0.6 ft
      // stroke counts in the width)
      const fits = [`${l.name} · ${l.area.toLocaleString('en-US')} sq ft`, l.name].filter((t) => tw(t, fs) + 0.6 <= avail);
      const t = fits.find((c) => free(box(c))) || fits[fits.length - 1];
      if (t) { text(x, y, t, 'st-site__lot', fs, anchor); taken.push(box(t)); }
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
  // overall dimensions
  const dfs = Math.max(3, m);
  if (side) {
    o.push(dimLine(-4.5, 0, -4.5, W, ftIn(W), 'left', dfs, 1.8, 0.9));
    o.push(dimLine(0, W + 4.5, D, W + 4.5, ftIn(D), 'below', dfs, 1.8, 0.9));
  } else {
    o.push(dimLine(0, -4.5, W, -4.5, ftIn(W), 'above', dfs, 1.8, 0.9));
    o.push(dimLine(-4.5, 0, -4.5, D, ftIn(D), 'left', dfs, 1.8, 0.9));
  }
  o.push('</svg>');
  return o.join('');
}
