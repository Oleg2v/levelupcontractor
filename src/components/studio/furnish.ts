/**
 * ADU Studio layout engine, part 3: what stands in the rooms. Furniture and the open-plan
 * labels, all from a FloorLayout. The 3D cutaway and the floor plan both draw from these lists,
 * so they always agree. Only the full studio loads this (the homepage section shows the outside).
 *
 * Nothing is put down blind. Each floor first gets its keep-clear zones: every door's swing and
 * the way up to it, the hall and its mouth, the front door, the stair with its landings, the
 * walk from the entry to the rooms, and the windows (for anything tall). A piece then goes to the
 * first spot where it is inside its room, off those zones and off everything placed before it.
 * A piece that finds no spot is tried smaller, and left out if it still does not fit.
 *
 * Pure: no DOM, no three.js. Units are feet; y is the height above the floor.
 */
import type { State } from './data';
import { SZ, STAIR_X, clamp, type FloorLayout, type Room, type Side } from './layout';
import { kitchenRun, openingsFor, stairRect, type Entry, type Opening } from './openings';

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
export interface ZoneLabel { name: string; x: number; z: number }
/** entry and shared: as for openingsFor (the furniture keeps off the doors and windows). */
export interface FurnishOpts { ac?: boolean; entry?: Entry; shared?: Side | null }

interface Rect { x: number; z: number; w: number; d: number }
const hit = (a: Rect, b: Rect, e = 0.05) => a.x < b.x + b.w - e && b.x < a.x + a.w - e && a.z < b.z + b.d - e && b.z < a.z + a.d - e;

/** One floor while it is being furnished. */
class Space {
  /** floor that stays empty */
  clear: Rect[] = [];
  /** in front of the windows: nothing between these heights */
  wins: (Rect & { y0: number; y1: number })[] = [];
  /** footprints already used */
  taken: Rect[] = [];
  out: Item[] = [];
  /** Can something from height y0 to y1 stand on `r`? soft: door swings and walkways may cross it (a clearance, not a thing). */
  free(r: Rect, y0 = 0, y1 = 3, soft = false): boolean {
    for (const t of this.taken) if (hit(r, t)) return false;
    if (soft) return true;
    for (const c of this.clear) if (hit(r, c)) return false;
    for (const w of this.wins) if (y1 > w.y0 && y0 < w.y1 && hit(r, w)) return false;
    return true;
  }
}

type Put = (u: number, v: number, wu: number, dv: number, y: number, h: number, m: string, extra?: Partial<Item>) => Item;
interface Frame { along: number; deep: number; rect(u: number, v: number, wu: number, dv: number): Rect; put: Put }

// frame(room, side): place things against one wall. u runs along that wall,
// v runs from the wall into the room.
function frame(room: Rect, side: Side): Frame {
  const ns = side === 'n' || side === 's';
  const along = ns ? room.w : room.d, deep = ns ? room.d : room.w;
  const rect = (u: number, v: number, wu: number, dv: number): Rect => {
    if (side === 'n') return { x: room.x + u, z: room.z + v, w: wu, d: dv };
    if (side === 's') return { x: room.x + u, z: room.z + room.d - v - dv, w: wu, d: dv };
    if (side === 'e') return { z: room.z + u, x: room.x + room.w - v - dv, w: dv, d: wu };
    return { z: room.z + u, x: room.x + v, w: dv, d: wu };
  };
  const put: Put = (u, v, wu, dv, y, h, m, extra = {}) => ({ ...rect(u, v, wu, dv), y, h, m, ...extra });
  return { along, deep, rect, put };
}
const OPP: Record<Side, Side> = { n: 's', s: 'n', e: 'w', w: 'e' };
const SIDES: Side[] = ['n', 's', 'e', 'w'];
/** A room's walls, `first` first, the door's wall last. */
const wallsOf = (r: Room, first: Side) => [first, ...SIDES.filter((x) => x !== first && x !== r.doorSide), ...(r.doorSide && r.doorSide !== first ? [r.doorSide] : [])];

