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
  hall: 3.5, living: 130, dining: 35, studioBed: 55, stairW: 4, stairL: 12,
} as const;
const MINW: Record<string, number> = { bed: 8.5, flex: 7, bath: 5, half: 3.6, laundry: 3, closet: 2.5 };
const ENCLOSED = new Set(['bed', 'flex', 'bath', 'half', 'laundry', 'closet', 'wic']);

export type RoomKind = 'bed' | 'flex' | 'bath' | 'half' | 'laundry' | 'closet' | 'wic' | 'hall';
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

export function isTwoStory(s: State): boolean { return (s.type === 'detached' || s.type === 'sb9') && s.stories === 2 && s.beds > 0; }
export function hasPrimary(s: State): boolean { return !!s.primary && s.beds > 0 && s.baths >= 1.5 && s.type !== 'jadu'; }
export function kitchenOf(s: State): Kitchen { return s.type === 'jadu' ? 'kitchenette' : s.kitchen; }

// ---- 1. Program: which rooms go on which floor ----------------------------
export function program(s: State, downBeds = 0): FloorProgram[] {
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
    return [{ public: 'living', kitchen, studio: s.beds === 0, beds, ensuite, front: [...baths, ...halves, ...laundry] }];
  }
  const down: Want[] = [];
  if (halves.length) down.push(halves.shift()!);
  else if (baths.length >= 2) down.push(baths.shift()!);
  down.push(...laundry);
  // Guest bedrooms can go downstairs when the upstairs runs out of room.
  const upBeds = beds.slice(0, beds.length - downBeds), dnBeds = beds.slice(beds.length - downBeds);
  return [
    { public: 'living', kitchen, studio: false, beds: dnBeds, ensuite: null, front: down, stair: 'up' },
    { public: 'loft', kitchen: null, studio: false, beds: upBeds, ensuite, front: [...baths, ...halves], stair: 'down' },
  ];
}

function pubMin(fl: FloorProgram): number {
  if (fl.public === 'loft') return 4.5 * SZ.stairL;
  return SZ.kitchen[fl.kitchen!] + SZ.living + (fl.studio ? SZ.studioBed : SZ.dining) + (fl.stair ? 48 : 0);
}
const pubMinW = (fl: FloorProgram) => (fl.public === 'loft' ? 4.5 : fl.kitchen === 'island' ? 11.5 : 8.5);

// ---- 2. Floor layout ------------------------------------------------------
// Public zone (kitchen, dining, living) on the left; bedrooms along the back,
// a hall, then baths / laundry along the front on the right.
export function layoutFloor(fl: FloorProgram, W: number, D: number): FloorLayout {
  const rooms: Room[] = [];
  let ok = true, Wpriv = 0, hall: Room | null = null, dB = 0, dF = 0;

  if (!fl.beds.length) {
    const items = fl.front.map((r) => ({ ...r }));
    if (items.length) {
      const area = sum(items, (r) => r.area);
      const cw = Math.max(area / D, ...items.map((r) => MINW[r.kind] || 3), 5);
      Wpriv = cw;
      let z = 0;
      for (const r of items) {
        const d = r.area / cw;
        rooms.push({ ...r, x: W - cw, z, w: cw, d, doorSide: 'w', back: 'e' });
        z += d;
      }
      const left = D - z;
      if (left >= 2.5) rooms.push({ kind: 'closet', name: 'Closet', x: W - cw, z, w: cw, d: left, doorSide: 'w', back: 'e' });
      else rooms[rooms.length - 1].d += left;
    }
  } else {
    // Try bedrooms along the back first; if they don't fit, move some to the
    // front side of the hall (a double-loaded hallway).
    const maxMove = fl.beds.length - 1;
    let best: Rows | null = null;
    for (let move = 0; move <= maxMove; move++) {
      const r = rowsLayout(fl, W, D, move);
      if (!best) best = r;
      if (r.ok) { best = r; break; }
    }
    ({ Wpriv, dB, dF, hall } = best!);
    rooms.push(...best!.rooms);
    ok = best!.ok;
  }

  const Wpub = W - Wpriv;
  if (Wpub < pubMinW(fl) - 0.01 || Wpub * D < pubMin(fl) - 0.01) ok = false;

  const lay: FloorLayout = { fl, W, D, Wpub, Wpriv, dB, dF, hall, rooms, ok, doors: [], walls: [] };
  lay.doors = doorsFor(lay);
  lay.walls = wallsFor(lay);
  return lay;
}

