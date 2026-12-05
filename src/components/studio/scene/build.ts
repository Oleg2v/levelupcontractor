/**
 * ADU Studio: the model of one building and its lot, written into a Builder. Walls, windows and
 * doors, roofs, the main house, porch, deck, stairs and planting. Units are feet.
 *
 * This is the part every view needs. The cutaway's furniture and the multi-home lots are only
 * in the full studio: they plug in through `InsideKit` and ./multi.ts.
 */
import type { State } from '../data';
import type { FloorLayout, Side, Solution } from '../layout';
import { clamp, roomKey } from '../layout';
import { FLOOR_H, SLAB, levelsFor, openingsFor, openingsGarage, openingsHouse, type Level, type Opening } from '../openings';
import type { Bounds, Builder, DecorationKind } from './batch';
import { bathUnit, doorStyle, type DoorStyle } from './materials';

export const WALL_H = 9;
/** Outside wall thickness */
export const T = 0.45;
/** Where the cutaway slices the walls */
export const CUT_H = 4.2;
const SIDES: Side[] = ['n', 's', 'e', 'w'];

/** What the full studio adds to a cut-open floor. */
export interface InsideKit {
  level(c: Ctx, lv: Level, s: State): void;
  garage(c: Ctx, W: number, D: number, y: number): void;
  /** Room labels of a cut floor; (ox, oz) is the building's corner. */
  labels(c: Ctx, lv: Level, ox: number, oz: number, home?: string): void;
}
export interface Ctx { b: Builder; door: DoorStyle; bathUnit: number; kit: InsideKit | null }
/**
 * How to frame what was built: the point the camera turns about and how much it must show. `box`
 * is what must be in view (the Builder's `bounds`): with it, and the stage told what covers the
 * canvas, the camera fits that box into the clear part of the view.
 */
export interface Framing { cx: number; cz: number; span: number; targetY: number; inside: boolean; box?: Bounds }

export const ctxFor = (b: Builder, s: State, kit: InsideKit | null = null): Ctx => ({ b, door: doorStyle(s), bathUnit: bathUnit(s), kit });
export const houseW = (W: number) => Math.max(26, 44 - W * 0.5);

/** Slice the wall at each jamb, then fill only the solid vertical intervals. An interval is
 * named for the openings bounding it, so its ends follow those jambs during a size morph. */
function wall(b: Builder, side: Side, W: number, D: number, y: number, h: number, out: string, openings: Opening[]) {
  const alongX = side === 'n' || side === 's', half = T / 2;
  const start = alongX ? -half : half, end = alongX ? W + half : D - half;
  const holes = openings.filter((o) => o.side === side && o.sill < h && o.w > 0);
  const edges = [{ at: start, key: 'start' }, { at: end, key: 'end' }];
  for (const o of holes) {
    edges.push({ at: clamp(o.at - o.w / 2, start, end), key: `${o.id}-l` });
    edges.push({ at: clamp(o.at + o.w / 2, start, end), key: `${o.id}-r` });
  }
  edges.sort((a, b) => a.at - b.at);
  for (let i = 1; i < edges.length; i++) {
    const left = edges[i - 1], right = edges[i], len = right.at - left.at;
    if (len < 0.0001) continue;
    const center = (left.at + right.at) / 2;
    const cuts = holes.filter((o) => Math.abs(o.at - center) < o.w / 2).sort((a, b) => a.sill - b.sill);
    const draw = (a: number, width: number, bottom: number, top: number, key: string) => {
      if (top <= bottom) return;
      const cap = top === h ? 'cap' : out;
      const face = [out, out, cap, out, out, out];
      face[{ n: 4, s: 5, w: 0, e: 1 }[side]] = 'wallIn';
      b.part(key, 'deform', () => {
        // The adjacent pier continues the same surface. Internal end faces can still win
        // depth/antialias samples along the shared edge, drawing vertical lines in stucco.
        const faces = alongX ? 0b111100 : 0b001111;
        if (alongX) b.box(a, y + bottom, side === 's' ? D - half : -half, width, top - bottom, T, face, { faces });
        else b.box(side === 'e' ? W - half : -half, y + bottom, a, T, top - bottom, width, face, { faces });
      });
    };
    if (!cuts.length) {
      // Each half-pier belongs to its own jamb. If a neighboring window becomes two,
      // the wall beside the moving door still follows that door throughout the morph.
      draw(left.at, len / 2, 0, h, `after-${left.key}`);
      draw(center, len / 2, 0, h, `before-${right.key}`);
      continue;
    }
    let bottom = 0;
    for (const o of cuts) {
      draw(left.at, len, bottom, o.sill, `${left.key}:${right.key}/sill-${o.id}`);
      bottom = Math.max(bottom, o.sill + o.h);
    }
    draw(left.at, len, bottom, h, `${left.key}:${right.key}/header`);
  }
  // Close only exposed edges: actual jambs and the ends of the long walls at the corners.
  const endFace = (at: number, lo: number, hi: number, positive: boolean, key: string) => {
    const a = positive ? at - T : at;
    b.part(key, 'deform', () => {
      if (alongX) b.box(a, y + lo, side === 's' ? D - half : -half, T, hi - lo, T, out, { faces: positive ? 1 : 2 });
      else b.box(side === 'e' ? W - half : -half, y + lo, a, T, hi - lo, T, out, { faces: positive ? 16 : 32 });
    });
  };
  if (alongX) {
    endFace(start, 0, h, false, 'corner-start');
    endFace(end, 0, h, true, 'corner-end');
  }
  for (const o of holes) {
    for (const sign of [-1, 1]) {
      const at = o.at + sign * o.w / 2;
      const adjacent = holes.filter((other) => other !== o && Math.abs(at + sign * 0.0001 - other.at) < other.w / 2);
      const hi = Math.min(h, o.sill + o.h);
      let lo = o.sill;
      for (const other of adjacent.sort((a, b) => a.sill - b.sill)) {
        if (other.sill > lo) endFace(at, lo, Math.min(hi, other.sill), sign < 0, `jamb-${o.id}-${sign}-${other.id}`);
        lo = Math.max(lo, other.sill + other.h);
      }
      if (hi > lo) endFace(at, lo, hi, sign < 0, `jamb-${o.id}-${sign}`);
    }
  }
}

