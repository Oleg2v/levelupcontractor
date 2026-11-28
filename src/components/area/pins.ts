/**
 * Area pins: HTML markers (orange core, breathing halo, small-caps label).
 * Each frame, after the camera moves, `layout()`:
 *   - reveals pins whose threshold the timeline has passed (staggered as the camera arrives),
 *   - finds the pin the camera is passing over (nearest to the frame's focal point),
 *   - places labels greedily (office → active → nearby) so they never overlap.
 * Only class names change; every transition is CSS (transform/opacity, site curve).
 */
import { Marker, type Map as MLMap } from 'maplibre-gl';
import type { Pad } from './path';

export type PinData = { name: string; lng: number; lat: number; home?: boolean };

type Pin = PinData & {
  el: HTMLElement;
  label: HTMLElement;
  marker: Marker;
  reveal: number;
  labelW: number;
  state: { in: boolean; active: boolean; labeled: boolean; left: boolean };
  dy: number;
};

export type Box = { x: number; y: number; w: number; h: number };
const overlaps = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

export type Frame = {
  u: number;
  zoom: number;
  w: number;
  h: number;
  pad: Pad;
  /** camera is on the fly-over (not the overview / approach) */
  flying: boolean;
  /** overview framing: label every pin that fits */
  overview: boolean;
  /** last route stop passed — the HUD keeps it between areas */
  fallback: string | null;
  /** screen boxes labels must stay clear of (heading, HUD) */
  avoid?: Box[];
};

