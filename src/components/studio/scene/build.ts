/**
 * ADU Studio: the model of one building and its lot, written into a Builder. Walls, windows and
 * doors, roofs, the main house, porch, deck, stairs and planting. Units are feet.
 *
 * This is the part every view needs. The cutaway's furniture and the multi-home lots are only
 * in the full studio: they plug in through `InsideKit` and ./multi.ts.
 */
import type { State } from '../data';
import type { FloorLayout, Side, Solution } from '../layout';
import { clamp } from '../layout';
import { FLOOR_H, SLAB, levelsFor, openingsFor, openingsGarage, openingsHouse, type Level, type Opening } from '../openings';
import type { Bounds, Builder } from './batch';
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
  labels(c: Ctx, lv: Level, ox: number, oz: number): void;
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

/** A wall along one side of a W × D rectangle. Outer face gets `out`, inner faces `inn`. */
function wall(b: Builder, side: Side, W: number, D: number, y: number, h: number, out: string, inn: string, cap: string) {
  const len = side === 'n' || side === 's' ? W + T : D + T;
  // face order: +x, -x, +y, -y, +z, -z
  if (side === 'n') b.box(-T / 2, y, -T / 2, len, h, T, [inn, inn, cap, inn, inn, out]);
  else if (side === 's') b.box(-T / 2, y, D - T / 2, len, h, T, [inn, inn, cap, inn, out, inn]);
  else if (side === 'w') b.box(-T / 2, y, -T / 2, T, h, len, [inn, out, cap, inn, inn, inn]);
  else b.box(W - T / 2, y, -T / 2, T, h, len, [out, inn, cap, inn, inn, inn]);
}

/** One ADU floor. `cut` slices it open for the inside view. */
export function aduLevel(c: Ctx, lv: Level, s: State, cut: boolean): void {
  const { b } = c, lay = lv.lay!, { W, D } = lay, y = lv.y;
  const h = cut ? CUT_H : WALL_H;
  b.part('slab', 'deform', () => b.box(-T / 2, y - (lv.i ? 1 : SLAB), -T / 2, W + T, lv.i ? 1 : SLAB, D + T, 'slab', { cast: lv.i > 0 }));
  for (const side of SIDES) {
    const shared = lv.shared === side;
    b.part(`${cut ? 'cut-wall' : 'wall'}-${side}`, 'deform', () => wall(b, side, W, D, y, h, shared ? 'wallIn' : lv.skin === 'house' ? 'house' : side === 's' ? 'accent' : 'siding', 'wallIn', 'cap'));
  }
  const sOpen: State = { ...s, opts: { ...s.opts, slider: s.opts.slider || (s.opts.deck && lv.i > 0 && lv.entry === 'west') } };
  if (cut && c.kit) {
    b.part('interior', 'deform', () => {
    // floor finish per room, partitions, furniture and the cut openings
    b.box(0, y, 0, W, 0.04, D, 'floor', { cast: false });
    for (const r of lay.rooms) if (r.kind === 'bath' || r.kind === 'half' || r.kind === 'laundry') b.box(r.x, y + 0.01, r.z, r.w, 0.04, r.d, 'bathFloor', { cast: false, unit: c.bathUnit });
    const inn = ['wallIn', 'wallIn', 'cap', 'wallIn', 'wallIn', 'wallIn'], t = 0.35;
    for (const w of lay.walls) {
      if (w.axis === 'h') b.box(w.a, y, w.c - t / 2, w.b - w.a, h, t, inn);
      else b.box(w.c - t / 2, y, w.a, t, h, w.b - w.a, inn);
    }
    c.kit!.level(c, lv, sOpen);
    });
  } else {
    // (a closed floor: nothing inside can be seen, so nothing inside is built)
    for (const o of openingsFor(lay, sOpen, lv.entry, lv.shared)) opening(c, o, W, D, y);
  }
}

export function garageLevel(c: Ctx, W: number, D: number, y: number, cut: boolean): void {
  const { b } = c, h = cut ? CUT_H : WALL_H;
  b.part('slab', 'deform', () => b.box(-T / 2, 0, -T / 2, W + T, SLAB, D + T, 'slab'));
  if (cut) b.part('floor', 'deform', () => b.box(0, y, 0, W, 0.04, D, 'drive', { cast: false }));
  for (const side of SIDES) b.part(`${cut ? 'cut-wall' : 'wall'}-${side}`, 'deform', () => wall(b, side, W, D, y, h, 'siding', 'wallIn', 'cap'));
  if (cut && c.kit) b.part('interior', 'deform', () => c.kit!.garage(c, W, D, y));
  else for (const o of openingsGarage(W, D)) opening(c, o, W, D, y);
}