/** A changed opening pattern replaces a connected elevation. Keeping the jambs and
 * both neighboring wall piers in the same variant prevents a slit between them. */
function elevation(c: Ctx, side: Side, W: number, D: number, y: number, h: number, out: string, all: Opening[], cut: boolean, house = false): void {
  const openings = all.filter((o) => o.side === side);
  const topology = [...openings].sort((a, b) => a.at - b.at).map((o) => [o.id, o.kind, o.w, o.h, o.sill].join(':')).join(',');
  c.b.part(`elevation-${side}:${topology}`, 'deform', () => {
    c.b.part(`${cut ? 'cut-wall' : 'wall'}-${side}`, 'deform', () => wall(c.b, side, W, D, y, h, out, openings));
    if (!cut) for (const o of openings) opening(c, house ? { ...o, style: 'panel' } : o, W, D, y, house);
  });
}

/** One ADU floor. `cut` slices it open for the inside view. */
export function aduLevel(c: Ctx, lv: Level, s: State, cut: boolean): void {
  const { b } = c, lay = lv.lay!, { W, D } = lay, y = lv.y;
  const h = cut ? CUT_H : WALL_H;
  if (lv.i === 0) b.footprint(0, 0, W, D);
  const sOpen: State = { ...s, opts: { ...s.opts, slider: s.opts.slider || (s.opts.deck && lv.i > 0 && lv.entry === 'west') } };
  const openings = openingsFor(lay, sOpen, lv.entry, lv.shared);
  b.part('slab', 'deform', () => b.box(-T / 2, y - (lv.i ? 1 : SLAB), -T / 2, W + T, lv.i ? 1 : SLAB, D + T, 'slab', { cast: lv.i > 0 }));
  for (const side of SIDES) {
    const shared = lv.shared === side;
    elevation(c, side, W, D, y, h, shared ? 'wallIn' : lv.skin === 'house' ? 'house' : side === 's' ? 'accent' : 'siding', openings, cut);
  }
  if (cut && c.kit) {
    b.part('interior', 'deform', () => {
      // floor finish per room, partitions, furniture and the cut openings
      b.box(0, y, 0, W, 0.04, D, 'floor', { cast: false });
      b.push(0, y, 0);
      for (const r of lay.rooms) if (r.kind === 'bath' || r.kind === 'half' || r.kind === 'laundry') {
        b.part('finish-' + roomKey(r.name, r.kind), 'deform', () => b.box(r.x, 0.01, r.z, r.w, 0.04, r.d, 'bathFloor', { cast: false, unit: c.bathUnit }));
      }
      const inn = ['wallIn', 'wallIn', 'cap', 'wallIn', 'wallIn', 'wallIn'], t = 0.35;
      for (const w of lay.walls) {
        b.part('partition-' + w.key, 'deform', () => {
          if (w.axis === 'h') b.box(w.a, 0, w.c - t / 2, w.b - w.a, h, t, inn);
          else b.box(w.c - t / 2, 0, w.a, t, h, w.b - w.a, inn);
        });
      }
      b.pop();
      c.kit!.level(c, lv, sOpen);
    });
  }
}

export function garageLevel(c: Ctx, W: number, D: number, y: number, cut: boolean): void {
  const { b } = c, h = cut ? CUT_H : WALL_H;
  const openings = openingsGarage(W, D);
  b.footprint(0, 0, W, D);
  b.part('slab', 'deform', () => b.box(-T / 2, 0, -T / 2, W + T, SLAB, D + T, 'slab'));
  if (cut) b.part('floor', 'deform', () => b.box(0, y, 0, W, 0.04, D, 'drive', { cast: false }));
  for (const side of SIDES) elevation(c, side, W, D, y, h, 'siding', openings, cut);
  if (cut && c.kit) b.part('interior', 'deform', () => c.kit!.garage(c, W, D, y));
}

/** The main house (or a part of it): a plain box in the house's own finish. */
export function houseBox(c: Ctx, x0: number, z0: number, W: number, D: number, y: number, { cut = false, door = true, skip = [] as Side[], roofed = false } = {}): void {
  const { b } = c, h = cut ? CUT_H : WALL_H;
  b.push(x0, 0, z0);
  const openings = cut ? [] : openingsHouse(W, D, { door, skip });
  b.footprint(0, 0, W, D);
  b.part('slab', 'deform', () => b.box(-T / 2, 0, -T / 2, W + T, SLAB, D + T, 'slab'));
  if (cut) b.part('floor', 'deform', () => b.box(0, y, 0, W, 0.04, D, 'drive', { cast: false }));
  for (const side of SIDES) if (!skip.includes(side)) elevation(c, side, W, D, y, h, 'house', openings, cut, true);
  if (roofed && !cut) b.part('roof-gable', 'deform', () => { roof(c, 0, W, D, y + WALL_H, 'gable', { house: true }); });
  b.pop();
}

// ---------- windows and doors ----------
const TURN: Record<Side, number> = { s: 0, n: Math.PI, e: Math.PI / 2, w: -Math.PI / 2 };
/** Everything until b.pop() is drawn looking at the wall from outside: x along it, z outward. */
export function atOpening(b: Builder, o: Opening, W: number, D: number, y: number): void {
  if (o.side === 's') b.push(o.at, y, D, TURN.s);
  else if (o.side === 'n') b.push(o.at, y, 0, TURN.n);
  else if (o.side === 'e') b.push(W, y, o.at, TURN.e);
  else b.push(0, y, o.at, TURN.w);
}

