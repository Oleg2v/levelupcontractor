/** A label-free daytime basemap. All vector tiles and their attribution come from OpenFreeMap. */
import type { StyleSpecification } from 'maplibre-gl';

export const dayStyle: StyleSpecification = {
  version: 8,
  sources: { valley: {
    type: 'vector', url: 'https://tiles.openfreemap.org/planet',
    attribution: '<a href="https://openfreemap.org/">OpenFreeMap</a> · <a href="https://openmaptiles.org/">OpenMapTiles</a> · <a href="https://www.openstreetmap.org/copyright">© OpenStreetMap contributors</a>',
  } },
  layers: [
    { id: 'paper', type: 'background', paint: { 'background-color': '#e9e5da' } },
    { id: 'hills', type: 'fill', source: 'valley', 'source-layer': 'landcover', paint: { 'fill-color': '#c8cfb9', 'fill-opacity': .72 } },
    { id: 'water', type: 'fill', source: 'valley', 'source-layer': 'water', paint: { 'fill-color': '#b5c7c8' } },
    { id: 'road-edge', type: 'line', source: 'valley', 'source-layer': 'transportation', paint: {
      'line-color': '#c8c5bb', 'line-width': ['interpolate', ['exponential', 1.4], ['zoom'], 9, .65, 14, 3, 19, 26],
    } },
    { id: 'roads', type: 'line', source: 'valley', 'source-layer': 'transportation', paint: {
      'line-color': '#faf8f2', 'line-width': ['interpolate', ['exponential', 1.4], ['zoom'], 9, .35, 14, 2, 19, 24],
    } },
    { id: 'footprints', type: 'fill', source: 'valley', 'source-layer': 'building', minzoom: 14,
      paint: { 'fill-color': '#d1cbc0', 'fill-outline-color': '#bdb9ae' } },
  ],
};
