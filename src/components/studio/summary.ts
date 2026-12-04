/**
 * ADU Studio: the short lines that name a design (title, rooms, timeline). Shared by the
 * homepage section and the full studio; the long summary is in ./details.ts.
 */
import { TWO_STORY_MONTHS, TYPES, type State, type TypeId } from './data';
import { isTwoStory } from './layout';

export function bathLabel(b: number, type: TypeId): string {
  if (type === 'jadu') return b ? '1 bath' : 'shared bath';
  return `${String(b).replace('.5', '½')} bath${b > 1 ? 's' : ''}`;
}
export function roomLine(st: State): string {
  return `${st.sqft.toLocaleString('en-US')} sq ft · ${st.beds ? `${st.beds} bed` : 'Studio'} · ${bathLabel(st.baths, st.type)}`;
}
export function typeTitle(s: State): string {
  if (s.type === 'sb9') return 'SB 9 lot split';
  return TYPES[s.type].label + (s.type === 'detached' && s.stories === 2 && s.beds ? ', 2-story' : '');
}
/** Typical timeline, design to move-in. */
export function timeline(s: State): string {
  return isTwoStory(s) && s.type === 'detached' ? TWO_STORY_MONTHS : TYPES[s.type].months;
}
