// Lot data probe for the ADU Lot Planner (see 3d/lot/README.md).
//
// Fetches, for one Los Angeles County address, everything the planner draws: the lot (parcel)
// outline, the neighbouring lots, the building footprints with their heights and the street
// centrelines. All of it comes from the County's public services, which the County licenses
// for commercial use (https://egis-lacounty.hub.arcgis.com/pages/terms-of-use).
//
//   node 3d/tools/lot/fetch-lot.mjs "6700 Fallbrook Ave, West Hills"        summary only
//   node 3d/tools/lot/fetch-lot.mjs "<address>" --out lot.json --svg lot.svg
//   node 3d/tools/lot/fetch-lot.mjs --ain 2038020067 --anon --out 3d/lot/fixtures/x.json
//
//   --radius <ft>  how far around the lot to fetch (default 220)
//   --anon         strip everything that identifies the place: address, AIN, street names, real
//                  coordinates and elevations. This is how the fixtures in 3d/lot/fixtures were made.
//   Behind an HTTPS proxy, run with NODE_USE_ENV_PROXY=1.
//
// Output (all lengths in US feet, EPSG:2229 grid moved so the lot's centre is at 0,0; +x east,
// +y north; elevations relative to the ground under the lot's largest building): see LotData below.
import fs from 'node:fs';

const ARC = 'https://services.arcgis.com/RmCCgQtiZLDCtblq/arcgis/rest/services';
export const SOURCES = {
  geocoder: 'https://geocode.gis.lacounty.gov/geocode/rest/services/CAMS_Locator/GeocodeServer',
  parcels: `${ARC}/LA_County_Parcels_(Public)/FeatureServer/0`,
  buildings: `${ARC}/Countywide_Building_Outlines_(2020)/FeatureServer/0`,
  roads: `${ARC}/eGIS_Addressing_ROAD_LINES/FeatureServer/0`,
  addressPoints: `${ARC}/eGIS_Addressing_ADDRESS_POINTSv2/FeatureServer/0`,
};
/** Parcel fields the planner may show. Never request value, sale or exemption fields: no money on the site. */
const LOT_FIELDS = 'AIN,SitusFullAddress,UseType,UseDescription,TaxRateCity,SQFTmain1,YearBuilt1,Units1,Bedrooms1,Bathrooms1';

const qs = (o) => new URLSearchParams({ f: 'json', ...o }).toString();