/** Along one wall: the free position nearest to `pref` for a wu x dv footprint, or null. */
function slide(sp: Space, f: Frame, wu: number, dv: number, y1: number, pref: number, v = 0): number | null {
  const max = f.along - wu;
  if (max < -0.01 || v + dv > f.deep + 0.01) return null;
  const top = Math.max(0, max), u0 = clamp(pref, 0, top), n = Math.ceil(top / 0.25) + 1;
  for (let k = 0; k <= n; k++) for (const sg of k ? [-1, 1] : [1]) {
    const u = u0 + sg * k * 0.25;
    if (u < -0.01 || u > top + 0.01) continue;
    if (sp.free(f.rect(clamp(u, 0, top), v, wu, dv), 0, y1)) return clamp(u, 0, top);
  }
  return null;
}
/** Anywhere in `zone`: the free place for a w x d footprint whose centre is nearest to (px, pz), or null. */
function nearest(sp: Space, zone: Rect, w: number, d: number, px: number, pz: number, y1 = 3): Rect | null {
  if (w > zone.w + 0.01 || d > zone.d + 0.01) return null;
  const first: Rect = { x: clamp(px - w / 2, zone.x, zone.x + zone.w - w), z: clamp(pz - d / 2, zone.z, zone.z + zone.d - d), w, d };
  if (sp.free(first, 0, y1)) return first;
  let best: Rect | null = null, bd = Infinity;
  for (let x = zone.x; x <= zone.x + zone.w - w + 0.01; x += 0.5) for (let z = zone.z; z <= zone.z + zone.d - d + 0.01; z += 0.5) {
    const dist = (x + w / 2 - px) ** 2 + (z + d / 2 - pz) ** 2;
    if (dist >= bd) continue;
    const r = { x, z, w, d };
    if (sp.free(r, 0, y1)) { best = r; bd = dist; }
  }
  return best;
}
const clip = (r: Rect, to: Rect): Rect => {
  const x = Math.max(r.x, to.x), z = Math.max(r.z, to.z);
  return { x, z, w: Math.min(r.x + r.w, to.x + to.w) - x, d: Math.min(r.z + r.d, to.z + to.d) - z };
};

// ---- The floor's keep-clear zones ----------------------------------------
function spaceFor(lay: FloorLayout, ops: Opening[], entry: Entry): Space {
  const sp = new Space();
  const { W, D, Wpub } = lay;
  for (const d of lay.doors) {
    const g = d.b - d.a;
    // the swing inside the room, and the way up to the door outside it
    sp.clear.push(d.axis === 'h' ? { x: d.a, w: g, z: d.into > 0 ? d.c : d.c - g, d: g } : { z: d.a, d: g, x: d.into > 0 ? d.c : d.c - g, w: g });
    sp.clear.push(d.axis === 'h' ? { x: d.a, w: g, z: d.into > 0 ? d.c - 2.6 : d.c, d: 2.6 } : { z: d.a, d: g, x: d.into > 0 ? d.c - 2.6 : d.c, w: 2.6 });
  }
  if (lay.hall) sp.clear.push(lay.hall);
  for (const o of ops) {
    const a = o.at - o.w / 2;
    const strip = (deep: number): Rect => (o.side === 'n' ? { x: a, w: o.w, z: 0, d: deep } : o.side === 's' ? { x: a, w: o.w, z: D - deep, d: deep } : o.side === 'w' ? { z: a, d: o.w, x: 0, w: deep } : { z: a, d: o.w, x: W - deep, w: deep });
    if (o.kind === 'door' || o.kind === 'slider') sp.clear.push(strip(3.2));
    else sp.wins.push({ ...strip(0.7), y0: o.sill + 0.1, y1: o.sill + o.h - 0.1 });
  }
  // The walk from the entry to the rooms: along the right edge of the open-plan side, where the
  // hall (or the column of doors) begins, and across the front for a side entry.
  if (lay.fl.public === 'living' && lay.Wpriv > 0) {
    const from = lay.hall ? lay.hall.z : Math.min(...lay.doors.map((d) => d.a));
    const to = entry === 'west' ? D - 1.3 : D;
    sp.clear.push({ x: Wpub - 3.2, z: from, w: 3.2, d: to - from });
  }
  if (lay.fl.public === 'living' && entry === 'west') sp.clear.push({ x: 0, z: D - 4.7, w: Wpub, d: 3.4 });
  return sp;
}

const done = new WeakMap<FloorLayout, ZoneLabel[]>();

export function furnishFloor(lay: FloorLayout, s: State, opts: FurnishOpts = {}): Item[] {
  const entry = opts.entry ?? 'none';
  const sp = spaceFor(lay, openingsFor(lay, s, entry, opts.shared ?? null), entry);
  const labels: ZoneLabel[] = [];
  // the open-plan side first: its stair and walkways are zones the rooms' doors already respect
  furnishPublic(sp, lay, s, opts, labels);
  for (const r of lay.rooms) {
    if (r.kind === 'bed') furnishBed(sp, r, s);
    else if (r.kind === 'bath') furnishBath(sp, r, s);
    else if (r.kind === 'half') furnishHalf(sp, r, s);
    else if (r.kind === 'laundry') furnishLaundry(sp, r);
    else if (r.kind === 'closet' || r.kind === 'wic') furnishCloset(sp, r);
  }
  done.set(lay, labels);
  return sp.out.filter((it) => it.w > 0.01 && it.d > 0.01 && it.h > 0);
}

/** Labels for the open-plan side (plan view and 3D cutaway): one for each group of furniture that is there. */
export function zoneLabels(lay: FloorLayout): ZoneLabel[] { return done.get(lay) || []; }

