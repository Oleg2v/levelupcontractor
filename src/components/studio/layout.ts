/**
 * ADU Studio layout engine, part 1: the floor layout. Turns a design (State) into rooms, interior
 * walls and doors, and finds the smallest area that fits the chosen rooms.
 *
 * Pure: no DOM, no three.js. Units are feet. Floor coordinates: x runs left to right (0..W),
 * z runs back to front (0 = back wall, D = front wall).
 */
import { TYPES, type Kitchen, type State } from './data';

/** Room sizes the layout aims for (square feet, or feet where noted). */
export const SZ = {
  bed: { cozy: 100, standard: 125, spacious: 155 },
  primary: 180, wic: 30, full: 42, half: 22,
  laundry: { none: 0, closet: 14, room: 42 },
  kitchen: { kitchenette: 40, galley: 70, l: 85, island: 115 },
  /** how far the kitchen reaches into the room (ft) */
  kdepth: { kitchenette: 6.5, galley: 9.5, l: 10, island: 12.5 },
  hall: 3.5, living: 130, dining: 35, studioBed: 55,
  /** the inside stair of a two-story home: a straight run along the left wall, a landing at each end */
  stairW: 4, stairL: 12, landing: 3,
} as const;
/** Width the stair takes from the open-plan side (run plus rail). */
export const STAIR_X = 4.3;
/**
 * Smallest clear sizes a room is drawn at (ft): along its door wall, and from that wall inward
 * when the room sits in a row along the hall. Below these a room cannot hold what it is for.
 */
const MINW: Record<string, number> = { bed: 8.5, bath: 5, half: 3.2, laundry: 3, closet: 2 };
const ROW_MIN = 5.5;      // a row of baths: 5.5 ft deep at least (a 5.5 x 7.6 bath)
const BED_MIN = 9.5;      // a row of bedrooms
const HALL_MAX = 30;      // a hall is no longer than this
const BED_GROW = 1.3;     // a bedroom is at most this much larger than its size class
const ENCLOSED = new Set(['bed', 'bath', 'half', 'laundry', 'closet', 'wic']);

export type RoomKind = 'bed' | 'bath' | 'half' | 'laundry' | 'closet' | 'wic' | 'hall';
export type Side = 'n' | 's' | 'e' | 'w';

/** A room the program asks for. */
interface Want {
  kind: RoomKind;
  name: string;
  area: number;
  primary?: boolean;
}
/** A placed room. doorSide: the wall its door is in; back: the wall its furniture stands against. */
export interface Room {
  kind: RoomKind;
  name: string;
  area?: number;
  primary?: boolean;
  x: number;
  z: number;
  w: number;
  d: number;
  doorSide?: Side;
  back?: Side;
}
/** One floor's program: the open-plan side and the rooms. */
export interface FloorProgram {
  public: 'living' | 'loft';
  kitchen: Kitchen | null;
  studio: boolean;
  beds: Want[];
  ensuite: Want | null;
  /** baths, powder room and laundry: the row along the front */
  front: Want[];
  stair?: 'up' | 'down';
  /** where this floor is entered from outside: the front door, a door on the left side (a home on an upper floor), or not at all */
  entry: 'front' | 'west' | 'none';
}
/** A door in a partition: on the line `c` of `axis`, from a to b, opening `into` (+1 / -1). */
export interface Door {
  axis: 'h' | 'v';
  c: number;
  a: number;
  b: number;
  into: 1 | -1;
  room: Room;
}
export interface Wall {
  axis: 'h' | 'v';
  c: number;
  a: number;
  b: number;
}
export interface FloorLayout {
  fl: FloorProgram;
  W: number;
  D: number;
  /** widths of the open-plan side (left) and the private side (right) */
  Wpub: number;
  Wpriv: number;
  /** depths of the back row and the front row */
  dB: number;
  dF: number;
  hall: Room | null;
  rooms: Room[];
  ok: boolean;
  doors: Door[];
  walls: Wall[];
}
/** A spot on a lot the footprint has to fit. */
export interface Fix {
  maxW?: number;
  maxD?: number;
}
export interface Solution {
  W: number;
  D: number;
  floors: FloorLayout[];
  ok: boolean;
}

