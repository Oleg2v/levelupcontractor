/** Fly while County requests run, then synchronize both ground planes before dissolving the map. */
import { Map as ValleyMap, MercatorCoordinate, setWorkerUrl } from 'maplibre-gl';
import worker from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import mapCss from 'maplibre-gl/dist/maplibre-gl.css?url';
import overview from '../../assets/lot/valley.webp?url';
import { dayStyle } from './map-style';
import type { Match } from './county';
import type { LotData, Pt, Ring } from './data';
import type { LotStage } from './scene/stage';

setWorkerUrl(worker);
export function warmOverview() {
  const image = new Image();
  image.src = overview;
}
const FOOT = 1200 / 3937;
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const valleyCenter: [number, number] = [-118.47, 34.205];
const printNW: [number, number] = [-118.98, 34.51];
const printSE: [number, number] = [-118.00, 33.94];

function overviewZoom(width: number, height: number, focusX: number, focusY: number) {
  // MapLibre keeps the center in the unpadded drawing area. The atlas must
  // also cover the part of the map behind the inspector on the right or below.
  const center = MercatorCoordinate.fromLngLat(valleyCenter);
  const nw = MercatorCoordinate.fromLngLat(printNW), se = MercatorCoordinate.fromLngLat(printSE);
  const worldPixels = Math.max(
    (focusX + 2) / (center.x - nw.x), (width - focusX + 2) / (se.x - center.x),
    (focusY + 2) / (center.y - nw.y), (height - focusY + 2) / (se.y - center.y),
  );
  return Math.max(10.2, Math.log2(worldPixels / 512));
}

/** The local grid's meridian convergence is small, but visible on narrow side yards. */
function mapPoint(point: Pt, anchor: MercatorCoordinate, scale: number, gamma: number) {
  const c = Math.cos(gamma), s = Math.sin(gamma);
  return new MercatorCoordinate(
    anchor.x + scale * (point[0] * c + point[1] * s),
    anchor.y + scale * (point[0] * s - point[1] * c),
  ).toLngLat();
}

/** A second, local drawing is available as soon as the County answers. It supplies the
 * street-level detail when a tile is slow, and the measured orange line at the handoff. */
function blockInk(data: LotData, map: ValleyMap, host: HTMLElement) {
  const {lat,lon} = data.location!;
  const origin = MercatorCoordinate.fromLngLat([lon,lat]);
  const unit = origin.meterInMercatorCoordinateUnits()*FOOT;
  const gamma = .570*(lon+118)*Math.PI/180;
  const ink = document.createElement('canvas');
  ink.className = 'lot-map-ink';
  host.append(ink);
  const ctx = ink.getContext('2d')!;
  function path(rings: Ring[]) {
    const p = new Path2D();
    for (const ring of rings) {
      if (ring.length < 3) continue;
      p.moveTo(...ring[0]);
      for (let i=1; i<ring.length; i++) p.lineTo(...ring[i]);
      p.closePath();
    }
    return p;
  }
  const lots = path(data.neighbors), subject = path(data.lot.rings);
  const masses = path(data.buildings.flatMap(b => [b.ring,...(b.holes ?? [])]));
  function draw() {
    const w=host.clientWidth,h=host.clientHeight,ratio=Math.min(devicePixelRatio,2);
    if (ink.width !== Math.round(w*ratio) || ink.height !== Math.round(h*ratio)) {
      ink.width = Math.round(w*ratio); ink.height = Math.round(h*ratio);
    }
    ctx.resetTransform(); ctx.clearRect(0,0,ink.width,ink.height);
    const alpha = Math.min(1,Math.max(0,(map.getZoom()-14.5)/2));
    if (!alpha) return;
    const p=map.project([lon,lat]), k=512*2**map.getZoom()*unit, c=Math.cos(gamma)*k, s=Math.sin(gamma)*k;
    ctx.scale(ratio,ratio); ctx.transform(c,s,s,-c,p.x,p.y);
    ctx.globalAlpha=alpha; ctx.fillStyle='#eeeae0';ctx.fill(lots,'evenodd');
    ctx.strokeStyle='#aca99d';ctx.lineWidth=.7/k;ctx.stroke(lots);
    ctx.fillStyle='#f0dcc9';ctx.fill(subject,'evenodd');
    ctx.fillStyle='#c8c2b7';ctx.fill(masses,'evenodd');
    ctx.strokeStyle='#e86a18';ctx.lineWidth=1.8/k;ctx.stroke(subject);
  }
  map.on('move',draw); map.on('resize',draw);draw();
  return () => { map.off('move',draw);map.off('resize',draw);ink.remove(); };
}

