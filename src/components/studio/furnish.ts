/**
 * ADU Studio layout engine, part 2: what stands in the rooms and what is in the outside walls.
 * Furniture, windows and doors, the open-plan labels and the building's levels, all from a
 * FloorLayout. The 3D scene and the floor plan both draw from these lists, so they always agree.
 *
 * Pure: no DOM, no three.js. Units are feet; y is the height above the floor.
 */
import type { State } from './data';
import { SZ, clamp, type FloorLayout, type Room, type Side, type Solution } from './layout';

/** A box of furniture: floor rectangle (x, z, w, d), bottom y and height h, material name `m`. */
export interface Item {
  x: number;
  z: number;
  w: number;
  d: number;
  y: number;
  h: number;
  m: string;
  /** drawn on the floor plan */
  plan?: boolean;
  label?: string;
  /** the plan draws this rectangle instead of the item's own (a stair's whole run) */
  planRect?: { x: number; z: number; w: number; d: number };
}
export type OpeningKind = 'door' | 'window' | 'slider' | 'garage';
/** An opening in an outside wall: centered `at` along `side`, `w` wide, from `sill` up `h`. */
export interface Opening {
  side: Side;
  at: number;
  w: number;
  sill: number;
  h: number;
  kind: OpeningKind;
  style?: 'panel' | 'glass' | 'wood';
}
export type Entry = 'front' | 'west' | 'none';
export interface Level {
  kind: 'adu' | 'garage' | 'house';
  name: string;
  lay?: FloorLayout;
  entry?: Entry;
  /** a side that touches the house (no windows, an inside wall) */
  shared?: Side | null;
  /** 'house': the outside walls take the house's finish (a JADU is part of the house) */
  skin?: 'house' | null;
  i: number;
  /** floor height above the ground */
  y: number;
  size: { W: number; D: number };
}
export interface ZoneLabel { name: string; x: number; z: number }

type Put = (u: number, v: number, wu: number, dv: number, y: number, h: number, m: string, extra?: Partial<Item>) => Item;

// frame(room, side): place things against one wall. u runs along that wall,
// v runs from the wall into the room.
function frame(room: Room, side: Side): { along: number; deep: number; put: Put } {
  const ns = side === 'n' || side === 's';
  const along = ns ? room.w : room.d, deep = ns ? room.d : room.w;
  const put: Put = (u, v, wu, dv, y, h, m, extra = {}) => {
    let x: number, z: number, w: number, d: number;
    if (side === 'n') { x = room.x + u; z = room.z + v; w = wu; d = dv; }
    else if (side === 's') { x = room.x + u; z = room.z + room.d - v - dv; w = wu; d = dv; }
    else if (side === 'e') { z = room.z + u; x = room.x + room.w - v - dv; w = dv; d = wu; }
    else { z = room.z + u; x = room.x + v; w = dv; d = wu; }
    return { x, z, w, d, y, h, m, ...extra };
  };
  return { along, deep, put };
}

function edgeLen(room: Room, side: Side) { return side === 'n' || side === 's' ? room.w : room.d; }
const OPP: Record<Side, Side> = { n: 's', s: 'n', e: 'w', w: 'e' };

export function furnishFloor(lay: FloorLayout, s: State, opts: { ac?: boolean } = {}): Item[] {
  const out: Item[] = [];
  for (const r of lay.rooms) {
    if (r.kind === 'bed') furnishBed(r, s, out);
    else if (r.kind === 'flex') furnishFlex(r, out);
    else if (r.kind === 'bath' || r.kind === 'half') furnishBath(r, s, out);
    else if (r.kind === 'laundry') furnishLaundry(r, out);
    else if (r.kind === 'closet' || r.kind === 'wic') { const f = frame(r, r.back!); out.push(f.put(0.1, 0, f.along - 0.2, Math.min(1.8, f.deep - 0.3), 0, 6.8, 'shelf', { plan: true })); }
  }
  furnishPublic(lay, s, out, opts);
  // (a sliver of a closet can ask for shelves of no depth: nothing to draw)
  return out.filter((it) => it.w > 0.01 && it.d > 0.01 && it.h > 0);
}