// ---- Beds ------------------------------------------------------------------
/** A bed on `fp` (its whole footprint), head against `head`. */
function bedItems(sp: Space, fp: Rect, head: Side, room: Rect) {
  const f = frame(fp, head), bw = f.along, bl = f.deep, out = sp.out;
  out.push({ ...clip(f.rect(-1.3, bl * 0.4, bw + 2.6, bl * 0.8), room), y: 0.01, h: 0.03, m: 'rug' });
  out.push(f.put(0, 0, bw, 0.35, 0, 3, 'wood'));                        // headboard: below a window's sill
  out.push(f.put(0, 0.3, bw, bl - 0.3, 0, 1.05, 'wood', { plan: true, label: 'bed' }));
  out.push(f.put(0.1, 0.35, bw - 0.2, bl - 0.5, 1.05, 0.75, 'linen'));
  out.push(f.put(0.05, bl * 0.6, bw - 0.1, bl * 0.38, 1.8, 0.1, 'throw'));
  out.push(f.put(0.35, 0.55, bw / 2 - 0.55, 1.15, 1.8, 0.45, 'linen'));
  out.push(f.put(bw / 2 + 0.2, 0.55, bw / 2 - 0.55, 1.15, 1.8, 0.45, 'linen'));
  sp.taken.push(fp);
}

function furnishBed(sp: Space, r: Room, s: State) {
  const sizes: [number, number][] = [r.primary ? [6.4, 6.9] : s.bedSize === 'cozy' ? [4.6, 6.4] : [5.1, 6.8], [4.6, 6.4], [3.3, 6.4]];
  for (const [bw, bl] of sizes) for (const side of wallsOf(r, r.back!)) {
    const f = frame(r, side);
    const u = slide(sp, f, bw, bl, 3.05, (f.along - bw) / 2);
    if (u === null) continue;
    bedItems(sp, f.rect(u, 0, bw, bl), side, r);
    for (const nu of [u - 1.75, u + bw + 0.25]) {
      const n = f.rect(nu, 0.1, 1.5, 1.4);
      if (nu < 0 || nu + 1.5 > f.along || !sp.free(n, 0, 2)) continue;
      sp.out.push({ ...n, y: 0, h: 2, m: 'wood', plan: true });
      sp.taken.push(n);
    }
    return;
  }
}

function furnishCloset(sp: Space, r: Room) {
  for (const len of [0, 4, 3, 2]) for (const dep of [1.8, 1.2]) for (const side of wallsOf(r, r.back!)) {
    const f = frame(r, side), wu = len || f.along - 0.2;
    if (wu < 1.5 || wu > f.along - 0.19) continue;
    const u = slide(sp, f, wu, dep, 6.8, 0.1);
    if (u === null) continue;
    sp.out.push(f.put(u, 0, wu, dep, 0, 6.8, 'shelf', { plan: true }));
    sp.taken.push(f.rect(u, 0, wu, dep));
    return;
  }
}

// ---- Baths -----------------------------------------------------------------
/** A fixture against a wall, with clear floor in front of it. */
function fixture(sp: Space, r: Room, sides: Side[], wu: number, dv: number, y1: number, front: number, pref: (f: Frame, side: Side) => number): { f: Frame; u: number } | null {
  for (const side of sides) {
    const f = frame(r, side);
    if (dv + front > f.deep + 0.01) continue;
    const max = f.along - wu;
    if (max < -0.01) continue;
    const u0 = clamp(pref(f, side), 0, Math.max(0, max));
    for (let k = 0; k <= Math.ceil(Math.max(0, max) / 0.25) + 1; k++) for (const sg of k ? [-1, 1] : [1]) {
      const u = u0 + sg * k * 0.25;
      if (u < -0.01 || u > max + 0.01) continue;
      const uc = clamp(u, 0, Math.max(0, max));
      if (!sp.free(f.rect(uc, 0, wu, dv), 0, y1) || !sp.free(f.rect(uc, dv, wu, front), 0, 0, true)) continue;
      sp.taken.push(f.rect(uc, 0, wu, dv));
      sp.clear.push(f.rect(uc, dv, wu, front));
      return { f, u: uc };
    }
  }
  return null;
}
/** Tile on a wall: full height, or up to the sill where a window is. */
function tile(sp: Space, piece: Rect) {
  const w = sp.wins.find((x) => hit(piece, x, 0.01));
  sp.out.push({ ...piece, y: 0, h: w ? w.y0 - 0.15 : 6.6, m: 'showerWall' });
}

