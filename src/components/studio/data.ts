/**
 * ADU Studio: the choices, the finish packages and the types, as Ray wrote them in his studio
 * (December 2026). Plain data, read by the server-rendered panel, the layout engine, the summary
 * and the 3D scene. No prices anywhere: Ray prices the exact design at the free consultation.
 *
 * The legal summary of each type ("What the rules allow") lives in ./rules.ts, on its own, with
 * its "as of" date.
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
  signature: { label: 'Signature', blurb: 'Our most popular level' },
  luxe: { label: 'Luxe', blurb: 'Custom, high-end details' },
};

/** What each level includes, by area. Shown to the customer and used for the 3D look. */
export const SPECS: Record<Area, { title: string } & Record<Level, string[]>> = {
  fx: {
    title: 'Exterior',
    essential: ['Sand-finish stucco', 'White vinyl windows', 'Asphalt shingle roof', 'Fiberglass front door'],
    signature: ['Smooth stucco with board & batten accents', 'Black-frame windows', 'Architectural shingle roof', 'Modern front door with glass'],
    luxe: ['Smooth stucco with natural wood accents', 'Bronze aluminum windows', 'Standing-seam metal roof', 'Solid wood front door'],
  },
  fk: {
    title: 'Kitchen',
    essential: ['White shaker cabinets', 'Quartz countertops', 'Stainless appliance package'],
    signature: ['Two-tone shaker cabinets', 'Quartz countertops with tile backsplash', 'Upgraded stainless appliances'],
    luxe: ['Custom flat-panel wood cabinets', 'Premium quartz, full-height backsplash, waterfall edge', 'Panel-ready premium appliances'],
  },
  fb: {
    title: 'Bathrooms',
    essential: ['Ceramic tile floor and shower walls', 'Standard vanity', 'Chrome fixtures'],
    signature: ['Large-format porcelain tile', 'Floating wood vanity', 'Glass shower door, matte-black fixtures'],
    luxe: ['Stone-look porcelain, floor to ceiling', 'Floating double vanity where it fits', 'Frameless glass, brushed-brass fixtures'],
  },
  ff: {
    title: 'Flooring',
    essential: ['Luxury vinyl plank (LVP), light oak look'],
    signature: ['Wide-plank waterproof LVP, natural oak look'],
    luxe: ['Engineered white-oak hardwood, herringbone'],
  },
};
export const AREAS: readonly Area[] = ['fx', 'fk', 'fb', 'ff'];

export interface Choice<V extends string | number = string | number> {
  v: V;
  label: string;
  sub?: string;
}

export const CHOICES = {
  stories: [{ v: 1, label: '1 story' }, { v: 2, label: '2 stories' }],
  beds: [{ v: 0, label: 'Studio' }, { v: 1, label: '1' }, { v: 2, label: '2' }, { v: 3, label: '3' }, { v: 4, label: '4' }],
  baths: [{ v: 1, label: '1' }, { v: 1.5, label: '1½' }, { v: 2, label: '2' }, { v: 2.5, label: '2½' }, { v: 3, label: '3' }],
  bathsJadu: [{ v: 0, label: 'Shared with house' }, { v: 1, label: 'Private bath' }],
  bedSize: [{ v: 'cozy', label: 'Cozy', sub: 'about 10′ × 10′' }, { v: 'standard', label: 'Standard', sub: 'about 11′ × 12′' }, { v: 'spacious', label: 'Spacious', sub: 'about 12′ × 13′' }],
  kitchen: [{ v: 'kitchenette', label: 'Kitchenette', sub: 'One compact wall' }, { v: 'galley', label: 'Galley', sub: 'Two facing runs' }, { v: 'l', label: 'L-shape', sub: 'Corner layout' }, { v: 'island', label: 'Island', sub: 'L-shape + island' }],
  bathStyle: [{ v: 'shower', label: 'Walk-in shower' }, { v: 'tub', label: 'Tub + shower' }],
  laundry: [{ v: 'none', label: 'None' }, { v: 'closet', label: 'Stacked closet' }, { v: 'room', label: 'Laundry room' }],
  roof: [{ v: 'gable', label: 'Gable' }, { v: 'shed', label: 'Modern shed' }, { v: 'flat', label: 'Flat' }],
  extras: [{ v: 'porch', label: 'Covered porch' }, { v: 'slider', label: 'Sliding patio door' }, { v: 'deck', label: 'Deck' }, { v: 'skylights', label: 'Skylights' }, { v: 'solar', label: 'Solar panels' }, { v: 'ac', label: 'Mini-split A/C' }, { v: 'landscape', label: 'Landscaping' }],
  // Two detached ADUs
  adu2: [{ v: 'same', label: 'Same as ADU 1' }, { v: '0', label: 'Studio' }, { v: '1', label: '1 bed' }, { v: '2', label: '2 bed' }],
  // SB 9
  split: [{ v: 50, label: '50 / 50' }, { v: 60, label: '60 / 40', sub: 'bigger front lot' }, { v: 40, label: '40 / 60', sub: 'bigger back lot' }],
  lot1: [{ v: 'jadu', label: 'JADU', sub: 'inside the house' }, { v: 'attached', label: 'Attached ADU', sub: 'behind the house' }, { v: 'detached', label: 'Detached ADU', sub: 'in the backyard' }, { v: 'none', label: 'Nothing', sub: 'keep 1 unit' }],
  lot2: [{ v: 'detached', label: 'Detached ADU', sub: 'behind the new home' }, { v: 'attached', label: 'Attached ADU', sub: 'part of the new home' }, { v: 'none', label: 'Nothing', sub: 'new home only' }],
  sbAdu: [{ v: 0, label: 'Studio' }, { v: 1, label: '1 bed' }, { v: 2, label: '2 bed' }],
} satisfies Record<string, Choice[]>;
export type ChoiceKey = keyof typeof CHOICES;