function furnishBed(r: Room, s: State, out: Item[]) {
  const f = frame(r, r.back!);
  const [bw, bl] = r.primary ? [6.4, 6.9] : s.bedSize === 'cozy' ? [4.6, 6.4] : [5.1, 6.8];
  const u = (f.along - bw) / 2;
  out.push(f.put(u - 1.3, bl * 0.4, bw + 2.6, Math.min(bl * 0.8, f.deep - bl * 0.4 - 0.3), 0.01, 0.03, 'rug'));
  out.push(f.put(u - 0.1, 0, bw + 0.2, 0.35, 0, 3.6, 'wood'));
  out.push(f.put(u, 0.3, bw, bl - 0.3, 0, 1.05, 'wood', { plan: true, label: 'bed' }));
  out.push(f.put(u + 0.1, 0.35, bw - 0.2, bl - 0.5, 1.05, 0.75, 'linen'));
  out.push(f.put(u + 0.05, bl * 0.6, bw - 0.1, bl * 0.38, 1.8, 0.1, 'throw'));
  out.push(f.put(u + 0.35, 0.55, bw / 2 - 0.55, 1.15, 1.8, 0.45, 'linen'));
  out.push(f.put(u + bw / 2 + 0.2, 0.55, bw / 2 - 0.55, 1.15, 1.8, 0.45, 'linen'));
  if (u >= 1.9) {
    out.push(f.put(u - 1.75, 0.1, 1.5, 1.4, 0, 2, 'wood', { plan: true }));
    out.push(f.put(u + bw + 0.25, 0.1, 1.5, 1.4, 0, 2, 'wood', { plan: true }));
  }
}

function furnishFlex(r: Room, out: Item[]) {
  const f = frame(r, r.back!);
  const u = (f.along - 4.6) / 2;
  out.push(f.put(u, 0, 4.6, 2, 0, 2.5, 'wood', { plan: true }));
  out.push(f.put(u + 1.5, 2.4, 1.7, 1.7, 0, 1.6, 'fabric', { plan: true }));
  if (f.along > 9) out.push(f.put(0.2, 0, 2.6, 1.2, 0, 6.5, 'shelf', { plan: true }));
}

function furnishBath(r: Room, s: State, out: Item[]) {
  const lvl = s.fb || 'signature';
  // Put the fixtures on the longest wall that does not have the door.
  const sides = (['n', 's', 'e', 'w'] as Side[]).filter((x) => x !== r.doorSide);
  sides.sort((a, b) => (edgeLen(r, b) - edgeLen(r, a)) || (Number(b === OPP[r.doorSide!]) - Number(a === OPP[r.doorSide!])));
  const f = frame(r, sides[0]);
  const float = lvl !== 'essential';             // floating vanity from Signature up
  const vy = float ? 0.9 : 0, vh = float ? 1.9 : 2.8;
  const faucet = (put: Put, u: number) => out.push(put(u - 0.15, 0.05, 0.3, 0.35, 2.92, 0.55, 'fixture'));
  if (r.kind === 'half') {
    out.push(f.put(0.25, 0, 2, 1.5, vy, vh, 'vanity', { plan: true }));
    out.push(f.put(0.25, 0, 2, 1.55, 2.8, 0.12, 'counter'));
    faucet(f.put, 1.25);
    out.push(f.put(Math.min(2.6, f.along - 1.8), 0, 1.6, 2.3, 0, 1.4, 'porcelain', { plan: true, label: 'wc' }));
    return;
  }
  const tub = s.bathStyle === 'tub';
  const fixL = Math.min(tub ? 5 : 3.4, f.along - 2), fixD = Math.min(tub ? 2.6 : 3.4, f.deep - 2);
  const fu = f.along - fixL;
  out.push(f.put(fu, 0, fixL, 0.08, 0, 6.6, 'showerWall'));           // tiled wall behind the tub / shower
  if (tub) out.push(f.put(fu, 0.08, fixL, fixD - 0.08, 0, 1.8, 'porcelain', { plan: true, label: 'tub' }));
  else {
    out.push(f.put(fu, 0.08, fixL, fixD - 0.08, 0, 0.25, 'showerFloor', { plan: true, label: 'shower' }));
    out.push(f.put(fu, fixD - 0.06, fixL, 0.06, 0.25, 6.4, 'glass'));
  }
  const tu = Math.max(0.3, fu - 2.1);
  out.push(f.put(tu, 0, 1.6, 2.4, 0, 1.4, 'porcelain', { plan: true, label: 'wc' }));
  out.push(f.put(tu, 0, 1.6, 0.7, 1.4, 1.2, 'porcelain'));
  const avail = tu - 0.5;
  const dbl = (lvl === 'luxe' || (lvl === 'signature' && r.name === 'Primary bath'));
  if (avail >= 1.8) {
    const two = dbl && avail >= 4.8;
    const vw = two ? Math.min(5.2, avail) : Math.min(2.6, avail);
    out.push(f.put(0.25, 0, vw, 1.75, vy, vh, 'vanity', { plan: true, label: 'vanity' }));
    out.push(f.put(0.25, 0, vw, 1.8, 2.8, 0.12, 'counter'));
    if (two) { faucet(f.put, 0.25 + vw * 0.25); faucet(f.put, 0.25 + vw * 0.75); } else faucet(f.put, 0.25 + vw / 2);
    out.push(f.put(0.35, 0, vw - 0.2, 0.08, 3.9, 2.6, 'mirror'));
  } else {
    // narrow room: vanity goes on the wall across
    const g = frame(r, OPP[sides[0]]);
    const two = dbl && g.along - 1 >= 4.8;
    const vw = two ? Math.min(4.8, g.along - 1) : Math.min(2.6, g.along - 1);
    out.push(g.put(0.3, 0, vw, 1.6, vy, vh, 'vanity', { plan: true, label: 'vanity' }));
    out.push(g.put(0.3, 0, vw, 1.65, 2.8, 0.12, 'counter'));
    faucet(g.put, 0.3 + vw / 2);
  }
}