function opening(c: Ctx, o: Opening, W: number, D: number, y: number, house = false): void {
  const { b } = c;
  const trim = house ? 'houseTrim' : 'trim', door = house ? 'houseDoor' : 'door';
  atOpening(b, o, W, D, y);
  const style = o.kind === 'door' ? (o.style || c.door) : '';
  b.part(`opening-${o.id}-${o.side}-${o.kind}-${o.w}-${o.h}-${style}`, 'rigid', () => {
    const x0 = -o.w / 2, x1 = o.w / 2, y0 = o.sill, y1 = y0 + o.h;
    const face = T / 2, jamb = 0.16, depth = 0.19, front = face - 0.07;
    // Head and sill span the full opening; the jambs fit between them.
    const framed = o.kind === 'window' || o.kind === 'slider';
    const bottom = framed ? jamb : 0;
    b.box(x0, y0 + bottom, front - depth, jamb, o.h - jamb - bottom, depth, trim);
    b.box(x1 - jamb, y0 + bottom, front - depth, jamb, o.h - jamb - bottom, depth, trim);
    b.box(x0, y1 - jamb, front - depth, o.w, jamb, depth, trim);
    if (framed) {
      b.box(x0, y0, front - depth, o.w, jamb, depth + 0.055, trim);
      const glassW = o.w - 2 * jamb, glassH = o.h - 2 * jamb;
      if (o.w >= 3.5 || o.kind === 'slider') {
        b.box(x0 + jamb, y0 + jamb, front - 0.18, glassW / 2, glassH, 0.026, 'glass', { cast: false });
        b.box(0, y0 + jamb, front - 0.12, glassW / 2, glassH, 0.026, 'windowScreen', { cast: false });
        b.box(-0.055, y0 + jamb, front - 0.16, 0.11, glassH, 0.13, trim);
      } else {
        b.box(x0 + jamb, y0 + jamb, front - 0.15, glassW, glassH, 0.026, 'glass', { cast: false });
        if (o.h > o.w * 1.25) b.box(x0 + jamb, y0 + o.h * 0.49, front - 0.13, glassW, 0.1, 0.11, trim);
      }
      if (o.kind === 'slider') b.box(0.15, y0 + 2.8, front - 0.02, 0.085, 0.65, 0.13, 'steel');
    } else if (o.kind === 'door') {
      const leaf = front - 0.13;
      b.box(x0 + jamb, y0 + 0.035, leaf - 0.14, o.w - 2 * jamb, o.h - jamb - 0.035, 0.14, door);
      if (style === 'glass') b.box(x0 + o.w * 0.58, y0 + 1, leaf, o.w * 0.24, o.h - 2, 0.03, 'frost');
      if (style === 'panel' && !house) {
        for (let i = 0; i < 6; i++) b.box(x1 - 1.18, y0 + 1.07 + i * 0.87, leaf, 0.90, 0.18, 0.024, 'frost', { cast: false });
      } else if (style === 'panel') {
        for (const py of [0.7, 3.6]) for (const px of [x0 + 0.29, 0.1]) b.box(px, y0 + py, leaf, o.w * 0.36, 2.4, 0.045, door);
      }
      const knobX = x0 + 0.38;
      b.box(knobX, y0 + 3.12, leaf, 0.16, 0.22, 0.14, 'steel');
      b.box(knobX, y0 + 3.23, leaf + 0.12, style === 'wood' ? 0.13 : 0.42, style === 'wood' ? 1.7 : 0.09, 0.12, 'steel');
      const lx = x1 + 0.8;
      b.box(lx - 0.20, y0 + 5.95, face, 0.40, 1.05, 0.30, 'black');
      b.box(lx - 0.14, y0 + 6.07, face + 0.30, 0.28, 0.76, 0.02, 'bulb', { cast: false });
      if (!house) b.lamp(lx, y0 + 6.4, face + 1.1);
    } else {
      b.box(x0 + jamb, y0, front - 0.23, o.w - 2 * jamb, o.h - jamb, 0.14, 'garageDoor');
    }
  });
  b.pop();
}

