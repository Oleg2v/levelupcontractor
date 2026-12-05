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
const MINW: Record<string, number> = { bed: 8.5, bath: 5, half: 3.2, laundry: 3, closet: 3 };
const ROW_MIN = 5.5;      // a row of baths: 5.5 ft deep at least (a 5.5 x 7.6 bath)
const BED_MIN = 9.5;      // a row of bedrooms
const HALL_MAX = 30;      // a hall is no longer than this
const GARAGE_D = 20;      // a two-car garage (under the home above it) is at least this deep
const BED_GROW = 1.3;     // a bedroom is at most this much larger than its size class
/**
 * Bedroom shapes, tried in turn until the floor fits. deep: a row of bedrooms is at most this
 * many times as deep as its smallest room is wide (0: as deep as BED_GROW allows at the narrowest
 * width); lo: the row is deep enough that its largest room is at most this many times as wide as
 * deep; long: a room widens to at most this many times its depth. The first keeps a standard
 * bedroom near 10 x 12.5 ft; the last, the deepest rows, is for a small home with many rooms.
 */
const BED_SHAPES = [
  { deep: 1.1, lo: 1.3, long: 1.3 },
  { deep: 1.25, lo: 1.4, long: 1.4 },
  { deep: 1.5, lo: 1.5, long: 1.5 },
  { deep: 0, lo: 1.9, long: 1.75 },
] as const;
type BedShape = { deep: number; lo: number; long: number };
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

/** A first bedroom or bath keeps its identity when adding another numbers its label. */
export function roomKey(name: string, kind?: RoomKind): string {
  if (kind === 'wic') return 'WIC';
  if (name === 'Bath' || name === 'Bedroom') return name + ' 1';
  return name;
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
  key: string;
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
  // the stair and its two landings are fixed: 3 ft, the run, 3 ft
  const stairOk = !fl.stair || D >= SZ.stairL + 2 * SZ.landing - 0.01;
  const make = (rooms: Room[], Wpriv: number, dB: number, dF: number, hall: Room | null, ok: boolean): FloorLayout => {
    const Wpub = W - Wpriv;
    if (!stairOk || Wpub < pubMinW(fl) - 0.01 || Wpub * D < pubMin(fl, D) - 0.01 || !pubFits(fl, Wpub, D, Wpriv > 0, !hall)) ok = false;
    const lay: FloorLayout = { fl, W, D, Wpub, Wpriv, dB, dF, hall, rooms, ok, doors: [], walls: [] };
    // every bathroom holds its fixtures, or the floor does not fit (the area grows instead)
    if (ok) {
      lay.doors = doorsFor(lay);
      lay.ok = rooms.every((r) => (r.kind !== 'bath' && r.kind !== 'half') || !!bathPlanIn(lay, r, r.kind === 'bath' ? SHOWER_D : 0));
    }
    return lay;
  };
  // (doors and walls only for the layout returned: the others are tried and dropped)
  const done = (lay: FloorLayout) => {
    if (!lay.doors.length) lay.doors = doorsFor(lay);
    lay.walls = wallsFor(lay);
    return lay;
  };
  if (!fl.beds.length) {
    const col = column(fl.front, D, fl.kitchen ? SZ.kdepth[fl.kitchen] : 0);
    return done(col ? make(col.rooms.map((r) => ({ ...r, x: W - col.cw })), col.cw, 0, 0, null, col.ok) : make([], 0, 0, 0, null, true));
  }
  // Keep the bedroom row together while it fits. Minimizing the length of an already
  // feasible hall used to send Bedroom 2, its furniture and its window across the entire
  // house when the default footprint grew by just one square foot.
  const inShape = (shape: BedShape) => {
    let best: Rows | null = null;
    for (let move = 0; move < fl.beds.length; move++) {
      const r = rowsLayout(fl, W, D, move, shape);
      if (r.ok) {
        const candidate = make(r.rooms, r.Wpriv, r.dB, r.dF, r.hall, true);
        if (candidate.ok) return candidate;
      }
      if (!best || r.Wpriv < best.Wpriv) best = r;
    }
    return make(best!.rooms, best!.Wpriv, best!.dB, best!.dF, best!.hall, false);
  };
  let lay: FloorLayout | null = null;
  let tighter: BedShape | undefined;
  for (const shape of BED_SHAPES) {
    lay = inShape(shape);
    if (lay.ok) {
      // Between two viable room proportions, use only as much extra depth as
      // the floor needs. Jumping a whole size class moved every jamb at once.
      if (tighter && shape.deep) {
        let lower = tighter, upper: BedShape = shape;
        for (let i = 0; i < 6; i++) {
          const middle = { deep: (lower.deep + upper.deep) / 2, lo: (lower.lo + upper.lo) / 2, long: (lower.long + upper.long) / 2 };
          const candidate = inShape(middle);
          if (candidate.ok) { upper = middle; lay = candidate; }
          else lower = middle;
        }
      }
      break;
    }
    tighter = shape;
  }
  return done(lay!);
}

