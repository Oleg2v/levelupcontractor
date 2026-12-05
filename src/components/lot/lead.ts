/** A local consultation attachment. Only the Studio configuration goes into the Studio URL. */
import type { LotData } from './data';
import { defaultState } from '../studio/data';
import { encode } from '../studio/codec';

interface Plan {
  type: 'detached' | 'conversion'; size: number; width: number; depth: number;
  stories: 1 | 2; beds: number; pose: { x: number; y: number; rotation: number } | null;
  fit: { fits: boolean; clearances: { side: number | null; rear: number | null; house: number | null } };
}

export const SNAPSHOT_BYTES = 200_000;
export function buildLotLead(data: LotData, plan: Plan, snapshot: string) {
  const png = snapshot.match(/^data:image\/png;base64,([a-z0-9+/]+={0,2})$/i)?.[1];
  if (!png?.startsWith('iVBORw0KGgo') || Math.floor(png.replace(/=+$/, '').length * 3 / 4) > SNAPSHOT_BYTES)
    throw new RangeError('The plan needs a PNG thumbnail under 200 KB.');
  return {
    address: data.address ?? null, ain: data.ain ?? null, jurisdiction: data.lot.jurisdiction || null,
    source: data.source, lotArea: data.lot.area,
    adu: { type: plan.type, sqft: plan.size, width: plan.width, depth: plan.depth, stories: plan.stories,
      beds: plan.beds, position: plan.pose ? { x: plan.pose.x, y: plan.pose.y } : null, rotation: plan.pose?.rotation ?? null },
    fits: plan.fit.fits, clearances: { ...plan.fit.clearances }, snapshot,
  };
}

export function studioUrl(plan: Plan) {
  const state = {...defaultState(), type: plan.type, sqft: plan.size, beds: plan.beds,
    stories: plan.stories, baths: plan.stories === 2 ? 1.5 : 1};
  return '/design-your-adu/?' + encode(state);
}
