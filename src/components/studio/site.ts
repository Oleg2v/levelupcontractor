/**
 * ADU Studio: site plans for the multi-home options (two ADUs, SB 9 lot split).
 * Lot coordinates: x 0..W (left to right), z 0..D (back fence to the street).
 * These are illustrations: real lots, houses and setbacks vary.
 *
 * Pure: no DOM, no three.js. Only the full studio loads this.
 */
import { TYPES, type Kitchen, type State } from './data';
import { clamp, minArea, solve, type Fix, type Side, type Solution } from './layout';
import { FLOOR_H, SLAB, type Entry, type Level } from './openings';

export const LOT = { front: 20, side: 4, rear: 4, gap: 6, access: 12, house: 32 };
/** The shallowest existing house we draw (ft), and the share of the back lot that may be built on. */
const HOUSE_MIN = 24, COVER_MAX = 0.6;
const ADU_TARGET: Record<number, number> = { 0: 450, 1: 600, 2: 790 };

export interface Unit {
  key: string;
  name: string;
  st: State;
  sol: Solution;
  W: number;
  D: number;
  x: number;
  z: number;
  levels: Level[];
  home: boolean;
  ok: boolean;
}
export interface ExistingHouse { name: string; x: number; z: number; W: number; D: number; jadu?: boolean }
export interface Drive { x: number; z: number; w: number; d: number; kind: 'drive' | 'access' }
export interface SubLot { name: string; area: number; z0: number; z1: number }
export interface Project {
  kind: 'two' | 'sb9';
  lot: { W: number; D: number };
  lots: SubLot[] | null;
  splitZ: number | null;
  existing: ExistingHouse[];
  units: Unit[];
  drives: Drive[];
  ok: boolean;
  /** which parts did not fit (SB 9): 'lot1', 'home', 'lot2' */
  why: string[];
  count: number;
}

function lotDims(area: number) { const D = clamp(area / 50, 100, 160); return { W: area / D, D }; }

/** A smaller ADU built from the main choices (finishes are shared). */
export function aduFrom(s: State, beds: number, target: number, fix?: Fix | null): State | null {
  const base: State = { ...s, type: 'detached', stories: 1, beds, baths: 1, bedSize: 'standard', primary: false, laundry: 'closet' };
  // the kitchen chosen for the main home first; a smaller one only when it does not fit
  const kitchens = [...new Set<Kitchen>([s.kitchen, ...(s.kitchen === 'island' ? ['l' as Kitchen] : []), 'galley', 'kitchenette'])];
  for (const k of kitchens) {
    const st: State = { ...base, kitchen: k };
    const m = minArea(st, fix, 300, 800);
    if (m === null) continue;
    st.sqft = Math.max(m, Math.min(target, 800));
    while (st.sqft > m && !solve(st, fix).ok) st.sqft -= 10;
    if (solve(st, fix).ok) return st;
  }
  return null;
}

function unitOf(key: string, name: string, st: State, { fix = null as Fix | null, entry = 'front' as Entry, shared = null as Side | null, home = false } = {}): Unit {
  const sol = solve(st, fix);
  const levels: Level[] = sol.floors.map((lay, i) => ({
    kind: 'adu', lay, i, y: SLAB + i * FLOOR_H, entry: i === 0 ? entry : 'none', shared: i === 0 ? shared : null,
    name: sol.floors.length > 1 ? `${name} · Floor ${i + 1}` : name, size: { W: sol.W, D: sol.D },
  }));
  return { key, name, st, sol, W: sol.W, D: sol.D, x: 0, z: 0, levels, home, ok: sol.ok };
}

export function projectTwo(s: State): Project {
  const lot = { W: 50, D: 150 };
  const house: ExistingHouse = { name: 'Your house', x: LOT.side, z: lot.D - LOT.front - 36, W: 34, D: 36 };
  const st1: State = { ...s, type: 'two', stories: 1 };
  const u1 = unitOf('adu1', 'ADU 1', st1);
  const st2 = s.adu2 === 'same' ? st1 : (aduFrom(s, Number(s.adu2), ADU_TARGET[Number(s.adu2)]) || st1);
  const u2 = unitOf('adu2', 'ADU 2', st2);
  // ADU 1 near the back fence, ADU 2 in front of it (side by side if the lot is wide enough)
  u1.x = lot.W - LOT.side - u1.W; u1.z = LOT.rear;
  if (u1.W + u2.W + 2 * LOT.side + LOT.gap <= lot.W) { u2.x = LOT.side; u2.z = LOT.rear; }
  else { u2.x = lot.W - LOT.side - u2.W; u2.z = u1.z + u1.D + 8; }
  const need = Math.max(u1.z + u1.D, u2.z + u2.D) + 12 + house.D + LOT.front;
  if (need > lot.D) { house.z += need - lot.D; lot.D = need; }
  const dx = house.x + house.W + 1.5;
  return {
    kind: 'two', lot, existing: [house], units: [u1, u2], splitZ: null, lots: null,
    drives: [{ x: dx, z: house.z - 6, w: lot.W - dx - 0.5, d: lot.D - house.z + 6, kind: 'drive' }],
    ok: u1.ok && u2.ok, why: [], count: 3,
  };
}