export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const sum = <T>(arr: T[], f: (x: T) => number) => arr.reduce((s, x) => s + f(x), 0);

/** Two floors: a detached home with a bedroom, and a bathroom for each floor (1½ baths or more). */
export function isTwoStory(s: State): boolean { return (s.type === 'detached' || s.type === 'sb9') && s.stories === 2 && s.beds > 0 && s.baths >= 1.5; }
export function hasPrimary(s: State): boolean { return !!s.primary && s.beds > 0 && s.baths >= 1.5 && s.type !== 'jadu'; }
export function kitchenOf(s: State): Kitchen { return s.type === 'jadu' ? 'kitchenette' : s.kitchen; }

// ---- 1. Program: which rooms go on which floor ----------------------------
/** null: these rooms cannot be split over two floors this way (a floor would be left without its bath). */
export function program(s: State, downBeds = 0): FloorProgram[] | null {
  const kitchen = kitchenOf(s);
  let full = Math.floor(s.baths);
  const half = s.baths % 1 ? 1 : 0;
  const fullA = SZ.full;
  const primary = hasPrimary(s);

  const beds: Want[] = [];
  for (let i = 0; i < s.beds; i++) {
    const p = primary && i === 0;
    beds.push({ kind: 'bed', primary: p, name: p ? 'Primary bedroom' : s.beds === 1 ? 'Bedroom' : `Bedroom ${i + 1}`, area: p ? SZ.primary : SZ.bed[s.bedSize] });
  }
  let ensuite: Want | null = null;
  if (primary) { ensuite = { kind: 'bath', name: 'Primary bath', area: fullA }; full--; }
  const baths: Want[] = [];
  for (let i = 0; i < full; i++) baths.push({ kind: 'bath', name: full > 1 ? `Bath ${i + 1}` : 'Bath', area: fullA });
  const halves: Want[] = half ? [{ kind: 'half', name: 'Powder room', area: SZ.half }] : [];
  const laundry: Want[] = s.laundry !== 'none' ? [{ kind: 'laundry', name: s.laundry === 'room' ? 'Laundry' : 'W/D', area: SZ.laundry[s.laundry] }] : [];

  if (!isTwoStory(s)) {
    // (laundry first: in a home without bedrooms these stack front to back, the bath nearest the entry)
    const entry = s.type === 'garage' || s.type === 'above' ? 'west' : 'front';
    return [{ public: 'living', kitchen, studio: s.beds === 0, beds, ensuite, front: [...laundry, ...halves, ...baths], entry }];
  }
  // Two floors. The living floor always has a toilet; bedrooms share a full bath on their own
  // floor whenever the home has one that is not the primary suite's.
  const upBeds = beds.slice(0, beds.length - downBeds), dnBeds = beds.slice(beds.length - downBeds);
  const shared = baths.length > 0;
  const down: Want[] = [];
  if (dnBeds.length) {
    if (!baths.length) return null;           // a bedroom downstairs needs a full bath there
    down.push(baths.shift()!);
  } else if (halves.length) down.push(halves.shift()!);
  else if (baths.length) down.push(baths.shift()!);
  else return null;
  if (shared && !baths.length && upBeds.some((b) => !b.primary)) return null;
  return [
    { public: 'living', kitchen, studio: false, beds: dnBeds, ensuite: null, front: [...laundry, ...down], stair: 'up', entry: 'front' },
    { public: 'loft', kitchen: null, studio: false, beds: upBeds, ensuite, front: [...halves, ...baths], stair: 'down', entry: 'none' },
  ];
}