function furnishLaundry(r: Room, out: Item[]) {
  const f = frame(r, r.back!);
  if (r.name === 'W/D') {
    const u = Math.max(0.1, (f.along - 2.4) / 2);
    out.push(f.put(u, 0.1, 2.4, 2.4, 0, 3.1, 'appliance', { plan: true, label: 'wd' }));
    out.push(f.put(u, 0.1, 2.4, 2.4, 3.15, 3.1, 'appliance'));
  } else {
    out.push(f.put(0.2, 0.1, 2.4, 2.4, 0, 3, 'appliance', { plan: true, label: 'wd' }));
    out.push(f.put(2.7, 0.1, 2.4, 2.4, 0, 3, 'appliance', { plan: true, label: 'wd' }));
    out.push(f.put(0.2, 0, 4.9, 2.5, 3.05, 0.12, 'counter'));
    if (f.along > 7) out.push(f.put(5.3, 0, Math.min(2.5, f.along - 5.5), 2, 0, 2.9, 'cabinetUp', { plan: true }));
    out.push(f.put(0.2, 0, Math.min(f.along - 0.4, 7.5), 1.1, 5, 2.4, 'cabinetUp'));
  }
}

// Kitchen + living (or loft) on the left side of the floor
function kitchenRun(lay: FloorLayout) {
  const k = lay.fl.kitchen!;
  const runL = Math.max(4, Math.min(k === 'kitchenette' ? 8 : 12.5, lay.Wpub - 0.8));
  return { k, runL, base: runL - 2.6 };
}