/** The main house (or a part of it): a plain box in the house's own finish. */
export function houseBox(c: Ctx, x0: number, z0: number, W: number, D: number, y: number, { cut = false, door = true, skip = [] as Side[], roofed = false } = {}): void {
  const { b } = c, h = cut ? CUT_H : WALL_H;
  b.push(x0, 0, z0);
  b.part('slab', 'deform', () => b.box(-T / 2, 0, -T / 2, W + T, SLAB, D + T, 'slab'));
  if (cut) b.part('floor', 'deform', () => b.box(0, y, 0, W, 0.04, D, 'drive', { cast: false }));
  for (const side of SIDES) b.part(`${cut ? 'cut-wall' : 'wall'}-${side}`, 'deform', () => wall(b, side, W, D, y, h, 'house', 'wallIn', 'cap'));
  if (!cut) for (const o of openingsHouse(W, D, { door, skip })) opening(c, { ...o, style: 'panel' }, W, D, y, true);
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
  const out = T / 2, fw = 0.28, fd = 0.34;
  const x0 = -o.w / 2, y0 = o.sill, y1 = o.sill + o.h;
  const frame = () => {
    b.box(x0 - fw, y0 - (o.sill ? fw : 0), out - 0.1, fw, o.h + (o.sill ? 2 * fw : fw), fd, trim);
    b.box(-x0, y0 - (o.sill ? fw : 0), out - 0.1, fw, o.h + (o.sill ? 2 * fw : fw), fd, trim);
    b.box(x0 - fw, y1, out - 0.1, o.w + 2 * fw, fw, fd, trim);
    if (o.sill) b.box(x0 - fw - 0.1, y0 - fw - 0.05, out - 0.1, o.w + 2 * fw + 0.2, fw, fd + 0.15, trim);
  };
  if (o.kind === 'window' || o.kind === 'slider') {
    b.box(x0, y0, out - 0.02, o.w, o.h, 0.06, 'glass', { cast: false });
    frame();
    if (o.w >= 4 || o.kind === 'slider') b.box(-0.09, y0, out - 0.05, 0.18, o.h, 0.16, trim);
    if (o.kind === 'window' && o.h >= 4.5) b.box(x0, y0 + o.h * 0.62, out - 0.05, o.w, 0.14, 0.14, trim);
  } else if (o.kind === 'door') {
    const style = o.style || c.door;
    b.box(x0, y0, out - 0.06, o.w, o.h, 0.14, door);
    if (style === 'glass') b.box(x0 + o.w * 0.58, y0 + 1, out + 0.05, o.w * 0.26, o.h - 2, 0.06, 'glass', { cast: false });
    if (style === 'panel') for (const [py, ph] of [[0.9, 2.4], [3.7, 2.6]]) { b.box(x0 + 0.35, y0 + py, out + 0.06, o.w * 0.38, ph, 0.05, door); b.box(x0 + o.w * 0.52, y0 + py, out + 0.06, o.w * 0.38, ph, 0.05, door); }
    if (style === 'wood') b.box(-x0 + 0.35, y0 + 0.4, out - 0.02, 1, o.h - 0.8, 0.06, 'glass', { cast: false }); // sidelight
    b.box(x0 + 0.3, y0 + 3.2, out + 0.08, 0.12, style === 'wood' ? 2.4 : 0.7, 0.14, style === 'wood' ? 'black' : 'steel');
    frame();
    // porch light
    const lx = o.w / 2 + 0.9;
    b.box(lx - 0.25, y0 + 6.2, out, 0.5, 0.9, 0.35, trim);
    b.box(lx - 0.18, y0 + 6.3, out + 0.3, 0.36, 0.6, 0.1, 'bulb', { cast: false });
    if (!house) b.lamp(lx, y0 + 6.5, out + 1.5);
  } else if (o.kind === 'garage') {
    b.box(x0, y0, out - 0.08, o.w, o.h, 0.14, 'garageDoor');
    frame();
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
  /** skylights: [x, z, y] of each one's center, in the current frame */
  const addSky = (list: [number, number, number][]) => {
    for (const [i, [lx, lz, ly]] of list.entries()) b.part(`skylight-${i}`, 'deform', () => {
      b.box(lx - 1.35, ly, lz - 1.95, 2.7, 0.35, 3.9, 'trim', { cast: false });
      b.box(lx - 1.15, ly + 0.2, lz - 1.75, 2.3, 0.2, 3.5, 'glass', { cast: false });
    });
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
      b.part(`solar-${i}-${j}`, 'deform', () => b.box(x, y, z, 3.3, 0.18, 5.4, 'solar'));
    }
  };
  if (style === 'gable') {
    const p = 4 / 12, half = D / 2, rise = p * half, hr = half + o, len = Math.hypot(hr, p * hr), th = 0.45, ang = Math.atan(p);
    for (const sign of [1, -1]) {
      b.push(mid, yTop + rise - (p * hr) / 2 + th / 2, half + sign * hr / 2, 0, sign * ang);
      b.part(`slope-${sign}`, 'deform', () => b.box(-(W + 2 * o) / 2, -th / 2, -len / 2, W + 2 * o, th, len, roofMat));
      if (sign > 0 && skylights) addSky(skyXs(skylights).map((x) => [x - mid, 0, th / 2]));
      if (sign < 0 && solar) solarOn(W + 2 * o - 3, len, th / 2);
      b.pop();
      // fascia
      b.part(`fascia-${sign}`, 'deform', () => b.box(x0 - o, yTop - p * o - 0.35, sign > 0 ? D + o - 0.2 : -o, W + 2 * o, 0.55, 0.2, house ? 'houseTrim' : 'trim'));
    }
    for (const [i, xe] of [x0 - T / 2, x1 - T / 2].entries()) b.part(`gable-${i}`, 'deform', () => b.prismX([[-T / 2, yTop], [D + T / 2, yTop], [half, yTop + rise]], xe, T, endMat));
    return yTop + rise + th;
  }
  if (style === 'shed') {
    const rise = Math.max(3, D * 0.2), p = rise / D, hr = D + 2 * o, len = Math.hypot(hr, p * hr), th = 0.45, ang = Math.atan(p);
    b.push(mid, yTop + rise / 2 + th / 2 + 0.1, D / 2, 0, ang);
    b.part('slope', 'deform', () => b.box(-(W + 2 * o) / 2, -th / 2, -len / 2, W + 2 * o, th, len, roofMat));
    if (skylights) addSky(skyXs(skylights).map((x) => [x - mid, len * 0.1, th / 2]));
    if (solar) solarOn(W + 2 * o - 3, len * 0.8, th / 2);
    b.pop();
    for (const xe of [x0 - T / 2, x1 - T / 2]) b.prismX([[-T / 2, yTop], [D + T / 2, yTop], [D + T / 2, yTop + 0.1], [-T / 2, yTop + rise + 0.1]], xe, T, endMat);
    // clerestory band on the tall back wall
    b.box(x0 - T / 2, yTop, -T / 2, W + T, rise, T, endMat);
    for (let x = x0 + 2; x < x1 - 4; x += 6) b.box(x, yTop + 0.6, -T / 2 - 0.06, 4, Math.max(1.2, rise - 1.6), 0.08, 'glass', { cast: false });
    return yTop + rise + th;
  }
  // flat roof with parapet
  b.box(x0 - T / 2, yTop, -T / 2, W + T, 0.7, D + T, 'membrane');
  const ph = 1.8;
  b.box(x0 - T / 2, yTop, -T / 2, W + T, ph, T, endMat);
  b.box(x0 - T / 2, yTop, D - T / 2, W + T, ph, T, endMat);
  b.box(x0 - T / 2, yTop, -T / 2, T, ph, D + T, endMat);
  b.box(x1 - T / 2, yTop, -T / 2, T, ph, D + T, endMat);
  b.box(x0 - T / 2 - 0.1, yTop + ph, -T / 2 - 0.1, W + T + 0.2, 0.2, T + 0.2, 'trim');
  b.box(x0 - T / 2 - 0.1, yTop + ph, D - T / 2 - 0.1, W + T + 0.2, 0.2, T + 0.2, 'trim');
  if (skylights) addSky(skyXs(skylights).map((x) => [x0 + x, D * 0.42, yTop + 0.7]));
  if (solar) {
    const cols = Math.max(1, Math.floor((W - 4) / 3.6)), rows = Math.max(1, Math.floor((D - 6) / 6.5));
    for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
      b.push(x0 + 2 + i * 3.6 + 1.65, yTop + 1.4 + 0.075, 2.5 + j * 6.5 + 2.7, 0, -0.18);
      b.box(-1.65, -0.075, -2.7, 3.3, 0.15, 5.4, 'solar');
      b.pop();
    }
  }
  return yTop + ph;
}

