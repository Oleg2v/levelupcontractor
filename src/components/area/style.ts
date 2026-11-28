/**
 * "Valley at night" map style.
 * Fetches an OpenFreeMap base style (dark → liberty fallback), keeps its vector source,
 * glyphs and sprite, and replaces its 47–111 layers with a short monochrome stack:
 * graphite land, cool slate water, barely-olive parks, warm hairline roads and
 * low-key 3D buildings. Every label is dropped — area names are HTML pins.
 * Depends only on the OpenMapTiles schema, so it survives base-style updates.
 */
import type { StyleSpecification, LayerSpecification, ExpressionSpecification } from 'maplibre-gl';

const OFM = 'https://tiles.openfreemap.org';
const BASES = [`${OFM}/styles/dark`, `${OFM}/styles/liberty`];
const SRC = 'omt';

const ATTRIBUTION = [
  '<a href="https://openfreemap.org" target="_blank" rel="noopener">OpenFreeMap</a>',
  '<a href="https://www.openmaptiles.org/" target="_blank" rel="noopener">&copy; OpenMapTiles</a>',
  '<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">&copy; OpenStreetMap contributors</a>',
].join(' ');

/* Palette — derived from the site tokens (graphite / olive / limestone). */
const C = {
  land: '#201f1b', //       graphite: the valley floor
  urban: '#23221e', //      built-up land, a breath lighter
  nature: '#191a16', //     scrub & woods: deeper, with an olive breath — the mountains read as shadow
  park: '#1a1c16', //       parks & the national recreation area: barely olive
  water: '#1f2629', //      cool, desaturated slate, slightly lighter than land
  waterLine: '#273036',
  airport: '#24231f',
  road: 'rgb(214 204 188)', // warm grey (limestone) — opacity does the work
  motorway: 'rgb(232 222 204)',
  building: '#3a3731',
  buildingHi: '#4f4a42',
};

const zoom = ['zoom'] as unknown as ExpressionSpecification;
const lerp = (...stops: (number | string | ExpressionSpecification)[]) =>
  ['interpolate', ['linear'], zoom, ...stops] as unknown as ExpressionSpecification;
const exp = (base: number, ...stops: number[]) =>
  ['interpolate', ['exponential', base], zoom, ...stops] as unknown as ExpressionSpecification;
const cls = (...values: string[]) => ['match', ['get', 'class'], values, true, false] as unknown as ExpressionSpecification;
const isLine = ['match', ['geometry-type'], ['LineString', 'MultiLineString'], true, false] as unknown as ExpressionSpecification;
const isPoly = ['match', ['geometry-type'], ['Polygon', 'MultiPolygon'], true, false] as unknown as ExpressionSpecification;
const all = (...f: ExpressionSpecification[]) => ['all', ...f] as unknown as ExpressionSpecification;

const road = (
  id: string,
  classes: string[],
  minzoom: number,
  opacity: ExpressionSpecification,
  width: ExpressionSpecification,
  color = C.road,
): LayerSpecification => ({
  id,
  type: 'line',
  source: SRC,
  'source-layer': 'transportation',
  minzoom,
  filter: all(isLine, cls(...classes)),
  layout: { 'line-cap': 'round', 'line-join': 'round' },
  paint: { 'line-color': color, 'line-opacity': opacity, 'line-width': width },
});

