/**
 * ADU estimate model, calibrated to Level Up's published ranges
 * (levelupcontractor.com/cost-estimate-adu):
 *   Garage conversion 400–600 sq ft  -> $150k–$250k, 3–5 months
 *   Detached ADU      600–1000 sq ft -> $250k–$450k, 6–9 months
 *   JADU              up to 500 sq ft -> $100k–$180k, 2–4 months
 * The leanest configuration of a type starts exactly at the published minimum,
 * the richest ends exactly at the published maximum, and in between the range
 * rises with area, finish, rooms and options. Output is a range (low–high).
 */
import type { AduConfig, AduType, Beds, Baths } from './types';

interface TypeSpec {
  label: string;
  short: string;
  sqft: readonly [number, number];
  price: readonly [number, number];
  months: readonly [number, number];
  monthsBand: number;
}

export const TYPES: Record<AduType, TypeSpec> = {
  garage: { label: 'Garage conversion', short: 'Garage', sqft: [400, 600], price: [150_000, 250_000], months: [3, 5], monthsBand: 1 },
  detached: { label: 'Detached ADU', short: 'Detached', sqft: [600, 1000], price: [250_000, 450_000], months: [6, 9], monthsBand: 2 },
  jadu: { label: 'JADU', short: 'JADU', sqft: [250, 500], price: [100_000, 180_000], months: [2, 4], monthsBand: 1 },
};

export const SQFT_STEP = 10;
const PRICE_BAND = 0.22; // width of the quoted range as a share of the type's published span
const ROUND = 5_000;

/** What each type allows. Disabled options are shown in the UI with a short reason. */
export function rules(type: AduType) {
  return {
    maxBeds: (type === 'jadu' ? 1 : 2) as Beds,
    maxBaths: (type === 'jadu' ? 1 : 2) as Baths,
    roof: type === 'detached',
    fullKitchen: type !== 'jadu', // JADUs use an efficiency kitchen
    porch: type !== 'jadu', // a JADU sits inside the main house
    skylights: type !== 'jadu',
    laundry: true,
  };
}

/** Minimum area that comfortably fits the chosen rooms (keeps configs believable). */
export function minSqftFor(type: AduType, beds: Beds, baths: Baths): number {
  const [lo, hi] = TYPES[type].sqft;
  let need = lo;
  if (beds === 2) need = Math.max(need, type === 'garage' ? 520 : 700);
  if (beds === 1 && type === 'jadu') need = Math.max(need, 300);
  if (baths === 2) need = Math.max(need, type === 'garage' ? 560 : 760);
  return Math.min(need, hi);
}

/** Clamp a config to its type's rules. Returns a new object. */
export function constrain(c: AduConfig): AduConfig {
  const t = TYPES[c.type];
  const r = rules(c.type);
  const beds = Math.min(c.beds, r.maxBeds) as Beds;
  const baths = Math.min(c.baths, r.maxBaths) as Baths;
  const floor = minSqftFor(c.type, beds, baths);
  const sqft = Math.round(Math.min(t.sqft[1], Math.max(floor, c.sqft)) / SQFT_STEP) * SQFT_STEP;
  return {
    ...c,
    sqft,
    beds,
    baths,
    roof: r.roof ? c.roof : c.type === 'garage' ? 'gable' : 'flat',
    kitchen: r.fullKitchen ? c.kitchen : 'kitchenette',
    porch: r.porch ? c.porch : false,
    skylights: r.skylights ? c.skylights : false,
  };
}

const FINISH = { essential: 0, signature: 0.5, luxe: 1 } as const;
const W = { area: 0.44, finish: 0.26, beds: 0.08, baths: 0.07, extras: 0.15 };

/** Normalized spec score 0..1 for a (constrained) config. */
export function score(c: AduConfig): number {
  const t = TYPES[c.type];
  const r = rules(c.type);
  const parts: [number, number][] = [];
  parts.push([W.area, (c.sqft - t.sqft[0]) / (t.sqft[1] - t.sqft[0])]);
  parts.push([W.finish, FINISH[c.finish]]);
  if (r.maxBeds > 0) parts.push([W.beds, c.beds / r.maxBeds]);
  if (r.maxBaths > 1) parts.push([W.baths, (c.baths - 1) / (r.maxBaths - 1)]);
  const extras: boolean[] = [];
  if (r.fullKitchen) extras.push(c.kitchen === 'full');
  if (r.laundry) extras.push(c.laundry);
  if (r.porch) extras.push(c.porch);
  if (r.skylights) extras.push(c.skylights);
  if (r.roof) extras.push(c.roof === 'gable');
  if (extras.length) parts.push([W.extras, extras.filter(Boolean).length / extras.length]);
  const wsum = parts.reduce((a, [w]) => a + w, 0);
  const s = parts.reduce((a, [w, v]) => a + w * v, 0) / wsum;
  return Math.min(1, Math.max(0, s));
}

export interface Estimate {
  low: number;
  high: number;
  monthsLow: number;
  monthsHigh: number;
  score: number;
}

export function estimate(input: AduConfig): Estimate {
  const c = constrain(input);
  const t = TYPES[c.type];
  const s = score(c);
  const [pMin, pMax] = t.price;
  const band = (pMax - pMin) * PRICE_BAND;
  const lowRaw = pMin + s * (pMax - pMin - band);
  const low = Math.max(pMin, Math.floor(lowRaw / ROUND) * ROUND);
  const high = Math.min(pMax, Math.ceil((lowRaw + band) / ROUND) * ROUND);
  const [mMin, mMax] = t.months;
  const monthsLow = Math.round(mMin + s * (mMax - mMin - t.monthsBand));
  const monthsHigh = Math.min(mMax, monthsLow + t.monthsBand);
  return { low, high, monthsLow, monthsHigh, score: s };
}

export const formatK = (n: number) => `$${Math.round(n / 1000)}k`;

/** Default starting config per type (mid-range, looks good in 3D). */
export function defaults(type: AduType): AduConfig {
  return constrain({
    type,
    sqft: type === 'garage' ? 480 : type === 'detached' ? 760 : 380,
    beds: 1,
    baths: 1,
    finish: 'signature',
    roof: 'gable',
    kitchen: type === 'jadu' ? 'kitchenette' : 'full',
    laundry: true,
    porch: type === 'detached',
    skylights: false,
  });
}

export function describe(c: AduConfig): string {
  const beds = c.beds === 0 ? 'Studio' : `${c.beds} bed`;
  const finish = c.finish[0].toUpperCase() + c.finish.slice(1);
  return `${TYPES[c.type].label}, ${c.sqft} sq ft, ${beds}, ${c.baths} bath, ${finish} finish`;
}
