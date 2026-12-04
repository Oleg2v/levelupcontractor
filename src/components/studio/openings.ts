/**
 * ADU Studio layout engine, part 2: the building's levels and what is in the outside walls
 * (windows, doors, sliders, garage doors), all from a FloorLayout.
 *
 * Pure: no DOM, no three.js. Units are feet.
 */
import type { State } from './data';
import { SZ, clamp, type FloorLayout, type Side, type Solution } from './layout';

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
/** The kitchen's back-wall run: its length and the part left of the fridge. */
export function kitchenRun(lay: FloorLayout) {
  const k = lay.fl.kitchen!;
  const runL = Math.max(4, Math.min(k === 'kitchenette' ? 8 : 12.5, lay.Wpub - 0.8));
  return { k, runL, base: runL - 2.6 };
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