/** Floor area the open-plan side needs. */
function pubMin(fl: FloorProgram, D: number): number {
  if (fl.public === 'loft') return pubMinW(fl) * D;
  return SZ.kitchen[fl.kitchen!] + SZ.living + (fl.studio ? SZ.studioBed : SZ.dining) + (fl.stair ? STAIR_X * D : 0);
}
/**
 * Its width: the kitchen run, a sofa and the way past them. With a stair, the stair's width is
 * added (the kitchen starts beside it); upstairs the landing needs 3 ft beside the stair.
 */
function pubMinW(fl: FloorProgram): number {
  if (fl.public === 'loft') return STAIR_X + 3;
  return (fl.kitchen === 'island' ? 11.5 : 8.5) + (fl.stair ? STAIR_X : 0);
}

/**
 * The kitchen on the floor: where the back-wall run starts (beside the stair, if there is one),
 * its length, the part left of the fridge, the island, and the width the kitchen takes.
 * column: a home without bedrooms, whose rooms' doors line the right edge (the run stops short).
 */
export function kitchenPlan(fl: FloorProgram, Wpub: number, priv: boolean, column: boolean) {
  const k = fl.kitchen!;
  const x0 = fl.stair ? STAIR_X : 0;
  const runL = Math.max(4, Math.min(k === 'kitchenette' ? 8 : 12.5, Wpub - x0 - (column ? 3.3 : 0.8)));
  // the island: 2.5 ft from the cabinet leg, and short of the walk along the right edge
  const ix = x0 + 4.6, iw = Math.min(6.4, Wpub - (priv ? 3.4 : 0.8) - ix);
  const isl = k === 'island' && iw >= 3 ? { x: ix, w: iw } : null;
  return { k, x0, runL, base: runL - 2.6, isl, kw: isl ? Math.max(runL, ix + iw + 0.2 - x0) : runL };
}

/**
 * Is there floor for the furniture the open-plan side is for: a sofa and a dining table (in a
 * studio: a bed and a sofa), next to the kitchen, off the walk from the entry to the rooms?
 * Measured the way furnish.ts places them, with some slack.
 */
function pubFits(fl: FloorProgram, Wpub: number, D: number, priv: boolean, column: boolean): boolean {
  if (fl.public === 'loft') return true;
  const kp = kitchenPlan(fl, Wpub, priv, column), kd = SZ.kdepth[kp.k];
  const front = fl.entry === 'west' || fl.stair ? D - 4.9 : D - 0.9;
  const xs = fl.stair ? STAIR_X + 0.2 : 0.3, x1 = Wpub - (priv ? 3.2 : fl.entry === 'front' ? 4 : 0.3);
  const Wf = x1 - xs, H = front - kd, E = x1 - (kp.x0 + kp.kw + 0.4);
  if (fl.studio) return (H >= 7 && Wf >= 9.8) || (H >= 8.9 && Wf >= 7) || (E >= 5.2 && H >= 4.2 && Wf >= 4.6);
  return (H >= 6.3 && Wf >= 6.2) || (H >= 3.6 && Wf >= 10.2) || (E >= 3.2 && H >= 3.6 && Wf >= 4.6);
}

