/** Fly while County requests run, then synchronize both ground planes before dissolving the map. */
import { Map as ValleyMap, MercatorCoordinate, setWorkerUrl } from 'maplibre-gl';
import worker from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import 'maplibre-gl/dist/maplibre-gl.css';
import './map.css';
import overview from '../../assets/lot/valley.webp?url';
import { dayStyle } from './map-style';
import type { Match } from './county';
import type { LotData, Pt } from './data';
import type { LotStage } from './scene/stage';

setWorkerUrl(worker);
const FOOT = 1200 / 3937;
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** The local grid's meridian convergence is small, but visible on narrow side yards. */
function mapPoint(point: Pt, anchor: MercatorCoordinate, scale: number, gamma: number) {
  const c = Math.cos(gamma), s = Math.sin(gamma);
  return new MercatorCoordinate(
    anchor.x + scale * (point[0] * c + point[1] * s),
    anchor.y + scale * (point[0] * s - point[1] * c),
  ).toLngLat();
}

export function fly(host: HTMLElement, match: Match, signal: AbortSignal) {
  if (reduced() || signal.aborted) return null;
  // This georeferenced print of OpenFreeMap sits under the live tiles. Its bounds
  // are projected on every move, so even a cold tile cache can start the flight immediately.
  const print = new Image();
  print.className = 'lot-map-print'; print.alt = ''; print.src = overview;
  host.append(print);
  const map = new ValleyMap({
    container: host, style: dayStyle, center: [-118.47, 34.205], zoom: 10.2,
    pitch: 0, bearing: 0, interactive: false, attributionControl: {compact: true},
    canvasContextAttributes: {antialias: true},
  });
  const canvas = map.getCanvas();
  canvas.style.opacity = '0';
  const positionPrint = () => {
    const nw = map.project([-118.98,34.51]), se = map.project([-118.00,33.94]);
    print.style.width = (se.x - nw.x) + 'px'; print.style.height = (se.y - nw.y) + 'px';
    print.style.transform = 'translate3d(' + nw.x + 'px,' + nw.y + 'px,0)';
  };
  positionPrint();
  map.on('move', positionPrint);
  map.on('render', () => {
    if (canvas.style.opacity !== '1' && map.isSourceLoaded('valley') && map.queryRenderedFeatures({layers:['roads','hills','water','footprints']}).length) {
      canvas.style.opacity = '1';
    }
  });
  let disposed = false;
  const dispose = () => {
    if (disposed) return;
    disposed = true;
    map.remove(); print.remove();
    host.style.opacity = '';
    signal.removeEventListener('abort', dispose);
  };
  signal.addEventListener('abort', dispose, {once: true});
  const travel = (target: {center: [number, number]; zoom: number; duration: number}, flight: boolean) =>
    new Promise<void>((resolve) => {
      if (signal.aborted) return resolve();
      const finish = () => { signal.removeEventListener('abort', finish); resolve(); };
      signal.addEventListener('abort', finish, {once: true});
      map.once('moveend', finish);
      if (flight) map.flyTo({...target, curve: 1.25, essential: false});
      else map.easeTo(target);
    });
  const arrived = travel({center: [match.lon, match.lat], zoom: 18.1, duration: 2150}, true);
  host.addEventListener('pointerdown', () => map.stop(), {once:true, signal});
  return { arrived, dispose, async match(stage: LotStage, data: LotData) {
    if (!data.location || disposed) return;
    const {lat, lon} = data.location;
    const anchor = MercatorCoordinate.fromLngLat([lon, lat]);
    const units = anchor.meterInMercatorCoordinateUnits() * FOOT;
    const width = Math.max(...data.lot.rings[0].map(p => Math.hypot(...p))) * 2;
    const pixels = Math.min(host.clientWidth, host.clientHeight) * .7;
    const zoom = Math.min(21, Math.log2(pixels / (512 * units * width)));
    await travel({center: [lon, lat], zoom, duration: 390}, false);
    if (disposed) return;
    const gamma = .570 * (lon + 118);
    const coordinates = data.lot.rings.map(ring => ring.map(p => mapPoint(p, anchor, units, gamma * Math.PI/180).toArray()));
    if (map.isStyleLoaded()) {
      map.addSource('record', {type:'geojson', data:{type:'Feature',properties:{},geometry:{type:'Polygon',coordinates}}});
      map.addLayer({id:'lot-outline',type:'line',source:'record',paint:{'line-color':'#ff6e00','line-width':1.8}});
    }
    map.resize();
    stage.matchMap(1 / (units * 512 * 2 ** map.getZoom()), map.getBearing(), map.getVerticalFieldOfView(), gamma);
    // Measure the actual rendered transforms, including viewport origin and both camera projections.
    const mapRect = host.getBoundingClientRect(), modelRect = stage.host.getBoundingClientRect();
    const errors = data.lot.rings[0].map(p => {
      const a = map.project(mapPoint(p, anchor, units, gamma * Math.PI/180)), b = stage.project(...p);
      return Math.hypot(mapRect.left + a.x - modelRect.left - b.x, mapRect.top + a.y - modelRect.top - b.y);
    });
    host.dataset.handoffPx = Math.max(...errors).toFixed(3);
    const fade = host.animate([{opacity:1},{opacity:0}], {duration:400, fill:'forwards'});
    try { await fade.finished; } finally { dispose(); fade.cancel(); }
    if (!signal.aborted) stage.view('orbit');
  }};
}