interface Rows { rooms: Room[]; Wpriv: number; dB: number; dF: number; hall: Room; ok: boolean }
/** A room in a row, before it has a place: its width, or the primary suite's bath + closet column. */
type Slot = { kind: RoomKind | 'pcol'; name?: string; area?: number; primary?: boolean; w: number };

function rowsLayout(fl: FloorProgram, W: number, D: number, move: number): Rows {
  const rooms: Room[] = [];
  const twoRows = move > 0;
  const dF = twoRows ? Math.max(clamp(D * 0.34, 6.5, 9), (D - SZ.hall) / 2) : clamp(D * 0.34, 6.5, 9);
  const dB = D - SZ.hall - dF;
  let ok = dB >= 9.5 && (!twoRows || dF >= 9.5);
  const backBeds = fl.beds.slice(0, fl.beds.length - move);
  const frontBeds = fl.beds.slice(fl.beds.length - move);

  const back: Slot[] = [];
  for (const b of backBeds) {
    back.push({ ...b, w: Math.max(b.area / dB, MINW.bed) });
    if (b.primary && fl.ensuite) back.push({ kind: 'pcol', w: Math.max(5.5, (fl.ensuite.area + SZ.wic) / dB) });
  }
  const front: Slot[] = [
    ...fl.front.map((r) => ({ ...r, w: Math.max(r.area / dF, MINW[r.kind] || 3) })),
    ...frontBeds.map((b) => ({ ...b, w: Math.max(b.area / dF, MINW.bed) })),
  ];
  let backW = sum(back, (r) => r.w);
  const frontW = sum(front, (r) => r.w);
  let Wpriv = Math.max(backW, frontW);

  // Give spare space to the bedrooms (and a flex room) rather than an oversized living room.
  const pubTarget = Math.max(pubMin(fl), W * D * (fl.public === 'loft' ? 0.15 : 0.42));
  const pubW = Math.max(pubTarget / D, pubMinW(fl) + 0.5);
  let grow = (W - pubW) - Wpriv;
  if (grow > 0) {
    const bs = back.filter((r) => r.kind === 'bed');
    for (const b of bs) b.w += Math.min(b.w * 0.3, grow / bs.length);
    backW = sum(back, (r) => r.w);
    grow = (W - pubW) - Math.max(backW, frontW);
    if (grow >= 8 && !twoRows) { back.push({ kind: 'flex', name: 'Office / flex', w: grow }); backW += grow; }
    Wpriv = Math.max(backW, frontW);
  }
  if (backW < Wpriv) {
    const bs = back.filter((r) => r.kind === 'bed' || r.kind === 'flex');
    bs.forEach((b) => { b.w += (Wpriv - backW) / bs.length; });
  }
  if (frontW < Wpriv) {
    const extra = Wpriv - frontW;
    let left = extra;
    const fb = front.filter((r) => r.kind === 'bed');
    if (fb.length) { fb.forEach((b) => { b.w += left / fb.length; }); left = 0; }
    // roomier bathrooms first, then a flex room or a closet with what is left
    for (const b of front.filter((r) => r.kind === 'bath')) { const g = Math.min(left, Math.max(0, 8.5 - b.w)); b.w += g; left -= g; }
    if (left >= 7) front.push({ kind: 'flex', name: 'Office / flex', w: left });
    else if (left >= 2.5 || !front.length) front.push({ kind: 'closet', name: 'Closet', w: left });
    else if (left > 0) front[front.length - 1].w += left;
  }

  let x = W - Wpriv;
  for (const r of back) {
    if (r.kind === 'pcol') {
      const eD = clamp(fl.ensuite!.area / r.w, 5, dB - 3);
      rooms.push({ ...fl.ensuite!, x, z: 0, w: r.w, d: eD, doorSide: 'w', back: 'e' });
      rooms.push({ kind: 'wic', name: 'Closet', x, z: eD, w: r.w, d: dB - eD, doorSide: 'w', back: 'e' });
    } else rooms.push({ ...(r as Slot & { kind: RoomKind; name: string }), x, z: 0, d: dB, doorSide: 's', back: 'n' });
    x += r.w;
  }
  x = W - Wpriv;
  for (const r of front) { rooms.push({ ...(r as Slot & { kind: RoomKind; name: string }), x, z: dB + SZ.hall, d: dF, doorSide: 'n', back: 's' }); x += r.w; }
  const hall: Room = { kind: 'hall', name: 'Hall', x: W - Wpriv, z: dB, w: Wpriv, d: SZ.hall };
  if (W - Wpriv < pubMinW(fl) - 0.01 || (W - Wpriv) * D < pubMin(fl) - 0.01) ok = false;
  return { rooms, Wpriv, dB, dF, hall, ok };
}