// ---- 2. Floor layout ------------------------------------------------------
// Public zone (kitchen, dining, living) on the left; bedrooms along the back,
// a hall, then baths / laundry along the front on the right.
export function layoutFloor(fl: FloorProgram, W: number, D: number): FloorLayout {
  const rooms: Room[] = [];
  let ok = true, Wpriv = 0, hall: Room | null = null, dB = 0, dF = 0;
  // the stair and its two landings are fixed: 3 ft, the run, 3 ft
  if (fl.stair && D < SZ.stairL + 2 * SZ.landing - 0.01) ok = false;

  if (!fl.beds.length) {
    const col = column(fl.front, D, fl.kitchen ? SZ.kdepth[fl.kitchen] : 0);
    if (col) { Wpriv = col.cw; for (const r of col.rooms) rooms.push({ ...r, x: W - col.cw }); ok = ok && col.ok; }
  } else {
    // Bedrooms along the back; some can move to the front side of the hall (a double-loaded
    // hallway). Of the arrangements that fit, take the one with the shortest hall.
    let best: Rows | null = null;
    for (let move = 0; move < fl.beds.length; move++) {
      const r = rowsLayout(fl, W, D, move);
      const cost = (q: Rows) => (q.ok ? 0 : 1000) + q.Wpriv + (q.move ? 2 : 0);
      if (!best || cost(r) < cost(best) - 0.01) best = r;
    }
    ({ Wpriv, dB, dF, hall } = best!);
    rooms.push(...best!.rooms);
    ok = ok && best!.ok;
  }

  const Wpub = W - Wpriv;
  if (Wpub < pubMinW(fl) - 0.01 || Wpub * D < pubMin(fl, D) - 0.01 || !pubFits(fl, Wpub, D, Wpriv > 0, !hall)) ok = false;

  const lay: FloorLayout = { fl, W, D, Wpub, Wpriv, dB, dF, hall, rooms, ok, doors: [], walls: [] };
  lay.doors = doorsFor(lay);
  lay.walls = wallsFor(lay);
  return lay;
}

/**
 * A home without bedrooms: bath, powder room and laundry stack in one column on the right,
 * front to back, each at a size that works (a 5 x 8.4 bath, not a 9 x 4.6 one).
 */
function column(front: Want[], D: number, kd: number): { cw: number; rooms: Omit<Room, 'x'>[]; ok: boolean } | null {
  if (!front.length) return null;
  const depth = (r: Want, cw: number) => {
    const min = r.kind === 'bath' ? (cw >= 7.5 ? 5 : 7.5) : r.kind === 'half' ? (cw >= 6 ? 3.2 : 4) : r.name === 'W/D' ? 3 : 5.5;
    return Math.max(r.area / cw, min);
  };
  // Back to front: a closet with what is left over, then the rooms in the order that keeps the
  // bathroom doors (at the front end of each room) out of the kitchen's depth.
  const place = (order: Want[], cw: number, left: number) => {
    const rooms: Omit<Room, 'x'>[] = [];
    let z = 0, bad = 0;
    if (left >= 2.5) { rooms.push({ kind: 'closet', name: 'Closet', z: 0, w: cw, d: left, doorSide: 'w', back: 'e' }); z = left; }
    order.forEach((r, i) => {
      const d = depth(r, cw) + (left > 0 && left < 2.5 && i === order.length - 1 ? left : 0);
      rooms.push({ ...r, z, w: cw, d, doorSide: 'w', back: 'e' });
      z += d;
      if ((r.kind === 'bath' || r.kind === 'half') && z - 1.6 < kd) bad++;
    });
    return { cw, rooms, bad };
  };
  // the narrowest column whose rooms fit the depth and whose bathroom doors clear the kitchen
  const cw0 = front.some((r) => r.name === 'Laundry') ? 5.5 : 5;
  const orders = permutations(front);
  let best: ReturnType<typeof place> | null = null;
  for (let cw = cw0; cw <= 12.01 && !(best && !best.bad); cw += 0.5) {
    const left = D - sum(front, (r) => depth(r, cw));
    if (left < -0.01) continue;
    for (const order of orders) { const p = place(order, cw, Math.max(0, left)); if (!best || p.bad < best.bad) best = p; if (!p.bad) break; }
  }
  if (!best) return { ...place(front, cw0, 0), ok: false };
  return { cw: best.cw, rooms: best.rooms, ok: !best.bad };
}

function permutations<T>(a: T[]): T[][] {
  if (a.length < 2) return [a];
  return a.flatMap((x, i) => permutations([...a.slice(0, i), ...a.slice(i + 1)]).map((p) => [x, ...p]));
}

interface Rows { rooms: Room[]; Wpriv: number; dB: number; dF: number; hall: Room; ok: boolean; move: number }
/** A room in a row, before it has a place: its width, or the primary suite's bath + closet column. */
type Slot = { kind: RoomKind | 'pcol'; name?: string; area?: number; primary?: boolean; w: number; max?: number };