// ---------- roofs ----------
export interface RoofOpts { skylights?: FloorLayout | null; solar?: boolean; house?: boolean }
/** Spans x0..x1 over depth D, walls end at yTop. Returns the highest point. */
export function roof(c: Ctx, x0: number, x1: number, D: number, yTop: number, style: State['roof'], { skylights = null, solar = false, house = false }: RoofOpts = {}): number {
  const { b } = c, o = 1.25, W = x1 - x0, mid = (x0 + x1) / 2;
  const roofMat = house ? 'houseRoof' : 'roof', endMat = house ? 'house' : 'accent';
  // Keep the front and rear spans on all three roof shapes. Their planes meet at
  // the same ridge line as the pitch changes; a material change can follow the plane.
  const skin = (sign: number, width: number, length: number, thickness: number, z: number, m: string | string[]) => {
    for (let face = 0; face < 6; face++) {
      if (face === (sign === 1 ? 5 : 4)) continue;
      b.part(`panel-${sign}-${face}`, 'deform', () => b.box(-width / 2, -thickness / 2, z - length / 2, width, thickness, length, typeof m === 'string' ? m : m[face], { faces: 1 << face }));
    }
  };
  const infill = (back: number, center: number, front: number) => {
    const zs = [-T / 2, D / 2, D + T / 2], heights = [back, center, front];
    for (const [i, x] of [x0 - T / 2, x1 - T / 2].entries()) for (let side = 0; side < 2; side++) {
      b.part(`infill-end-${i}-${side}`, 'deform', () => b.prismX([[zs[side], yTop], [zs[side + 1], yTop],
        [zs[side + 1], yTop + heights[side + 1]], [zs[side], yTop + heights[side]]], x, T, endMat));
    }
    for (const [i, [z, h]] of [[-T / 2, back], [D - T / 2, front]].entries()) {
      b.part(`infill-eave-${i}`, 'deform', () => b.box(x0 - T / 2, yTop, z, W + T, h, T, endMat));
      const cap = style === 'flat' ? .2 : .015, lip = style === 'flat' ? .1 : 0;
      b.part(`infill-cap-${i}`, 'deform', () => b.box(x0 - T / 2 - lip, yTop + h, z - lip, W + T + 2 * lip, cap, T + 2 * lip, 'trim'));
    }
  };
  /** skylights: [x, z, y] of each one's center, in the current frame */
  const addSky = (list: [number, number, number][]) => {
    for (const [i, [lx, lz, ly]] of list.entries()) {
      b.push(lx, ly, lz);
      b.part(`skylight-${i}`, 'rigid', () => {
        b.box(-1.35, 0, -1.95, 2.7, 0.35, 3.9, 'trim', { cast: false });
        b.box(-1.15, .2, -1.75, 2.3, 0.2, 3.5, 'glass', { cast: false });
      });
      b.pop();
    }
  };
  const skyXs = (lay: FloorLayout) => {
    const n = clamp(Math.round(lay.Wpub / 8), 1, 3);
    return Array.from({ length: n }, (_, i) => 1.5 + (lay.Wpub - 3) * (i + 0.5) / n);
  };
  const solarOn = (width: number, len: number, y: number) => {
    const cols = Math.min(9, Math.max(1, Math.floor(width / 3.5)));
    const rows = len >= 12 ? 2 : 1;
    for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
      const x = -cols * 3.5 / 2 + i * 3.5 + 0.1;
      const z = rows === 2 ? (j ? 0.2 : -5.6) : -2.7;
      b.push(x + 1.65, y + .09, z + 2.7);
      b.part(`solar-${i}-${j}`, 'rigid', () => b.box(-1.65, -.09, -2.7, 3.3, .18, 5.4, 'solar'));
      b.pop();
    }
  };
  if (style === 'gable') {
    const pitch = (house ? 4 : 3.5) / 12, half = D / 2, rise = pitch * half;
    const eave = 1.60, rake = 0.95, run = half + eave, len = Math.hypot(run, pitch * run);
    const th = 0.37, ridgeY = yTop + 0.37 + rise, gutterY = ridgeY - pitch * run;
    const trim = house ? 'houseTrim' : 'trim', width = W + 2 * rake;
    const deckMats = [trim, trim, roofMat, 'soffit', trim, trim];
    for (const sign of [1, -1]) {
      b.push(mid, ridgeY - pitch * run / 2 - th / 2, half + sign * run / 2, 0, sign * Math.atan(pitch));
      skin(sign, width, len, th, 0, deckMats);
      if (sign > 0 && skylights) addSky(skyXs(skylights).map((x) => [x - mid, 0, th / 2]));
      if (sign < 0 && solar) solarOn(width - 3, len, th / 2);
      b.pop();
      const ez = half + sign * run;
      b.part(`fascia-${sign}`, 'deform', () => {
        b.box(x0 - rake, gutterY - 0.56, ez - 0.07, width, 0.58, 0.14, trim);
        b.box(x0 - rake + 0.045, gutterY - 0.44, sign > 0 ? ez + 0.07 : ez - 0.40, width - 0.09, 0.28, 0.33, trim);
        for (const x of [x0 + 0.34, x1 - 0.34]) {
          const z = half + sign * (half + T / 2 + 0.11);
          b.box(x - 0.10, 0.55, z - 0.095, 0.20, gutterY - 0.87, 0.19, trim);
          b.beam([x, gutterY - 0.49, z], [x, gutterY - 0.31, ez + sign * 0.18], 0.20, 0.18, trim);
          b.beam([x, 0.58, z], [x, 0.29, z + sign * 0.71], 0.21, 0.18, trim);
        }
      });
    }
    b.part('ridge', 'deform', () => b.box(x0 - rake, ridgeY - 0.075, half - 0.20, width, 0.175, 0.40, house ? roofMat : 'ridge'));
    for (const [i, xe] of [x0 - T / 2, x1 - T / 2].entries()) {
      b.part(`gable-${i}`, 'deform', () => {
        // Barge boards on the ends conceal the roof decking and continue the fascia.
        const edge = i ? x1 + rake - 0.13 : x0 - rake;
        for (const sign of [-1, 1]) {
          const z = half + sign * run;
          b.prismX([[half, ridgeY + 0.025], [z, gutterY + 0.025], [z, gutterY - 0.53], [half, ridgeY - 0.53]], edge + (i ? 0.012 : -0.012), 0.13, trim);
        }
        if (!house && rise > 1.6) {
          const ventY = ridgeY - 2.0, ventX = i ? xe + T : xe - 0.055;
          b.box(ventX, ventY, half - 0.65, 0.055, 0.75, 1.30, trim);
          for (let l = 0; l < 4; l++) b.box(i ? ventX + 0.055 : ventX - 0.035, ventY + 0.13 + l * 0.14, half - 0.56, 0.035, 0.075, 1.12, 'black');
        }
      });
    }
    infill(.015, ridgeY - yTop - th + .03, .015);
    return ridgeY + 0.1;
  }
  if (style === 'shed') {
    const rise = Math.max(3, D * 0.2), p = rise / D, hr = D + 2 * o, len = Math.hypot(hr, p * hr), th = 0.45, ang = Math.atan(p);
    b.push(mid, yTop + rise / 2 + th / 2 + 0.1, D / 2, 0, ang);
    for (const sign of [-1, 1]) skin(sign, W + 2 * o, len / 2, th, sign * len / 4, roofMat);
    if (skylights) addSky(skyXs(skylights).map((x) => [x - mid, len * 0.1, th / 2]));
    if (solar) solarOn(W + 2 * o - 3, len * 0.8, th / 2);
    b.pop();
    infill(rise + .1, rise / 2 + .1, .1);
    for (let x = x0 + 2, i = 0; x < x1 - 4; x += 6, i++) {
      b.part(`clerestory-${i}`, 'deform', () => b.box(x, yTop + 0.6, -T / 2 - 0.06, 4, Math.max(1.2, rise - 1.6), 0.08, 'glass', { cast: false }));
    }
    return yTop + rise + th;
  }
  // flat roof with parapet
  const ph = 1.8;
  b.push(mid, yTop + .35, D / 2);
  for (const sign of [-1, 1]) skin(sign, W + T, (D + T) / 2, .7, sign * (D + T) / 4, 'membrane');
  b.pop();
  infill(ph, ph, ph);
  if (skylights) addSky(skyXs(skylights).map((x) => [x0 + x, D * 0.42, yTop + 0.7]));
  if (solar) {
    const cols = Math.max(1, Math.floor((W - 4) / 3.6)), rows = Math.max(1, Math.floor((D - 6) / 6.5));
    for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
      b.push(x0 + 2 + i * 3.6 + 1.65, yTop + 1.4 + 0.075, 2.5 + j * 6.5 + 2.7, 0, -0.18);
      b.part(`solar-${i}-${j}`, 'rigid', () => b.box(-1.65, -0.075, -2.7, 3.3, 0.15, 5.4, 'solar'));
      b.pop();
    }
  }
  return yTop + ph;
}