export function createPins(map: MLMap, data: PinData[], opts: { revealFrom: number; revealTo: number }) {
  const home = data.find((d) => d.home) ?? data[0];
  // reveal order: the office first, then outward by distance — the service area spreading from home
  const dist = (d: PinData) => Math.hypot((d.lng - home.lng) * Math.cos((home.lat * Math.PI) / 180), d.lat - home.lat);
  const order = [...data].sort((a, b) => dist(a) - dist(b));
  const span = opts.revealTo - opts.revealFrom;

  const pins: Pin[] = order.map((d, i) => {
    const el = document.createElement('div');
    el.className = `area-pin${d.home ? ' area-pin--home' : ''}`;
    el.style.setProperty('--i', String(i));
    el.innerHTML =
      '<span class="area-pin__in"><span class="area-pin__halo"></span><span class="area-pin__ring"></span><span class="area-pin__dot"></span></span>';
    const label = document.createElement('span');
    label.className = 'area-pin__label';
    if (d.home) {
      const kicker = document.createElement('span');
      kicker.className = 'area-pin__kicker';
      kicker.textContent = 'Office';
      const sep = document.createElement('span');
      sep.className = 'area-pin__sep';
      sep.textContent = '·';
      label.append(kicker, sep, d.name);
    } else label.textContent = d.name;
    el.appendChild(label);
    const marker = new Marker({ element: el, anchor: 'center', subpixelPositioning: true, pitchAlignment: 'viewport', rotationAlignment: 'viewport' })
      .setLngLat([d.lng, d.lat])
      .addTo(map);
    return {
      ...d,
      el,
      label,
      marker,
      reveal: opts.revealFrom + (order.length > 1 ? (i / (order.length - 1)) * span : 0),
      labelW: 0,
      state: { in: false, active: false, labeled: false, left: false },
      dy: 0,
    };
  });

  const set = (p: Pin, key: keyof Pin['state'], cls: string, on: boolean) => {
    if (p.state[key] === on) return;
    p.state[key] = on;
    p.el.classList.toggle(cls, on);
  };

  const measure = () => pins.forEach((p) => (p.labelW = Math.ceil(p.label.offsetWidth) || p.name.length * 7.5 + 12));
  measure();
  document.fonts?.ready.then(measure).catch(() => {});

  let active: Pin | null = null;

  function layout(f: Frame): string | null {
    const fw = f.w - f.pad.left - f.pad.right, fh = f.h - f.pad.top - f.pad.bottom;
    const cx = f.pad.left + fw / 2, cy = f.pad.top + fh / 2;
    const reach = Math.max(60, Math.min(200, 0.27 * Math.min(fw, fh)));
    const pts = pins.map((p) => map.project([p.lng, p.lat]));
    const onScreen = (i: number) => pts[i].x > -24 && pts[i].x < f.w + 24 && pts[i].y > -24 && pts[i].y < f.h + 24;
    // a label needs its dot fully in frame — no names dangling at the edges
    const inFrame = (i: number) => pts[i].x > 12 && pts[i].x < f.w - 12 && pts[i].y > 12 && pts[i].y < f.h - 12;
    const d = pts.map((pt) => Math.hypot(pt.x - cx, pt.y - cy));

    // 1 — reveal (staggered by the timeline: the office first, then outward)
    pins.forEach((p) => set(p, 'in', 'is-in', f.u >= p.reveal));

    // 2 — the pin we're flying over: nearest to the focal point (within two reaches), else
    //     the last stop passed on the route. Stateless, so scrubbing back and forth is exact.
    active = null;
    if (f.flying) {
      let best = -1;
      if (f.zoom >= 9.8)
        pins.forEach((p, i) => {
          if (!p.state.in || !onScreen(i) || d[i] > reach * 2) return;
          if (best < 0 || d[i] < d[best]) best = i;
        });
      active = best >= 0 ? pins[best] : pins.find((p) => p.name === f.fallback) ?? null;
    }
    pins.forEach((p) => set(p, 'active', 'is-active', p === active));

    // 3 — labels: office → active → the rest (overview: every name that fits, in reveal
    //     order so a newly revealed pin never pushes an earlier label off). Never overlapping.
    const placed: Box[] = [...(f.avoid ?? [])];
    const dots: Box[] = pins.map((_, i) => ({ x: pts[i].x - 7, y: pts[i].y - 7, w: 14, h: 14 }));
    const rank = (p: Pin) => (p.home ? -2 : p === active ? -1 : 0);
    const ranked = pins
      .map((p, i) => ({ p, i }))
      .sort((a, b) => rank(a.p) - rank(b.p) || (f.overview ? a.i - b.i : d[a.i] - d[b.i]));
    for (const { p, i } of ranked) {
      const want =
        p.state.in &&
        inFrame(i) &&
        (p.home || p === active || f.overview || (f.flying && f.zoom >= 10.4 && d[i] < reach * 2.6));
      if (!want) {
        set(p, 'labeled', 'is-labeled', false);
        continue;
      }
      const h = 16, gap = p.home ? 16 : 12;
      const at = (left: boolean, dy: number): Box & { left: boolean; dy: number } => ({
        x: left ? pts[i].x - gap - p.labelW : pts[i].x + gap,
        y: pts[i].y - h / 2 + dy,
        w: p.labelW,
        h,
        left,
        dy,
      });
      const fits = (b: Box) =>
        b.x > 10 &&
        b.x + b.w < f.w - 10 &&
        !placed.some((o) => overlaps(o, b)) &&
        // overview: test against every dot (revealed or not) so placements never reshuffle
        !dots.some((o, j) => j !== i && (f.overview || pins[j].state.in) && overlaps(o, b));
      // try beside the dot, then nudged up/down; prefer where it already is, so labels don't hop
      const cands = [at(false, 0), at(true, 0), at(false, -15), at(false, 15), at(true, -15), at(true, 15)];
      cands.sort((a, b) => Number(b.left === p.state.left && b.dy === p.dy) - Number(a.left === p.state.left && a.dy === p.dy));
      const box = cands.find(fits) ?? (p.home ? cands.find((c) => c.x > 10 && c.x + c.w < f.w - 10) ?? cands[0] : null);
      if (!box) {
        set(p, 'labeled', 'is-labeled', false);
        continue;
      }
      set(p, 'left', 'is-left', box.left);
      if (p.dy !== box.dy) {
        p.dy = box.dy;
        p.el.style.setProperty('--dy', `${box.dy}px`);
      }
      set(p, 'labeled', 'is-labeled', true);
      placed.push(box);
    }
    return active ? active.name : null;
  }

  return { layout, measure, pins };
}