function furnishPublic(lay: FloorLayout, s: State, out: Item[], opts: { ac?: boolean }) {
  const { fl, Wpub: Wp, D } = lay;
  const stairUp = fl.stair === 'up', stairDown = fl.stair === 'down';
  if (stairUp || stairDown) {
    const z0 = D - SZ.stairL;
    if (stairUp) for (let i = 0; i < 12; i++) out.push({ x: 0.15, z: D - 1 - i, w: 3.7, d: 1, y: i * 0.83, h: 0.83, m: 'stair', plan: i === 0, label: i === 0 ? 'stair' : undefined, planRect: i === 0 ? { x: 0.15, z: z0, w: 3.7, d: SZ.stairL } : undefined });
    else {
      out.push({ x: 0.1, z: z0, w: 3.8, d: SZ.stairL, y: -0.02, h: 0.04, m: 'void', plan: true, label: 'stair' });
      out.push({ x: 3.95, z: z0, w: 0.12, d: SZ.stairL, y: 0, h: 3.4, m: 'rail' });
    }
  }
  if (fl.public === 'loft') {
    const lx = stairDown ? 4.6 : 0.6;
    if (Wp - lx >= 4.5) {
      out.push({ x: lx, z: 0.3, w: Math.min(4.6, Wp - lx - 0.4), d: 2, y: 0, h: 2.5, m: 'wood', plan: true });
      out.push({ x: lx + 1.2, z: 2.6, w: 1.7, d: 1.7, y: 0, h: 1.6, m: 'fabric', plan: true });
      if (D > 18) out.push({ x: lx + 0.4, z: 7, w: 2.8, d: 2.8, y: 0, h: 1.4, m: 'fabric', plan: true });
    }
    return;
  }

  // Kitchen along the back wall. Finish level changes cabinets, backsplash, island edge and fridge.
  const lvl = s.fk || 'signature';
  const { k, base } = kitchenRun(lay);
  const kd = SZ.kdepth[k];
  const baseRun = (x: number, z: number, w: number, d: number, upper = true, skip: [number, number] | null = null) => {
    out.push({ x, z, w, d, y: 0, h: 2.9, m: 'cabinet', plan: true });
    out.push({ x, z, w, d: d + 0.05, y: 2.9, h: 0.15, m: 'counter' });
    if (upper) {
      const parts = skip ? [[x, skip[0]], [skip[1], x + w]] : [[x, x + w]];
      for (const [a, b] of parts) if (b - a > 0.8) out.push({ x: a, z, w: b - a, d: 1.1, y: 5, h: 2.6, m: 'cabinetUp' });
      if (lvl !== 'essential') out.push({ x, z, w, d: 0.06, y: 3.05, h: 1.95, m: lvl === 'luxe' ? 'counter' : 'backsplash' });
    }
  };
  const sinkX = base / 2;
  baseRun(0, 0, base, 2.1, true, [sinkX - 2, sinkX + 2]);
  out.push({ x: base, z: 0, w: 2.6, d: 2.4, y: 0, h: 6.3, m: lvl === 'luxe' ? 'cabinetUp' : 'steel', plan: true, label: 'fridge' });
  out.push({ x: sinkX - 1, z: 0.3, w: 2, d: 1.3, y: 3.04, h: 0.04, m: 'steel' });
  out.push({ x: sinkX - 0.15, z: 0.12, w: 0.3, d: 0.35, y: 3.05, h: 0.9, m: 'fixture' });
  if (base > 6) out.push({ x: Math.max(0.4, sinkX - 4.4), z: 0.2, w: 2.4, d: 1.7, y: 3.05, h: 0.04, m: 'black' });
  if (k === 'galley') baseRun(0, 6.1, Math.min(base, Wp - 1.5), 2.1, false);
  if (k === 'l' || k === 'island') baseRun(0, 2.1, 2.1, Math.min(6.8, D * 0.35), false);
  if (k === 'island' && Wp >= 11) {
    const iw = Math.min(6.4, Wp - 5.5), ix = Math.max(3.8, (Wp - iw) / 2 + 0.6);
    out.push({ x: ix, z: 6.2, w: iw, d: 3.2, y: 0, h: 2.9, m: 'cabinet', plan: true });
    out.push({ x: ix - 0.2, z: 6.1, w: iw + 0.4, d: 3.6, y: 2.9, h: 0.15, m: 'counter' });
    if (lvl === 'luxe') for (const ex of [ix - 0.2, ix + iw + 0.05]) out.push({ x: ex, z: 6.1, w: 0.15, d: 3.6, y: 0, h: 2.9, m: 'counter' });
    for (let i = 0; i < 3; i++) out.push({ x: ix + 0.6 + i * (iw - 1.2) / 2 - 0.6, z: 9.7, w: 1.2, d: 1.2, y: 0, h: 2.4, m: 'wood' });
  }

  const sx = stairUp ? 4.4 : 0;           // keep clear of the stair
  const freeW = Wp - sx;
  if (fl.studio) {
    // sleeping nook along the left wall
    const z = kd + 0.6;
    out.push({ x: 0.1, z, w: 6.8, d: 5.1, y: 0, h: 1.05, m: 'wood', plan: true, label: 'bed' });
    out.push({ x: 0.1, z: z - 0.1, w: 0.35, d: 5.3, y: 0, h: 3.4, m: 'wood' });
    out.push({ x: 0.45, z: z + 0.1, w: 6.2, d: 4.9, y: 1.05, h: 0.75, m: 'linen' });
    out.push({ x: 4.4, z: z + 0.05, w: 2.5, d: 5, y: 1.8, h: 0.1, m: 'throw' });
    out.push({ x: 0.55, z: z + 0.35, w: 1.1, d: 2, y: 1.8, h: 0.45, m: 'linen' });
    out.push({ x: 0.55, z: z + 2.7, w: 1.1, d: 2, y: 1.8, h: 0.45, m: 'linen' });
  } else if (D - kd > 16 && freeW >= 8) {
    const tw = freeW >= 11 ? 5 : 3.6, tx = sx + (freeW - tw) / 2 + (stairUp ? 0 : 0.8), tz = kd + 2.4;
    out.push({ x: tx, z: tz, w: tw, d: 3, y: 2.4, h: 0.15, m: 'wood', plan: true, label: 'table' });
    out.push({ x: tx + 0.3, z: tz + 0.3, w: tw - 0.6, d: 2.4, y: 0, h: 2.4, m: 'woodDark' });
    const chairs = tw >= 5 ? [tx + 0.6, tx + tw - 2] : [tx + (tw - 1.4) / 2];
    for (const cx of chairs) {
      out.push({ x: cx, z: tz - 1.4, w: 1.4, d: 1.3, y: 0, h: 1.5, m: 'fabric', plan: true });
      out.push({ x: cx, z: tz + 3.1, w: 1.4, d: 1.3, y: 0, h: 1.5, m: 'fabric', plan: true });
    }
  }
  // Living: sofa facing the front windows
  const sw = Math.min(7.5, freeW - 2.5);
  if (sw >= 4) {
    const lx = sx + (freeW - sw) / 2, sz = D - 9.2;
    out.push({ x: lx - 1, z: sz - 0.6, w: sw + 2, d: 7.2, y: 0.01, h: 0.03, m: 'rug' });
    out.push({ x: lx, z: sz, w: sw, d: 3, y: 0, h: 1.45, m: 'fabric', plan: true, label: 'sofa' });
    out.push({ x: lx, z: sz, w: sw, d: 0.8, y: 1.45, h: 1.5, m: 'fabric' });
    out.push({ x: lx, z: sz + 0.8, w: 0.6, d: 2.2, y: 1.45, h: 0.6, m: 'fabric' });
    out.push({ x: lx + sw - 0.6, z: sz + 0.8, w: 0.6, d: 2.2, y: 1.45, h: 0.6, m: 'fabric' });
    out.push({ x: lx + sw / 2 - 1.8, z: sz + 3.9, w: 3.6, d: 2, y: 0, h: 1.35, m: 'woodDark', plan: true });
    if (freeW >= 15) out.push({ x: sx + 0.8, z: D - 6.2, w: 2.7, d: 2.7, y: 0, h: 2.6, m: 'fabric2', plan: true });
    out.push({ x: Wp - 1.6, z: D - 1.6, w: 1.2, d: 1.2, y: 0, h: 1.6, m: 'pot' });
    out.push({ x: Wp - 1.75, z: D - 1.75, w: 1.5, d: 1.5, y: 1.6, h: 2.6, m: 'leaf' });
  }
  if (opts.ac) out.push({ x: Wp - 0.85, z: D - 9, w: 0.8, d: 3.2, y: 7.1, h: 1.05, m: 'appliance' });
}

