/**
 * ADU Studio: the option lists, what each finish level includes and the icons, as Ray wrote
 * them in his studio. Only the full studio's panel and summary read these.
 */
import type { Area, Kitchen, Level, TypeId } from './data';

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