const LAYERS: LayerSpecification[] = [
  { id: 'land', type: 'background', paint: { 'background-color': C.land } },
  {
    id: 'nature',
    type: 'fill',
    source: SRC,
    'source-layer': 'landcover',
    filter: all(isPoly, cls('wood', 'grass', 'wetland', 'rock')),
    paint: { 'fill-color': C.nature, 'fill-opacity': 0.9, 'fill-antialias': false },
  },
  {
    id: 'urban',
    type: 'fill',
    source: SRC,
    'source-layer': 'landuse',
    // every built-up class, so the valley floor reads as one calm plate (no patchwork)
    filter: all(
      isPoly,
      ['!', cls('pitch', 'playground', 'track', 'theme_park', 'zoo', 'military', 'cemetery')] as unknown as ExpressionSpecification,
    ),
    paint: { 'fill-color': C.urban, 'fill-opacity': lerp(6, 0.9, 14, 0.6), 'fill-antialias': false },
  },
  {
    id: 'park',
    type: 'fill',
    source: SRC,
    'source-layer': 'park',
    filter: isPoly,
    paint: { 'fill-color': C.park, 'fill-opacity': 0.85, 'fill-antialias': false },
  },
  {
    id: 'water',
    type: 'fill',
    source: SRC,
    'source-layer': 'water',
    filter: all(isPoly, ['!=', ['get', 'brunnel'], 'tunnel'] as unknown as ExpressionSpecification),
    paint: { 'fill-color': C.water },
  },
  {
    id: 'waterway',
    type: 'line',
    source: SRC,
    'source-layer': 'waterway',
    minzoom: 9,
    filter: all(isLine, cls('river', 'canal')),
    layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: { 'line-color': C.waterLine, 'line-width': exp(1.4, 9, 0.5, 14, 2.2), 'line-opacity': 0.9 },
  },
  {
    id: 'airport',
    type: 'fill',
    source: SRC,
    'source-layer': 'aeroway',
    minzoom: 10,
    filter: all(isPoly, cls('aerodrome', 'runway', 'taxiway', 'apron')),
    paint: { 'fill-color': C.airport, 'fill-opacity': 0.9 },
  },
  {
    id: 'runway',
    type: 'line',
    source: SRC,
    'source-layer': 'aeroway',
    minzoom: 10,
    filter: all(isLine, cls('runway')),
    paint: { 'line-color': C.road, 'line-opacity': 0.12, 'line-width': exp(1.6, 10, 0.8, 14, 7) },
  },
  // Hairline roads: minor → motorway, each class a touch brighter and wider.
  road('road-minor', ['minor', 'service'], 11, lerp(11, 0.1, 12.5, 0.17, 15, 0.21), exp(1.5, 11, 0.3, 14, 0.75, 16, 1.8)),
  road('road-mid', ['secondary', 'tertiary'], 8, lerp(8, 0.04, 10, 0.09, 12, 0.2, 14, 0.25), exp(1.4, 8, 0.3, 12, 0.6, 14, 1.1)),
  road('road-major', ['primary', 'trunk'], 6, lerp(6, 0.07, 10, 0.12, 13, 0.24, 15, 0.28), exp(1.4, 6, 0.35, 10, 0.55, 14, 1.3)),
  {
    // a faint, wide halo under the freeways: they read first, like light at dusk
    id: 'road-motorway-glow',
    type: 'line',
    source: SRC,
    'source-layer': 'transportation',
    minzoom: 7,
    filter: all(isLine, cls('motorway')),
    layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: {
      'line-color': C.motorway,
      'line-opacity': lerp(7, 0.02, 12, 0.04),
      'line-width': exp(1.4, 7, 2.5, 12, 6, 14, 10),
      'line-blur': exp(1.4, 7, 2, 12, 5, 14, 8),
    },
  },
  road('road-motorway', ['motorway'], 5, lerp(5, 0.18, 9, 0.22, 11, 0.28, 12, 0.32, 14, 0.36), exp(1.4, 5, 0.4, 9, 0.6, 12, 1.05, 14, 1.8), C.motorway),
  {
    id: 'buildings',
    type: 'fill-extrusion',
    source: SRC,
    'source-layer': 'building',
    minzoom: 13,
    filter: ['!', ['has', 'hide_3d']] as unknown as ExpressionSpecification,
    paint: {
      'fill-extrusion-color': [
        'interpolate',
        ['linear'],
        ['coalesce', ['get', 'render_height'], 0],
        0, C.building,
        30, C.buildingHi,
      ] as unknown as ExpressionSpecification,
      // the city rises as the camera descends onto West Hills
      'fill-extrusion-height': lerp(13, 0, 13.9, ['coalesce', ['get', 'render_height'], 0] as unknown as ExpressionSpecification),
      'fill-extrusion-base': lerp(13, 0, 13.9, ['coalesce', ['get', 'render_min_height'], 0] as unknown as ExpressionSpecification),
      'fill-extrusion-opacity': lerp(13, 0, 13.6, 0.92),
      'fill-extrusion-vertical-gradient': true,
    },
  },
];

type Base = Partial<StyleSpecification> & { sources?: Record<string, { type?: string; url?: string; tiles?: string[] }> };

async function fetchBase(signal?: AbortSignal): Promise<Base | null> {
  for (const url of BASES) {
    try {
      const res = await fetch(url, { signal, credentials: 'omit' });
      if (res.ok) return (await res.json()) as Base;
    } catch (err) {
      if ((err as Error)?.name === 'AbortError') throw err;
    }
  }
  return null;
}

export function restyle(base: Base | null): StyleSpecification {
  const vector = Object.values(base?.sources ?? {}).find((s) => s?.type === 'vector' && (s.url || s.tiles));
  return {
    version: 8,
    name: 'Level Up — Valley at night',
    // kept from the base (and valid) even though no layer draws text or icons
    glyphs: (base?.glyphs as string) || `${OFM}/fonts/{fontstack}/{range}.pbf`,
    sprite: (base?.sprite as string) || `${OFM}/sprites/ofm_f384/ofm`,
    sources: {
      [SRC]: {
        type: 'vector',
        ...(vector?.url ? { url: vector.url } : vector?.tiles ? { tiles: vector.tiles } : { url: `${OFM}/planet` }),
        attribution: ATTRIBUTION,
      },
    },
    // warm, low light from the south-west: walls facing the valley catch it softly
    light: { anchor: 'map', color: '#f3e8d8', intensity: 0.38, position: [1.2, 215, 35] },
    layers: LAYERS,
  };
}

export async function loadStyle(signal?: AbortSignal): Promise<StyleSpecification> {
  return restyle(await fetchBase(signal));
}