export function furnishGarage(W: number, D: number): Item[] {
  const out: Item[] = [];
  const n = W >= 19 ? 2 : 1;
  const colors = ['car1', 'car2'];
  for (let i = 0; i < n; i++) {
    const cx = n === 2 ? W / 2 + (i ? 4.6 : -4.6) : W / 2;
    const z = D - 16.3;
    out.push({ x: cx - 3.1, z, w: 6.2, d: 15, y: 0.75, h: 2.1, m: colors[i], plan: true, label: 'car' });
    out.push({ x: cx - 2.75, z: z + 4.2, w: 5.5, d: 7, y: 2.85, h: 1.7, m: 'glassDark' });
    for (const [dx, dz] of [[-3.2, 2.2], [2.55, 2.2], [-3.2, 10.6], [2.55, 10.6]]) out.push({ x: cx + dx, z: z + dz, w: 0.65, d: 2.3, y: 0, h: 2.2, m: 'tire' });
  }
  out.push({ x: 0.3, z: 0.3, w: Math.min(8, W - 0.6), d: 2, y: 0, h: 3, m: 'shelf', plan: true });
  return out;
}

// ---- Windows and doors on the outside walls -----------------------------
/** entry: where the front door is; shared: a side that touches the house. */
export function openingsFor(lay: FloorLayout, s: State, entry: Entry = 'none', shared: Side | null = null): Opening[] {
  const o: Opening[] = [];
  const { fl, W, D, Wpub } = lay;
  if (fl.public === 'living') {
    let a = 0.6, b = Wpub - 0.6;
    if (entry === 'front') {
      const ex = clamp(Wpub - 2.4, 2.2, W - 2);
      o.push({ side: 's', at: ex, w: 3, sill: 0, h: 7, kind: 'door' });
      b = ex - 2.3;
    }
    if (fl.stair) a = Math.max(a, 4.4);
    const span = b - a;
    if (s.opts.slider && span >= 6.5) o.push({ side: 's', at: a + span / 2, w: Math.min(8, span - 0.4), sill: 0, h: 7, kind: 'slider' });
    else if (span >= 3.4) {
      const n = span >= 12 ? 2 : 1;
      for (let i = 0; i < n; i++) o.push({ side: 's', at: a + span * (i + 0.5) / n, w: Math.min(4.5, span / n - 1), sill: 2.5, h: 5, kind: 'window' });
    }
    if (shared !== 'w') {
      if (entry === 'west') o.push({ side: 'w', at: D - 3, w: 3, sill: 0, h: 7, kind: 'door' });
      const z1 = fl.kitchen === 'l' || fl.kitchen === 'island' ? 9.4 : 2.5, z2 = entry === 'west' ? D - 5.2 : fl.stair ? D - SZ.stairL - 0.4 : D - 1;
      if (z2 - z1 >= 4) o.push({ side: 'w', at: (z1 + z2) / 2, w: Math.min(5, z2 - z1 - 1.4), sill: 2.5, h: 5, kind: 'window' });
    }
    const { base } = kitchenRun(lay);
    if (base >= 4) o.push({ side: 'n', at: base / 2, w: Math.min(4, base - 1.5), sill: 4, h: 3, kind: 'window' });
  } else if (fl.public === 'loft' && Wpub >= 3) {
    o.push({ side: 's', at: Wpub / 2, w: Math.min(4.5, Wpub - 1.4), sill: 2.5, h: 5, kind: 'window' });
    if (shared !== 'w') o.push({ side: 'w', at: D * 0.35, w: 4, sill: 2.5, h: 5, kind: 'window' });
  }
  for (const r of lay.rooms) {
    const cx = r.x + r.w / 2, cz = r.z + r.d / 2;
    const touchE = Math.abs(r.x + r.w - W) < 0.05;
    if (r.kind === 'bed' || r.kind === 'flex') {
      o.push({ side: r.back === 's' ? 's' : 'n', at: cx, w: Math.min(r.primary ? 5 : 4, r.w - 2), sill: 3, h: 4.5, kind: 'window' });
      if (touchE && shared !== 'e') o.push({ side: 'e', at: cz, w: Math.min(4, r.d - 3), sill: 3, h: 4.5, kind: 'window' });
    } else if (r.kind === 'bath' || r.kind === 'half') {
      if (Math.abs(r.z + r.d - D) < 0.05) o.push({ side: 's', at: cx, w: Math.min(2.5, r.w - 1.5), sill: 5, h: 2, kind: 'window' });
      else if (Math.abs(r.z) < 0.05) o.push({ side: 'n', at: cx, w: Math.min(2.5, r.w - 1.5), sill: 5, h: 2, kind: 'window' });
      else if (touchE && shared !== 'e') o.push({ side: 'e', at: cz, w: Math.min(2.5, r.d - 1.5), sill: 5, h: 2, kind: 'window' });
    }
  }
  if (lay.hall && shared !== 'e') o.push({ side: 'e', at: lay.hall.z + lay.hall.d / 2, w: 2, sill: 3, h: 4, kind: 'window' });
  return o.filter((x) => x.w >= 1.4 && x.side !== shared);
}

