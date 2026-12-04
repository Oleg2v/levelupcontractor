/**
 * ADU Studio: fitting an SB 9 project to its lot. Only the full studio loads this.
 */
import type { State } from './data';
import { minArea } from './layout';
import { maxHomeArea, projectSB9 } from './site';
import type { SiteRules } from './state';

// memo for the largest SB 9 home (the size slider asks for it on every move)
const memo = new Map<string, number | null>();
export function maxHome(s: State): number | null {
  const k = [s.stories, s.beds, s.baths, s.bedSize, s.primary, s.kitchen, s.laundry, s.lot, s.split, s.lot1, s.lot2, s.sbAdu].join('|');
  if (!memo.has(k)) { if (memo.size > 300) memo.clear(); memo.set(k, maxHomeArea(s)); }
  return memo.get(k)!;
}

function fit(s: State): string {
  const ok = () => {
    const mx = maxHome(s), m = minArea(s);
    if (mx === null || m === null || mx < m) return false;
    if (s.sqft > mx) s.sqft = mx;
    if (s.sqft < m) s.sqft = m;
    return projectSB9(s).ok;
  };
  if (projectSB9(s).ok) return '';
  const before = s.sqft;
  if (ok()) return `New home set to ${s.sqft.toLocaleString('en-US')} sq ft so everything fits this lot.`;
  if (s.stories === 1 && s.beds > 0 && s.baths >= 1.5) {
    s.stories = 2; s.sqft = Math.max(s.sqft, minArea(s) || s.sqft);
    if (ok()) return 'Switched the new home to 2 stories so it fits this lot.';
    s.stories = 1; s.sqft = before;
  }
  while (s.sbAdu > 0) { s.sbAdu = (s.sbAdu - 1) as 0 | 1; if (ok()) return 'Made the ADUs smaller so they fit.'; }
  if (s.lot1 === 'detached' || s.lot1 === 'attached') { s.lot1 = 'jadu'; if (ok()) return 'Lot 1 has no room for an ADU here, so we show a JADU inside the house.'; }
  if (s.lot2 === 'detached') { s.lot2 = 'attached'; if (ok()) return 'The back lot fits an attached ADU, not a detached one.'; }
  if (s.lot2 === 'attached') { s.lot2 = 'none'; if (ok()) return 'The back lot only fits the new home at this size.'; }
  return 'This lot is tight for this plan. We’ll look at options for your property at the consultation.';
}

function blocked(t: State, key: string): string {
  let P = projectSB9(t);
  if (!P.ok && t.stories === 1 && t.beds > 0 && t.baths >= 1.5 && key !== 'stories') {
    const t2: State = { ...t, stories: 2 };
    const m2 = minArea(t2);
    if (m2 !== null) { t2.sqft = m2; P = projectSB9(t2); }
  }
  if (!P.ok) return P.why.includes('lot1') ? 'No room on lot 1' : P.why.includes('lot2') ? 'No room behind the new home' : 'Doesn’t fit this lot';
  return '';
}

export const sb9Rules: SiteRules = { blocked, fit };
