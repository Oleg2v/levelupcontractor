/**
 * ADU Studio: the choices, the finish packages and the types, as Ray wrote them in his studio
 * (December 2026). Plain data, read by the server-rendered panel, the layout engine, the summary
 * and the 3D scene. No prices anywhere: Ray prices the exact design at the free consultation.
 *
 * The legal summary of each type ("What the rules allow") lives in ./rules.ts, on its own, with
 * its "as of" date. The option lists and what each finish level includes are in ./options.ts:
 * only the full studio shows them, so only the full studio loads them.
 */

export type TypeId = 'detached' | 'two' | 'garage' | 'attached' | 'above' | 'conversion' | 'jadu' | 'sb9';
export type Level = 'essential' | 'signature' | 'luxe';
export type Area = 'fx' | 'fk' | 'fb' | 'ff';
export type BedSize = 'cozy' | 'standard' | 'spacious';
export type Kitchen = 'kitchenette' | 'galley' | 'l' | 'island';
export type BathStyle = 'shower' | 'tub';
export type Laundry = 'none' | 'closet' | 'room';
export type Roof = 'gable' | 'shed' | 'flat';
export type Extra = 'porch' | 'slider' | 'deck' | 'skylights' | 'solar' | 'ac' | 'landscape';
export type Adu2 = 'same' | '0' | '1' | '2';
export type Lot1 = 'jadu' | 'attached' | 'detached' | 'none';
export type Lot2 = 'detached' | 'attached' | 'none';

/** One design. Everything the share link carries. */
export interface State {
  type: TypeId;
  stories: 1 | 2;
  sqft: number;
  beds: number;
  /** 0 (a JADU sharing the house's bath), 1, 1.5, 2, 2.5 or 3 */
  baths: number;
  bedSize: BedSize;
  primary: boolean;
  kitchen: Kitchen;
  bathStyle: BathStyle;
  laundry: Laundry;
  roof: Roof;
  /** The finish level when all four areas agree, else 'custom' (derived by normalize) */
  pkg: Level | 'custom';
  fx: Level;
  fk: Level;
  fb: Level;
  ff: Level;
  opts: Record<Extra, boolean>;
  /** Two detached ADUs: the second one */
  adu2: Adu2;
  /** SB 9: lot area, the front lot's share (%), what joins each lot, the ADUs' bedrooms */
  lot: number;
  split: 40 | 50 | 60;
  lot1: Lot1;
  lot2: Lot2;
  sbAdu: 0 | 1 | 2;
}

export const LEVELS: readonly Level[] = ['essential', 'signature', 'luxe'];

export const PACKAGES: Record<Level, { label: string; blurb: string }> = {
  essential: { label: 'Essential', blurb: 'Clean, durable, budget-smart' },
  signature: { label: 'Signature', blurb: 'Upgraded finishes inside and out' },
  luxe: { label: 'Luxe', blurb: 'Custom, high-end details' },
};

export const AREAS: readonly Area[] = ['fx', 'fk', 'fb', 'ff'];

export const EXTRAS: readonly Extra[] = ['porch', 'slider', 'deck', 'skylights', 'solar', 'ac', 'landscape'];

export const DEFAULT_STATE: State = {
  type: 'detached', stories: 1, sqft: 800, beds: 2, baths: 1, bedSize: 'standard', primary: false,
  kitchen: 'l', bathStyle: 'shower', laundry: 'closet', roof: 'gable',
  pkg: 'essential', fx: 'essential', fk: 'essential', fb: 'essential', ff: 'essential',
  opts: { porch: false, slider: false, deck: false, skylights: false, solar: false, ac: false, landscape: true },
  // two detached ADUs
  adu2: 'same',
  // SB 9
  lot: 7500, split: 50, lot1: 'jadu', lot2: 'detached', sbAdu: 1,
};
export const defaultState = (): State => ({ ...DEFAULT_STATE, opts: { ...DEFAULT_STATE.opts } });

/** The SB 9 lot slider. */
export const LOT_RANGE = { min: 5000, max: 15000, step: 250 } as const;
export const SQFT_STEP = 10;

export interface TypeSpec {
  label: string;
  short: string;
  /** Living area range and default (sq ft) */
  min: number;
  max: number;
  def: number;
  /** Typical timeline */
  months: string;
  /** Footprint width ÷ depth the layout aims for */
  ratio: number;
  blurb: string;
  /** The card's first line when it is not the area range */
  meta?: string;
}

/** What the studio offers (order = the cards' order). */
export const TYPES: Record<TypeId, TypeSpec> = {
  detached: { label: 'Detached ADU', short: 'Detached', min: 400, max: 1200, def: 800, months: '6–9 months', ratio: 1.45, blurb: 'A new home in your backyard' },
  two: { label: 'Two detached ADUs', short: 'Two ADUs', min: 300, max: 800, def: 750, months: '8–12 months', ratio: 1.45, blurb: 'Two new homes behind your house', meta: 'Up to 800 sq ft each' },
  garage: { label: 'ADU above a new garage', short: 'Above garage', min: 400, max: 1200, def: 750, months: '9–12 months', ratio: 1.45, blurb: 'Two-car garage below, home above' },
  attached: { label: 'Attached ADU', short: 'Attached', min: 400, max: 1200, def: 650, months: '6–9 months', ratio: 1.35, blurb: 'Built onto the side of your house' },
  above: { label: 'ADU above your house', short: 'Above your house', min: 400, max: 1200, def: 800, months: '9–12 months', ratio: 1.45, blurb: 'A new second story with its own entry' },
  conversion: { label: 'Garage conversion', short: 'Garage conversion', min: 300, max: 800, def: 440, months: '3–5 months', ratio: 1.05, blurb: 'Turn your garage into a home' },
  jadu: { label: 'Junior ADU (JADU)', short: 'JADU', min: 200, max: 500, def: 400, months: '2–4 months', ratio: 1.2, blurb: 'Part of your house', meta: 'Up to 500 sq ft' },
  sb9: { label: 'SB 9 lot split', short: 'SB 9 lot split', min: 800, max: 2400, def: 1400, months: '12–18 months', ratio: 1.3, blurb: 'Split your lot, build up to 4 homes', meta: 'Up to 4 units' },
};
export const TYPE_IDS = Object.keys(TYPES) as TypeId[];
/** A two-story detached ADU takes longer. */
export const TWO_STORY_MONTHS = '8–12 months';
