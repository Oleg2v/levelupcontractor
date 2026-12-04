/**
 * ADU Studio: the long summary of a design, as the panel shows it and as the lead form sends
 * it. Only the full studio loads this.
 */
import { AREAS, PACKAGES, type Extra, type State } from './data';
import { CHOICES, SPECS, pick } from './options';
import { hasPrimary, kitchenOf, type Solution } from './layout';
import type { Project } from './site';
import { roomLine } from './summary';

const fmt = (n: number) => n.toLocaleString('en-US');

export function finishLine(s: State): string {
  if (AREAS.every((a) => s[a] === s.fx)) return `${PACKAGES[s.fx].label} finishes throughout`;
  return AREAS.map((a) => `${SPECS[a].title} ${PACKAGES[s[a]].label}`).join(', ');
}
export function extraLabel(v: Extra, s: State): string {
  if (v === 'deck') return s.type === 'garage' || s.type === 'above' ? 'Balcony' : 'Deck';
  return pick('extras', v).label;
}
/** One line under the title. */
export function specLine(s: State, P: Project | null): string {
  if (s.type === 'two' && P) return `2 ADUs · ${fmt(P.units[0].st.sqft + P.units[1].st.sqft)} sq ft total`;
  if (s.type === 'sb9' && P) return `${P.count} homes on a ${fmt(s.lot)} sq ft lot`;
  return roomLine(s);
}
/** The summary's rows: [label, text]. */
export function detailLines(s: State, sol: Solution | null, P: Project | null): [string, string][] {
  const lines: [string, string][] = [];
  if (s.type === 'two' && P) {
    // (ADU 2 is smaller: when the chosen kitchen does not fit it, the summary says which one it has)
    const k2 = P.units[1].st.kitchen;
    lines.push(['ADU 1', roomLine(P.units[0].st)], ['ADU 2', roomLine(P.units[1].st) + (k2 !== kitchenOf(s) ? (k2 === 'kitchenette' ? ' · kitchenette' : ` · ${pick('kitchen', k2).label.toLowerCase()} kitchen`) : '')]);
  } else if (s.type === 'sb9' && P && P.lots) {
    const u = (k: string) => P.units.find((x) => x.key === k);
    const l1 = u('lot1'), l2 = u('lot2'), home = u('home');
    lines.push(['Lots', `${fmt(P.lots[0].area)} + ${fmt(P.lots[1].area)} sq ft`]);
    lines.push(['Lot 1', `Existing house${s.lot1 === 'jadu' ? ' + JADU' : l1 ? ` + ${s.lot1} ADU (${roomLine(l1.st)})` : ''}`]);
    if (home) lines.push(['Lot 2', `New home (${roomLine(home.st)}, ${home.levels.length > 1 ? '2 stories' : '1 story'})${l2 ? ` + ${s.lot2} ADU (${roomLine(l2.st)})` : ''}`]);
  } else {
    const rooms: string[] = [];
    if (s.beds) rooms.push(`${pick('bedSize', s.bedSize).label} bedroom${s.beds > 1 ? 's' : ''}`);
    if (hasPrimary(s)) rooms.push('primary suite');
    if (rooms.length) lines.push(['Rooms', rooms.join(', ')]);
  }
  const kl = pick('kitchen', kitchenOf(s)).label;
  const layout = [kitchenOf(s) === 'kitchenette' ? kl : `${kl} kitchen`];
  if (s.baths >= 1) layout.push(pick('bathStyle', s.bathStyle).label.toLowerCase());
  if (s.laundry !== 'none') layout.push(s.laundry === 'room' ? 'laundry room' : 'stacked washer/dryer');
  lines.push(['Layout', layout.join(', ')]);
  lines.push(['Finishes', finishLine(s)]);
  // (a flat roof is not shingled: the finish package's roofing line is left out)
  const flat = s.roof === 'flat' && s.type !== 'jadu' && s.type !== 'conversion';
  const ext = SPECS.fx[s.fx].filter((x) => !(flat && /roof$/i.test(x))).map((x, i) => (i ? x.charAt(0).toLowerCase() + x.slice(1) : x));
  if (s.type !== 'jadu' && s.type !== 'conversion') ext.push(flat ? 'flat roof' : `${pick('roof', s.roof).label.toLowerCase()} roof style`);
  lines.push([s.type === 'jadu' ? 'Entry' : 'Exterior', s.type === 'jadu' ? 'Matches your house' : ext.join(', ')]);
  const ex = CHOICES.extras.filter((o) => s.opts[o.v as Extra]).map((o) => extraLabel(o.v as Extra, s));
  if (ex.length) lines.push(['Extras', ex.join(', ')]);
  return lines;
}
