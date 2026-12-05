/** Read-only, direct County requests. Address labels and parcel IDs stay in memory. */
import { bounds, mapAnchor, normalizeLot, type Feature, type LotData } from './data';

const arc = 'https://services.arcgis.com/RmCCgQtiZLDCtblq/arcgis/rest/services';
const locator = 'https://geocode.gis.lacounty.gov/geocode/rest/services/CAMS_Locator/GeocodeServer';
const parcels = arc + '/LA_County_Parcels_(Public)/FeatureServer/0';
const buildings = arc + '/Countywide_Building_Outlines_(2020)/FeatureServer/0';
const roads = arc + '/eGIS_Addressing_ROAD_LINES/FeatureServer/0';
export const PARCEL_FIELDS = 'AIN,SitusFullAddress,UseType,UseDescription,TaxRateCity,SQFTmain1,YearBuilt1,Units1,Bedrooms1,Bathrooms1,CENTER_LAT,CENTER_LON,CENTER_X,CENTER_Y';
export interface Suggestion { text: string; magicKey?: string; street?: string }
const rank = { PointAddress: 0, Parcel: 1, Subaddress: 2, StreetAddress: 3 };
type MatchType = keyof typeof rank;
interface Candidate {
  address: string; score: number; location: { x: number; y: number }; attributes: { Addr_type: string };
}
export interface Match {
  label: string; type: MatchType; ain?: string; x: number; y: number; lat: number; lon: number;
}

async function read<T>(url: string, params: Record<string, string>, signal?: AbortSignal): Promise<T> {
  const r = await fetch(url + '?' + new URLSearchParams({ f: 'json', ...params }), { signal, credentials: 'omit', referrerPolicy: 'no-referrer' });
  if (!r.ok) throw new Error('The County service is unavailable.');
  const data = await r.json();
  if (data.error) throw new Error('The County could not return these records.');
  return data;
}
const suggestions = new Map<string, Suggestion[]>();
const parcelMatches = new Map<string, Match>();
let locatorRetryAt = 0;

/** A CAMS outage need not hide a working assessor index. Require a number and street,
 * return site-address records for explicit selection, and never fuzzy-match a nearby home. */
function addressKey(value: string) {
  const suffix: Record<string, string> = { STREET:'ST', AVENUE:'AVE', BOULEVARD:'BLVD', PLACE:'PL', DRIVE:'DR', ROAD:'RD', COURT:'CT', LANE:'LN' };
  return value.toUpperCase().replace(/[,.]/g, ' ').trim().replace(/\s+/g, ' ').replace(/\b[A-Z]+\b/g, word => suffix[word] ?? word);
}

/** Only navigate automatically when the submitted number and street match one complete
 * recorded address. Prefix matches and addresses shared by multiple parcels stay selectable. */
export function exactSuggestion(text: string, options: Suggestion[]): Suggestion | undefined {
  const key = addressKey(text);
  if (!/^\d+[A-Z]?\s+\S/.test(key)) return;
  const matches = options.filter(option => {
    const full = addressKey(option.text);
    const street = addressKey(option.street || option.text.split(',')[0]);
    if (key === full || key === street) return true;
    // The entry may include the city but omit the County label's state, ZIP or country.
    return full.startsWith(key + ' ') &&
      /^(?:(?:CA|CALIFORNIA)\s*)?(?:\d{5}(?:-\d{4})?\s*)?(?:US|USA)?$/.test(full.slice(key.length + 1));
  });
  return matches.length === 1 ? matches[0] : undefined;
}

async function assessorSuggestions(text: string, signal?: AbortSignal) {
  const tokens = text.trim().match(/^(\d{1,7})\s+(?:(?:N|S|E|W|NE|NW|SE|SW)\s+)?([A-Za-z0-9]{3,})/i);
  if (!tokens) return [];
  // SitusAddress has an index; searching its leading characters avoids scanning the assessor roll.
  const prefix = addressKey(tokens[0]);
  const where = "SitusAddress LIKE '" + prefix + "%'";
  const rows = await read<{ features: Feature[] }>(parcels + '/query', { where, outFields: 'AIN,SitusAddress,SitusFullAddress,CENTER_LAT,CENTER_LON,CENTER_X,CENTER_Y',
    returnGeometry: 'false', resultRecordCount: '12' }, signal);
  return rows.features.flatMap(f => {
    const a = f.attributes, ain = String(a.AIN), label = String(a.SitusFullAddress ?? '').trim();
    if (!/^\d{10}$/.test(ain) || !addressKey(label).startsWith(addressKey(text)) || !a.CENTER_LAT || !a.CENTER_LON) return [];
    const magicKey = 'assessor/' + ain;
    parcelMatches.set(magicKey, { label, ain, type: 'Parcel', x: Number(a.CENTER_X), y: Number(a.CENTER_Y),
      lat: Number(a.CENTER_LAT), lon: Number(a.CENTER_LON) });
    return [{ text: label, magicKey, street: String(a.SitusAddress ?? '') }];
  });
}
export async function suggest(text: string, signal?: AbortSignal): Promise<Suggestion[]> {
  const key = text.trim().toLowerCase();
  if (!key) return [];
  const cached = suggestions.get(key);
  if (cached) return cached;
  if (Date.now() >= locatorRetryAt) {
    try {
      const result = await read<{ suggestions: (Suggestion & { isCollection?: boolean })[] }>(locator + '/suggest', { text: text.trim(), maxSuggestions: '6' }, signal);
      const items = result.suggestions.filter(s => !s.isCollection);
      suggestions.set(key, items);
      return items;
    } catch (err) {
      if (signal?.aborted) throw err;
      locatorRetryAt = Date.now() + 60000;
    }
  }
  const items = await assessorSuggestions(text, signal);
  if (items.length) suggestions.set(key, items);
  return items;
}