function rowsLayout(fl: FloorProgram, W: number, D: number, move: number): Rows {
  const rooms: Room[] = [];
  const backBeds = fl.beds.slice(0, fl.beds.length - move);
  const frontBeds = fl.beds.slice(fl.beds.length - move);
  const span = D - SZ.hall;

  // Row depths. Bedrooms keep to their size class: no deeper than 1.3x the class at the
  // narrowest width (or 16 ft), no shallower than a bed needs. Between those limits the two
  // rows are balanced so that neither is much longer than the other.
  const smallest = Math.min(...fl.beds.map((b) => b.area));
  const largest = Math.max(...backBeds.map((b) => b.area));
  const bedMax = Math.min(16, BED_GROW * smallest / MINW.bed);
  const bedLo = Math.max(BED_MIN, Math.sqrt(largest / 1.9));
  const frontLo = frontBeds.length ? BED_MIN : ROW_MIN;
  const backA = sum(backBeds, (b) => b.area) + (fl.ensuite && backBeds.some((b) => b.primary) ? fl.ensuite.area + SZ.wic : 0);
  const frontA = sum(fl.front, (r) => r.area) + sum(frontBeds, (b) => b.area);
  const lo = Math.max(bedLo, frontBeds.length ? span - bedMax : 0), hi = Math.min(bedMax, span - frontLo);
  const dB = clamp(span * backA / (backA + frontA), lo, Math.max(lo, hi));
  const dF = span - dB;
  let ok = hi >= lo - 0.01 && dF >= frontLo - 0.01;

  const bedSlot = (b: Want, d: number): Slot => { const w = Math.max(b.area / d, MINW.bed); return { ...b, w, max: Math.max(w, Math.min(BED_GROW * b.area / d, 1.75 * d)) }; };
  const back: Slot[] = [];
  for (const b of backBeds) {
    back.push(bedSlot(b, dB));
    if (b.primary && fl.ensuite) back.push({ kind: 'pcol', w: Math.max(7, (fl.ensuite.area + SZ.wic) / dB) });
  }
  const front: Slot[] = [
    ...fl.front.map((r): Slot => {
      const w = Math.max(r.area / dF, r.name === 'Laundry' ? 5.5 : MINW[r.kind] || 3);
      return { ...r, w, max: r.kind === 'bath' ? Math.max(w, Math.min(8.5, 72 / dF)) : w };
    }),
    ...frontBeds.map((b) => bedSlot(b, dF)),
  ];
  // The longer row sets the hall; the shorter one first widens its rooms a little (bedrooms,
  // then baths), and what is still left becomes a closet off the hall. Spare floor area as a
  // whole goes to the living space, not to the rooms.
  const fill = (row: Slot[], to: number) => {
    let left = to - sum(row, (r) => r.w);
    if (left <= 0.01) return;
    for (const kind of ['bed', 'bath']) {
      const rs = row.filter((r) => r.kind === kind && r.max! > r.w);
      const room = sum(rs, (r) => r.max! - r.w);
      const give = Math.min(left, room);
      if (give > 0) { for (const r of rs) r.w += give * (r.max! - r.w) / room; left -= give; }
    }
    if (left >= MINW.closet) row.push({ kind: 'closet', name: left > 7 ? 'Storage' : 'Closet', w: left });
    else if (left > 0.01) for (const r of row) r.w += left / row.length;   // (under 2 ft: shared by the row)
  };
  const Wpriv = Math.max(sum(back, (r) => r.w), sum(front, (r) => r.w));
  fill(back, Wpriv);
  fill(front, Wpriv);

  let x = W - Wpriv;
  for (const r of back) {
    if (r.kind === 'pcol') {
      const eD = clamp(fl.ensuite!.area / r.w, 5.5, dB - 4);
      rooms.push({ ...fl.ensuite!, x, z: 0, w: r.w, d: eD, doorSide: 'w', back: 'e' });
      rooms.push({ kind: 'wic', name: 'Closet', x, z: eD, w: r.w, d: dB - eD, doorSide: 'w', back: 'e' });
    } else rooms.push({ ...room(r), x, z: 0, d: dB, doorSide: 's', back: 'n' });
    x += r.w;
  }
  x = W - Wpriv;
  for (const r of front) { rooms.push({ ...room(r), x, z: dB + SZ.hall, d: dF, doorSide: 'n', back: 's' }); x += r.w; }
  const hall: Room = { kind: 'hall', name: 'Hall', x: W - Wpriv, z: dB, w: Wpriv, d: SZ.hall };
  if (W - Wpriv < pubMinW(fl) - 0.01 || (W - Wpriv) * D < pubMin(fl, D) - 0.01 || !pubFits(fl, W - Wpriv, D, true, false)) ok = false;
  if (Wpriv > HALL_MAX) ok = false;
  return { rooms, Wpriv, dB, dF, hall, ok, move };
}
const room = (r: Slot) => ({ kind: r.kind as RoomKind, name: r.name!, area: r.area, primary: r.primary, w: r.w });