export function projectSB9(s: State): Project {
  const lot = lotDims(s.lot);
  const frontD = lot.D * s.split / 100;
  const splitZ = lot.D - frontD;                  // lot 2 (back) is z < splitZ
  const lots: SubLot[] = [
    { name: 'Lot 1', area: Math.round(lot.W * frontD), z0: splitZ, z1: lot.D },
    { name: 'Lot 2', area: Math.round(lot.W * splitZ), z0: 0, z1: splitZ },
  ];
  const acc = LOT.access;                         // access easement to the back lot along lot 1's right side
  // The existing house keeps its front yard and a 4 ft rear yard to the new lot line: on a
  // shallow front lot it is drawn shallower, down to HOUSE_MIN; below that the split does not
  // work with a house on this sample lot (it would cross the new lot line).
  const hw = Math.min(38, lot.W - LOT.side - acc - 2);
  const hd = Math.min(LOT.house, frontD - LOT.front - LOT.rear);
  const house: ExistingHouse = { name: 'Existing house', x: LOT.side, z: lot.D - LOT.front - hd, W: hw, D: Math.max(hd, 1), jadu: s.lot1 === 'jadu' };
  const units: Unit[] = [];
  let ok = true;
  const why: string[] = [];
  if (hd < HOUSE_MIN) { ok = false; why.push('house'); }

  if ((s.lot1 === 'attached' || s.lot1 === 'detached') && ok) {
    const gap = s.lot1 === 'detached' ? LOT.gap : 0;
    let fix: Fix = { maxW: hw, maxD: house.z - gap - (splitZ + LOT.rear) };
    let st = fix.maxD! >= 15 ? aduFrom(s, s.sbAdu, ADU_TARGET[s.sbAdu], fix) : null;
    let beside = false;
    // a detached ADU that does not fit behind the house can stand beside it on a wide lot
    const bx0 = house.x + hw + LOT.gap, bx1 = lot.W - acc - 1, bz0 = splitZ + LOT.rear, bz1 = lot.D - LOT.front;
    if (!st && s.lot1 === 'detached' && bx1 - bx0 >= 15 && bz1 - bz0 >= 15) {
      fix = { maxW: bx1 - bx0, maxD: bz1 - bz0 };
      st = aduFrom(s, s.sbAdu, ADU_TARGET[s.sbAdu], fix);
      beside = !!st;
    }
    if (!st) { ok = false; why.push('lot1'); }
    else {
      const u = unitOf('lot1', 'Lot 1 ADU', st, { fix, entry: s.lot1 === 'attached' ? 'west' : 'front', shared: s.lot1 === 'attached' ? 's' : null });
      if (beside) { u.x = bx0 + (bx1 - bx0 - u.W) / 2; u.z = clamp(house.z, bz0, bz1 - u.D); }
      else { u.x = house.x + (hw - u.W) / 2; u.z = house.z - gap - u.D; }
      units.push(u);
    }
  }
  const buildW = lot.W - 2 * LOT.side;
  const homeFront = splitZ - 10;                  // yard between the split line and the new home
  const hfix = { maxW: buildW, maxD: homeFront - LOT.rear };
  const home = unitOf('home', 'New home', { ...s, type: 'sb9' }, { fix: hfix, home: true });
  home.x = LOT.side + (buildW - home.W) / 2; home.z = homeFront - home.D;
  if (!home.ok) { ok = false; why.push('home'); }
  units.push(home);
  // (no more than 60% of the back lot under roofs: a sample lot keeps a yard)
  const cover = (u: Unit) => u.W * u.D;
  const lot2Area = lot.W * splitZ;
  if (home.ok && cover(home) > COVER_MAX * lot2Area) { ok = false; if (!why.includes('home')) why.push('home'); }
  if (s.lot2 !== 'none' && home.ok && ok) {
    const gap = s.lot2 === 'detached' ? LOT.gap : 0;
    const fix = { maxW: s.lot2 === 'attached' ? home.W : buildW, maxD: home.z - gap - LOT.rear };
    const st = fix.maxD >= 15 ? aduFrom(s, s.sbAdu, ADU_TARGET[s.sbAdu], fix) : null;
    if (!st) { ok = false; why.push('lot2'); }
    else {
      const u = unitOf('lot2', 'Lot 2 ADU', st, { fix, entry: s.lot2 === 'attached' ? 'west' : 'front', shared: s.lot2 === 'attached' ? 's' : null });
      u.x = s.lot2 === 'attached' ? home.x + (home.W - u.W) / 2 : lot.W - LOT.side - u.W;
      u.z = home.z - gap - u.D;
      units.push(u);
      if (cover(home) + cover(u) > COVER_MAX * lot2Area) { ok = false; why.push('lot2'); }
    }
  }
  // (the homes actually drawn: a chosen ADU that does not fit is not counted)
  const placed = (k: string) => units.some((u) => u.key === k);
  const count = 2 + (s.lot1 === 'jadu' || placed('lot1') ? 1 : 0) + (placed('lot2') ? 1 : 0);
  return {
    kind: 'sb9', lot, lots, splitZ, existing: [house], units, ok, why, count,
    drives: [
      { x: lot.W - acc, z: splitZ, w: acc, d: lot.D - splitZ, kind: 'access' },
      // (the drive on the back lot runs up to the new home's front wall)
      { x: lot.W - acc, z: homeFront, w: acc, d: splitZ - homeFront, kind: 'drive' },
    ],
  };
}

export function projectFor(s: State): Project | null {
  if (s.type === 'two') return projectTwo(s);
  if (s.type === 'sb9') return projectSB9(s);
  return null;
}

/** Largest new home (SB 9) that still fits the lot with the chosen ADUs. */
export function maxHomeArea(s: State): number | null {
  const t = TYPES.sb9;
  for (let a = t.max; a >= t.min; a -= 50) if (projectSB9({ ...s, sqft: a }).ok) return a;
  return null;
}
