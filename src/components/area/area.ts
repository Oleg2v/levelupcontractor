/**
 * Service area — lazily loaded when the section approaches (see Area.astro).
 * MapLibre GL + OpenFreeMap vector tiles, restyled; camera scrubbed by scroll.
 *
 * Scroll mapping (track = stage height + run):
 *   stage rising into view → u ∈ [-1, 0)  approach, pins appear staggered
 *   stage pinned (sticky)  → u ∈ [0, 1]   fly-over to the West Hills office
 * Scroll sets a target; gsap.quickTo (site curve, DUR.micro) eases `u` toward it and
 * every eased step does one map.jumpTo + synchronous redraw (markers never lag a frame).
 * Nothing moves unless the page scrolls. The map itself is non-interactive.
 */
import { Map as MLMap, setWorkerUrl } from 'maplibre-gl';
// MapLibre's stylesheet (~70 KB) loads with the map, never with the page (it used to be inlined
// into every page view). The section's own styling lives in area.css.
import mapCssUrl from 'maplibre-gl/dist/maplibre-gl.css?url';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import { gsap, ScrollTrigger, EASE, DUR, reducedMotion, isDesktop } from '../../scripts/motion';
import { loadStyle } from './style';
import { buildRoute, staticCamera, clamp, smoothstep, type Env, type Pad, type Route, type Cam } from './path';
import { createPins, type PinData, type Box } from './pins';
import { areas, company } from '../../data/site';
import { idle } from '../../scripts/lazy';

setWorkerUrl(workerUrl);

let mapCss: Promise<void> | null = null;
/** Adds MapLibre's stylesheet once; resolves when it has applied (or failed: the map still runs). */
function loadMapCss(): Promise<void> {
  return (mapCss ??= new Promise((resolve) => {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = mapCssUrl;
    link.onload = link.onerror = () => resolve();
    document.head.appendChild(link);
  }));
}

type HudState = { key: string; eyebrow: string; name: string; meta: string };

const fmt = (lat: number, lng: number) =>
  `${Math.abs(lat).toFixed(2)}° ${lat >= 0 ? 'N' : 'S'} · ${Math.abs(lng).toFixed(2)}° ${lng >= 0 ? 'E' : 'W'}`;

// The office pin sits on the actual address; the other pins on approximate area centers.
const PINS: PinData[] = areas.map((a) =>
  'home' in a && a.home ? { name: a.name, lng: company.geo.lng, lat: company.geo.lat, home: true } : { name: a.name, lng: a.lng, lat: a.lat },
);

