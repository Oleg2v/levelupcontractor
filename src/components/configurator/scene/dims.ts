/** Shared dimensions, meters. Lot: 50 x 120 ft. X = width, Z = depth (+Z is the street). */
export const FT = 0.3048;
export const HX = 7.62; // half lot width
export const HZ = 18.29; // half lot depth
export const FRONT = 21.5; // slab edge at the curb (sidewalk + parkway beyond the lot line)
export const WALL_H = 2.75; // 9 ft plate height
export const SETBACK = 1.22; // 4 ft side / rear setback
export const HOUSE = { x0: -6.1, x1: 3.6, z0: -2, z1: 12, eave: 0.6, pitch: 0.34 };
export const POOL = { x0: -5.9, x1: -3.0, z0: -8.4, z1: -4.4 };
export const SQM = 0.092903;

export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const smooth = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};

/** Footprints by type, from square feet. */
export function garageDims(sqft: number) {
  const d = 20 * FT; // a two-car garage is 20 ft deep; the conversion grows sideways
  const w = (sqft * SQM) / d;
  return { w, d, bx: HX - SETBACK - w / 2, bz: -HZ + SETBACK + d / 2 };
}
export function detachedDims(sqft: number) {
  const a = sqft * SQM;
  const w = Math.sqrt(a * 1.55);
  const d = a / w;
  return { w, d, bx: 0, bz: -HZ + SETBACK + d / 2 };
}
export function jaduDims(sqft: number) {
  const a = sqft * SQM;
  const w = Math.min(6.4, Math.sqrt(a * 0.9));
  const d = a / w;
  return { w, d, xj: HOUSE.x0 + w, zj: HOUSE.z0 + d };
}