function furnishBath(sp: Space, r: Room, s: State) {
  const lvl = s.fb || 'signature';
  const tub = s.bathStyle === 'tub';
  const out = sp.out;
  const door = r.doorSide!;
  // 1. Tub or shower: across the end of the room that is away from the door; in a corner if that end is taken.
  const ends: Side[] = r.d >= r.w ? ['n', 's'] : ['w', 'e'];
  if (door === ends[0] || (door !== ends[1] && doorNear(sp, r, ends[0]))) ends.reverse();
  let wet: Rect | null = null;
  const bd = tub ? 2.75 : 3;
  for (const end of ends) {
    const f = frame(r, end);
    if (f.along > 8.6 || f.deep < bd + 2.4) continue;
    const band = f.rect(0, 0, f.along, bd);
    // (the glass leaves a 2.2 ft way in at one side)
    const glass = f.rect(0, bd - 0.08, f.along - 2.2, 0.08);
    if (!sp.free(band, 0, 0.3) || (!tub && !sp.free(glass, 0.25, 6.6))) continue;
    wet = band;
    tile(sp, f.rect(0, 0, f.along, 0.08));
    if (tub) {
      const tl = Math.min(f.along - 0.1, 5.5);
      out.push(f.put(0.05, 0.08, tl, bd - 0.08, 0, 1.8, 'porcelain', { plan: true, label: 'tub' }));
      if (f.along - tl > 0.6) out.push(f.put(tl + 0.1, 0.08, f.along - tl - 0.15, bd - 0.08, 0, 1.9, 'showerWall', { plan: true }));
    } else {
      out.push(f.put(0, 0.08, f.along, bd - 0.08, 0, 0.25, 'showerFloor', { plan: true, label: 'shower' }));
      out.push({ ...glass, y: 0.25, h: 6.4, m: 'glass' });
    }
    sp.clear.push(f.rect(tub ? 0 : f.along - 2.2, bd, tub ? f.along : 2.2, 1.4));
    break;
  }
  if (!wet) {
    const [a, b] = tub ? [5, 2.6] : [3.2, 3.2];
    search: for (const [wu, dv] of tub ? [[a, b], [b, a]] : [[a, b]]) for (const side of wallsOf(r, OPP[door])) for (const far of [true, false]) {
      const f = frame(r, side);
      if (wu > f.along || dv + 2 > f.deep) continue;
      const u = far ? f.along - wu : 0;
      const fp = f.rect(u, 0, wu, dv);
      const g1 = f.rect(u, dv - 0.06, wu, 0.06), g2 = f.rect(far ? u : u + wu - 0.06, 0, 0.06, dv);
      if (!sp.free(fp, 0, 0.3) || (!tub && (!sp.free(g1, 0.25, 6.6) || !sp.free(g2, 0.25, 6.6)))) continue;
      wet = fp;
      tile(sp, f.rect(u, 0, wu, 0.08));
      if (tub) out.push({ ...fp, y: 0, h: 1.8, m: 'porcelain', plan: true, label: 'tub' });
      else {
        out.push({ ...fp, y: 0, h: 0.25, m: 'showerFloor', plan: true, label: 'shower' });
        out.push({ ...g1, y: 0.25, h: 6.4, m: 'glass' });
        out.push({ ...g2, y: 0.25, h: 6.4, m: 'glass' });
      }
      sp.clear.push(f.rect(u, dv, wu, 1.4));
      break search;
    }
  }
  if (wet) sp.taken.push(wet);
  // 2. Toilet: beside the tub or shower. 3. Vanity: toward the door.
  const beside = (f: Frame, side: Side) => {
    if (!wet) return 0;
    const lo = side === 'n' || side === 's' ? wet.x - r.x : wet.z - r.z, len = side === 'n' || side === 's' ? wet.w : wet.d;
    return lo < 0.1 ? lo + len + 0.2 : lo - 2.4;
  };
  const awayFrom = (f: Frame, side: Side) => (beside(f, side) > f.along / 2 ? 0.25 : f.along);
  const walls = wallsOf(r, ends.includes('n') ? 'e' : 's');
  const wc = fixture(sp, r, walls, 2.2, 2.4, 2.6, 1.4, beside);
  if (wc) {
    out.push(wc.f.put(wc.u + 0.3, 0, 1.6, 2.4, 0, 1.4, 'porcelain', { plan: true, label: 'wc' }));
    out.push(wc.f.put(wc.u + 0.3, 0, 1.6, 0.7, 1.4, 1.2, 'porcelain'));
  }
  const float = lvl !== 'essential';             // floating vanity from Signature up
  const dbl = lvl === 'luxe' || (lvl === 'signature' && r.name === 'Primary bath');
  for (const [vw, vd] of [...(dbl ? [[5.2, 1.75]] : []), [2.6, 1.75], [2, 1.5]]) {
    const v = fixture(sp, r, walls, vw, vd, 2.95, 1.5, awayFrom);
    if (!v) continue;
    vanityItems(sp, v.f, v.u, vw, vd, float, vw > 4 ? 2 : 1);
    break;
  }
}
/** Is the room's door in the half of the room next to wall `end`? */
function doorNear(sp: Space, r: Room, end: Side): boolean {
  const sw = sp.clear.find((c) => c.x >= r.x - 0.01 && c.z >= r.z - 0.01 && c.x + c.w <= r.x + r.w + 0.01 && c.z + c.d <= r.z + r.d + 0.01);
  if (!sw) return false;
  const c = end === 'n' || end === 's' ? (sw.z + sw.d / 2 - r.z) / r.d : (sw.x + sw.w / 2 - r.x) / r.w;
  return end === 'n' || end === 'w' ? c < 0.5 : c > 0.5;
}
function vanityItems(sp: Space, f: Frame, u: number, vw: number, vd: number, float: boolean, sinks: number) {
  const out = sp.out, vy = float ? 0.9 : 0, vh = float ? 1.9 : 2.8;
  out.push(f.put(u, 0, vw, vd, vy, vh, 'vanity', { plan: true, label: 'vanity' }));
  out.push(f.put(u, 0, vw, vd + 0.05, 2.8, 0.12, 'counter'));
  for (let i = 0; i < sinks; i++) out.push(f.put(u + vw * (i + 0.5) / sinks - 0.15, 0.05, 0.3, 0.35, 2.92, 0.55, 'fixture'));
  // (no mirror across a window)
  const mirror = f.rect(u + 0.1, 0, vw - 0.2, 0.08);
  if (sp.free(mirror, 3.9, 6.5, false)) out.push({ ...mirror, y: 3.9, h: 2.6, m: 'mirror' });
}

