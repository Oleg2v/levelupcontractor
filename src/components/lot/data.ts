/** County geometry is measured in US survey feet. Keep it in that grid until rendering. */
export type Point = [number, number];
export type Pt = Point;
export type Ring = Point[];
export interface LotData {
  version: 1;
  units: string;
  source: string;
  address?: string;
  ain?: string;
  origin?: { x: number; y: number; crs: string };
  location?: { lat: number; lon: number };
  neighborAins?: string[];
  exact?: boolean;
  manual?: boolean;
  parcelDate?: string;
  lot: {
    rings: Ring[];
    area: number;
    jurisdiction: string;
    use: string;
    house: { sqft: number | null; yearBuilt: number | null; units: number | null; beds: number | null; baths: number | null };
  };
  neighbors: Ring[];
  buildings: { ring: Ring; height: number | null; ground: number | null; onLot: boolean }[];
  roads: { type: string; paths: Ring[] }[];
}
export interface Feature {
  attributes: Record<string, unknown>;
  geometry: { rings?: Ring[]; paths?: Ring[] };
}
export const TERMS = 'https://egis-lacounty.hub.arcgis.com/pages/terms-of-use';
export const PERMIT_GUIDE = '/essential-los-angeles-remodeling-permits-every-homeowner-needs-and-how-contractors-handle-them/#who-issues-the-permit-for-my-address';

export function permitAuthority(value: string) {
  const city = value.trim().toUpperCase();
  if (!city) return 'Confirm on site';
  if (/^(CITY OF )?LOS ANGELES$/.test(city)) return 'LADBS';
  if (/UNINC|^COUNTY OF LOS ANGELES$/.test(city)) return 'Los Angeles County';
  return 'City of ' + city.replace(/^CITY OF /, '').toLowerCase().replace(/\b\w/g, c => c.toUpperCase());
}

const num = (v: unknown) => v == null || v === '' || !Number.isFinite(Number(v)) ? null : Number(v);
const tenth = (v: number) => Math.round(v * 10) / 10;
const record = (v: unknown) => (num(v) ?? 0) > 0 ? Number(v) : null;
function signedArea(r: Ring) {
  return r.reduce((s, [x, y], i) => {
    const [u, v] = r[(i + 1) % r.length];
    return s + x * v - u * y;
  }, 0) / 2;
}
function contains([x, y]: Point, r: Ring) {
  let inside = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [ax, ay] = r[i], [bx, by] = r[j];
    if ((ay > y) !== (by > y) && x < ax + (bx - ax) * (y - ay) / (by - ay)) inside = !inside;
  }
  return inside;
}
export function bounds(rings: Ring[]) {
  const points = rings.flat(), xs = points.map(p => p[0]), ys = points.map(p => p[1]);
  return { west: Math.min(...xs), south: Math.min(...ys), east: Math.max(...xs), north: Math.max(...ys) };
}

/** Center once at the County's paired projected/geographic anchor. Normalize heights to the house pad. */
export function normalizeLot(parcel: Feature, lots: Feature[], structures: Feature[], roads: Feature[], parcelDate?: string): LotData {
  const rings = parcel.geometry.rings;
  if (!rings?.length || !rings[0]?.length) throw new Error('Parcel outline unavailable.');
  const a = parcel.attributes, b = bounds(rings);
  const cx = num(a.CENTER_X), cy = num(a.CENTER_Y), lat = num(a.CENTER_LAT), lon = num(a.CENTER_LON);
  const x = cx ?? (b.west + b.east) / 2, y = cy ?? (b.south + b.north) / 2;
  const local = (ring: Ring): Ring => ring.map(([px, py]) => [tenth(px - x), tenth(py - y)]);
  const outline = rings.map(local);
  const masses = structures.flatMap(f => (f.geometry.rings ?? []).filter(r => r.length >= 3).map(r => {
    const height = record(f.attributes.HEIGHT), elev = num(f.attributes.ELEV), ring = local(r);
    const center = ring.reduce<Point>((s, p) => [s[0] + p[0] / ring.length, s[1] + p[1] / ring.length], [0, 0]);
    return { ring, height, ground: height == null || elev == null ? null : elev - height,
      onLot: outline.reduce((within, boundary) => contains(center, boundary) !== within, false) };
  }));
  const known = masses.filter(m => m.ground != null);
  const main = known.filter(m => m.onLot).sort((p, q) => Math.abs(signedArea(q.ring)) - Math.abs(signedArea(p.ring)))[0];
  const base = main?.ground ?? (known.length ? Math.min(...known.map(m => m.ground!)) : 0);
  const neighbors = lots.filter(f => String(f.attributes.AIN) !== String(a.AIN) && f.geometry.rings?.[0]?.length);
  return {
    version: 1, units: 'US survey feet · EPSG:2229 · east and north',
    source: 'County of Los Angeles public records', parcelDate,
    address: String(a.SitusFullAddress ?? '').trim(), ain: String(a.AIN), origin: { x, y, crs: 'EPSG:2229' },
    location: lat != null && lon != null && cx != null && cy != null ? { lat, lon } : undefined,
    lot: { rings: outline, area: Math.round(Math.abs(outline.reduce((sum, r) => sum + signedArea(r), 0))),
      jurisdiction: String(a.TaxRateCity ?? ''), use: String(a.UseDescription ?? ''),
      house: { sqft: record(a.SQFTmain1), yearBuilt: record(a.YearBuilt1), units: record(a.Units1), beds: record(a.Bedrooms1), baths: record(a.Bathrooms1) } },
    neighbors: neighbors.map(f => local(f.geometry.rings![0])),
    neighborAins: neighbors.map(f => String(f.attributes.AIN)),
    buildings: masses.map(m => ({ ...m, height: m.height == null ? null : tenth(m.height), ground: m.ground == null ? null : tenth(m.ground - base) })),
    roads: roads.filter(f => f.geometry.paths).map(f => ({ type: String(f.attributes.Type ?? ''), paths: f.geometry.paths!.map(local) })),
  };
}

function rectangle(width: number, depth: number, y: number): Ring {
  const w = width / 2, d = depth / 2;
  return [[-w, y - d], [-w, y + d], [w, y + d], [w, y - d], [-w, y - d]];
}

/** A level, south-facing study with an assumed single-floor house. Nothing here represents a record. */
export function manualLot(width: number, depth: number, houseSqft: number): LotData {
  if (![width, depth, houseSqft].every(v => Number.isFinite(v) && v > 0) || houseSqft >= width * depth)
    throw new RangeError('Enter a house footprint smaller than the lot.');
  const fraction = Math.sqrt(houseSqft / (width * depth));
  const houseDepth = depth * fraction;
  return {
    version: 1, units: 'Feet', manual: true, exact: true, source: 'Typical lot, not your records.',
    lot: { rings: [rectangle(width, depth, 0)], area: width * depth, jurisdiction: '', use: '',
      house: { sqft: houseSqft, yearBuilt: null, units: null, beds: null, baths: null } },
    neighbors: [], roads: [], buildings: [{ ring: rectangle(width * fraction, houseDepth, -(depth - houseDepth) * 0.32),
      ground: 0, height: null, onLot: true }],
  };
}
