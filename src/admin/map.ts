/**
 * The panel's maps, in the homepage's "Where we build" style (components/area/style.ts):
 *  - placeMap: one project's pin. Drag it, or tap the map to drop it there; the parent hears
 *    every move and names the place (reverse geocoding).
 *  - overviewMap: every project as a pin (published orange, drafts hollow).
 * MapLibre (~900 KB) loads only when a map opens.
 */
import type { Map as MLMap, Marker, LngLatBoundsLike } from 'maplibre-gl';

export const OFFICE = { lat: 34.1973, lng: -118.6443 }; // West Hills (src/data/site.ts)

type Lib = typeof import('maplibre-gl');
let lib: Promise<Lib> | null = null;
let style: Promise<import('maplibre-gl').StyleSpecification> | null = null;

function load(): Promise<Lib> {
  if (!lib) {
    lib = (async () => {
      const [m, worker, css] = await Promise.all([
        import('maplibre-gl'),
        import('maplibre-gl/dist/maplibre-gl-worker.mjs?url'),
        import('maplibre-gl/dist/maplibre-gl.css?url'),
      ]);
      m.setWorkerUrl(worker.default);
      await new Promise<void>((resolve) => {
        const link = document.createElement('link');
        link.rel = 'stylesheet';
        link.href = css.default;
        link.onload = link.onerror = () => resolve();
        document.head.appendChild(link);
      });
      return m;
    })();
    lib.catch(() => (lib = null));
  }
  if (!style) {
    style = import('../components/area/style').then((s) => s.loadStyle());
    style.catch(() => (style = null));
  }
  return lib;
}

/** MapLibre opens the compact credits on load; keep them folded behind their (i) button. */
function foldCredits(map: MLMap, holder: HTMLElement) {
  const fold = () => holder.querySelector('.maplibregl-ctrl-attrib')?.classList.remove('maplibregl-compact-show');
  fold();
  map.once('load', fold);
  map.once('idle', fold);
}

function pinEl(kind: 'edit' | 'live' | 'draft') {
  const el = document.createElement('div');
  el.className = 'pin pin--' + kind;
  el.innerHTML = '<span class="pin__halo"></span><span class="pin__ring"></span><span class="pin__dot"></span>';
  return el;
}

export type PlaceMap = {
  set(lat: number, lng: number, fly?: boolean): void;
  get(): { lat: number; lng: number } | null;
  resize(): void;
  destroy(): void;
};

export async function placeMap(
  holder: HTMLElement,
  start: { lat: number; lng: number } | null,
  onMove: (lat: number, lng: number) => void,
): Promise<PlaceMap> {
  const m = await load();
  const map: MLMap = new m.Map({
    container: holder,
    style: await style!,
    center: start ? [start.lng, start.lat] : [OFFICE.lng, OFFICE.lat],
    zoom: start ? 16 : 10.2,
    pitch: start ? 45 : 0,
    attributionControl: { compact: true },
    dragRotate: false,
    pitchWithRotate: false,
  });
  map.touchZoomRotate.disableRotation();
  map.addControl(new m.NavigationControl({ showCompass: false }), 'top-right');
  foldCredits(map, holder);

  let marker: Marker | null = null;
  const place = (lat: number, lng: number) => {
    if (!marker) {
      marker = new m.Marker({ element: pinEl('edit'), draggable: true }).setLngLat([lng, lat]).addTo(map);
      marker.on('dragstart', () => holder.classList.add('is-dragging'));
      marker.on('dragend', () => {
        holder.classList.remove('is-dragging');
        const p = marker!.getLngLat();
        onMove(p.lat, p.lng);
        navigator.vibrate?.(8);
      });
    } else marker.setLngLat([lng, lat]);
  };
  if (start) place(start.lat, start.lng);

  // a tap drops (or moves) the pin; a drag pans as usual
  map.on('click', (e) => {
    place(e.lngLat.lat, e.lngLat.lng);
    onMove(e.lngLat.lat, e.lngLat.lng);
    navigator.vibrate?.(8);
  });

  return {
    set(lat, lng, fly = true) {
      place(lat, lng);
      const to = { center: [lng, lat] as [number, number], zoom: Math.max(map.getZoom(), 16.2), pitch: 45 };
      if (fly && !matchMedia('(prefers-reduced-motion: reduce)').matches) map.flyTo({ ...to, duration: 1600, curve: 1.5 });
      else map.jumpTo(to);
    },
    get() {
      if (!marker) return null;
      const p = marker.getLngLat();
      return { lat: p.lat, lng: p.lng };
    },
    resize: () => map.resize(),
    destroy: () => map.remove(),
  };
}

export type Dot = { id: string; lat: number; lng: number; live: boolean; label: string };

export async function overviewMap(holder: HTMLElement, dots: Dot[], onPick: (id: string) => void) {
  const m = await load();
  const map: MLMap = new m.Map({
    container: holder,
    style: await style!,
    center: [OFFICE.lng, OFFICE.lat],
    zoom: 9.4,
    attributionControl: { compact: true },
    dragRotate: false,
    pitchWithRotate: false,
    cooperativeGestures: false,
  });
  map.touchZoomRotate.disableRotation();
  foldCredits(map, holder);
  const pins = new Map<string, HTMLElement>();
  for (const d of dots) {
    const el = pinEl(d.live ? 'live' : 'draft');
    el.setAttribute('role', 'button');
    el.setAttribute('aria-label', d.label);
    el.tabIndex = 0;
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      onPick(d.id);
    });
    pins.set(d.id, el);
    new m.Marker({ element: el }).setLngLat([d.lng, d.lat]).addTo(map);
  }
  const bounds = new m.LngLatBounds();
  dots.forEach((d) => bounds.extend([d.lng, d.lat]));
  const overview = (duration: number) => {
    if (dots.length) map.fitBounds(bounds as LngLatBoundsLike, { padding: 56, maxZoom: 13, pitch: 0, bearing: 0, duration });
  };
  overview(0);

  const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  let current = '';
  // a small, steady turn per project, so each arrival frames the street a little differently
  const bearingOf = (id: string) => ((id.charCodeAt(0) * 7 + id.charCodeAt(1) * 3) % 50) - 25;

  return {
    /** Fly from wherever the camera is to this project: up, across the valley, down at a tilt. */
    focus(id: string | null) {
      if (current) pins.get(current)?.classList.remove('is-active');
      current = id || '';
      const d = id ? dots.find((x) => x.id === id) : null;
      if (!d) return overview(still() ? 0 : 1400);
      pins.get(d.id)?.classList.add('is-active');
      const to = { center: [d.lng, d.lat] as [number, number], zoom: 16.4, pitch: 58, bearing: bearingOf(d.id) };
      if (still()) map.jumpTo(to);
      else map.flyTo({ ...to, speed: 0.9, curve: 1.6, essential: false });
    },
    overview: () => overview(still() ? 0 : 1400),
    destroy: () => map.remove(),
    resize: () => map.resize(),
  };
}