export function tree(b: Builder, x: number, z: number, k = 1, kind: 'tree' | 'citrus' | 'jacaranda' = 'tree'): void {
  b.decorate(kind, x, 0, z, k, kind === 'citrus' ? 0.60 : 1.20);
  if (b.hidePropFallbacks) return;
  b.cyl(x, 0, z, 0.32 * k, 0.57 * k, 8 * k, 'trunk');
  for (const [dx, dy, dz, r] of [[-2.6, 8.7, 1.0, 3.2], [2.1, 9.8, -1.6, 3.5], [-0.4, 12.3, -0.3, 3.7], [1.1, 9.7, 2.9, 2.7]]) {
    b.sphere(x + dx * k, dy * k, z + dz * k, r * k, dx > 0 ? 'canopy2' : 'canopy', 1.13);
  }
}

/** Low-tier shrubs and props have the same ground contact and orientation as their scanned LOD. */
export function shrub(b: Builder, kind: Extract<DecorationKind, 'shrub' | 'round-shrub' | 'periwinkle'>, x: number, z: number, k: number, yaw = 0): void {
  b.decorate(kind, x, 0.13, z, k, yaw);
  if (b.hidePropFallbacks) return;
  const r = (kind === 'periwinkle' ? 0.54 : 1.08) * k;
  b.sphere(x, 0.13 + r * 0.56, z, r, kind === 'periwinkle' ? 'flower' : 'shrub', 0.66);
}

function patioSet(b: Builder, x: number, y: number, z: number): void {
  b.decorate('patio-set', x, y, z, 1, 0.35);
  if (b.hidePropFallbacks) return;
  b.push(x, y, z, 0.35);
  for (let i = 0; i < 6; i++) b.box(-1.05, 2.40, -1.0 + i * 0.34, 2.10, 0.10, 0.31, 'patioWood');
  for (const xx of [-0.80, 0.80]) {
    b.beam([xx, 0.04, -0.77], [xx, 2.4, 0.77], 0.065, 0.085, 'patioMetal');
    b.beam([xx, 0.04, 0.77], [xx, 2.4, -0.77], 0.065, 0.085, 'patioMetal');
  }
  for (const side of [-1, 1]) {
    b.push(0, 0, side * 1.90, side < 0 ? Math.PI : 0);
    for (let i = 0; i < 4; i++) {
      b.box(-0.66, 1.38, -0.65 + i * 0.33, 1.32, 0.09, 0.30, 'patioWood');
      b.box(-0.66, 1.82 + i * 0.25, 0.55 + i * 0.06, 1.32, 0.22, 0.08, 'patioWood');
    }
    for (const xx of [-0.57, 0.57]) {
      b.beam([xx, 0.03, -0.54], [xx, 2.80, 0.80], 0.06, 0.07, 'patioMetal');
      b.beam([xx, 0.03, 0.65], [xx, 1.44, -0.55], 0.06, 0.07, 'patioMetal');
    }
    b.pop();
  }
  b.pop();
}

function entryPot(b: Builder, x: number, y: number, z: number): void {
  b.decorate('pot', x, y, z, 0.75, 0.40);
  if (b.hidePropFallbacks) return;
  b.cyl(x, y, z, 0.62, 0.44, 0.88, 'patioPot', 12);
  b.cyl(x, y + 0.81, z, 0.68, 0.65, 0.14, 'patioPot', 12);
  for (const [dx, dy, dz, radius] of [[0, 1.25, 0, 0.37], [-0.29, 1.15, 0.18, 0.28], [0.32, 1.11, 0.22, 0.3], [0.12, 1.11, -0.30, 0.29]]) {
    b.sphere(x + dx, y + dy, z + dz, radius, 'patioLeaf', 1.32);
  }
}

/** Distant houses beyond the block wall establish neighborhood scale without detailed interiors. */
function neighbor(b: Builder, x: number, z: number, w: number, d: number, yaw: number, warm = false): void {
  b.push(x, 0, z, yaw);
  const siding = warm ? 'neighborSand' : 'house', roof = warm ? 'neighborRoof' : 'houseRoof';
  const h = warm ? 9.65 : 9.15, pitch = warm ? 0.26 : 0.36;
  b.box(-w / 2, 0, -d / 2, w, 0.45, d, 'slab');
  b.box(-w / 2, 0.45, -d / 2, w, h - 0.45, d, siding);
  const depth = d / 2 + 1.2, rise = depth * pitch;
  b.prismX([[-d / 2, h], [d / 2, h], [0, h + d * pitch / 2]], -w / 2, w, siding);
  for (const sign of [-1, 1]) {
    b.push(0, h - 1.2 * pitch + rise * 0.5, sign * depth * 0.5, 0, sign * Math.atan(pitch));
    b.box(-w / 2 - 0.8, 0, -Math.hypot(depth, rise) / 2, w + 1.6, 0.40, Math.hypot(depth, rise), ['houseTrim', 'houseTrim', roof, 'soffit', 'houseTrim', 'houseTrim']);
    b.pop();
  }
  const sash = (cx: number, cz: number, turn: number, width: number, sill: number, height: number) => {
    b.push(cx, sill, cz, turn);
    b.box(-width / 2, 0, 0, width, height, 0.12, 'houseTrim');
    for (const left of [-width / 2 + 0.12, 0.055]) {
      b.box(left, 0.12, 0.12, width / 2 - 0.175, height - 0.24, 0.035, 'neighborGlass', { cast: false });
    }
    b.pop();
  };
  sash(-w * (warm ? 0.32 : 0.21), d / 2, 0, warm ? 4.5 : 6.1, 3.15, 4.2);
  sash(w * (warm ? 0.17 : 0.32), d / 2, 0, warm ? 6.0 : 3.6, warm ? 2.8 : 3.6, warm ? 4.6 : 3.8);
  for (const sign of [-1, 1]) sash(sign * w / 2, d * (warm ? -0.18 : 0.1), sign * Math.PI / 2, warm ? 4.5 : 5.5, 3.1, 4.3);
  b.pop();
}