function furnishHalf(sp: Space, r: Room, s: State) {
  const float = (s.fb || 'signature') !== 'essential';
  const far = OPP[r.doorSide!];
  for (const wu of [2.2, 1.7]) {
    const wc = fixture(sp, r, wallsOf(r, far), wu, 2.3, 2.6, 1.2, (f) => (f.along - wu) / 2);
    if (!wc) continue;
    sp.out.push(wc.f.put(wc.u + (wu - 1.6) / 2, 0, 1.6, 2.3, 0, 1.4, 'porcelain', { plan: true, label: 'wc' }));
    sp.out.push(wc.f.put(wc.u + (wu - 1.6) / 2, 0, 1.6, 0.7, 1.4, 1.2, 'porcelain'));
    break;
  }
  for (const [vw, vd] of [[2, 1.5], [1.6, 1.3]]) {
    const v = fixture(sp, r, wallsOf(r, far), vw, vd, 2.95, 1.2, (f) => f.along);
    if (!v) continue;
    vanityItems(sp, v.f, v.u, vw, vd, float, 1);
    break;
  }
}

function furnishLaundry(sp: Space, r: Room) {
  const out = sp.out;
  if (r.name !== 'W/D') {
    // side by side under a counter, cabinets above
    for (const side of wallsOf(r, r.back!)) {
      const f = frame(r, side);
      const u = slide(sp, f, 5.1, 2.6, 7.4, 0.2);
      if (u === null) continue;
      out.push(f.put(u + 0.1, 0.1, 2.4, 2.4, 0, 3, 'appliance', { plan: true, label: 'wd' }));
      out.push(f.put(u + 2.6, 0.1, 2.4, 2.4, 0, 3, 'appliance', { plan: true, label: 'wd' }));
      out.push(f.put(u + 0.1, 0, 4.9, 2.5, 3.05, 0.12, 'counter'));
      out.push(f.put(u + 0.1, 0, 4.9, 1.1, 5, 2.4, 'cabinetUp'));
      sp.taken.push(f.rect(u, 0, 5.1, 2.6));
      const cu = slide(sp, f, 2.4, 2, 2.9, u + 5.3);
      if (cu !== null) { out.push(f.put(cu, 0, 2.4, 2, 0, 2.9, 'cabinetUp', { plan: true })); sp.taken.push(f.rect(cu, 0, 2.4, 2)); }
      return;
    }
  }
  // stacked
  for (const side of wallsOf(r, r.back!)) {
    const f = frame(r, side);
    const u = slide(sp, f, 2.6, 2.6, 6.4, (f.along - 2.6) / 2);
    if (u === null) continue;
    out.push(f.put(u + 0.1, 0.1, 2.4, 2.4, 0, 3.1, 'appliance', { plan: true, label: 'wd' }));
    out.push(f.put(u + 0.1, 0.1, 2.4, 2.4, 3.15, 3.1, 'appliance'));
    sp.taken.push(f.rect(u, 0, 2.6, 2.6));
    return;
  }
}