export function openingsGarage(W: number, D: number): Opening[] {
  const o: Opening[] = [];
  const n = W >= 19 ? 2 : 1;
  for (let i = 0; i < n; i++) o.push({ side: 's', at: n === 2 ? W / 2 + (i ? 4.6 : -4.6) : W / 2, w: 8.4, sill: 0, h: 7.4, kind: 'garage' });
  o.push({ side: 'e', at: D - 4, w: 3, sill: 0, h: 7, kind: 'door' });
  o.push({ side: 'e', at: D * 0.35, w: 3, sill: 4, h: 3, kind: 'window' });
  return o;
}

export function openingsHouse(W: number, D: number, { door = true, skip = [] as Side[] } = {}): Opening[] {
  const o: Opening[] = [];
  const n = Math.max(1, Math.floor(W / 9));
  for (let i = 0; i < n; i++) {
    const at = W * (i + 0.5) / n;
    if (door && i === Math.floor(n / 2)) o.push({ side: 's', at, w: 3, sill: 0, h: 7, kind: 'door' });
    else o.push({ side: 's', at, w: 4, sill: 2.8, h: 4.6, kind: 'window' });
  }
  for (const side of ['e', 'w'] as Side[]) if (!skip.includes(side)) o.push({ side, at: D / 2, w: 4, sill: 2.8, h: 4.6, kind: 'window' });
  return o;
}