/** Outside stair to an upper-floor entry on the west side. */
function stair(b: Builder, D: number, yTop: number): void {
  const n = Math.ceil(yTop / 0.62), rise = yTop / n, run = 0.92;
  const z0 = D - 0.8, x0 = -4.6, x1 = -0.35;
  b.box(x0, yTop - 0.5, D - 6.4, x1 - x0, 0.5, 5.6, 'deck');
  for (let i = 1; i < n; i++) b.box(x0 + 0.2, yTop - i * rise - 0.22, z0 + (i - 1) * run, x1 - x0 - 0.4, 0.22, run + 0.05, 'deck');
  const zEnd = z0 + (n - 1) * run;
  b.beam([x0 + 0.12, yTop - 0.4, z0], [x0 + 0.12, 0.1, zEnd], 0.25, 0.9, 'rail');
  b.beam([x1 - 0.12, yTop - 0.4, z0], [x1 - 0.12, 0.1, zEnd], 0.25, 0.9, 'rail');
  b.beam([x0, yTop + 3.2, z0], [x0, 3.2, zEnd], 0.14, 0.14, 'rail');
  b.beam([x0, yTop + 3.2, D - 6.4], [x0, yTop + 3.2, z0], 0.14, 0.14, 'rail');
  b.beam([x0, yTop + 3.2, D - 6.4], [x1, yTop + 3.2, D - 6.4], 0.14, 0.14, 'rail');
  for (const [x, z] of [[x0, D - 6.4], [x0, z0], [x1, D - 6.4]]) b.box(x - 0.07, yTop, z - 0.07, 0.14, 3.2, 0.14, 'rail');
  for (const z of [D - 6.2, z0 - 0.3]) b.box(x0 + 0.1, 0, z, 0.4, yTop - 0.5, 0.4, 'rail');
}

