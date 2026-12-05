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
    useType?: string;
    house: { sqft: number | null; yearBuilt: number | null; units: number | null; beds: number | null; baths: number | null };
  };
  neighbors: Ring[];
  buildings: { ring: Ring; holes?: Ring[]; height: number | null; ground: number | null; onLot: boolean }[];
  roads: { type: string; paths: Ring[] }[];
}
/** A civic or office parcel also has an SQFTmain1 field. Call its mass a building. */
export function residential(data: LotData) {
  return !!data.manual || /^residential$/i.test(data.lot.useType ?? '') ||
    /^(single|duplex|triplex|fourplex|condo|apartment|residential|multi.family)/i.test(data.lot.use);
}

export interface Feature {
  attributes: Record<string, unknown>;
  geometry: { rings?: Ring[]; paths?: Ring[] };
}
/** County center attributes can use a different datum transformation than its WGS84 map
 * service. Fit a translation to corresponding outline vertices, retaining the survey grid's
 * scale and convergence. MapLibre's ground unit uses the mean Earth radius (6,371,008.8 m). */
export function mapAnchor(rings: Ring[], geographic: Ring[], center: { lat: number; lon: number }) {
  const grid = rings.flat(), geo = geographic.flat();
  if (!geo.length || grid.length !== geo.length) return center;
  const rad = Math.PI / 180, ftRad = (1200 / 3937) / 6371008.8;
  const angle = (center.lon + 118) * 0.570 * rad;
  const cs = Math.cos(angle), sn = Math.sin(angle);
  let lat = 0, lon = 0;
  for (let i = 0; i < grid.length; i++) {
    const [x, y] = grid[i];
    const east = x * cs + y * sn, north = y * cs - x * sn;
    lon += geo[i][0] - east * ftRad / (rad * Math.cos(center.lat * rad));
    lat += geo[i][1] - north * ftRad / rad;
  }
  return { lat: lat / grid.length, lon: lon / grid.length };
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
/** Courtyards are open ground in the County footprint, including on a converted accessory. */
export function buildingArea(building: Pick<LotData['buildings'][number], 'ring' | 'holes'>) {
  const courtyards = building.holes?.reduce((sum, ring) => sum + Math.abs(signedArea(ring)), 0) ?? 0;
  return Math.abs(signedArea(building.ring)) - courtyards;
}
export function contains([x, y]: Point, r: Ring) {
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
  const masses = structures.flatMap(f => {
    const rings = (f.geometry.rings ?? []).map(local);
    const winding = Math.sign(signedArea(rings[0] ?? []));
    // ArcGIS uses opposite winding for exterior and courtyard boundaries. A hole
    // belongs to its smallest enclosing exterior, including in multipart features.
    const exteriors = rings.filter(r => r.length >= 3 && Math.sign(signedArea(r)) === winding);
    const interiors = new Map<Ring, Ring[]>();
    for (const hole of rings.filter(r => r.length >= 3 && Math.sign(signedArea(r)) === -winding)) {
      const enclosing = exteriors.filter(r => contains(hole[0], r)).sort((p, q) => Math.abs(signedArea(p)) - Math.abs(signedArea(q)))[0];
      if (enclosing) interiors.set(enclosing, [...(interiors.get(enclosing) ?? []), hole]);
    }
    return exteriors.map(ring => {
      const height = record(f.attributes.HEIGHT), elev = num(f.attributes.ELEV);
      const center = ring.reduce<Point>((s, p) => [s[0] + p[0] / ring.length, s[1] + p[1] / ring.length], [0, 0]);
      const holes = interiors.get(ring);
      return { ring, ...(holes ? { holes } : {}), height, ground: height == null || elev == null ? null : elev - height,
        onLot: outline.reduce((within, boundary) => contains(center, boundary) !== within, false) };
    });
  });
  const known = masses.filter(m => m.ground != null);
  const main = known.filter(m => m.onLot).sort((p, q) => buildingArea(q) - buildingArea(p))[0];
  const base = main?.ground ?? (known.length ? Math.min(...known.map(m => m.ground!)) : 0);
  const neighbors = lots.filter(f => String(f.attributes.AIN) !== String(a.AIN) && f.geometry.rings?.[0]?.length);
  return {
    version: 1, units: 'US survey feet · EPSG:2229 · east and north',
    source: 'County of Los Angeles public records', parcelDate,
    address: String(a.SitusFullAddress ?? '').trim(), ain: String(a.AIN), origin: { x, y, crs: 'EPSG:2229' },
    location: lat != null && lon != null && cx != null && cy != null ? { lat, lon } : undefined,
    lot: { rings: outline, area: Math.round(Math.abs(outline.reduce((sum, r) => sum + signedArea(r), 0))),
      jurisdiction: String(a.TaxRateCity ?? ''), use: String(a.UseDescription ?? ''), useType: String(a.UseType ?? ''),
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
