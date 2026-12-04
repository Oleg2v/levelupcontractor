/**
 * ADU Studio: the rules a design must keep. `normalize` makes any state valid (the share link
 * is read through it), `blocked` says why an option cannot be picked, and `change` applies one
 * choice and then adjusts the rooms or the size so the plan still fits.
 *
 * Pure. The SB 9 lot checks are passed in by the full studio (see ./sb9.ts), so the homepage
 * section does not load them.
 */
import { AREAS, LEVELS, LOT_RANGE, SQFT_STEP, TYPES, defaultState, type Level, type State, type TypeId } from './data';
import { LEGAL_NOTES } from './rules-notes';
import { clamp, minArea } from './layout';
import { typeTitle } from './summary';
import { pick, type ChoiceKey } from './options';

const fmt = (n: number) => n.toLocaleString('en-US');

export function normalize(s: State): State {
  if (!Object.hasOwn(TYPES, s.type)) s.type = 'detached'; // (own keys only: a link may say t=constructor)
  const t = TYPES[s.type];
  s.beds = clamp(Math.round(Number(s.beds)) || 0, 0, 4);
  s.baths = [0, 1, 1.5, 2, 2.5, 3].includes(Number(s.baths)) ? Number(s.baths) : 1;
  if (s.type === 'jadu') {
    s.beds = Math.min(s.beds, 1);
    s.baths = s.baths >= 1 ? 1 : 0;
  } else if (s.baths < 1) s.baths = 1;
  s.stories = s.stories === 2 ? 2 : 1;
  // (two floors need a bedroom to put upstairs and a bathroom for each floor)
  if (!(s.type === 'detached' || s.type === 'sb9') || s.beds === 0 || s.baths < 1.5) s.stories = 1;
  s.primary = !!s.primary;
  if (s.beds === 0 || s.baths < 1.5 || s.type === 'jadu') s.primary = false;
  if (!['cozy', 'standard', 'spacious'].includes(s.bedSize)) s.bedSize = 'standard';
  if (!['kitchenette', 'galley', 'l', 'island'].includes(s.kitchen)) s.kitchen = 'l';
  if (s.bathStyle !== 'tub') s.bathStyle = 'shower';
  if (!['none', 'closet', 'room'].includes(s.laundry)) s.laundry = 'closet';
  if (!['gable', 'shed', 'flat'].includes(s.roof)) s.roof = 'gable';
  s.sqft = Math.round(clamp(Number(s.sqft) || t.def, t.min, t.max) / SQFT_STEP) * SQFT_STEP;
  s.lot = Math.round(clamp(Number(s.lot) || 7500, LOT_RANGE.min, LOT_RANGE.max) / LOT_RANGE.step) * LOT_RANGE.step;
  if (![40, 50, 60].includes(s.split)) s.split = 50;
  if (![0, 1, 2].includes(s.sbAdu)) s.sbAdu = 1;
  if (!['same', '0', '1', '2'].includes(s.adu2)) s.adu2 = 'same';
  if (!['jadu', 'attached', 'detached', 'none'].includes(s.lot1)) s.lot1 = 'jadu';
  if (!['detached', 'attached', 'none'].includes(s.lot2)) s.lot2 = 'detached';
  for (const a of AREAS) if (!LEVELS.includes(s[a])) s[a] = 'signature';
  s.pkg = AREAS.every((a) => s[a] === s.fx) ? s.fx : 'custom';
  return s;
}

const OWN_SIZE: TypeId[] = ['jadu', 'conversion', 'two', 'sb9'];

/**
 * The design a "Design your ADU" section starts on: the studio's default design, on `type` (a
 * garage conversion with one bedroom, the usual for a two-car garage).
 */
export function startState(type: TypeId = 'detached'): State {
  const s = defaultState();
  if (type === 'conversion') s.beds = 1;
  if (type !== s.type) change(s, 'type', type);
  return s;
}

/** Keys that change the floor plan or the site (checked against what fits). */
export const LAYOUT_KEYS = new Set(['stories', 'beds', 'baths', 'bedSize', 'primary', 'kitchen', 'laundry']);
export const SITE_KEYS = new Set(['split', 'lot1', 'lot2', 'sbAdu']);

export interface SiteRules {
  /** Why the design `t` (already at its smallest size) does not fit its lot; '' if it does. */
  blocked(t: State, key: string): string;
  /** Adjust `s` until it fits its lot. Returns what was changed, in words. */
  fit(s: State): string;
  /** Whether everything chosen fits the lot at the current size. */
  ok(s: State): boolean;
}

const andList = (xs: string[]) => (xs.length < 3 ? xs.join(' and ') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);