export function tree(b: Builder, x: number, z: number, k = 1): void {
  b.cyl(x, 0, z, 0.55 * k, 0.75 * k, 9 * k, 'trunk');
  b.sphere(x, 12 * k, z, 5.2 * k, 'canopy', 0.85);
  b.sphere(x + 2.6 * k, 10.5 * k, z + 1.5 * k, 3.6 * k, 'canopy2', 0.85);
  b.sphere(x - 2.4 * k, 11 * k, z - 1.2 * k, 3.4 * k, 'canopy', 0.85);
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
function site(c: Ctx, s: State, sol: Solution, L: Level[], inside: boolean, cutAt: number): void {
  const { b } = c, { W, D } = sol;
  const topAdu = L[L.length - 1];
  const lay = topAdu.lay!;
  const framing = b.framing;
  b.framing = false;
  b.part('ground', 'deform', () => b.disc(W / 2, D / 2, 220, 'grass', 40));
  // patio band around the building
  b.part('patio', 'deform', () => b.box(-3.5, 0, -3.5, W + 7, 0.08, D + 7, 'patio', { cast: false, unit: 6 }));

  // the main house (framed with the new part from outside when they are one building: see buildSingle)
  b.framing = framing && whole(s, inside);
  const hw = houseW(W);
  if (s.type === 'detached' || s.type === 'garage' || s.type === 'conversion') {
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
  b.part('entry-features', 'deform', () => {
  if (entryLv && entryLv.entry === 'front' && ent) {
    const ex = ent.at;
    if (deckOn) {
      const dw = Math.max(10, Math.min(lay.Wpub + 1, W));
      b.box(-0.2, 0, D + T / 2, dw, 0.9, 9, 'deck');
      b.box(ex - 2.5, 0, D + T / 2 + 9, 5, 0.45, 1.3, 'deck');
    } else if (s.opts.porch) b.box(ex - 4, 0, D + T / 2, 8, 0.45, 5.5, 'slab');
    if (s.opts.porch && !inside) {
      const px0 = Math.max(-0.6, ex - 4.4), px1 = Math.min(W + 0.6, ex + 4.4);
      b.box(px0, 8.6, D, px1 - px0, 0.45, 6.2, 'trim');
      b.box(px0 + 0.2, 0, D + 5.6, 0.45, 8.6, 0.45, 'trim');
      b.box(px1 - 0.65, 0, D + 5.6, 0.45, 8.6, 0.45, 'trim');
    }
  } else if (entryLv && entryLv.entry === 'west') {
    if (s.opts.porch && !inside) b.box(-5.3, entryLv.y + 7.9, D - 6.6, 5.5, 0.4, 6.2, 'trim');
    if (deckOn && (!inside || cutAt >= 1)) {
      const y = entryLv.y, bw = Math.min(lay.Wpub + 0.5, 16);
      b.box(0, y - 0.6, D + T / 2, bw, 0.6, 5, 'deck');
      b.box(0, y, D + 5, bw, 3.4, 0.08, 'showerGlass', { cast: false });
      b.box(0, y + 3.4, D + 4.9, bw, 0.18, 0.25, 'rail');
      b.box(bw - 0.1, y, D + T / 2, 0.08, 3.4, 4.8, 'showerGlass', { cast: false });
      b.box(bw - 0.2, y + 3.4, D + T / 2, 0.25, 0.18, 4.8, 'rail');
      if (s.type === 'garage') for (const x of [0.2, bw - 0.6]) b.box(x, 0, D + 4.4, 0.4, y - 0.6, 0.4, 'rail');
    }
  }
  if (s.type === 'detached' && L.length === 2 && deckOn && !inside) {
    // second-floor balcony over the deck
    const y = L[1].y, bw = Math.min(L[1].lay!.Wpub, 12);
    if (bw >= 5) {
      b.box(0, y - 0.6, D + T / 2, bw, 0.6, 4.5, 'deck');
      b.box(0, y, D + 4.6, bw, 3.4, 0.08, 'showerGlass', { cast: false });
      b.box(0, y + 3.4, D + 4.5, bw, 0.18, 0.25, 'rail');
    }
  }
  });

  // mini-split condenser
  if (s.opts.ac) b.part('ac', 'deform', () => {
    const ax = W + 1.2, az = D * 0.45;
    b.box(ax, 0, az, 1.3, 0.3, 3.2, 'slab');
    b.box(ax + 0.1, 0.3, az + 0.1, 1.1, 2.3, 3, 'appliance');
    b.cyl(ax + 1.25, 1.45, az + 1.6, 0.95, 0.95, 0.05, 'black', 20, true);
  });

  // fences, trees and planting: the setting, not framed
  b.framing = false;
  const fx0 = Math.min(-hw - 24, -30), fx1 = W + 18, fz0 = -16, fz1 = D + 36;
  for (let x = fx0, i = 0; x < fx1; x += 8, i++) b.part(`fence-back-${i}`, 'deform', () => b.box(x, 0, fz0, 8.05, 6, 0.4, 'fence', { unit: 6 }));
  for (let z = fz0, i = 0; z < fz1; z += 8, i++) b.part(`fence-side-${i}`, 'deform', () => b.box(fx1, 0, z, 0.4, 6, Math.min(8.05, fz1 - z), 'fence', { unit: 6 }));
  b.part('tree-back-east', 'deform', () => tree(b, W + 9, -9, 1.2));
  b.part('tree-back-west', 'deform', () => tree(b, -10, -9, 0.95));
  if (s.type === 'above' || s.type === 'attached' || s.type === 'jadu') b.part('tree-house', 'deform', () => tree(b, -hw - 14, D + 14, 1));

  if (s.opts.landscape) {
    // stepping stones from the entry, shrubs and planting beds
    const west = !!entryLv && entryLv.entry === 'west';
    const sx = ent ? (west ? -2.4 : ent.at) : W / 2;
    const sz = west ? D + 13 : D + (deckOn ? 10.5 : 6);
    for (let i = 0; i < 7; i++) b.part(`stone-${i}`, 'deform', () => b.box(sx - 1.5 + (i % 2 ? 0.3 : -0.3), 0, sz + i * 2.6, 3, 0.14, 1.8, 'stone', { cast: false }));
    for (let x = 1.5, i = 0; x < W - 1; x += 4.5, i++) {
      if (ent && Math.abs(x - ent.at) < 5 && entryLv!.entry === 'front') continue;
      b.part(`shrub-front-${i}`, 'deform', () => b.sphere(x, 1, D + 1.6, 1.4, 'shrub', 0.75));
    }
    b.part('bed-side', 'deform', () => b.box(W + 0.8, 0, 1, 2.4, 0.3, D - 2, 'mulch', { cast: false }));
    for (let z = 2.5, i = 0; z < D - 1; z += 3.2, i++) b.part(`plant-side-${i}`, 'deform', () => b.sphere(W + 2, 0.9, z, 1.05, z % 2 ? 'flower' : 'shrub', 0.8));
    b.part('bed-back', 'deform', () => b.box(-6, 0, -12, W + 8, 0.3, 3, 'mulch', { cast: false }));
    for (let x = -4, i = 0; x < W + 2; x += 3.5, i++) b.part(`shrub-back-${i}`, 'deform', () => b.sphere(x, 1.1, -10.6, 1.3, 'shrub', 0.85));
    b.part('tree-landscape-east', 'deform', () => tree(b, W + 16, -2, 0.9));
    b.part('tree-landscape-front', 'deform', () => tree(b, -8, D + 22, 0.8));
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
export function buildSingle(b: Builder, s: State, sol: Solution, view: 'outside' | 'inside' = 'outside', level = 0, kit: InsideKit | null = null): Framing {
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
  b.part('site', 'deform', () => site(c, s, sol, L, inside, cutAt));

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
