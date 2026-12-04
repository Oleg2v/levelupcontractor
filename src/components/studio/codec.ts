/**
 * ADU Studio: the share link. A design is a short query string: only what differs from the
 * default design is written, under one- and two-letter keys. Reading is defensive: unknown
 * keys are ignored and every value goes through `normalize`, so a damaged or hand-edited link
 * still opens a valid design.
 *
 *   ?t=garage&a=900&b=2&ba=2&k=i&r=f&f=l&x=pdk
 */
import { AREAS, DEFAULT_STATE, EXTRAS, LEVELS, defaultState, type Extra, type Level, type State } from './data';
import { normalize } from './state';

/** What the link may also carry about the view. */
export interface ViewState { view?: 'out' | 'in' | 'plan'; dusk?: boolean; angle?: number }

const EXTRA_LETTER: Record<Extra, string> = { porch: 'p', slider: 's', deck: 'd', skylights: 'k', solar: 'o', ac: 'a', landscape: 'l' };
const KITCHEN = { kitchenette: 'k', galley: 'g', l: 'l', island: 'i' } as const;
const ROOF = { gable: 'g', shed: 's', flat: 'f' } as const;
const SIZE = { cozy: 'c', standard: 's', spacious: 'x' } as const;
const LAUNDRY = { none: 'n', closet: 'c', room: 'r' } as const;
const LOT1 = { jadu: 'j', attached: 'a', detached: 'd', none: 'n' } as const;
const LOT2 = { detached: 'd', attached: 'a', none: 'n' } as const;

const back = <T extends string>(map: Record<T, string>, v: string | null): T | undefined =>
  (Object.keys(map) as T[]).find((k) => map[k] === v);
const lvl = (c: string | undefined): Level | undefined => LEVELS.find((l) => l[0] === c);

export function encode(s: State, v: ViewState = {}): string {
  const d = DEFAULT_STATE, q = new URLSearchParams();
  if (s.type !== d.type) q.set('t', s.type);
  if (s.stories !== d.stories) q.set('s', String(s.stories));
  q.set('a', String(s.sqft));
  if (s.beds !== d.beds) q.set('b', String(s.beds));
  if (s.baths !== d.baths) q.set('ba', String(s.baths));
  if (s.bedSize !== d.bedSize) q.set('bs', SIZE[s.bedSize]);
  if (s.primary) q.set('p', '1');
  if (s.kitchen !== d.kitchen) q.set('k', KITCHEN[s.kitchen]);
  if (s.bathStyle !== d.bathStyle) q.set('sh', 't');
  if (s.laundry !== d.laundry) q.set('l', LAUNDRY[s.laundry]);
  if (s.roof !== d.roof) q.set('r', ROOF[s.roof]);
  const f = AREAS.map((a) => s[a][0]).join('');
  if (f !== 'ssss') q.set('f', AREAS.every((a) => s[a] === s.fx) ? f[0] : f);
  const x = EXTRAS.filter((e) => s.opts[e]).map((e) => EXTRA_LETTER[e]).join('');
  if (x !== 'pl') q.set('x', x || '0');
  if (s.type === 'two' && s.adu2 !== d.adu2) q.set('u', s.adu2);
  if (s.type === 'sb9') {
    q.set('lot', String(s.lot));
    if (s.split !== d.split) q.set('sp', String(s.split));
    if (s.lot1 !== d.lot1) q.set('l1', LOT1[s.lot1]);
    if (s.lot2 !== d.lot2) q.set('l2', LOT2[s.lot2]);
    if (s.sbAdu !== d.sbAdu) q.set('ua', String(s.sbAdu));
  }
  if (v.view && v.view !== 'out') q.set('v', v.view);
  if (v.dusk) q.set('m', 'dusk');
  if (v.angle !== undefined && Math.abs(v.angle - 0.62) > 0.02) q.set('c', v.angle.toFixed(2));
  return q.toString();
}

/** Any query string to a valid design. `found` is false when it carried no design at all. */
export function decode(query: string | URLSearchParams): { state: State; view: ViewState; found: boolean } {
  const q = typeof query === 'string' ? new URLSearchParams(query) : query;
  const s = defaultState();
  const num = (k: string) => { const v = q.get(k); const n = v === null ? NaN : Number(v); return Number.isFinite(n) ? n : undefined; };
  const found = q.has('t') || q.has('a');
  // Omitted finish and extras in existing share links mean Signature and porch + landscape.
  // New selections use the same wire format: Essential and an uncovered entry are explicit.
  if (found) {
    for (const area of AREAS) s[area] = 'signature';
    s.opts.porch = true;
  }
  const t = q.get('t');
  if (t) s.type = t as State['type'];
  if (num('s') !== undefined) s.stories = num('s') === 2 ? 2 : 1;
  // (without a size the type's own default applies: normalize fills it in)
  s.sqft = num('a') ?? NaN;
  s.beds = num('b') ?? s.beds;
  s.baths = num('ba') ?? s.baths;
  s.bedSize = back(SIZE, q.get('bs')) ?? s.bedSize;
  s.primary = q.get('p') === '1';
  s.kitchen = back(KITCHEN, q.get('k')) ?? s.kitchen;
  if (q.get('sh') === 't') s.bathStyle = 'tub';
  s.laundry = back(LAUNDRY, q.get('l')) ?? s.laundry;
  s.roof = back(ROOF, q.get('r')) ?? s.roof;
  const f = q.get('f');
  if (f) AREAS.forEach((a, i) => { s[a] = lvl(f.length >= 4 ? f[i] : f[0]) ?? s[a]; });
  const x = q.get('x');
  if (x !== null) for (const e of EXTRAS) s.opts[e] = x.includes(EXTRA_LETTER[e]);
  s.adu2 = (q.get('u') ?? s.adu2) as State['adu2'];
  s.lot = num('lot') ?? s.lot;
  s.split = (num('sp') ?? s.split) as State['split'];
  s.lot1 = back(LOT1, q.get('l1')) ?? s.lot1;
  s.lot2 = back(LOT2, q.get('l2')) ?? s.lot2;
  s.sbAdu = (num('ua') ?? s.sbAdu) as State['sbAdu'];
  const v = q.get('v'), c = num('c');
  const view: ViewState = { view: v === 'in' || v === 'plan' ? v : 'out', dusk: q.get('m') === 'dusk' };
  if (c !== undefined) view.angle = Math.max(-7, Math.min(7, c));
  return { state: normalize(s), view, found };
}