function prefetchLanding(map: MLMap | null, at: { lng: number; lat: number }) {
  const tpl = (map?.getSource('omt') as { tiles?: string[] } | undefined)?.tiles?.[0];
  if (!tpl) return;
  for (const z of [13, 14]) {
    const n = 2 ** z;
    const x = Math.floor(((at.lng + 180) / 360) * n);
    const r = (at.lat * Math.PI) / 180;
    const y = Math.floor(((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * n);
    for (let dx = -1; dx <= 1; dx++)
      for (let dy = -1; dy <= 1; dy++) {
        const url = tpl.replace('{z}', String(z)).replace('{x}', String(x + dx)).replace('{y}', String(y + dy));
        fetch(url, { mode: 'cors', credentials: 'same-origin', priority: 'low' } as RequestInit).catch(() => {});
      }
  }
}

export function mountArea(section: HTMLElement) {
  const data = { pins: PINS, address: company.address.street };
  const q = <T extends HTMLElement>(s: string) => section.querySelector(s) as T;
  const track = q<HTMLElement>('.area__track');
  const stage = q<HTMLElement>('.area__stage');
  const holder = q<HTMLElement>('.area__canvas');
  const head = q<HTMLElement>('.area__head');
  const veil = q<HTMLElement>('.area__veil');
  const hud = q<HTMLElement>('.area__hud');
  const eyebrow = q<HTMLElement>('[data-hud="eyebrow"]');
  const meta = q<HTMLElement>('[data-hud="meta"]');
  const names = Array.from(section.querySelectorAll<HTMLElement>('[data-hud="name"] > span'));
  const fill = q<HTMLElement>('.area__hud-fill');
  const knob = q<HTMLElement>('.area__hud-knob');
  const ticks = q<HTMLElement>('.area__hud-ticks');
  const probe = q<HTMLElement>('.area__probe');
  const attribSlot = q<HTMLElement>('.area__attrib');
  if (!track || !stage || !holder) return;
  if (names[1]) gsap.set(names[1], { yPercent: 100, opacity: 0 });

  const still = reducedMotion();
  const home = data.pins.find((p) => p.home) ?? data.pins[0];
  if (still) section.classList.add('is-still');

  /* ── Geometry ─────────────────────────────────────────────────────────────── */
  let env: Env;
  let route: Route | null = null;
  // layout boxes in stage coordinates, read from offsets (immune to our own transforms)
  const boxOf = (el: HTMLElement | null): Box | null => {
    if (!el) return null;
    let x = 0, y = 0;
    for (let n: HTMLElement | null = el; n && n !== stage; n = n.offsetParent as HTMLElement | null) {
      x += n.offsetLeft;
      y += n.offsetTop;
    }
    return { x, y, w: el.offsetWidth, h: el.offsetHeight };
  };
  let headBox: Box | null = null;
  let hudBox: Box | null = null;
  const measure = (): Env => {
    const w = holder.clientWidth || window.innerWidth;
    const h = holder.clientHeight || window.innerHeight;
    const desktop = isDesktop();
    // iOS: the stage is 100lvh; the part below 100svh can sit under the toolbar
    const hidden = Math.max(0, h - (probe?.offsetHeight || h));
    headBox = boxOf(head);
    hudBox = still ? null : boxOf(hud);
    const headBottom = headBox ? headBox.y + headBox.h : h * 0.3;
    const hudTop = hudBox ? hudBox.y : h - hidden - 24;
    let padOverview: Pad, padFlight: Pad;
    if (desktop) {
      // overview framed to the right of the heading; the flight takes the full frame
      const left = headBox ? headBox.x + headBox.w + 48 : w * 0.42;
      padOverview = { top: 96, right: 72, bottom: Math.max(96, h - hudTop + 24), left };
      padFlight = { top: 110, right: 64, bottom: Math.max(110, h - hudTop + 8), left: 64 };
    } else {
      padOverview = { top: headBottom + 28, right: 30, bottom: h - hudTop + 22, left: 30 };
      padFlight = { top: 84, right: 20, bottom: h - hudTop + 12, left: 20 };
    }
    // short screens (landscape phones): keep at least 40% of the height for the map
    for (const p of [padOverview, padFlight]) {
      const over = p.top + p.bottom - h * 0.6;
      if (over > 0) {
        const k = (p.top + p.bottom - over) / (p.top + p.bottom);
        p.top *= k;
        p.bottom *= k;
      }
    }
    return { w, h, desktop, padOverview, padFlight };
  };

  /* ── Timeline ─────────────────────────────────────────────────────────────── */
  // u is read from the track's document position (cached on refresh) and the scroll offset:
  // no layout reads per scroll event, and u = 0 is exactly the frame the stage pins, even
  // after the iOS toolbar changes innerHeight (ScrollTrigger ignores mobile resizes).
  const state = { u: -1 };
  let target = -1;
  let trackTop = 0;
  let runPx = 1;
  const geometry = () => {
    trackTop = track.getBoundingClientRect().top + window.scrollY;
    runPx = Math.max(1, track.offsetHeight - stage.offsetHeight);
  };
  const timeline = (scroll: number) => {
    const top = trackTop - scroll;
    return top > 0 ? Math.max(-1, -top / window.innerHeight) : clamp(-top / runPx);
  };

  /* ── HUD ──────────────────────────────────────────────────────────────────── */
  let hudKey = 'overview';
  let nameIdx = 0;
  const overview: HudState = { key: 'overview', eyebrow: 'Service area', name: 'San Fernando Valley', meta: '& nearby cities' };
  const swapText = (el: HTMLElement | null, text: string) => {
    if (!el || el.textContent === text) return;
    el.textContent = text;
    if (!still) gsap.fromTo(el, { opacity: 0, y: 6 }, { opacity: 1, y: 0, duration: DUR.ui, ease: EASE, overwrite: true });
  };
  const setHud = (s: HudState) => {
    if (s.key === hudKey) return;
    hudKey = s.key;
    swapText(eyebrow, s.eyebrow);
    swapText(meta, s.meta);
    if (names.length < 2) return;
    const out = names[nameIdx], inn = names[1 - nameIdx];
    inn.textContent = s.name;
    nameIdx = 1 - nameIdx;
    if (still) {
      gsap.set(out, { yPercent: -100, opacity: 0 });
      gsap.set(inn, { yPercent: 0, opacity: 1 });
      return;
    }
    gsap.to(out, { yPercent: -100, opacity: 0, duration: DUR.ui, ease: EASE, overwrite: true });
    gsap.fromTo(inn, { yPercent: 100, opacity: 0 }, { yPercent: 0, opacity: 1, duration: DUR.ui, ease: EASE, overwrite: true });
  };
  const hudFor = (u: number, active: string | null): HudState => {
    if (u < 0.03 || !active) return overview;
    if (active === home.name) return { key: active, eyebrow: 'Our office', name: home.name, meta: data.address };
    const pin = data.pins.find((p) => p.name === active)!;
    return { key: active, eyebrow: 'Flying over', name: active, meta: fmt(pin.lat, pin.lng) };
  };
  const drawTicks = () => {
    if (!ticks || !route) return;
    ticks.replaceChildren(
      ...route.stops.map((s) => {
        const t = document.createElement('span');
        t.style.left = `${(s.u * 100).toFixed(2)}%`;
        return t;
      }),
    );
  };

  /* ── Map ──────────────────────────────────────────────────────────────────── */
  let map: MLMap | null = null;
  let pins: ReturnType<typeof createPins> | null = null;
  let ready = false;
  let lastU = NaN;

  const cameraAt = (u: number): Cam => (still || !route ? staticCamera(env) : route.at(u));

  function render(u: number, force = false) {
    if (!force && Math.abs(u - lastU) < 1e-5) return;
    lastU = u;
    const k = clamp(u);
    // progress line + heading hand-off (pure transform/opacity)
    if (fill) fill.style.transform = `scaleX(${k.toFixed(4)})`;
    if (knob) knob.style.transform = `translateX(${(k * 100).toFixed(3)}%)`;
    const fade = still ? 0 : smoothstep(0.02, 0.16, u);
    if (head) {
      head.style.opacity = fade ? (1 - fade).toFixed(3) : '';
      head.style.transform = fade ? `translate3d(0, ${(-28 * fade).toFixed(2)}px, 0)` : '';
    }
    if (veil) veil.style.opacity = fade ? (1 - fade).toFixed(3) : '';
    if (!map || !ready) {
      if (u < 0.03) setHud(overview);
      return;
    }
    const cam = cameraAt(u);
    map.jumpTo({ center: [cam.lng, cam.lat], zoom: cam.zoom, pitch: cam.pitch, bearing: cam.bearing, padding: cam.pad });
    map.redraw(); // paint now, in the same frame the markers moved
    if (!pins) return;
    const avoid: Box[] = [];
    if (headBox && fade < 0.6) avoid.push(headBox);
    if (hudBox) avoid.push(hudBox);
    let fallback: string | null = null;
    for (const s of route?.stops ?? []) if (u >= s.u - 0.01) fallback = s.name;
    const active = pins.layout({
      u: still ? 1 : u,
      zoom: cam.zoom,
      w: env.w,
      h: env.h,
      pad: cam.pad,
      flying: !still && u >= 0.07,
      overview: still || u < 0.07,
      fallback,
      avoid,
    });
    if (!still) setHud(hudFor(u, active));
  }

  const uTo = gsap.quickTo(state, 'u', { duration: DUR.micro, ease: EASE, onUpdate: () => render(state.u) });

  env = measure();
  route = still ? null : buildRoute(env, home);
  drawTicks();

  let trigger: ScrollTrigger | null = null;
  if (!still) {
    geometry();
    trigger = ScrollTrigger.create({
      trigger: track,
      start: 'top bottom',
      end: () => `+=${window.innerHeight + Math.max(1, track.offsetHeight - stage.offsetHeight)}`,
      refreshPriority: -1,
      onUpdate: (self) => {
        target = timeline(self.scroll());
        uTo(target);
      },
      onRefresh: (self) => {
        geometry();
        env = measure();
        route = buildRoute(env, home);
        drawTicks();
        pins?.measure();
        target = timeline(self.scroll());
        uTo(target, target);
        render(target, true);
      },
    });
    target = timeline(trigger.scroll());
    uTo(target, target);
  } else {
    // static overview: re-frame when the viewport changes
    ScrollTrigger.addEventListener('refresh', () => {
      env = measure();
      pins?.measure();
      render(1, true);
    });
  }
  render(still ? 1 : target, true);

  // pause the CSS breathing while the section is off-screen
  const live = new IntersectionObserver(([e]) => section.classList.toggle('is-live', e.isIntersecting), { rootMargin: '10% 0px' });
  live.observe(track);

  const controller = new AbortController();
  const fail = () => {
    // keep the designed placeholder; drop the scroll runway unless the stage is already pinned
    // (collapsing below the stage moves nothing on screen)
    section.classList.add('is-fallback');
    if (track.getBoundingClientRect().top >= 0) {
      section.classList.add('is-still');
      trigger?.kill();
      ScrollTrigger.refresh();
    }
  };

  const css = loadMapCss();
  (async () => {
    let style;
    try {
      style = await loadStyle(controller.signal);
    } catch {
      return fail();
    }
    await css;
    const cam = cameraAt(state.u);
    try {
      map = new MLMap({
        container: holder,
        style,
        center: [cam.lng, cam.lat],
        zoom: cam.zoom,
        pitch: cam.pitch,
        bearing: cam.bearing,
        interactive: false,
        attributionControl: { compact: true },
        pixelRatio: Math.min(window.devicePixelRatio || 1, 2),
        fadeDuration: 0,
        minZoom: 6,
        maxZoom: 15.5,
        maxPitch: 60,
        renderWorldCopies: false,
        cancelPendingTileRequestsWhileZooming: false,
        refreshExpiredTiles: false,
        validateStyle: import.meta.env.DEV,
        canvasContextAttributes: { antialias: (window.devicePixelRatio || 1) < 2, powerPreference: 'default' },
      });
    } catch {
      return fail();
    }
    map.jumpTo({ padding: cam.pad });
    // the attribution lives in the overlay, above the shade, aligned with the HUD
    const attrib = holder.querySelector('.maplibregl-ctrl-attrib');
    if (attrib && attribSlot) attribSlot.appendChild(attrib);
    map.getCanvasContainer().setAttribute('aria-hidden', 'true');
    map.getCanvas().setAttribute('tabindex', '-1');
    // tile hiccups are expected on flaky networks; MapLibre retries — keep the console clean
    map.on('error', () => {});
    if (import.meta.env.DEV) (window as unknown as { __areaMap?: MLMap }).__areaMap = map; // QA hook (dev only)
    map.once('load', () => {
      if (!map) return;
      pins = createPins(map, data.pins, { revealFrom: -0.5, revealTo: -0.06 });
      ready = true;
      render(still ? 1 : state.u, true);
      section.classList.add('is-ready');
      // once the overview has settled, warm the HTTP cache with the landing tiles so the
      // descent onto West Hills never waits on the network (≈ a dozen small tiles)
      if (!still) map.once('idle', () => idle(4000).then(() => prefetchLanding(map, home)));
    });
  })();

  return () => {
    controller.abort();
    trigger?.kill();
    live.disconnect();
    map?.remove();
  };
}