// ---- The open-plan side ----------------------------------------------------
function furnishPublic(sp: Space, lay: FloorLayout, s: State, opts: FurnishOpts, labels: ZoneLabel[]) {
  const { fl, Wpub: Wp, D } = lay;
  const out = sp.out;
  const zone: Rect = { x: 0, z: 0, w: Wp, d: D };
  const st = stairRect(lay);
  // The stair: a straight run along the left wall, 3 ft clear at its foot (by the front wall)
  // and at its head. Nothing stands on it, on its landings or on the way to them.
  if (fl.stair === 'up') {
    for (let i = 0; i < 12; i++) out.push({ x: 0.15, z: st.z1 - 1 - i, w: 3.7, d: 1, y: i * 0.83, h: 0.83, m: 'stair', plan: i === 0, label: i === 0 ? 'stair' : undefined, planRect: i === 0 ? { x: 0.15, z: st.z0, w: 3.7, d: SZ.stairL } : undefined });
    sp.clear.push({ x: 0, z: st.z0, w: STAIR_X, d: D - st.z0 });
    sp.clear.push({ x: 0, z: st.z1 - 0.2, w: Wp, d: D - st.z1 + 0.2 });
  } else if (fl.stair === 'down') {
    out.push({ x: 0.1, z: st.z0, w: 3.8, d: SZ.stairL, y: -0.02, h: 0.04, m: 'void', plan: true, label: 'stair' });
    out.push({ x: 3.95, z: st.z0, w: 0.12, d: SZ.stairL, y: 0, h: 3.4, m: 'rail' });
    out.push({ x: 0.1, z: st.z1 - 0.06, w: 3.97, d: 0.12, y: 0, h: 3.4, m: 'rail' });
    sp.clear.push({ x: 0, z: st.z0 - SZ.landing, w: STAIR_X, d: SZ.stairL + SZ.landing });
    // from the landing, beside the stair, to the hall
    const z0 = Math.min(st.z0 - SZ.landing, lay.hall ? lay.hall.z : D), z1 = Math.max(st.z0, lay.hall ? lay.hall.z + lay.hall.d : 0);
    sp.clear.push({ x: STAIR_X - 0.3, z: z0, w: Wp - STAIR_X + 0.3, d: z1 - z0 });
  }
  if (fl.public === 'loft') {
    const back = st.z0 - SZ.landing;
    const f = frame({ ...zone, d: Math.max(0, back) }, 'n');
    const u = back >= 4.4 ? slide(sp, f, 4.6, 4.2, 2.5, 0.6) : null;
    if (u !== null) {
      out.push(f.put(u, 0.1, 4.6, 2, 0, 2.5, 'wood', { plan: true }));
      out.push(f.put(u + 1.45, 2.4, 1.7, 1.7, 0, 1.6, 'fabric', { plan: true }));
      sp.taken.push(f.rect(u, 0, 4.6, 4.2));
    }
    labels.push(u !== null ? { name: 'Loft', x: Wp / 2, z: Math.min(back - 0.8, 5.4) } : { name: 'Loft', x: (STAIR_X + Wp) / 2, z: st.z0 + 3 });
    return;
  }

  // Kitchen along the back wall (beside the stair, if there is one). Finish level changes
  // cabinets, backsplash, island edge and fridge.
  const lvl = s.fk || 'signature';
  const { k, x0, runL, base, isl, kw } = kitchenRun(lay);
  const kd = SZ.kdepth[k];
  const baseRun = (x: number, z: number, w: number, d: number, upper = true, skip: [number, number] | null = null) => {
    out.push({ x, z, w, d, y: 0, h: 2.9, m: 'cabinet', plan: true });
    out.push({ x, z, w, d: d + 0.05, y: 2.9, h: 0.15, m: 'counter' });
    if (upper) {
      const parts = skip ? [[x, skip[0]], [skip[1], x + w]] : [[x, x + w]];
      for (const [a, b] of parts) if (b - a > 0.8) out.push({ x: a, z, w: b - a, d: 1.1, y: 5, h: 2.6, m: 'cabinetUp' });
      if (lvl !== 'essential') out.push({ x, z, w, d: 0.06, y: 3.05, h: 1.95, m: lvl === 'luxe' ? 'counter' : 'backsplash' });
    }
    sp.taken.push({ x, z, w, d });
  };
  const sinkX = x0 + base / 2;
  baseRun(x0, 0, base, 2.1, true, [sinkX - 2, sinkX + 2]);
  out.push({ x: x0 + base, z: 0, w: 2.6, d: 2.4, y: 0, h: 6.3, m: lvl === 'luxe' ? 'cabinetUp' : 'steel', plan: true, label: 'fridge' });
  sp.taken.push({ x: x0 + base, z: 0, w: 2.6, d: 2.4 });
  out.push({ x: sinkX - 1, z: 0.3, w: 2, d: 1.3, y: 3.04, h: 0.04, m: 'steel' });
  out.push({ x: sinkX - 0.15, z: 0.12, w: 0.3, d: 0.35, y: 3.05, h: 0.9, m: 'fixture' });
  if (base > 6) out.push({ x: Math.max(x0 + 0.4, sinkX - 4.4), z: 0.2, w: 2.4, d: 1.7, y: 3.05, h: 0.04, m: 'black' });
  if (k === 'galley') baseRun(x0, 6.1, Math.min(base, runL - 0.7), 2.1, false);
  if (k === 'l' || k === 'island') baseRun(x0, 2.1, 2.1, Math.min(6.8, D * 0.35), false);
  if (isl) {
    const ix = isl.x, iw = isl.w;
    const top: Rect = { x: ix - 0.2, z: 6.1, w: iw + 0.4, d: 3.6 };
    out.push({ x: ix, z: 6.2, w: iw, d: 3.2, y: 0, h: 2.9, m: 'cabinet', plan: true });
    out.push({ ...top, y: 2.9, h: 0.15, m: 'counter' });
    if (lvl === 'luxe') for (const ex of [ix - 0.2, ix + iw + 0.05]) out.push({ x: ex, z: 6.1, w: 0.15, d: 3.6, y: 0, h: 2.9, m: 'counter' });
    sp.taken.push(top);
    const n = iw >= 5.5 ? 3 : 2;
    for (let i = 0; i < n; i++) {
      const stool: Rect = { x: ix + 0.4 + i * (iw - 2) / (n - 1), z: 9.75, w: 1.2, d: 1.2 };
      if (sp.free(stool, 0, 2.4)) { out.push({ ...stool, y: 0, h: 2.4, m: 'wood' }); sp.taken.push(stool); }
    }
  }
  // the kitchen's own floor: its aisles stay empty
  sp.clear.push({ x: x0, z: 0, w: Math.min(Wp - x0, kw + 0.4), d: kd });
  labels.push({ name: k === 'kitchenette' ? 'Kitchenette' : 'Kitchen', x: x0 + Math.min(runL, Wp - x0) / 2, z: Math.min(kd * 0.6, 5) });

  // Seating and dining share what is left. Largest sofa first; a combination where the dining
  // table also fits wins over a larger sofa alone.
  const front = opts.entry === 'west' || fl.stair ? D - 4.9 : D - 0.9;     // seating ends here
  const x1 = Wp - (lay.Wpriv > 0 ? 3.2 : 0.3), xs = fl.stair ? STAIR_X + 0.2 : 0.3;
  const seat: Rect = { x: xs, z: 0.3, w: x1 - xs, d: Math.max(0, front - 0.3) };
  const all: Rect = { x: 0.3, z: 0.3, w: Wp - 0.6, d: D - 0.6 };
  const mark = () => ({ t: sp.taken.length, c: sp.clear.length, o: out.length });
  const undo = (m: { t: number; c: number; o: number }) => { sp.taken.length = m.t; sp.clear.length = m.c; out.length = m.o; };

  type Seat = { fp: Rect; back: Side; sw: number; table: boolean };
  const sofas: Seat[] = [];
  /** Places to try for a sofa: facing the front windows (centred, then to the left), else along the left side facing across the room. */
  const sofaSpots = (sw: number, table: boolean): Seat[] => {
    const deep = table ? 6.2 : 3, got: Seat[] = [];
    const add = (fp: Rect | null, back: Side) => { if (fp && !got.some((g) => g.back === back && Math.abs(g.fp.x - fp.x) + Math.abs(g.fp.z - fp.z) < 0.4)) got.push({ fp, back, sw, table }); };
    add(nearest(sp, seat, sw, deep, (xs + x1) / 2, front - deep / 2), 'n');
    add(nearest(sp, seat, sw, deep, xs + sw / 2, front - deep / 2), 'n');
    add(nearest(sp, seat, deep, sw, xs + deep / 2, front - sw / 2), 'w');
    return got;
  };
  const sofaItems = (q: Seat) => {
    const f = frame(q.fp, q.back), sw = q.sw;
    out.push({ ...clip(f.rect(-1, -0.6, sw + 2, 7.2), zone), y: 0.01, h: 0.03, m: 'rug' });
    out.push(f.put(0, 0, sw, 3, 0, 1.45, 'fabric', { plan: true, label: 'sofa' }));
    out.push(f.put(0, 0, sw, 0.8, 1.45, 1.5, 'fabric'));
    out.push(f.put(0, 0.8, 0.6, 2.2, 1.45, 0.6, 'fabric'));
    out.push(f.put(sw - 0.6, 0.8, 0.6, 2.2, 1.45, 0.6, 'fabric'));
    sp.taken.push(f.rect(0, 0, sw, 3));
    if (q.table) {
      const tw = Math.min(3.6, sw - 1);
      out.push(f.put((sw - tw) / 2, 3.9, tw, 2, 0, 1.35, 'woodDark', { plan: true }));
      sp.taken.push(f.rect((sw - tw) / 2, 3.9, tw, 2));
      sp.clear.push(f.rect(0, 3, sw, 0.9));
    }
  };
  // dining: table with chairs on two sides, as one footprint
  type Dine = { fp: Rect; tw: number; td: number; turn: boolean; seats: number };
  const tryTable = (): Dine | null => {
    const px = x0 + Math.min(kw, Wp - x0) / 2 + (fl.stair ? 0 : 0.8);
    for (const [tw, td, seats] of fl.studio ? [[2.6, 2.6, 1]] : [[5, 3, 2], [3.6, 3, 1], [2.6, 2.6, 1]]) for (const turn of [false, true]) {
      const w = turn ? td + 3 : tw, d = turn ? tw : td + 3;
      const fp = nearest(sp, all, w, d, px, kd + 0.5 + d / 2);
      if (fp) return { fp, tw, td, turn, seats };
    }
    return null;
  };
  const tableItems = (q: Dine) => {
    const f = frame(q.fp, q.turn ? 'w' : 'n');
    out.push(f.put(0, 1.5, q.tw, q.td, 2.4, 0.15, 'wood', { plan: true, label: 'table' }));
    out.push(f.put(0.3, 1.8, q.tw - 0.6, q.td - 0.6, 0, 2.4, 'woodDark'));
    for (let i = 0; i < q.seats; i++) {
      const u = q.seats === 1 ? (q.tw - 1.4) / 2 : i ? q.tw - 2 : 0.6;
      out.push(f.put(u, 0.1, 1.4, 1.3, 0, 1.5, 'fabric', { plan: true }));
      out.push(f.put(u, 1.6 + q.td, 1.4, 1.3, 0, 1.5, 'fabric', { plan: true }));
    }
    sp.taken.push(q.fp);
  };

  /** The sofa, and the dining table if one fits with it. A studio's table is a small extra. */
  const seating = (): { sofa: Seat | null; dine: Dine | null } => {
    let sofa: Seat | null = null;
    const start = mark();
    for (const [sw, table] of [[7.5, true], [6.2, true], [4.8, true], [6.2, false], [4.8, false], [4, false]] as [number, boolean][]) for (const q of sofaSpots(sw, table)) {
      if (!sofa) sofa = q;
      sofaItems(q);
      const t = tryTable();
      if (t) { tableItems(t); return { sofa: q, dine: t }; }
      if (fl.studio) return { sofa: q, dine: null };
      undo(start);
    }
    if (sofa) { sofaItems(sofa); return { sofa, dine: null }; }
    const t = tryTable();
    if (t) tableItems(t);
    return { sofa: null, dine: t };
  };
  let sofa: Seat | null = null, dine: Dine | null = null, bed: Rect | null = null;
  if (fl.studio) {
    // the bed: by the left wall, past the kitchen; the first size and direction that leaves room for a sofa
    const start = mark();
    let alone: [Rect, Side] | null = null;
    search: for (const [bw, bl] of [[5.1, 6.8], [4.6, 6.4]]) for (const [w, d, head] of [[bl, bw, 'w'], [bw, bl, 'n']] as [number, number, Side][]) {
      for (const [px, pz] of [[xs + w / 2, kd + 0.6 + d / 2], [x1 - w / 2, 0.3 + d / 2], [x1 - w / 2, front - d / 2]]) {
        const fp = nearest(sp, all, w, d, px, pz, 3.05);
        if (!fp) continue;
        if (!alone) alone = [fp, head];
        bedItems(sp, fp, head, zone);
        const got = seating();
        if (got.sofa) { bed = fp; ({ sofa, dine } = got); break search; }
        undo(start);
      }
    }
    if (!bed && alone) { bed = alone[0]; bedItems(sp, alone[0], alone[1], zone); ({ sofa, dine } = seating()); }
  } else ({ sofa, dine } = seating());
  if (dine) labels.push({ name: 'Dining', x: dine.fp.x + dine.fp.w / 2, z: dine.fp.z + dine.fp.d / 2 });
  if (sofa) {
    const f = frame(sofa.fp, sofa.back);
    const c = f.rect(sofa.sw / 2, sofa.table ? 3.4 : 3.6, 0, 0);
    labels.push({ name: fl.studio ? 'Living + sleeping' : 'Living', x: clamp(c.x, 1, Wp - 1), z: clamp(c.z, 1, D - 1) });
    // an armchair in a large room, and a plant in a free corner
    if (Wp - xs >= 15) {
      const ch = nearest(sp, seat, 2.7, 2.7, c.x + (sofa.back === 'n' ? -sofa.sw / 2 - 2.4 : 0), c.z + (sofa.back === 'n' ? 1 : sofa.sw / 2 + 2.4), 2.6);
      if (ch && Math.hypot(ch.x - c.x, ch.z - c.z) < 12) { out.push({ ...ch, y: 0, h: 2.6, m: 'fabric2', plan: true }); sp.taken.push(ch); }
    }
  } else if (bed) labels.push({ name: 'Living + sleeping', x: clamp(bed.x + bed.w / 2, 1, Wp - 1), z: Math.min(D - 1, bed.z + bed.d + 1.5) });
  for (const [px, pz] of [[Wp - 1.75, D - 1.75], [0.25, D - 1.75], [Wp - 1.75, kd + 0.3]]) {
    const p: Rect = { x: px, z: pz, w: 1.5, d: 1.5 };
    if (px < xs - 0.1 || !sp.free(p, 0, 4.2)) continue;
    out.push({ x: px + 0.15, z: pz + 0.15, w: 1.2, d: 1.2, y: 0, h: 1.6, m: 'pot' });
    out.push({ ...p, y: 1.6, h: 2.6, m: 'leaf' });
    sp.taken.push(p);
    break;
  }
  if (opts.ac) out.push({ x: Wp - 0.85, z: clamp(D - 9, 0, D - 3.2), w: 0.8, d: 3.2, y: 7.1, h: 1.05, m: 'appliance' });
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