async function get(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${r.status} ${url}`);
  const j = await r.json();
  if (j.error) throw new Error(`${j.error.message} ${url}`);
  return j;
}

/** Match types, best first. A StreetAddress is interpolated along the street, so the lot under it can be a neighbour's. */
const RANK = { PointAddress: 0, Parcel: 1, Subaddress: 2, StreetAddress: 3 };

/** Address text → best match from the County geocoder (point in EPSG:2229 ft, AIN when the match is a parcel), or null. */
export async function geocode(text) {
  const j = await get(`${SOURCES.geocoder}/findAddressCandidates?${qs({ SingleLine: text, outSR: '2229', outFields: 'Addr_type,City', maxLocations: '6' })}`);
  const all = (j.candidates ?? []).filter((k) => k.attributes.Addr_type in RANK);
  const top = Math.max(...all.map((k) => k.score));
  const c = all.filter((k) => k.score >= Math.max(85, top - 3)).sort((a, b) => RANK[a.attributes.Addr_type] - RANK[b.attributes.Addr_type] || b.score - a.score)[0];
  if (!c) return null;
  const type = c.attributes.Addr_type;
  return { label: c.address, x: c.location.x, y: c.location.y, type, ain: type === 'Parcel' ? c.address.match(/^\d{10}/)?.[0] : undefined };
}

const query = (layer, o) => get(`${layer}/query?${qs({ outSR: '2229', returnGeometry: 'true', geometryPrecision: '1', ...o })}`);

/** The parcel under a point; failing that, the nearest one within 60 ft. */
async function parcelAt(x, y) {
  const at = { geometry: `${x},${y}`, geometryType: 'esriGeometryPoint', inSR: '2229', spatialRel: 'esriSpatialRelIntersects', outFields: LOT_FIELDS };
  const hit = await query(SOURCES.parcels, at);
  if (hit.features.length) return hit.features[0];
  const near = await query(SOURCES.parcels, { ...at, distance: '60', units: 'esriSRUnit_Foot' });
  return nearest(near.features, x, y);
}

const nearest = (fs, x, y) => {
  const d = (f) => Math.min(...f.geometry.rings.flat().map(([px, py]) => Math.hypot(px - x, py - y)));
  return [...fs].sort((a, b) => d(a) - d(b))[0] ?? null;
};

/** For a match interpolated along the street: the parcel whose site address has the same house
 * number and street, within 1,500 ft of the point. Null when the assessor roll has no such address. */
async function parcelBySitus(label, x, y) {
  const m = label.match(/^(\d+)\s+([A-Za-z0-9]+)/);
  if (!m) return null;
  const r = await query(SOURCES.parcels, {
    where: `SitusHouseNo='${m[1]}' AND SitusStreet LIKE '${m[2].toUpperCase()}%'`, outFields: LOT_FIELDS,
    geometry: `${x},${y}`, geometryType: 'esriGeometryPoint', inSR: '2229', spatialRel: 'esriSpatialRelIntersects', distance: '1500', units: 'esriSRUnit_Foot',
  });
  return nearest(r.features, x, y);
}

/** Geocoder match → parcel, and whether the match is exact (else the planner asks "Is this your lot?"). */
export async function parcelFor(g) {
  if (g.ain) return { parcel: await parcelByAin(g.ain), exact: true };
  if (g.type === 'PointAddress' || g.type === 'Subaddress') return { parcel: await parcelAt(g.x, g.y), exact: true };
  const situs = await parcelBySitus(g.label, g.x, g.y);
  return situs ? { parcel: situs, exact: true } : { parcel: await parcelAt(g.x, g.y), exact: false };
}

const parcelByAin = async (ain) => (await query(SOURCES.parcels, { where: `AIN='${String(ain).replace(/\D/g, '')}'`, outFields: LOT_FIELDS })).features[0] ?? null;

function bounds(rings) {
  const p = rings.flat();
  return { x0: Math.min(...p.map((v) => v[0])), y0: Math.min(...p.map((v) => v[1])), x1: Math.max(...p.map((v) => v[0])), y1: Math.max(...p.map((v) => v[1])) };
}

/** Signed area (ft²) of a ring; positive when counter-clockwise. */
const ringArea = (r) => r.reduce((s, [x, y], i) => { const [u, v] = r[(i + 1) % r.length]; return s + x * v - u * y; }, 0) / 2;

function inside([px, py], ring) {
  let c = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [ax, ay] = ring[i], [bx, by] = ring[j];
    if ((ay > py) !== (by > py) && px < ((bx - ax) * (py - ay)) / (by - ay) + ax) c = !c;
  }
  return c;
}
const centroid = (ring) => [ring.reduce((s, p) => s + p[0], 0) / ring.length, ring.reduce((s, p) => s + p[1], 0) / ring.length];

/** Everything the planner needs around one parcel feature. */
export async function lotData(parcel, { radius = 220, anon = false } = {}) {
  const b = bounds(parcel.geometry.rings);
  const env = { geometry: [b.x0 - radius, b.y0 - radius, b.x1 + radius, b.y1 + radius].join(','), geometryType: 'esriGeometryEnvelope', inSR: '2229', spatialRel: 'esriSpatialRelIntersects' };
  const [lots, blds, roads] = await Promise.all([
    query(SOURCES.parcels, { ...env, outFields: 'AIN' }),
    query(SOURCES.buildings, { ...env, outFields: 'HEIGHT,ELEV' }),
    query(SOURCES.roads, { ...env, outFields: 'FullName,Type' }),
  ]);
  const ox = Math.round((b.x0 + b.x1) / 2), oy = Math.round((b.y0 + b.y1) / 2);
  const mv = (ring) => ring.map(([x, y]) => [+(x - ox).toFixed(1), +(y - oy).toFixed(1)]);
  const lotRing = parcel.geometry.rings[0];
  const buildings = blds.features.map((f) => {
    const ring = f.geometry.rings[0];
    const { HEIGHT: h, ELEV: e } = f.attributes; // either can be null in the County data
    return { ring, height: h == null ? null : +h.toFixed(1), ground: h == null || e == null ? null : e - h, onLot: inside(centroid(ring), lotRing), area: Math.abs(ringArea(ring)) };
  });
  const known = buildings.filter((x) => x.ground != null);
  const main = known.filter((x) => x.onLot).sort((p, q) => q.area - p.area)[0];
  const base = main ? main.ground : known.length ? Math.min(...known.map((x) => x.ground)) : 0;
  const a = parcel.attributes;
  return {
    version: 1,
    units: 'US feet; EPSG:2229 grid, moved so the lot centre is at 0,0; +x east, +y north',
    source: 'County of Los Angeles, Enterprise GIS: LA County Parcels (Public), Countywide Building Outlines (2020), CAMS Address Lines. https://egis-lacounty.hub.arcgis.com/pages/terms-of-use',
    ...(anon ? {} : { origin: { x: ox, y: oy, crs: 'EPSG:2229' }, address: a.SitusFullAddress, ain: a.AIN }),
    lot: {
      rings: parcel.geometry.rings.map(mv),
      area: Math.round(Math.abs(parcel.geometry.rings.reduce((s, r) => s + ringArea(r), 0))),
      jurisdiction: a.TaxRateCity,
      use: a.UseDescription,
      house: { sqft: a.SQFTmain1 || null, yearBuilt: Number(a.YearBuilt1) || null, units: a.Units1 || null, beds: a.Bedrooms1 || null, baths: a.Bathrooms1 || null },
    },
    neighbors: lots.features.filter((f) => f.attributes.AIN !== a.AIN).map((f) => mv(f.geometry.rings[0])),
    buildings: buildings.map((x) => ({ ring: mv(x.ring), height: x.height, ground: x.ground == null ? null : +(x.ground - base).toFixed(1), onLot: x.onLot })),
    roads: roads.features.map((f) => ({ ...(anon ? {} : { name: f.attributes.FullName }), type: f.attributes.Type, paths: f.geometry.paths.map(mv) })),
  };
}

/** A quick top view, to look at a lot before using it. */
export function svg(d, size = 900) {
  const pts = [...d.neighbors.flat(), ...d.lot.rings.flat()];
  const x0 = Math.min(...pts.map((p) => p[0])), x1 = Math.max(...pts.map((p) => p[0]));
  const y0 = Math.min(...pts.map((p) => p[1])), y1 = Math.max(...pts.map((p) => p[1]));
  const k = size / Math.max(x1 - x0, y1 - y0);
  const P = (r) => r.map(([x, y]) => `${((x - x0) * k).toFixed(1)},${((y1 - y) * k).toFixed(1)}`).join(' ');
  const poly = (r, s) => `<polygon points="${P(r)}" ${s}/>`;
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${((x1 - x0) * k).toFixed(0)} ${((y1 - y0) * k).toFixed(0)}" style="background:#d9d6d0">`,
    ...d.neighbors.map((r) => poly(r, 'fill="#f4f2ee" stroke="#b9b4ab" stroke-width="1"')),
    ...d.lot.rings.map((r) => poly(r, 'fill="#ffe9d6" stroke="#ff6e00" stroke-width="3"')),
    ...d.roads.flatMap((r) => r.paths.map((p) => `<polyline points="${P(p)}" fill="none" stroke="#fff" stroke-width="2" stroke-dasharray="6 6"/>`)),
    ...d.buildings.map((b) => poly(b.ring, `fill="${b.onLot ? '#0b0b0b' : '#8f8a82'}" fill-opacity="${Math.min(1, 0.35 + (b.height ?? 14) / 40).toFixed(2)}"`)),
    '</svg>',
  ].join('\n');
}