/** Labels for the open-plan side (plan view and 3D cutaway). */
export function zoneLabels(lay: FloorLayout): ZoneLabel[] {
  const { fl, Wpub, D } = lay;
  if (Wpub < 3) return [];
  if (fl.public === 'loft') return [{ name: 'Loft', x: Wpub / 2, z: Math.max(2.5, (D - SZ.stairL) / 2) }];
  const kd = SZ.kdepth[fl.kitchen!];
  const out: ZoneLabel[] = [{ name: fl.kitchen === 'kitchenette' ? 'Kitchenette' : 'Kitchen', x: Wpub / 2, z: Math.min(kd * 0.6, 5) }];
  if (fl.studio) out.push({ name: 'Living + sleeping', x: Wpub / 2, z: (kd + D) / 2 + 2 });
  else {
    if (D - kd > 16) out.push({ name: 'Dining', x: Wpub / 2 + 1.5, z: kd + 4 });
    out.push({ name: 'Living', x: Wpub / 2, z: D - 4.5 });
  }
  return out;
}

/** Floor-to-floor height (ft) and the ground slab's thickness. */
export const FLOOR_H = 10;
export const SLAB = 0.6;

/** Levels of a single building, bottom to top (shared by the 3D view and the plan). */
export function levelsFor(s: State, sol: Solution): Level[] {
  const f = sol.floors;
  const L: Omit<Level, 'i' | 'y' | 'size'>[] = [];
  if (s.type === 'garage') L.push({ kind: 'garage', name: 'Garage' }, { kind: 'adu', lay: f[0], entry: 'west', name: 'ADU' });
  else if (s.type === 'above') L.push({ kind: 'house', name: 'House' }, { kind: 'adu', lay: f[0], entry: 'west', name: 'ADU' });
  else if (f.length === 2) L.push({ kind: 'adu', lay: f[0], entry: 'front', name: 'Floor 1' }, { kind: 'adu', lay: f[1], entry: 'none', name: 'Floor 2' });
  else L.push({ kind: 'adu', lay: f[0], entry: 'front', shared: s.type === 'attached' || s.type === 'jadu' ? 'w' : null, skin: s.type === 'jadu' ? 'house' : null, name: s.type === 'jadu' ? 'JADU' : 'ADU' });
  return L.map((lv, i) => ({ ...lv, i, y: SLAB + i * FLOOR_H, size: { W: sol.W, D: sol.D } }));
}