/** Door widths (ft). Closets and the washer/dryer closet get a narrow leaf: it has to swing clear of what is inside. */
const DOOR_W: Record<string, number> = { bed: 2.8, bath: 2.4, half: 2.2, laundry: 2.8, closet: 2.2, wic: 2.4 };

// Doors sit at one end of their wall, not in the middle: the swing then lands on a side wall
// and the rest of the room stays free. In the column of a home without bedrooms they sit at the
// front end, away from the kitchen.
function doorsFor(lay: FloorLayout): Door[] {
  const doors: Door[] = [];
  for (const r of lay.rooms) {
    if (!ENCLOSED.has(r.kind)) continue;
    const len = r.doorSide === 'n' || r.doorSide === 's' ? r.w : r.d;
    const g = Math.min(r.name === 'W/D' ? 2.2 : DOOR_W[r.kind], len - 0.6);
    const off = Math.min(0.4, (len - g) / 2);
    if (r.doorSide === 'n') doors.push({ axis: 'h', c: r.z, a: r.x + off, b: r.x + off + g, into: 1, room: r });
    if (r.doorSide === 's') doors.push({ axis: 'h', c: r.z + r.d, a: r.x + off, b: r.x + off + g, into: -1, room: r });
    if (r.doorSide === 'w') {
      // (the primary bath and its closet meet in the middle of their column: doors at the far ends)
      const top = r.name === 'Primary bath';
      const a = top ? r.z + off : r.z + r.d - off - g;
      doors.push({ axis: 'v', c: r.x, a, b: a + g, into: 1, room: r });
    }
  }
  return doors;
}

// Interior partition walls: room edges that are not on the outside wall,
// merged, with door openings cut out.
function wallsFor(lay: FloorLayout): Wall[] {
  const lines = new Map<string, { axis: 'h' | 'v'; c: number; iv: [number, number][] }>();
  const add = (axis: 'h' | 'v', c: number, a: number, b: number) => {
    const k = axis + ':' + c.toFixed(2);
    if (!lines.has(k)) lines.set(k, { axis, c, iv: [] });
    lines.get(k)!.iv.push([a, b]);
  };
  const near = (a: number, b: number) => Math.abs(a - b) < 0.05;
  for (const r of lay.rooms) {
    if (!ENCLOSED.has(r.kind)) continue;
    if (!near(r.z, 0)) add('h', r.z, r.x, r.x + r.w);
    if (!near(r.z + r.d, lay.D)) add('h', r.z + r.d, r.x, r.x + r.w);
    if (!near(r.x, 0)) add('v', r.x, r.z, r.z + r.d);
    if (!near(r.x + r.w, lay.W)) add('v', r.x + r.w, r.z, r.z + r.d);
  }
  const out: Wall[] = [];
  for (const L of lines.values()) {
    L.iv.sort((p, q) => p[0] - q[0]);
    const merged: [number, number][] = [];
    for (const [a, b] of L.iv) {
      const m = merged[merged.length - 1];
      if (m && a <= m[1] + 0.05) m[1] = Math.max(m[1], b); else merged.push([a, b]);
    }
    let segs = merged;
    for (const d of lay.doors) {
      if (d.axis !== L.axis || Math.abs(d.c - L.c) > 0.05) continue;
      const next: [number, number][] = [];
      for (const [a, b] of segs) {
        if (d.b <= a || d.a >= b) { next.push([a, b]); continue; }
        if (d.a - a > 0.05) next.push([a, d.a]);
        if (b - d.b > 0.05) next.push([d.b, b]);
      }
      segs = next;
    }
    for (const [a, b] of segs) out.push({ axis: L.axis, c: L.c, a, b });
  }
  return out;
}