/** NAD83 California zone V, Lambert conformal conic (EPSG:2229). Used for the search point only;
 * the visible model uses the more accurate pairs of coordinates supplied by the parcel service. */
export function statePlane(lat: number, lon: number) {
  const rad = Math.PI / 180, a = 6378137, f = 1 / 298.257222101, e = Math.sqrt(f * (2 - f));
  const t = (p: number) => Math.tan(Math.PI / 4 - p / 2) / ((1 - e * Math.sin(p)) / (1 + e * Math.sin(p))) ** (e / 2);
  const m = (p: number) => Math.cos(p) / Math.sqrt(1 - (e * Math.sin(p)) ** 2);
  const p1 = (34 + 2 / 60) * rad, p2 = (35 + 28 / 60) * rad;
  const n = Math.log(m(p1) / m(p2)) / Math.log(t(p1) / t(p2));
  const scale = a * m(p1) / (n * t(p1) ** n);
  const rho0 = scale * t((33.5) * rad) ** n, rho = scale * t(lat * rad) ** n;
  const theta = n * (lon + 118) * rad, feet = 3937 / 1200;
  return { x: (2000000 + rho * Math.sin(theta)) * feet, y: (500000 + rho0 - rho * Math.cos(theta)) * feet };
}

/** Keep point/parcel precision where candidates have statistically similar geocoder scores. */
export function rankMatch(candidates: Candidate[]): Match | null {
  const eligible = candidates.filter(c => Object.hasOwn(rank, c.attributes.Addr_type));
  const floor = Math.max(85, Math.max(...eligible.map(c => c.score)) - 3);
  const c = eligible.filter(c => c.score >= floor)
    .sort((a, b) => rank[a.attributes.Addr_type as MatchType] - rank[b.attributes.Addr_type as MatchType] || b.score - a.score)[0];
  if (!c) return null;
  const type = c.attributes.Addr_type as MatchType, { x: lon, y: lat } = c.location;
  return { label: c.address, ...statePlane(lat, lon), lat, lon, type,
    ain: type === 'Parcel' ? c.address.match(/^\d{10}\b/)?.[0] : undefined };
}
export async function geocode(text: string, magicKey?: string, signal?: AbortSignal) {
  if (magicKey && parcelMatches.has(magicKey)) return parcelMatches.get(magicKey)!;
  if (Date.now() >= locatorRetryAt) {
    try {
      const result = await read<{ candidates: Candidate[] }>(locator + '/findAddressCandidates', {
        SingleLine: text, ...(magicKey ? { magicKey } : {}), outSR: '4326', outFields: 'Addr_type,City', maxLocations: '6',
      }, signal);
      return rankMatch(result.candidates);
    } catch (err) {
      if (signal?.aborted) throw err;
      locatorRetryAt = Date.now() + 60000;
    }
  }
  const records = await assessorSuggestions(text, signal);
  const key = addressKey(text);
  const matches = records.filter(r => addressKey(r.text) === key || addressKey(r.text).startsWith(key + ' '));
  return matches.length === 1 && /\b(?:st|ave|blvd|dr|rd|way|ln|ct|pl|cir|ter)\b/i.test(key)
    ? parcelMatches.get(matches[0].magicKey)! : null;
}

async function query(layer: string, params: Record<string, string>, signal?: AbortSignal) {
  const data = await read<{ features: Feature[]; exceededTransferLimit?: boolean }>(layer + '/query', {
    outSR: '2229', geometryPrecision: '1', returnGeometry: 'true', ...params,
  }, signal);
  if (data.exceededTransferLimit) throw new Error('The County returned an incomplete block.');
  return data.features;
}