export const pick = (key: ChoiceKey, v: string | number): Choice => (CHOICES[key] as Choice[]).find((o) => o.v === v) || CHOICES[key][0];

export const EXTRAS: readonly Extra[] = ['porch', 'slider', 'deck', 'skylights', 'solar', 'ac', 'landscape'];

export const DEFAULT_STATE: State = {
  type: 'detached', stories: 1, sqft: 800, beds: 2, baths: 1, bedSize: 'standard', primary: false,
  kitchen: 'l', bathStyle: 'shower', laundry: 'closet', roof: 'gable',
  pkg: 'signature', fx: 'signature', fk: 'signature', fb: 'signature', ff: 'signature',
  opts: { porch: true, slider: false, deck: false, skylights: false, solar: false, ac: false, landscape: true },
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

/** Line icons, 24 px grid (the type cards and the kitchen layouts). */
export const ICONS: Record<TypeId | Kitchen, string> = {
  detached: 'M4 11.5L12 5l8 6.5M6 10v9.5h12V10M10.5 19.5V15h3v4.5M2.5 19.5h19',
  two: 'M1.5 19.5h21M3 19.5v-6.5l4-3.3 4 3.3v6.5M13 19.5v-6.5l4-3.3 4 3.3v6.5M6 19.5v-3h2v3M16 19.5v-3h2v3',
  garage: 'M6 9L12 4.5 18 9M7 8.5v11h10v-11M9 19.5v-4.5h6v4.5M9 17h6M9.5 11h2M12.5 11h2',
  attached: 'M2.5 12L7.5 8l5 4M4 11v8.5h8V11M12 19.5h8.5V13H12M12 13l4.25-3.5L20.5 13',
  above: 'M5 20v-6.5h14V20M3.5 13.5h17M7 13.5v-5h10v5M6 9l6-4.5 6 4.5M10.5 20v-3.5h3V20',
  conversion: 'M3.5 10.5L12 4l8.5 6.5M5.5 9.5v10h13v-10M8.5 19.5v-6h7v6M8.5 15.5h7M8.5 17.5h7',
  jadu: 'M3.5 11L12 4l8.5 7M5.5 9.5v10h13v-10M12 19.5v-6.25h6.5M14.75 19.5v-3',
  sb9: 'M4 2.5h16v19H4zM4 12h3M9 12h3M14 12h3M19 12h1M8 9.5V7l4-3 4 3v2.5M8 19.5V17l4-3 4 3v2.5',
  kitchenette: 'M5 6.5h9M5 6.5v1.8M14 6.5v1.8',
  galley: 'M4.5 6h15M4.5 15.5h15',
  l: 'M4.5 6h15M4.5 6v12',
  island: 'M4.5 6h15M4.5 6v12M10 11.5h8v4h-8z',
};

/** Color chips that preview each finish level: siding, window frames, flooring, cabinets. */
export const LEVEL_CHIPS: Record<Level, string[]> = {
  essential: ['#e5e0d5', '#f2f1ec', '#d3b690', '#edebe5'],
  signature: ['#f0eee9', '#1d1d1d', '#b9926c', '#3d4a5a'],
  luxe: ['#a9774f', '#4a3a2b', '#c29d72', '#8a6443'],
};