/** Lot, main house, porch, deck, stairs and planting around a single building. */
function site(c: Ctx, s: State, sol: Solution, L: Level[], inside: boolean, cutAt: number, houseOnly: boolean): void {
  const { b } = c, { W, D } = sol;
  const topAdu = L[L.length - 1];
  const lay = topAdu.lay!;
  const framing = b.framing;
  b.framing = false;
  b.part('ground', 'deform', () => b.disc(W / 2, D / 2, 220, 'grass', 40));
  // The reference has a broad front terrace and narrow side paths. Expansion joints are gaps
  // between concrete slabs; the planted strip occupies its own opening in the east path.
  const garageDrive = s.type === 'garage' || s.type === 'conversion';
  const apron = garageDrive ? 3.5 : 10.6, walk = 3.25;
  b.part('patio', 'deform', () => {
    const xs = [-walk, 0, W * 0.25, W * 0.5, W * 0.75, W, W + walk];
    for (let i = 1; i < xs.length; i++) {
      b.box(xs[i - 1] + 0.012, 0, D + T / 2, xs[i] - xs[i - 1] - 0.024, 0.13, apron, 'patio', { cast: false, unit: 6 });
    }
    b.box(-walk, 0, -walk, W + 2 * walk, 0.13, walk - T / 2, 'patio', { cast: false, unit: 6 });
    b.box(-walk, 0, -T / 2, walk - T / 2, 0.13, D + T, 'patio', { cast: false, unit: 6 });
  });
  b.part('east-path', 'deform', () => {
    if (s.opts.landscape) {
      b.box(W + walk - 0.43, 0, -T / 2, 0.43, 0.13, D + T, 'patio', { cast: false });
      for (const zz of [-T / 2, D - 1.25]) b.box(W + T / 2, 0, zz, walk - T / 2 - 0.43, 0.13, 1.25 + T / 2, 'patio', { cast: false });
    } else b.box(W + T / 2, 0, -T / 2, walk - T / 2, 0.13, D + T, 'patio', { cast: false, unit: 6 });
  });

  // the main house (framed with the new part from outside when they are one building: see buildSingle)
  b.framing = framing && whole(s, inside);
  const hw = houseW(W);
  if (!houseOnly && (s.type === 'detached' || s.type === 'garage' || s.type === 'conversion')) {
    const hx = -hw - 18, hz = D + 10, hd = 30;
    b.part('existing-house', 'deform', () => houseBox(c, hx, hz, hw, hd, SLAB, { roofed: true }));
    b.label('Your house', hx + hw / 2, WALL_H + 10, hz + hd / 2, 'house');
    b.part('drive', 'deform', () => {
      if (s.type !== 'detached') b.box(0.2, 0, D, W - 0.4, 0.1, 44, 'drive', { cast: false, unit: 8 });
      else b.box(hx + hw - 2, 0, hz + hd, 12, 0.1, 30, 'drive', { cast: false, unit: 8 });
    });
  } else if (s.type === 'attached') {
    const hd = Math.max(30, D);
    b.part('existing-house', 'deform', () => houseBox(c, -hw, D - hd, hw, hd, SLAB, { roofed: true, skip: ['e'] }));
    b.label('Your house', -hw / 2, WALL_H + 10, D - hd / 2, 'house');
  } else if (s.type === 'jadu') {
    b.part('existing-house', 'deform', () => houseBox(c, -hw, 0, hw, D, SLAB, { cut: inside, skip: ['e'] }));
    if (!inside) b.label('Your house', -hw / 2, WALL_H + 9, D / 2, 'house');
  } else if (s.type === 'above') {
    b.part('existing-house', 'deform', () => houseBox(c, W, 0, 24, D, SLAB, { roofed: true, door: false, skip: ['w'] }));
    if (!inside || cutAt > 0) b.label('Your house', W / 2 + 6, SLAB + 5, D + 3, 'house');
  }

  b.framing = framing;
  // exterior stair to an upper-floor entry
  if (topAdu.entry === 'west' && (!inside || cutAt >= 1)) b.part('stair', 'deform', () => stair(b, D, topAdu.y));
  const entryLv = L.find((l) => l.entry === 'front' || l.entry === 'west');
  const ent = entryLv && openingsFor(entryLv.lay!, s, entryLv.entry, entryLv.shared).find((o) => o.kind === 'door');

  // porch / deck / balcony
  const deckOn = s.opts.deck;
  if (entryLv && entryLv.entry === 'front' && ent) {
    const ex = ent.at;
    if (deckOn) b.part('front-deck', 'deform', () => {
      const dw = Math.max(10, Math.min(lay.Wpub + 1, W));
      b.box(-0.2, 0, D + T / 2, dw, 0.9, 9, 'deck');
      b.box(ex - 2.5, 0, D + T / 2 + 9, 5, 0.45, 1.3, 'deck');
    });
    else if (s.opts.porch) b.part('porch-landing', 'deform', () => b.box(ex - 4, 0, D + T / 2, 8, 0.45, 5.5, 'slab'));
    if (s.opts.porch && !inside) b.part('porch-canopy', 'deform', () => {
      const px0 = Math.max(-0.6, ex - 4.4), px1 = Math.min(W + 0.6, ex + 4.4);
      b.box(px0, 8.6, D, px1 - px0, 0.45, 6.2, 'trim');
      b.box(px0 + 0.2, 0, D + 5.6, 0.45, 8.6, 0.45, 'trim');
      b.box(px1 - 0.65, 0, D + 5.6, 0.45, 8.6, 0.45, 'trim');
    });
  } else if (entryLv && entryLv.entry === 'west') {
    if (s.opts.porch && !inside) b.part('porch-canopy', 'deform', () => b.box(-5.3, entryLv.y + 7.9, D - 6.6, 5.5, 0.4, 6.2, 'trim'));
    if (deckOn && (!inside || cutAt >= 1)) b.part('west-balcony', 'deform', () => {
      const y = entryLv.y, bw = Math.min(lay.Wpub + 0.5, 16);
      b.box(0, y - 0.6, D + T / 2, bw, 0.6, 5, 'deck');
      b.box(0, y, D + 5, bw, 3.4, 0.08, 'showerGlass', { cast: false });
      b.box(0, y + 3.4, D + 4.9, bw, 0.18, 0.25, 'rail');
      b.box(bw - 0.1, y, D + T / 2, 0.08, 3.4, 4.8, 'showerGlass', { cast: false });
      b.box(bw - 0.2, y + 3.4, D + T / 2, 0.25, 0.18, 4.8, 'rail');
      if (s.type === 'garage') for (const x of [0.2, bw - 0.6]) b.box(x, 0, D + 4.4, 0.4, y - 0.6, 0.4, 'rail');
    });
  }
  if (s.type === 'detached' && L.length === 2 && deckOn && !inside) {
    // second-floor balcony over the deck
    const y = L[1].y, bw = Math.min(L[1].lay!.Wpub, 12);
    if (bw >= 5) b.part('upper-balcony', 'deform', () => {
      b.box(0, y - 0.6, D + T / 2, bw, 0.6, 4.5, 'deck');
      b.box(0, y, D + 4.6, bw, 3.4, 0.08, 'showerGlass', { cast: false });
      b.box(0, y + 3.4, D + 4.5, bw, 0.18, 0.25, 'rail');
    });
  }

  // mini-split condenser
  if (s.opts.ac) b.part('ac', 'deform', () => {
    const ax = W + 1.2, az = D * 0.45;
    b.box(ax, 0, az, 1.3, 0.3, 3.2, 'slab');
    b.box(ax + 0.1, 0.3, az + 0.1, 1.1, 2.3, 3, 'appliance');
    b.cyl(ax + 1.25, 1.45, az + 1.6, 0.95, 0.95, 0.05, 'black', 20, true);
  });

  // This first pass contains every framed part, including an attached main house, the porch
  // and the ground it stands on. The complete site can arrive without moving the camera.
  if (houseOnly) return;

  // The yard stays outside the camera's fit. A capped block wall and a slatted cedar return
  // enclose it. Everything is placed in feet relative to the current building footprint.
  b.framing = false;
  const fx0 = -hw - 25, fx1 = W + (s.type === 'above' ? 39 : 18), fz0 = -16, fz1 = D + 36;
  b.part('masonry', 'deform', () => {
    b.box(fx0, 0, fz0, fx1 - fx0, 6, 0.65, 'cmu', { unit: 5.33 });
    b.box(fx0 - 0.06, 6, fz0 - 0.06, fx1 - fx0 + 0.12, 0.16, 0.77, 'patio');
    b.box(fx0, 0, fz0 + 0.65, 0.65, 6, fz1 - fz0 - 0.65, 'cmu', { unit: 5.33 });
    b.box(fx0 - 0.06, 6, fz0 + 0.71, 0.77, 0.16, fz1 - fz0 - 0.71, 'patio');
  });
  b.part('cedar-slats', 'deform', () => {
    for (let j = 0; j < 12; j++) b.box(fx1, 0.12 + j * 0.495, fz0, 0.09, 0.455, fz1 - fz0, 'fence', { unit: 6 });
  });
  for (let z = fz0, i = 0; z <= fz1; z += 7.6, i++) b.part(`cedar-post-${i}`, 'deform', () => b.box(fx1 + 0.09, 0, z, 0.28, 6.1, 0.28, 'fence'));

  b.part('neighbor-west', 'deform', () => neighbor(b, -28, -59, 38, 24, 0.06));
  b.part('neighbor-east', 'deform', () => neighbor(b, 20, -54, 32, 25, Math.PI / 2 - 0.05, true));
  b.part('neighbor-far-east', 'deform', () => neighbor(b, 71, -64, 34, 23, -0.06));
  b.part('tree-distant-west', 'deform', () => tree(b, -20, -33, 0.95, 'jacaranda'));
  b.part('tree-distant-east', 'deform', () => tree(b, W * 0.85, -35, 0.92, 'jacaranda'));
  b.part('tree-back-east', 'deform', () => tree(b, fx1 - 5, -5, 1.10));
  b.part('tree-neighbor-east', 'deform', () => tree(b, W + 12, -29, 1.10, 'jacaranda'));
  b.part('tree-front-east', 'deform', () => tree(b, fx1 + 2.5, D + 18, 0.68));

  if (entryLv?.entry === 'front' && ent && !garageDrive) {
    if (!deckOn && !s.opts.porch) {
      b.part('door-landing', 'deform', () => b.box(ent.at - 2.45, 0.13, D + T / 2, 4.9, 0.24, 3.45, 'patio', { cast: false }));
    }
    if (!inside) {
      const deckEdge = deckOn ? Math.max(10, Math.min(lay.Wpub + 1, W)) - 0.2 : 0;
      // Put the set on deck only if it has room; otherwise use the unobstructed end of the patio.
      const onDeck = deckEdge > W - 5.5;
      const patioX = onDeck ? Math.max(3, deckEdge - 3.8) : Math.max(W * 0.78, deckEdge + 2.4);
      b.part('patio-furniture', 'deform', () => patioSet(b, patioX, onDeck ? 0.9 : 0.13, D + 6.05));
      const potX = ent.at + 2.05;
      const potY = deckOn && potX < deckEdge ? 0.9 : s.opts.porch ? 0.45 : 0.37;
      b.part('entry-pot', 'deform', () => entryPot(b, potX, potY, D + 1.55));
    }
  }

  if (s.opts.landscape) {
    const west = entryLv?.entry === 'west';
    const sx = ent ? (west ? -2.4 : ent.at) : W / 2;
    const sz = west ? D + 13 : D + apron + 0.60;
    for (let i = 0; i < 5; i++) b.part(`stone-${i}`, 'deform', () => b.box(sx - 1.5 + (i % 2 ? 0.22 : -0.22), 0, sz + i * 2.64, 3, 0.16, 1.74, 'stone', { cast: false }));
    b.part('bed-side', 'deform', () => b.box(W + T / 2, 0, 1.25, walk - T / 2 - 0.43, 0.115, D - 2.5, 'mulch', { cast: false }));
    for (let z = 2.1, i = 0; z < D - 1.5; z += 1.22, i++) {
      b.part(`plant-side-${i}`, 'deform', () => shrub(b, i % 3 ? 'periwinkle' : 'round-shrub', W + 1.4 + 0.16 * Math.sin(i * 3), z, i % 3 ? 0.8 : 0.49, i * 2.4));
    }
    b.part('bed-back', 'deform', () => b.box(-6, 0, -12, W + 8, 0.13, 3.1, 'mulch', { cast: false }));
    for (let x = -4.6, i = 0; x < W + 1; x += 3.45, i++) b.part(`shrub-back-${i}`, 'deform', () => shrub(b, 'shrub', x, -10.5, 0.84, i * 2.4));
    const citrusX = s.type === 'attached' || s.type === 'jadu' ? -hw - 9.5 : -9.5;
    b.part('citrus', 'deform', () => tree(b, citrusX, D * 0.84, 1.05, 'citrus'));
  }
  b.framing = framing;
}