/** Why `key` cannot be set to `v` right now ('' when it can). */
export function blocked(key: string, v: unknown, s: State, site?: SiteRules): string {
  if (key === 'kitchen' && s.type === 'jadu' && v !== 'kitchenette') return LEGAL_NOTES.jaduKitchen;
  if (key === 'beds' && s.type === 'jadu' && (v as number) > 1) return 'Doesn’t fit a JADU (500 sq ft or less)';
  if (key === 'stories' && v === 2 && s.beds === 0) return 'Needs a bedroom';
  if (key === 'stories' && v === 2 && s.baths < 1.5) return 'Needs 1½ baths or more, one for each floor';
  if (key === 'baths' && (v as number) < 1.5 && s.stories === 2) return 'A 2-story home needs 1½ baths or more';
  if (key === 'beds' && v === 0 && s.stories === 2) return 'A 2-story home needs a bedroom';
  if (key === 'primary' && v && s.baths < 1.5) return 'Needs 1½ baths or more';
  if (!LAYOUT_KEYS.has(key) && !SITE_KEYS.has(key)) return '';
  const t = normalize({ ...s, opts: s.opts, [key]: v } as State);
  if ((t as unknown as Record<string, unknown>)[key] !== v) return '';
  const m = minArea(t);
  if (m === null) return `Needs more than ${fmt(TYPES[s.type].max)} sq ft`;
  if (t.type === 'sb9' && site) { t.sqft = m; return site.blocked(t, key); }
  return '';
}

/** What a note calls options that are off, and whether that takes a plural verb. */
function offWords(field: string, vs: unknown[]): [string, boolean] {
  const n = vs.length, many = n > 1;
  const labels = (key: ChoiceKey) => vs.map((v) => pick(key, v as string | number).label);
  const cap = (x: string) => x.charAt(0).toUpperCase() + x.slice(1);
  const a = (w: string) => `${/^[aeiou]/i.test(w) ? 'an' : 'a'} ${w}`;
  switch (field) {
    case 'beds': {
      if (vs.includes(0)) return [n === 1 ? 'A studio' : `A studio and ${andList(labels('beds').filter((l) => l !== 'Studio'))} bedrooms`, many];
      return [`${andList(labels('beds'))} bedroom${many || vs[0] !== 1 ? 's' : ''}`, many || vs[0] !== 1];
    }
    case 'baths': return [`${andList(labels('baths'))} bath${many || vs[0] !== 1 ? 's' : ''}`, many || vs[0] !== 1];
    case 'bathsJadu': return [vs[0] === 1 ? 'A private bath' : 'Sharing the house’s bath', false];
    case 'stories': return [`${andList(labels('stories'))}`, many || vs[0] !== 1];
    case 'bedSize': return [cap(`${andList(labels('bedSize').map((l) => l.toLowerCase()))} bedrooms`), true];
    case 'kitchen': {
      const ws = vs.map((v) => (v === 'full' ? 'full' : v === 'kitchenette' ? 'kitchenette' : pick('kitchen', v as string).label.replace(/^[A-Z](?=[a-z])/, (c) => c.toLowerCase())));
      return [cap(many ? `${andList(ws)} kitchens` : ws[0] === 'kitchenette' ? 'a kitchenette' : `${a(ws[0])} kitchen`), many];
    }
    case 'laundry': return [many ? 'These laundry options' : vs[0] === 'room' ? 'A laundry room' : 'A stacked laundry closet', many];
    case 'primary': return ['A primary suite', false];
    case 'split': return [`The ${andList(labels('split'))} split${many ? 's' : ''}`, many];
    case 'lot1': case 'lot2': {
      const ws = labels(field).map((l) => l.replace(/ ADU$/, '').replace(/^(?!JADU)[A-Z]/, (c) => c.toLowerCase()));
      return [many ? cap(`${andList(ws)} ADUs`) : cap(ws[0] === 'JADU' ? 'a JADU' : `${a(ws[0])} ADU`), many];
    }
    case 'sbAdu': {
      const ws = labels('sbAdu').map((l) => (l === 'Studio' ? 'studio' : l.replace(' ', '-')));
      return [cap(many ? `${andList(ws)} ADUs` : `${a(ws[0])} ADU`), many];
    }
    default: return ['This option', false];
  }
}

/** One option's reason as a sentence with its subject: "Needs a bedroom" → "2 stories need a bedroom". */
export function offLine(field: string, vs: unknown[], why: string): string {
  const m = /^(Needs|Doesn’t) (.*)$/.exec(why);
  if (!m) return why;
  const [who, many] = offWords(field, vs);
  return `${who} ${m[1] === 'Needs' ? (many ? 'need' : 'needs') : many ? 'don’t' : 'doesn’t'} ${m[2]}`;
}