/**
 * A home without bedrooms: bath, powder room and laundry stack in one column on the right,
 * front to back, each at a size that works (a 5 x 8.4 bath, not a 9 x 4.6 one).
 */
function column(front: Want[], D: number, kd: number): { cw: number; rooms: Omit<Room, 'x'>[]; ok: boolean } | null {
  if (!front.length) return null;
  const depth = (r: Want, cw: number) => {
    const min = r.kind === 'bath' ? (cw >= 7.5 ? 5 : 7.5) : r.kind === 'half' ? (cw >= 6 ? 3.2 : 4) : r.name === 'W/D' ? 3 : 5.5;
    // (a bathroom: long enough for its fixtures, its door at one end of the long side)
    return Math.max(r.area / cw, min, r.kind === 'bath' || r.kind === 'half' ? minSpan(r.kind, cw) : 0);
  };
  // Back to front: a closet with what is left over, then the rooms in the order that keeps the
  // bathroom doors (at the front end of each room) out of the kitchen's depth.
  const place = (order: Want[], cw: number, left: number) => {
    const rooms: Omit<Room, 'x'>[] = [];
    let z = 0, bad = 0;
    // (3 ft deep at least, its door being on its short side; a smaller one goes to the room in
    // front of it, or, under 2.5 ft, to the front room)
    if (left >= MINW.closet) { rooms.push({ kind: 'closet', name: 'Closet', z: 0, w: cw, d: left, doorSide: 'w', back: 'e' }); z = left; }
    order.forEach((r, i) => {
      const d = depth(r, cw) + (left >= 2.5 && left < MINW.closet ? (i === 0 ? left : 0) : left > 0 && left < 2.5 && i === order.length - 1 ? left : 0);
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

interface Rows { rooms: Room[]; Wpriv: number; dB: number; dF: number; hall: Room; ok: boolean }
/** A room in a row, before it has a place: its width, or the primary suite's bath + closet column. */
type Slot = { kind: RoomKind | 'pcol'; name?: string; area?: number; primary?: boolean; w: number; max?: number; eD?: number };

function rowsLayout(fl: FloorProgram, W: number, D: number, move: number, shape: BedShape): Rows {
  const rooms: Room[] = [];
  const backBeds = fl.beds.slice(0, fl.beds.length - move);
  const frontBeds = fl.beds.slice(fl.beds.length - move);
  const span = D - SZ.hall;

  // Row depths. Bedrooms keep to the shape (see BED_SHAPES): a row no deeper than its smallest
  // room allows, no shallower than a bed needs or than its largest room allows. Between those
  // limits the two rows are balanced so that neither is much longer than the other.
  const smallest = Math.min(...fl.beds.map((b) => b.area));
  const rowMax = (beds: Want[]) => {
    const a = shape.deep ? Math.min(...beds.map((b) => b.area)) : smallest;
    return Math.min(16, shape.deep ? Math.sqrt(shape.deep * a) : BED_GROW * a / MINW.bed);
  };
  const rowLo = (beds: Want[]) => Math.max(BED_MIN, Math.sqrt(Math.max(...beds.map((b) => b.area)) / shape.lo));
  const bedMax = rowMax(backBeds), bedLo = rowLo(backBeds);
  const frontLo = frontBeds.length ? rowLo(frontBeds) : ROW_MIN;
  const backA = sum(backBeds, (b) => b.area) + (fl.ensuite && backBeds.some((b) => b.primary) ? fl.ensuite.area + SZ.wic : 0);
  const frontA = sum(fl.front, (r) => r.area) + sum(frontBeds, (b) => b.area);
  const lo = Math.max(bedLo, frontBeds.length ? span - rowMax(frontBeds) : 0), hi = Math.min(bedMax, span - frontLo);
  const ok0 = hi >= lo - 0.01;

  const bedW = (b: Want, d: number) => Math.max(b.area / d, MINW.bed);
  const frontW = (r: Want, d: number) => Math.max(r.area / d, r.name === 'Laundry' ? 5.5 : MINW[r.kind] || 3, r.kind === 'bath' || r.kind === 'half' ? minSpan(r.kind, d) : 0);
  /** the length of the longer row, with the back row dB deep */
  const longer = (dB: number) => {
    const dF = span - dB;
    let b = 0, f = 0;
    for (const r of backBeds) b += bedW(r, dB) + (r.primary && fl.ensuite ? suiteBath(dB).w : 0);
    for (const r of fl.front) f += frontW(r, dF);
    for (const r of frontBeds) f += bedW(r, dF);
    return Math.max(b, f);
  };
  // The balanced depths where the open-plan side then has its room; else the deepest or the
  // shallowest back row (in a shape that keeps the rooms near square), or a front row just deep
  // enough for a bath's fixtures in line along one wall (with a small sink, a 2 ft or a 2.6 ft
  // vanity): whichever makes the hall shortest.
  const pubOk = (w: number) => w <= HALL_MAX && W - w >= pubMinW(fl) - 0.01 && (W - w) * D >= pubMin(fl, D) - 0.01 && pubFits(fl, W - w, D, true, false);
  const fit = (d: number) => clamp(d, lo, Math.max(lo, hi));
  let dB = fit(span * backA / (backA + frontA)), Wpriv = longer(dB);
  if (!pubOk(Wpriv)) for (const d of [...(shape.deep ? [lo, hi] : []), ...(fl.front.some((r) => r.kind === 'bath' || r.kind === 'half') ? [7.35, 7.75, 8.35].map((f) => span - f) : [])]) {
    const q = fit(d), w = longer(q);
    if (w < Wpriv - 0.05) { dB = q; Wpriv = w; }
  }
  const dF = span - dB;
  const bedSlot = (b: Want, d: number): Slot => { const w = bedW(b, d); return { ...b, w, max: Math.max(w, Math.min(BED_GROW * b.area / d, shape.long * d)) }; };
  const back: Slot[] = [];
  for (const b of backBeds) {
    back.push(bedSlot(b, dB));
    if (b.primary && fl.ensuite) back.push({ kind: 'pcol', ...suiteBath(dB) });
  }
  const front: Slot[] = [
    ...fl.front.map((r): Slot => { const w = frontW(r, dF); return { ...r, w, max: r.kind === 'bath' ? Math.max(w, Math.min(8.5, 72 / dF)) : w }; }),
    ...frontBeds.map((b) => bedSlot(b, dF)),
  ];
  let ok = ok0 && dF >= frontLo - 0.01;
  // The longer row sets the hall; the shorter one first widens its rooms a little (bedrooms,
  // then baths), and what is still left becomes a closet off the hall (3 ft wide at least: one
  // can walk in past the shelf). Spare floor area as a whole goes to the living space, not to
  // the rooms.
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
    else if (left > 0.01) for (const r of row) r.w += left / row.length;   // (under 3 ft: shared by the row)
  };
  fill(back, Wpriv);
  fill(front, Wpriv);

  let x = W - Wpriv;
  for (const r of back) {
    if (r.kind === 'pcol') {
      const eD = r.eD!;
      rooms.push({ ...fl.ensuite!, x, z: 0, w: r.w, d: eD, doorSide: 'w', back: 'e' });
      rooms.push({ kind: 'wic', name: 'Closet', x, z: eD, w: r.w, d: dB - eD, doorSide: 'w', back: 'e' });
    } else rooms.push({ ...room(r), x, z: 0, d: dB, doorSide: 's', back: 'n' });
    x += r.w;
  }
  x = W - Wpriv;
  for (const r of front) { rooms.push({ ...room(r), x, z: dB + SZ.hall, d: dF, doorSide: 'n', back: 's' }); x += r.w; }
  const hall: Room = { kind: 'hall', name: 'Hall', x: W - Wpriv, z: dB, w: Wpriv, d: SZ.hall };
  if (!pubOk(Wpriv)) ok = false;
  return { rooms, Wpriv, dB, dF, hall, ok };
}
const room = (r: Slot) => ({ kind: r.kind as RoomKind, name: r.name!, area: r.area, primary: r.primary, w: r.w });

// ---- Bathrooms: where the fixtures go -------------------------------------
// A bathroom is laid out here, not only furnished, so that a room is drawn only at a size that
// holds its fixtures with the clear floor California's residential code asks for (CRC R307.1):
// the toilet's centerline 15 in from a wall or another fixture, 21 in clear in front of the
// toilet and the sink, 24 in in front of the way into the shower or tub. The layout sizes the
// rooms with it (a room grows rather than lose a fixture) and furnish.ts draws what it returns.

/** The toilet: a 1.6 x 2.4 ft piece centered in a 2.5 ft wide space (15 in each side of its centerline). */
export const WC = { slot: 2.5, w: 1.6, d: 2.4 } as const;
/** Clear floor in front of a toilet or a sink (21 in); the way into a shower or tub (2.2 ft wide, 24 in deep). */
const FRONT = 1.75, ENTRY_W = 2.2, ENTRY_D = 2;
/** Vanities (along the wall x deep), largest first; the last is a small wall-hung sink. */
const VANITIES: [number, number][] = [[2.6, 1.75], [2, 1.5], [1.6, 1.3]];
const DOUBLE: [number, number] = [5.2, 1.75];
/** Depth of the shower (a tub is 2.75 ft): the layout checks with the larger. */
export const SHOWER_D = 3;

interface Box { x: number; z: number; w: number; d: number }
/** A piece against wall `side` of a room: u along the wall (from its west or north end), w along, d deep. */
export interface Spot { side: Side; u: number; w: number; d: number }
/**
 * wet: a shower or tub along the whole of wall `side`, `d` deep, its way in at the wall's far end
 * (open 1) or near end (0). wc: the toilet's space (the piece is centered in it). A plan from a
 * loose search (a design that does not fit) may lack the toilet or the vanity.
 */
export interface BathPlan { wet: { side: Side; d: number; open: 0 | 1 } | null; wc: Spot | null; van: Spot | null }

const NS = (s: Side) => s === 'n' || s === 's';
const SIDES: Side[] = ['n', 's', 'e', 'w'];
const OPP: Record<Side, Side> = { n: 's', s: 'n', e: 'w', w: 'e' };
/** A rectangle against wall `side` of `r`: u along the wall, v from the wall into the room. */
export function wallRect(r: Box, side: Side, u: number, v: number, wu: number, dv: number): Box {
  if (side === 'n') return { x: r.x + u, z: r.z + v, w: wu, d: dv };
  if (side === 's') return { x: r.x + u, z: r.z + r.d - v - dv, w: wu, d: dv };
  if (side === 'e') return { z: r.z + u, x: r.x + r.w - v - dv, w: dv, d: wu };
  return { z: r.z + u, x: r.x + v, w: dv, d: wu };
}
const meets = (a: Box, b: Box | null) => !!b && Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > 0.001 && Math.min(a.z + a.d, b.z + b.d) - Math.max(a.z, b.z) > 0.001;
/** A door's swing inside its room. */
export const swingOf = (d: Door): Box => {
  const g = d.b - d.a;
  return d.axis === 'h' ? { x: d.a, w: g, z: d.into > 0 ? d.c : d.c - g, d: g } : { z: d.a, d: g, x: d.into > 0 ? d.c : d.c - g, w: g };
};

/**
 * Where a bathroom's fixtures go: a shower or tub (`wet` deep; 0 for a powder room), a toilet and
 * a vanity, each off the door's swing, the way into the shower and each other's clear floor.
 * face: how far each wall's inner face is from the room's edge. null: they do not fit.
 * loose: for a design that does not fit: the smaller clearances drawn before, and what fits.
 */
export function bathPlan(r: Room, swing: Box | null, face: Record<Side, number>, wet: number, dbl = false, loose = false): BathPlan | null {
  const SLOT = loose ? 2.2 : WC.slot, FR = loose ? 1.2 : FRONT, ED = loose ? 1.4 : ENTRY_D;
  let part: BathPlan | null = null;
  const along = (s: Side) => (NS(s) ? r.w : r.d), deep = (s: Side) => (NS(s) ? r.d : r.w);
  const lo = (s: Side): Side => (NS(s) ? 'w' : 'n'), hi = (s: Side): Side => (NS(s) ? 'e' : 's');
  const R = (s: Side, u: number, v: number, wu: number, dv: number) => wallRect(r, s, u, v, wu, dv);
  const door = r.doorSide!;
  const dc = swing ? { x: swing.x + swing.w / 2 - r.x, z: swing.z + swing.d / 2 - r.z } : { x: r.w / 2, z: r.d / 2 };
  /** the door's center along wall s, and its distance from that wall */
  const uDoor = (s: Side) => (NS(s) ? dc.x : dc.z);
  const vDoor = (s: Side) => (s === 'n' ? dc.z : s === 's' ? r.d - dc.z : s === 'w' ? dc.x : r.w - dc.x);
  const edges = (s: Side, list: (Box | null)[]) => list.flatMap((o) => (!o ? [] : NS(s) ? [o.x - r.x, o.x + o.w - r.x] : [o.z - r.z, o.z + o.d - r.z]));
  /** The places along wall s where a piece wu long passes `ok`, nearest to `pref` first: pref itself, the wall's ends, or touching an obstacle. */
  const slide = (s: Side, wu: number, pref: number, ends: number[], insets: number[], ok: (u: number) => boolean): number[] => {
    const a = face[lo(s)], b = along(s) - face[hi(s)] - wu;
    if (b < a - 1e-6) return [];
    const cand = [clamp(pref, a, b), a, b];
    for (const e of ends) for (const k of insets) cand.push(e - k);
    const got = cand.filter((u) => u >= a - 1e-6 && u <= b + 1e-6).sort((p, q) => Math.abs(p - pref) - Math.abs(q - pref));
    const out: number[] = [];
    for (const u of got) if (!out.some((x) => Math.abs(x - u) < 1e-6) && ok(u)) out.push(u);
    return out;
  };

  // The shower or tub: along a wall other than the door's, short walls first, away from the door
  // first; its way in at the end toward the door.
  type Wet = { side: Side; d: number; open: 0 | 1; band: Box; entry: Box };
  const wets: (Wet | null)[] = [];
  if (wet) {
    const order = SIDES.filter((s) => s !== door).sort((a, b) => (Math.abs(along(a) - along(b)) > 0.3 ? along(a) - along(b) : vDoor(b) - vDoor(a)));
    for (const s of order) {
      if (along(s) > 8.6 || deep(s) < wet + WC.d) continue;
      const band = R(s, 0, 0, along(s), wet);
      if (swing && meets(band, swing)) continue;
      const toward: 0 | 1 = uDoor(s) < along(s) / 2 ? 0 : 1;
      for (const open of [toward, 1 - toward] as (0 | 1)[]) {
        const ew = Math.min(ENTRY_W, along(s));
        wets.push({ side: s, d: wet, open, band, entry: R(s, open ? along(s) - ew : 0, wet, ew, ED) });
      }
    }
  } else wets.push(null);

  const ins = (SLOT - WC.w) / 2;
  const vans = wet ? (dbl ? [DOUBLE, ...VANITIES] : VANITIES) : VANITIES.slice(1);
  for (const w of wets) {
    const band = w && w.band, entry = w && w.entry;
    // the toilet: beside the shower on its closed side, then across from it, then elsewhere;
    // in a powder room across from the door, centered
    const closed = w ? (w.open ? lo(w.side) : hi(w.side)) : OPP[door];
    const tWalls = [closed, ...(w ? [OPP[w.side], OPP[closed]] : SIDES.filter((s) => s !== closed && s !== door)), door].filter((s, i, a) => a.indexOf(s) === i && (!w || s !== w.side));
    const tPref = (s: Side) => {
      if (w && lo(s) === w.side) return w.d;
      if (w && hi(s) === w.side) return along(s) - w.d - SLOT;
      if (!w && s === closed) return (along(s) - SLOT) / 2;
      if (w && (lo(s) === closed || hi(s) === closed)) return lo(s) === closed ? 0 : along(s);
      return uDoor(s) < along(s) / 2 ? along(s) : 0;
    };
    const wetOf = w && { side: w.side, d: w.d, open: w.open };
    if (loose && !part) part = { wet: wetOf, wc: null, van: null };
    for (const tx of tWalls) {
      if (WC.d + FR > deep(tx) - face[OPP[tx]] + 1e-6) continue;
      const parts = (u: number) => ({ slot: R(tx, u, 0, SLOT, WC.d), fp: R(tx, u + ins, 0, WC.w, WC.d), fr: R(tx, u, WC.d, SLOT, FR) });
      const tOk = (u: number) => { const p = parts(u); return !meets(p.slot, band) && !meets(p.fp, entry) && !meets(p.fp, swing) && !meets(p.fr, band); };
      const tus = slide(tx, SLOT, tPref(tx), edges(tx, [band, entry, swing]), [0, ins, ins + WC.w, SLOT], tOk).slice(0, 2);
      for (const tu of tus) {
        const t = parts(tu), wc = { side: tx, u: tu, w: SLOT, d: WC.d };
        if (loose && !part!.wc) part = { wet: wetOf, wc, van: null };
        // the vanity: on the toilet's wall, then across from it, then the others
        const vWalls = [tx, OPP[tx], ...SIDES.filter((s) => s !== tx && s !== OPP[tx])].filter((s) => !w || s !== w.side);
        const vPref = (s: Side) => {
          if (w && (lo(s) === w.side || hi(s) === w.side)) return lo(s) === w.side ? along(s) : 0;
          if (lo(s) === tx || hi(s) === tx) return lo(s) === tx ? along(s) : 0;
          return along(s) / 2;
        };
        for (const vx of vWalls) for (const [vw, vd] of vans) {
          if (vd + FR > deep(vx) - face[OPP[vx]] + 1e-6) continue;
          const vOk = (u: number) => {
            const f = R(vx, u, 0, vw, vd), fr = R(vx, u, vd, vw, FR);
            return !meets(f, band) && !meets(f, entry) && !meets(f, swing) && !meets(f, t.slot) && !meets(f, t.fr) && !meets(fr, band) && !meets(fr, t.fp);
          };
          const vus = slide(vx, vw, vPref(vx), edges(vx, [band, entry, swing, t.slot, t.fr, t.fp]), [0, vw], vOk);
          if (vus.length) return { wet: wetOf, wc, van: { side: vx, u: vus[0], w: vw, d: vd } };
        }
      }
    }
  }
  return part;
}

/** Inner faces of the walls: a partition is 0.35 ft thick, an outside wall 0.45 (half of each is in the room's edge). */
const FACE_IN = 0.175, FACE_OUT = 0.225;
/** A bathroom's plan on a laid-out floor (its door and walls as they are). */
const planCache = new WeakMap<Room, { door: Door | undefined; plans: Map<string, BathPlan | null> }>();
export function bathPlanIn(lay: FloorLayout, r: Room, wet: number, dbl = false, loose = false): BathPlan | null {
  const door = lay.doors.find((d) => d.room === r);
  // (the layout checks each bathroom, then the plan and the 3D view furnish it: planned once)
  let c = planCache.get(r);
  if (!c || c.door !== door) planCache.set(r, (c = { door, plans: new Map() }));
  const key = `${wet}|${dbl}|${loose}`;
  if (c.plans.has(key)) return c.plans.get(key)!;
  const e = 0.05;
  const face: Record<Side, number> = {
    n: r.z < e ? FACE_OUT : FACE_IN, s: r.z + r.d > lay.D - e ? FACE_OUT : FACE_IN,
    w: r.x < e ? FACE_OUT : FACE_IN, e: r.x + r.w > lay.W - e ? FACE_OUT : FACE_IN,
  };
  const p = bathPlan(r, door ? swingOf(door) : null, face, wet, dbl, loose);
  c.plans.set(key, p);
  return p;
}

const spanCache = new Map<number, number>();
/** Compact, deterministic feasibility results can be reused by the UI after the worker
 * has checked alternatives. Never transfer room objects or in-progress layouts. */
export interface FitEstimates {
  spans: [number, number][];
  suites: [number, { w: number; eD: number }][];
  minimums: [string, number | null][];
}
type FitCollector = {
  includeCached: boolean;
  spans: Map<number, number>;
  suites: Map<number, { w: number; eD: number }>;
  minimums: Map<string, number | null>;
};
let collecting: FitCollector | null = null;
export function collectFitEstimates<T>(calculate: () => T, includeCached = false): { result: T; estimates: FitEstimates } {
  const previous = collecting;
  const batch: FitCollector = { includeCached, spans: new Map(), suites: new Map(), minimums: new Map() };
  collecting = batch;
  try {
    const result = calculate();
    return { result, estimates: { spans: [...batch.spans], suites: [...batch.suites], minimums: [...batch.minimums] } };
  } finally { collecting = previous; }
}
export function reuseFitEstimates(estimates: FitEstimates): void {
  for (const [k, v] of estimates.spans) spanCache.set(k, v);
  for (const [k, v] of estimates.suites) suiteCache.set(k, v);
  if (minCache.size + estimates.minimums.length > 5000) minCache.clear();
  for (const [k, v] of estimates.minimums) minCache.set(k, v);
}
/**
 * The shortest wall a bathroom `deep` ft deep needs for its fixtures when its door is at one end
 * of that wall (a room in the row along the hall, or in the column of a home without bedrooms).
 * Found once per depth (in 0.05 ft steps, rounded down) with every wall taken as an outside wall.
 */
function minSpan(kind: 'bath' | 'half', deep: number): number {
  const g = Math.floor(deep * 20 + 1e-6), dg = g / 20, key = kind === 'bath' ? g : -1 - g;
  let w = spanCache.get(key);
  if (w === undefined) {
    const out = { n: FACE_OUT, s: FACE_OUT, e: FACE_OUT, w: FACE_OUT };
    const fits = (len: number) => {
      const g = Math.min(DOOR_W[kind], len - 0.6), off = Math.min(0.4, (len - g) / 2);
      return !!bathPlan({ kind, name: '', x: 0, z: 0, w: len, d: dg, doorSide: 'n' }, { x: off, z: 0, w: g, d: g }, out, kind === 'bath' ? SHOWER_D : 0);
    };
    for (w = MINW[kind]; w < 14 && !fits(w); w = Math.round((w + 0.1) * 10) / 10);
    spanCache.set(key, w);
    collecting?.spans.set(key, w);
  } else if (collecting?.includeCached) collecting.spans.set(key, w);
  return w;
}

const suiteCache = new Map<number, { w: number; eD: number }>();
/**
 * The primary suite's column for a back row `dB` deep: the bath at the top, its door at the top
 * of its west side, the closet below (4 ft at least). The narrowest column whose bath holds its
 * fixtures, its bath as shallow as that allows (one with a 2 ft vanity before one with a small
 * sink, at the same width).
 */
function suiteBath(dB: number): { w: number; eD: number } {
  const dg = Math.floor(dB * 20 + 1e-6) / 20;
  let got = suiteCache.get(dg);
  if (got) {
    if (collecting?.includeCached) collecting.suites.set(dg, got);
    return got;
  }
  const out = { n: FACE_OUT, s: FACE_OUT, e: FACE_OUT, w: FACE_OUT };
  const plan = (w: number, d: number) => {
    const g = Math.min(DOOR_W.bath, d - 0.6), off = Math.min(0.4, (d - g) / 2);
    return bathPlan({ kind: 'bath', name: 'Primary bath', x: 0, z: 0, w, d, doorSide: 'w' }, { x: 0, z: off, w: g, d: g }, out, SHOWER_D);
  };
  const hiD = Math.max(5.5, dg - 4);
  search: for (let w = Math.max(7, (SZ.full + SZ.wic) / dg); w < 12; w += 0.25) {
    let any: { w: number; eD: number } | null = null;
    for (let eD = clamp(SZ.full / w, 5.5, hiD); eD <= hiD + 1e-6; eD += 0.25) {
      const p = plan(w, eD);
      if (p && p.van!.w >= 2) { got = { w, eD }; break search; }
      if (p && !any) any = { w, eD };
    }
    if (any) { got = any; break; }
  }
  got = got || { w: 12, eD: hiD };
  suiteCache.set(dg, got);
  collecting?.suites.set(dg, got);
  return got;
}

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
  const lines = new Map<string, { key: string; axis: 'h' | 'v'; c: number; iv: [number, number][] }>();
  const add = (key: string, axis: 'h' | 'v', c: number, a: number, b: number) => {
    const k = axis + ':' + c.toFixed(2);
    if (!lines.has(k)) lines.set(k, { key, axis, c, iv: [] });
    lines.get(k)!.iv.push([a, b]);
  };
  const near = (a: number, b: number) => Math.abs(a - b) < 0.05;
  for (const r of lay.rooms) {
    if (!ENCLOSED.has(r.kind)) continue;
    const key = roomKey(r.name, r.kind);
    if (!near(r.z, 0)) add(key + '-north', 'h', r.z, r.x, r.x + r.w);
    if (!near(r.z + r.d, lay.D)) add(key + '-south', 'h', r.z + r.d, r.x, r.x + r.w);
    if (!near(r.x, 0)) add(key + '-west', 'v', r.x, r.z, r.z + r.d);
    if (!near(r.x + r.w, lay.W)) add(key + '-east', 'v', r.x + r.w, r.z, r.z + r.d);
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
    for (const [i, [a, b]] of segs.entries()) {
      const left = lay.doors.find(d => d.axis === L.axis && near(d.c, L.c) && near(d.b, a));
      const key = L.key + '-' + (left ? 'after-' + roomKey(left.room.name, left.room.kind) : 'span-' + i);
      out.push({ key, axis: L.axis, c: L.c, a, b });
    }
  }
  return out;
}

// ---- 3. Solve: footprint + floors, and the smallest area that fits -------
function dims(A: number, ratio: number, two: boolean, deep: number, fix?: Fix | null, garage = false) {
  // Depth: 15 ft to `deep` (rooms get too deep beyond 26), more only to keep a large home from
  // turning into a strip; a home with an inside stair needs 18 ft for the run and its landings;
  // a home over a two-car garage, 20 ft (the cars below are 15 ft long, plus the walk past them).
  const lo = Math.max(two ? SZ.stairL + 2 * SZ.landing : 15, garage ? GARAGE_D : 0);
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
  let first: Solution | null = null, D26 = -1;
  // (a deeper footprint, with deeper rooms, only when the usual one does not work)
  for (const deep of [26, 30]) for (let down = 0; down < tries; down++) {
    const fls = program(s, down);
    if (!fls) continue;
    const { W, D, fits } = dims(s.sqft / fls.length, two ? 0.95 : t.ratio, two, deep, fix, s.type === 'garage');
    if (deep === 26) D26 = D;
    else if (Math.abs(D - D26) < 1e-9) continue;   // (the same footprint: tried already)
    const floors = fls.map((fl) => layoutFloor(fl, W, D));
    const res: Solution = { W, D, floors, ok: fits && floors.every((f) => f.ok) };
    if (res.ok) return res;
    if (!first) first = res;
  }
  if (first) return first;
  // (no way to share the baths between two floors: shown as one floor, marked as not fitting)
  const fls = program({ ...s, stories: 1 })!;
  const { W, D } = dims(s.sqft, t.ratio, false, 26, fix, s.type === 'garage');
  return { W, D, floors: fls.map((fl) => layoutFloor(fl, W, D)), ok: false };
}

const minCache = new Map<string, number | null>();
/** The smallest area (in 10 sq ft steps) at which the chosen rooms fit, or null if none does. */
export function minArea(s: State, fix?: Fix | null, lo?: number, hi?: number): number | null {
  const t = TYPES[s.type];
  const a0 = lo ?? t.min, a1 = hi ?? t.max;
  const key = [s.type, s.stories, s.beds, s.baths, s.bedSize, !!s.primary, s.kitchen, s.laundry, a0, a1, fix?.maxW ?? 0, fix?.maxD ?? 0].join('|');
  // The build-time seed includes the fixture spans used in finding this minimum. Replay the
  // scan while collecting it so earlier page renders cannot change which entries are included.
  if (!collecting?.includeCached && minCache.has(key)) return minCache.get(key)!;
  let res: number | null = null;
  for (let a = a0; a <= a1; a += 10) if (solve({ ...s, sqft: a }, fix).ok) { res = a; break; }
  if (minCache.size > 5000) minCache.clear();
  minCache.set(key, res);
  collecting?.minimums.set(key, res);
  return res;
}
