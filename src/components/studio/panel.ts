/**
 * ADU Studio: what the panel shows for a design. Which sections and fields apply, and what they
 * are called (the labels follow the type: "Bedrooms" is "ADU 1 bedrooms" for two ADUs). Read by
 * the server-rendered panel for the first paint and by ui.ts afterwards, so both always agree.
 */
import type { State } from './data';

export type SectionId = 'what' | 'lot' | 'size' | 'rooms' | 'kbr' | 'finish' | 'extras';
export type FieldId =
  | 'type' | 'stories' | 'lot' | 'split' | 'lot1' | 'lot2' | 'sbAdu' | 'sqft' | 'beds' | 'baths' | 'bathsJadu'
  | 'bedSize' | 'primary' | 'adu2' | 'kitchen' | 'bathStyle' | 'laundry' | 'roof';

export function sectionTitles(s: State): Record<SectionId, string> {
  const sb9 = s.type === 'sb9', two = s.type === 'two';
  return {
    what: 'What to build',
    lot: 'Lot & units',
    size: sb9 ? 'New home size' : two ? 'ADU 1 size' : 'Size',
    rooms: sb9 ? 'New home rooms' : two ? 'ADU rooms' : 'Rooms',
    kbr: s.type === 'jadu' || s.type === 'conversion' ? 'Kitchen & bath' : 'Kitchen, bath & roof',
    finish: 'Finish level',
    extras: 'Extras',
  };
}
export const sectionShown = (id: SectionId, s: State): boolean => id !== 'lot' || s.type === 'sb9';

export function fieldLabels(s: State): Record<FieldId, string> {
  const sb9 = s.type === 'sb9', two = s.type === 'two';
  return {
    type: 'What to build',
    stories: sb9 ? 'New home: stories' : 'Stories',
    lot: 'Lot size',
    split: 'Split (front lot / back lot)',
    lot1: 'Lot 1 (front): your existing house plus',
    lot2: 'Lot 2 (back): a new home plus',
    sbAdu: 'ADU size',
    sqft: sb9 ? 'New home' : two ? 'ADU 1' : 'Living area',
    beds: two ? 'ADU 1 bedrooms' : 'Bedrooms',
    baths: two ? 'ADU 1 bathrooms' : 'Bathrooms',
    bathsJadu: 'Bathrooms',
    bedSize: 'Bedroom size',
    primary: 'Primary suite',
    adu2: 'Second ADU',
    kitchen: 'Kitchen layout',
    bathStyle: 'Shower',
    laundry: 'Laundry',
    roof: 'Roof style',
  };
}

export function fieldShown(s: State): Record<FieldId, boolean> {
  const sb9 = s.type === 'sb9';
  return {
    type: true,
    stories: s.type === 'detached' || sb9,
    lot: sb9,
    split: sb9,
    lot1: sb9,
    lot2: sb9,
    sbAdu: sb9 && (s.lot1 === 'attached' || s.lot1 === 'detached' || s.lot2 !== 'none'),
    sqft: true,
    beds: true,
    baths: s.type !== 'jadu',
    bathsJadu: s.type === 'jadu',
    bedSize: s.beds > 0,
    primary: s.beds > 0 && s.type !== 'jadu',
    adu2: s.type === 'two',
    kitchen: true,
    bathStyle: s.baths >= 1,
    laundry: true,
    roof: s.type !== 'jadu' && s.type !== 'conversion',
  };
}

/** The line under the size slider. */
export function fitLine(s: State, o: { W: number; D: number; perFloor: boolean; min: number; max?: number | null; twoCap?: string }): string {
  const fmt = (n: number) => n.toLocaleString('en-US');
  if (s.type === 'two') return `${o.twoCap} Smallest size for these rooms: ${fmt(o.min)} sq ft.`;
  const fp = `Footprint about ${Math.round(o.W)}′ × ${Math.round(o.D)}′${o.perFloor ? ' per floor' : ''}.`;
  if (s.type === 'sb9') return `${fp} This lot fits a new home of ${fmt(o.min)}–${fmt(o.max || o.min)} sq ft with these rooms and ADUs.`;
  return `${fp} Smallest size for these rooms: ${fmt(o.min)} sq ft.`;
}