function closest(features: Feature[], { x, y }: Match) {
  function distance(f: Feature) {
    let d = Infinity;
    for (const ring of f.geometry.rings ?? []) {
      for (let i = 1; i < ring.length; i++) {
        const [ax, ay] = ring[i - 1], [bx, by] = ring[i], dx = bx - ax, dy = by - ay;
        const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
        d = Math.min(d, Math.hypot(x - ax - t * dx, y - ay - t * dy));
      }
    }
    return d;
  }
  return features.sort((a, b) => distance(a) - distance(b))[0];
}
const lotCache = new Map<string, LotData>();
let parcelDate: string | undefined;
async function sourceDate(signal?: AbortSignal) {
  if (parcelDate) return parcelDate;
  try {
    const info = await read<{ editingInfo?: { dataLastEditDate?: number } }>(parcels, {}, signal);
    const ms = info.editingInfo?.dataLastEditDate;
    if (ms) parcelDate = new Date(ms).toISOString().slice(0, 10);
  } catch (err) {
    if (signal?.aborted) throw err;
  }
  return parcelDate;
}
async function context(parcel: Feature, signal?: AbortSignal) {
  const ain = String(parcel.attributes.AIN);
  const hit = lotCache.get(ain);
  if (hit) return hit;
  const b = bounds(parcel.geometry.rings!);
  const env = { geometry: [b.west - 220, b.south - 220, b.east + 220, b.north + 220].join(','),
    geometryType: 'esriGeometryEnvelope', spatialRel: 'esriSpatialRelIntersects', inSR: '2229' };
  const [lots, structures, streets, date, geographic] = await Promise.all([
    query(parcels, { ...env, outFields: 'AIN' }, signal), query(buildings, { ...env, outFields: 'HEIGHT,ELEV' }, signal),
    query(roads, { ...env, outFields: 'Type' }, signal).catch(err => {
      if (signal?.aborted) throw err;
      return null;
    }), sourceDate(signal),
    query(parcels, { where: "AIN='" + ain.replace(/\D/g, '') + "'", outFields: 'AIN', outSR: '4326', geometryPrecision: '9' }, signal).catch(err => {
      if (signal?.aborted) throw err;
      return [];
    }),
  ]);
  const data = normalizeLot(parcel, lots, structures, streets ?? [], date);
  const ring = geographic[0]?.geometry.rings;
  if (ring && data.location) data.location = mapAnchor(data.lot.rings, ring, data.location);
  // Missing street linework need not hide the survey. Retry that layer on the next lookup.
  if (streets !== null) lotCache.set(ain, data);
  return data;
}
export async function fetchLotByAin(ain: string, signal?: AbortSignal): Promise<LotData | null> {
  if (!/^\d{10}$/.test(ain)) return null;
  let lot = lotCache.get(ain);
  if (!lot) {
    const [parcel] = await query(parcels, { where: "AIN='" + ain + "'", outFields: PARCEL_FIELDS }, signal);
    if (!parcel) return null;
    lot = await context(parcel, signal);
  }
  return { ...lot, exact: true };
}
export async function fetchLot(match: Match, signal?: AbortSignal): Promise<LotData | null> {
  if (match.ain) return fetchLotByAin(match.ain, signal);
  const at = { geometry: [match.lon, match.lat].join(','), geometryType: 'esriGeometryPoint',
    spatialRel: 'esriSpatialRelIntersects', inSR: '4326', outFields: PARCEL_FIELDS };
  const near = { ...at, units: 'esriSRUnit_Foot' };
  if (match.type === 'StreetAddress') {
    const street = match.label.match(/^(\d+)\s+(?:(?:N|S|E|W|NE|NW|SE|SW)\s+)?([a-z0-9]+)/i);
    if (street) {
      const where = "SitusHouseNo='" + street[1] + "' AND SitusStreet LIKE '" + street[2].toUpperCase() + "%'";
      const list = await query(parcels, { ...near, distance: '1500', where }, signal);
      const streetAddress = (v: string) => v.split(',')[0].toUpperCase().replace(/\./g, '').trim();
      const exact = list.filter(f => {
        const situs = String(f.attributes.SitusFullAddress ?? '').toUpperCase().replace(/\./g, '').replace(/\s+/g, ' ').trim();
        return (situs + ' ').startsWith(streetAddress(match.label) + ' ') || situs.split(',')[0] === streetAddress(match.label);
      });
      const parcel = closest(exact, match);
      if (parcel) return { ...(await context(parcel, signal)), exact: true };
    }
  }
  const [under] = await query(parcels, at, signal);
  // Only a street interpolation can offer a nearby parcel for homeowner confirmation.
  // If a known address point falls in a map gap, its neighbor is not that address.
  const parcel = under ?? (match.type === 'StreetAddress'
    ? closest(await query(parcels, { ...near, distance: '60' }, signal), match)
    : undefined);
  if (!parcel) return null;
  return { ...(await context(parcel, signal)), exact: match.type !== 'StreetAddress' };
}