/** From outside, a JADU (the end of the house), an attached ADU (joined to it) and an ADU above the
 *  house (on part of it) are framed with the whole house, not only the new part. */
const whole = (s: State, inside: boolean) => !inside && (s.type === 'jadu' || s.type === 'attached' || s.type === 'above');

/**
 * One building on its lot. `view` 'inside' cuts floor `level` open (needs the kit: without it
 * the building is drawn closed).
 */
export function buildSingle(b: Builder, s: State, sol: Solution, view: 'outside' | 'inside' = 'outside', level = 0, kit: InsideKit | null = null, houseOnly = false): Framing {
  const c = ctxFor(b, s, kit);
  const { W, D } = sol;
  const inside = view === 'inside' && !!kit;
  const L = levelsFor(s, sol);
  const cutAt = inside ? Math.min(level, L.length - 1) : -1;
  // what the camera frames: the building (from inside, the floors up to the cut one), its roof,
  // stair, porch and deck, and the labels on it; not the lot around it
  b.framing = true;
  for (const lv of inside ? L.slice(0, cutAt + 1) : L) {
    const cut = lv.i === cutAt;
    b.part(`home/floor-${lv.i}-${lv.kind}`, 'deform', () => {
      if (lv.kind === 'adu') aduLevel(c, lv, s, cut);
      else if (lv.kind === 'garage') garageLevel(c, W, D, lv.y, cut);
      else houseBox(c, 0, 0, W, D, lv.y, { cut, door: true, skip: ['e'] });
    });
  }
  const top = L[L.length - 1];
  const topY = top.y + WALL_H;
  let roofTop = topY;
  if (!inside) {
    // (a JADU is under the house's roof and a conversion keeps the garage's: their roof style is
    // fixed, but the skylights and the solar panels chosen for them still go on it)
    const extras = { skylights: s.opts.skylights ? top.lay : null, solar: s.opts.solar };
    const style = s.type === 'jadu' || s.type === 'conversion' ? 'gable' : s.roof;
    b.part(`home/roof-${style}`, 'deform', () => {
      if (s.type === 'jadu') roofTop = roof(c, -houseW(W), W, D, topY, 'gable', { house: true, ...extras });
      else roofTop = roof(c, 0, W, D, topY, style, extras);
    });
  }
  b.part('site', 'deform', () => site(c, s, sol, L, inside, cutAt, houseOnly));

  if (inside) {
    const lv = L[cutAt];
    if (lv.kind === 'adu') kit!.labels(c, lv, 0, 0);
    else if (lv.kind === 'garage') b.label('Garage', W / 2, lv.y + 5, D / 2, 'room');
    else b.label('Your house', W / 2, lv.y + 10, D / 2, 'house');
    // (just past the shared wall, so that it stays in the frame of the JADU)
    if (s.type === 'jadu') b.label('Main house', -Math.min(7, houseW(W) / 2), SLAB + 5, D / 2, 'house');
  } else b.label(s.type === 'jadu' ? 'JADU' : 'ADU', W / 2, roofTop + 3, D / 2, 'adu');

  b.framing = false;

  const H = inside ? (cutAt + 1) * FLOOR_H : roofTop;
  const all = whole(s, inside);
  const x0 = all && s.type !== 'above' ? -houseW(W) : 0;
  const x1 = all && s.type === 'above' ? W + 24 : W;
  const z0 = all && s.type === 'attached' ? Math.min(0, D - 30) : 0;
  return {
    cx: (x0 + x1) / 2, cz: (z0 + D) / 2, inside,
    span: Math.max(Math.hypot(x1 - x0, D - z0) * (inside ? 1.05 : 1.15), H * 1.35, 34),
    targetY: inside ? cutAt * FLOOR_H + 1 : H * 0.36,
    box: { ...b.bounds },
  };
}