// ---- 3. Solve: footprint + floors, and the smallest area that fits -------
function dims(A: number, ratio: number, two: boolean, deep: number, fix?: Fix | null) {
  // Depth: 15 ft to `deep` (rooms get too deep beyond 26), more only to keep a large home from
  // turning into a strip; a home with an inside stair needs 18 ft for the run and its landings.
  const lo = two ? SZ.stairL + 2 * SZ.landing : 15;
  const cap = Math.max(lo, Math.min(Math.max(deep, Math.sqrt(A / 2.5)), fix && fix.maxD ? fix.maxD : 99));
  let D = clamp(Math.sqrt(A / ratio), lo, cap);
  if (fix && fix.maxW && A / D > fix.maxW) D = Math.min(cap, A / fix.maxW);
  const W = A / D;
  const fits = !fix || ((!fix.maxW || W <= fix.maxW + 0.01) && (!fix.maxD || D <= fix.maxD + 0.01));
  return { W, D, fits };
}

/** The layout of a design. fix (optional): a footprint that has to fit a spot on the lot. */
export function solve(s: State, fix?: Fix | null): Solution {
  const t = TYPES[s.type];
  const two = isTwoStory(s);
  const tries = two ? s.beds : 1;
  let first: Solution | null = null;
  // (a deeper footprint, with deeper rooms, only when the usual one does not work)
  for (const deep of [26, 30]) for (let down = 0; down < tries; down++) {
    const fls = program(s, down);
    if (!fls) continue;
    const { W, D, fits } = dims(s.sqft / fls.length, two ? 0.95 : t.ratio, two, deep, fix);
    const floors = fls.map((fl) => layoutFloor(fl, W, D));
    const res: Solution = { W, D, floors, ok: fits && floors.every((f) => f.ok) };
    if (res.ok) return res;
    if (!first) first = res;
  }
  if (first) return first;
  // (no way to share the baths between two floors: shown as one floor, marked as not fitting)
  const fls = program({ ...s, stories: 1 })!;
  const { W, D } = dims(s.sqft, t.ratio, false, 26, fix);
  return { W, D, floors: fls.map((fl) => layoutFloor(fl, W, D)), ok: false };
}

const minCache = new Map<string, number | null>();
/** The smallest area (in 10 sq ft steps) at which the chosen rooms fit, or null if none does. */
export function minArea(s: State, fix?: Fix | null, lo?: number, hi?: number): number | null {
  const t = TYPES[s.type];
  const a0 = lo ?? t.min, a1 = hi ?? t.max;
  const key = [s.type, s.stories, s.beds, s.baths, s.bedSize, !!s.primary, s.kitchen, s.laundry, a0, a1, fix ? `${(fix.maxW || 0).toFixed(1)}x${(fix.maxD || 0).toFixed(1)}` : ''].join('|');
  if (minCache.has(key)) return minCache.get(key)!;
  let res: number | null = null;
  for (let a = a0; a <= a1; a += 10) if (solve({ ...s, sqft: a }, fix).ok) { res = a; break; }
  if (minCache.size > 5000) minCache.clear();
  minCache.set(key, res);
  return res;
}