/** The note under a field with options off: each reason once, with the options it switched off. */
export function offNote(field: string, offs: [unknown, string][]): string {
  const by = new Map<string, unknown[]>();
  for (const [v, why] of offs) if (why) by.set(why, [...(by.get(why) || []), v]);
  return Array.from(by, ([why, vs]) => `${offLine(field, vs, why)}.`).join(' ');
}

/**
 * Apply one choice to `s` (in place), then keep the design buildable: trim the rooms or raise
 * the size until the plan fits. Returns a sentence about what was adjusted, or ''.
 */
export function change(s: State, key: string, v: unknown, site?: SiteRules): string {
  const prevType = s.type;
  (s as unknown as Record<string, unknown>)[key] = v;
  if (key === 'type' && v !== prevType) {
    const t = TYPES[s.type] || TYPES.detached;
    // (a garage, a part of the house, two ADUs, a lot split: their size is their own, so going
    // to or from one starts at its usual size, not at the size of what was there before)
    if (s.sqft < t.min || s.sqft > t.max || OWN_SIZE.includes(prevType) || OWN_SIZE.includes(s.type)) s.sqft = t.def;
    if (v === 'sb9') { s.beds = Math.max(s.beds, 3); s.baths = Math.max(s.baths, 2); s.stories = 2; }
  }
  if (key === 'pkg') for (const a of AREAS) s[a] = v as Level;
  normalize(s);
  let msg = '';
  let m = minArea(s);
  if (m === null) {
    // The rooms do not fit this type. Give up what costs the least first (a second story, the
    // primary suite, spacious bedrooms) and bedrooms only after that, and say what changed:
    // from an SB 9 home with a primary suite, a Detached ADU keeps the bedrooms on one story.
    const before = { beds: s.beds, stories: s.stories, primary: s.primary, bedSize: s.bedSize };
    if (s.stories === 2) { s.stories = 1; normalize(s); m = minArea(s); }
    if (m === null && s.primary) { s.primary = false; normalize(s); m = minArea(s); }
    if (m === null && s.bedSize === 'spacious') { s.bedSize = 'standard'; normalize(s); m = minArea(s); }
    while (m === null && s.beds > 0) { s.beds--; normalize(s); m = minArea(s); }
    if (m === null) { s.baths = s.type === 'jadu' ? 0 : 1; s.laundry = 'closet'; normalize(s); m = minArea(s) || TYPES[s.type].min; }
    if (s.beds !== before.beds) {
      msg = `${typeTitle(s)}: room for up to ${s.beds ? `${s.beds} bedroom${s.beds > 1 ? 's' : ''}` : 'a studio'}, so we adjusted the rooms.`;
    } else {
      const did: string[] = [];
      if (s.stories !== before.stories) did.push('made it 1 story');
      if (s.primary !== before.primary) did.push('left out the primary suite');
      if (s.bedSize !== before.bedSize) did.push('made the bedrooms standard size');
      if (did.length) msg = `We ${andList(did)} so your rooms fit.`;
    }
  }
  if (s.sqft < m) { msg = msg || `Size raised to ${fmt(m)} sq ft so your rooms fit.`; s.sqft = m; }
  if (s.type === 'sb9' && site) msg = site.fit(s) || msg;
  return msg;
}

/**
 * The size slider moved: keep the size between what the rooms need and what the lot takes. On
 * an SB 9 lot (`site`) a size can also leave no room behind the new home for the lot 2 ADU: the
 * size then moves to the nearest one where everything chosen still fits.
 */
export function resize(s: State, raw: number, maxHome?: number | null, site?: SiteRules): string {
  const t = TYPES[s.type];
  s.sqft = clamp(Math.round(raw / SQFT_STEP) * SQFT_STEP, t.min, t.max);
  const m = minArea(s);
  let msg = '';
  if (m && s.sqft < m) { s.sqft = m; msg = `${fmt(m)} sq ft is the smallest that fits these rooms.`; }
  else if (maxHome && s.sqft > maxHome) { s.sqft = maxHome; msg = `${fmt(maxHome)} sq ft is the largest new home that fits this lot with the ADUs.`; }
  if (s.type !== 'sb9' || !site || site.ok(s)) return msg;
  const at = s.sqft, lo = m ?? t.min, hi = maxHome ?? t.max;
  // (the sizes that do not fit are a narrow band: look a few steps either way, nearest first)
  for (let k = 1; k <= 30; k++) {
    for (const v of [at + k * SQFT_STEP, at - k * SQFT_STEP]) {
      if (v < lo || v > hi) continue;
      s.sqft = v;
      if (site.ok(s)) return `${fmt(v)} sq ft is the nearest size where everything fits this sample lot.`;
    }
  }
  s.sqft = at;
  return site.fit(s);
}