const isMain = import.meta.url === `file://${process.argv[1]}`;
if (isMain) {
  const args = process.argv.slice(2);
  const opt = (k) => { const i = args.indexOf(k); return i >= 0 ? args.splice(i, 2)[1] : undefined; };
  const flag = (k) => { const i = args.indexOf(k); return i >= 0 ? !!args.splice(i, 1) : false; };
  const out = opt('--out'), svgOut = opt('--svg'), ain = opt('--ain'), radius = Number(opt('--radius') || 220), anon = flag('--anon');
  const text = args.join(' ');
  let parcel;
  if (ain) parcel = await parcelByAin(ain);
  else {
    const g = await geocode(text);
    if (!g) { console.error(`No match in LA County for "${text}"`); process.exit(2); }
    console.error(`geocoder: ${g.label} (${g.type})`);
    const found = await parcelFor(g);
    parcel = found.parcel;
    if (!found.exact) console.error('approximate: the address was placed along the street; the planner must ask "Is this your lot?"');
  }
  if (!parcel) { console.error('No parcel found'); process.exit(2); }
  const d = await lotData(parcel, { radius, anon });
  const own = d.buildings.filter((b) => b.onLot);
  console.error(`lot ${d.lot.area} sq ft, ${d.lot.jurisdiction}, ${d.lot.use}; buildings on lot ${own.length} (heights ${own.map((b) => b.height).join(', ')} ft); around: ${d.neighbors.length} lots, ${d.buildings.length} buildings, ${d.roads.length} street lines`);
  if (out) fs.writeFileSync(out, `${JSON.stringify(d)}\n`);
  if (svgOut) fs.writeFileSync(svgOut, svg(d));
}
