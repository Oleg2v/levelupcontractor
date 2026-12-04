/**
 * ADU Studio: the short lines that name a design (title, rooms, timeline). Shared by the
 * homepage section and the full studio; the long summary is in ./details.ts.
 */
import { PACKAGES, TWO_STORY_MONTHS, TYPES, type State, type TypeId } from './data';
import { isTwoStory, kitchenOf } from './layout';

export function bathLabel(b: number, type: TypeId): string {
  if (type === 'jadu') return b ? '1 bath' : 'shared bath';
  return `${String(b).replace('.5', '½')} bath${b > 1 ? 's' : ''}`;
}
export const bedLabel = (beds: number): string => (beds ? `${beds} bed` : 'Studio');
export function roomLine(st: State): string {
  return `${st.sqft.toLocaleString('en-US')} sq ft · ${bedLabel(st.beds)} · ${bathLabel(st.baths, st.type)}`;
}
export function typeTitle(s: State): string {
  if (s.type === 'sb9') return 'SB 9 lot split';
  return TYPES[s.type].label + (s.type === 'detached' && s.stories === 2 && s.beds ? ', 2-story' : '');
}
/** Typical timeline, design to move-in. */
export function timeline(s: State): string {
  return isTwoStory(s) && s.type === 'detached' ? TWO_STORY_MONTHS : TYPES[s.type].months;
}

/** The section's spec chip: the type in a word or two. */
export const shortTitle = (s: State): string => (s.type === 'jadu' ? 'JADU' : typeTitle(s));
/**
 * The "Design your ADU" section's line of choices (finish, roof, kitchen, options), as its
 * controls name them. Each item stays on one line; lines break after a dot.
 */
export function sectionExtras(s: State): string {
  return [
    `${PACKAGES[s.fx].label} finish`,
    s.type === 'detached' ? `${s.roof === 'flat' ? 'Flat' : s.roof === 'shed' ? 'Shed' : 'Gable'} roof` : '',
    kitchenOf(s) === 'kitchenette' ? 'Kitchenette' : 'Full kitchen',
    s.laundry !== 'none' ? 'Washer / dryer' : '',
    s.opts.porch ? 'Covered porch' : '',
    s.opts.skylights ? 'Skylights' : '',
  ]
    .filter(Boolean)
    .map((w) => w.replace(/ /g, '\u00a0'))
    .join('\u00a0· ');
}