function doorsFor(lay: FloorLayout): Door[] {
  const doors: Door[] = [];
  for (const r of lay.rooms) {
    if (!ENCLOSED.has(r.kind)) continue;
    const len = r.doorSide === 'n' || r.doorSide === 's' ? r.w : r.d;
    let g = r.kind === 'half' ? 2.2 : r.kind === 'bath' ? 2.4 : r.kind === 'laundry' && r.name === 'W/D' ? Math.min(len - 0.5, 3) : r.kind === 'closet' ? Math.min(len - 0.6, 4) : 2.8;
    g = Math.min(g, len - 0.5);
    const cx = r.x + r.w / 2, cz = r.z + r.d / 2;
    if (r.doorSide === 'n') doors.push({ axis: 'h', c: r.z, a: cx - g / 2, b: cx + g / 2, into: 1, room: r });
    if (r.doorSide === 's') doors.push({ axis: 'h', c: r.z + r.d, a: cx - g / 2, b: cx + g / 2, into: -1, room: r });
    if (r.doorSide === 'w') doors.push({ axis: 'v', c: r.x, a: cz - g / 2, b: cz + g / 2, into: 1, room: r });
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
function dims(A: number, ratio: number, fix?: Fix | null) {
  const cap = fix && fix.maxD ? Math.min(30, fix.maxD) : 30;
  let D = clamp(Math.sqrt(A / ratio), 15, Math.max(15, cap));
  if (fix && fix.maxW && A / D > fix.maxW) D = Math.min(Math.max(15, cap), A / fix.maxW);
  const W = A / D;
  const fits = !fix || ((!fix.maxW || W <= fix.maxW + 0.01) && (!fix.maxD || D <= fix.maxD + 0.01));
  return { W, D, fits };
}

/** The layout of a design. fix (optional): a footprint that has to fit a spot on the lot. */
export function solve(s: State, fix?: Fix | null): Solution {
  const t = TYPES[s.type];
  const tries = isTwoStory(s) ? s.beds : 1;
  let first: Solution | null = null;
  for (let down = 0; down < tries; down++) {
    const fls = program(s, down);
    const { W, D, fits } = dims(s.sqft / fls.length, fls.length > 1 ? 0.95 : t.ratio, fix);
    const floors = fls.map((fl) => layoutFloor(fl, W, D));
    const res: Solution = { W, D, floors, ok: fits && floors.every((f) => f.ok) };
    if (res.ok) return res;
    if (!first) first = res;
  }
  return first!;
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