export function fly(host: HTMLElement, match: Match, signal: AbortSignal) {
  if (!document.querySelector('link[data-lot-map-css]')) {
    const link = document.createElement('link');
    link.rel = 'stylesheet'; link.href = mapCss; link.dataset.lotMapCss = '';
    document.head.append(link);
  }
  if (reduced() || signal.aborted) return null;
  // This georeferenced print of OpenFreeMap sits under the live tiles. Its bounds
  // are projected on every move, so even a cold tile cache can start the flight immediately.
  const print = new Image();
  print.className = 'lot-map-print'; print.alt = ''; print.src = overview;
  host.append(print);
  const map = new ValleyMap({
    container: host, style: dayStyle, center: valleyCenter, zoom: 10.2,
    pitch: 0, bearing: 0, interactive: false, attributionControl: {compact: true},
    canvasContextAttributes: {antialias: true},
  });
  let atOverview = true;
  const alignViewport = () => {
    const drawing = host.parentElement!;
    const right = Math.max(0, host.clientWidth - drawing.clientWidth);
    const bottom = Math.max(0, host.clientHeight - drawing.clientHeight);
    const padding = {left:0,top:0,right,bottom};
    if (atOverview) {
      const zoom = overviewZoom(host.clientWidth, host.clientHeight,
        (host.clientWidth-right)/2, (host.clientHeight-bottom)/2);
      map.jumpTo({center: valleyCenter, zoom, padding});
    } else map.setPadding(padding);
  };
  alignViewport();
  map.on('resize',alignViewport);
  const canvas = map.getCanvas();
  canvas.style.opacity = '0';
  const positionPrint = () => {
    const nw = map.project(printNW), se = map.project(printSE);
    print.style.width = (se.x - nw.x) + 'px'; print.style.height = (se.y - nw.y) + 'px';
    print.style.transform = 'translate3d(' + nw.x + 'px,' + nw.y + 'px,0)';
  };
  positionPrint();
  map.on('move', positionPrint);
  map.on('render', () => {
    if (canvas.style.opacity !== '1' && map.getLayer('roads') && map.isSourceLoaded('valley') && map.queryRenderedFeatures({layers:['roads','hills','water','footprints']}).length) {
      canvas.style.opacity = '1';
    }
  });
  let disposed = false;
  let erase: (() => void) | undefined;
  const dispose = () => {
    if (disposed) return;
    disposed = true;
    erase?.(); map.remove(); print.remove();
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
  // Paint the local map print before the first flyTo frame. A slow or missing image
  // yields to the live basemap; parcel requests are already running independently.
  const firstPaint = Promise.race([
    print.decode().catch(() => {}),
    new Promise<void>(resolve => window.setTimeout(resolve, 180)),
  ]).then(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
  const arrived = firstPaint.then(() => {
    atOverview = false;
    return travel({center: [match.lon, match.lat], zoom: 16.3, duration: 1950}, true);
  });
  host.addEventListener('pointerdown', () => map.stop(), {once:true, signal});
  return { arrived, dispose, records(data: LotData) {
    if (!disposed && data.location) { erase?.(); erase = blockInk(data,map,host); }
  }, async match(stage: LotStage, data: LotData) {
    if (!data.location || disposed) return;
    const {lat, lon} = data.location;
    const anchor = MercatorCoordinate.fromLngLat([lon, lat]);
    const units = anchor.meterInMercatorCoordinateUnits() * FOOT;
    const width = Math.max(...data.lot.rings[0].map(p => Math.hypot(...p))) * 2;
    const pixels = Math.min(stage.host.clientWidth, stage.host.clientHeight) * .7;
    const zoom = Math.min(21, Math.log2(pixels / (512 * units * width)));
    await travel({center: [lon, lat], zoom, duration: 390}, false);
    if (disposed) return;
    const gamma = .570 * (lon + 118);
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
