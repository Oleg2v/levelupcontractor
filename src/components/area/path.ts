/**
 * Service-area camera route — pure math, no DOM, no MapLibre.
 *
 * Timeline `u`:
 *   u ∈ [-1, 0)  approach: the stage rises into view and the camera settles on the overview
 *   u ∈ [0, 1]   fly-over: the stage is pinned; the camera dives into the east valley,
 *                glides west along the Ventura corridor and lands on the West Hills office.
 *
 * Shape: every channel (mercator x/y, zoom, pitch, bearing, padding) is a monotone cubic
 * Hermite spline through the keyframes — C1-continuous, no overshoot.
 * Speed: the spline is re-parametrized by *perceived* arc length (pan in screen widths at
 * the current zoom + zoom + rotation + tilt), so equal scroll gives equal visual motion,
 * then eased: it leaves the overview from rest and lands on the office softly.
 */

export type Pad = { top: number; right: number; bottom: number; left: number };
export type Cam = { lng: number; lat: number; zoom: number; pitch: number; bearing: number; pad: Pad };
export type Key = Cam & { name?: string };

export type Env = {
  /** map container size in CSS px */
  w: number;
  h: number;
  desktop: boolean;
  /** padding while the heading is on screen (overview) */
  padOverview: Pad;
  /** padding during the flight */
  padFlight: Pad;
};

export type Route = {
  /** camera at timeline position u ∈ [-1, 1] */
  at: (u: number) => Cam;
  /** u of each named keyframe (HUD ticks), in route order */
  stops: { u: number; name: string }[];
};

const TILE = 512;
const DEG = Math.PI / 180;

export const mercX = (lng: number) => (lng + 180) / 360;
export const mercY = (lat: number) => (1 - Math.log(Math.tan(Math.PI / 4 + (lat * DEG) / 2)) / Math.PI) / 2;
export const lngOf = (x: number) => x * 360 - 180;
export const latOf = (y: number) => Math.atan(Math.sinh(Math.PI * (1 - 2 * y))) / DEG;

export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const smoothstep = (a: number, b: number, v: number) => {
  const x = clamp((v - a) / (b - a));
  return x * x * (3 - 2 * x);
};

/** Fit a lng/lat box into the padded viewport (flat camera), like cameraForBounds. */
export function fitBounds(
  b: { west: number; east: number; south: number; north: number },
  size: { w: number; h: number },
  pad: Pad,
): { lng: number; lat: number; zoom: number } {
  const x0 = mercX(b.west), x1 = mercX(b.east);
  const y0 = mercY(b.north), y1 = mercY(b.south);
  const fw = Math.max(40, size.w - pad.left - pad.right);
  const fh = Math.max(40, size.h - pad.top - pad.bottom);
  const zoom = Math.log2(Math.min(fw / ((x1 - x0) * TILE), fh / ((y1 - y0) * TILE)));
  return { lng: lngOf((x0 + x1) / 2), lat: latOf((y0 + y1) / 2), zoom };
}

/* ── Monotone cubic Hermite (Fritsch–Butland tangents, zero at both ends) ─────── */

function monotone(vs: number[]): (t: number) => number {
  const n = vs.length;
  const d: number[] = [];
  for (let i = 0; i < n - 1; i++) d.push(vs[i + 1] - vs[i]);
  const m: number[] = new Array(n).fill(0);
  for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i]);
  return (t: number) => {
    if (t <= 0) return vs[0];
    if (t >= n - 1) return vs[n - 1];
    const i = Math.min(n - 2, Math.floor(t));
    const s = t - i, s2 = s * s, s3 = s2 * s;
    return (2 * s3 - 3 * s2 + 1) * vs[i] + (s3 - 2 * s2 + s) * m[i] + (-2 * s3 + 3 * s2) * vs[i + 1] + (s3 - s2) * m[i + 1];
  };
}

function spline(keys: Key[]): (t: number) => Cam {
  const ch = (f: (k: Key) => number) => monotone(keys.map(f));
  const x = ch((k) => mercX(k.lng)), y = ch((k) => mercY(k.lat));
  const zoom = ch((k) => k.zoom), pitch = ch((k) => k.pitch), bearing = ch((k) => k.bearing);
  const pt = ch((k) => k.pad.top), pr = ch((k) => k.pad.right), pb = ch((k) => k.pad.bottom), pl = ch((k) => k.pad.left);
  return (t) => ({
    lng: lngOf(x(t)),
    lat: latOf(y(t)),
    zoom: zoom(t),
    pitch: pitch(t),
    bearing: bearing(t),
    pad: { top: pt(t), right: pr(t), bottom: pb(t), left: pl(t) },
  });
}

/** Perceived distance between two nearby cameras, in screen widths. */
function step(a: Cam, b: Cam, w: number): number {
  const scale = (TILE * Math.pow(2, (a.zoom + b.zoom) / 2)) / w;
  const pan = Math.hypot(mercX(b.lng) - mercX(a.lng), mercY(b.lat) - mercY(a.lat)) * scale;
  const zoom = Math.abs(b.zoom - a.zoom) * Math.LN2 * 0.5;
  const rot = Math.abs(b.bearing - a.bearing) * DEG * 0.5;
  const tilt = Math.abs(b.pitch - a.pitch) * DEG * 0.3;
  // padding moves the focal point across the screen, so it counts as motion too
  const fx = (b.pad.left - b.pad.right - (a.pad.left - a.pad.right)) / 2 / w;
  const fy = (b.pad.top - b.pad.bottom - (a.pad.top - a.pad.bottom)) / 2 / w;
  return Math.hypot(pan, zoom, rot, tilt, fx, fy);
}

/** Monotone lookup table y(x) on [0,1] with inverse. */
function table(f: (x: number) => number, n = 1024) {
  const xs = new Float64Array(n + 1), ys = new Float64Array(n + 1);
  for (let i = 0; i <= n; i++) {
    xs[i] = i / n;
    ys[i] = f(i / n);
  }
  const lookup = (src: Float64Array, dst: Float64Array, v: number) => {
    if (v <= src[0]) return dst[0];
    if (v >= src[n]) return dst[n];
    let lo = 0, hi = n;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (src[mid] <= v) lo = mid;
      else hi = mid;
    }
    const k = (v - src[lo]) / (src[hi] - src[lo] || 1);
    return dst[lo] + (dst[hi] - dst[lo]) * k;
  };
  return { fwd: (v: number) => lookup(xs, ys, v), inv: (v: number) => lookup(ys, xs, v) };
}

/**
 * Scroll → path easing for the fly-over. Velocity ramps up over the first 14% (leaving the
 * overview from rest) and eases down over the last 30% (a long, soft landing).
 */
function easing() {
  const N = 2048;
  const vel = (u: number) => smoothstep(0, 0.14, u) * (1 - smoothstep(0.7, 1, u)) + 1e-4;
  const acc = new Float64Array(N + 1);
  for (let i = 1; i <= N; i++) acc[i] = acc[i - 1] + (vel((i - 0.5) / N) / N);
  const total = acc[N];
  return table((u) => acc[Math.round(u * N)] / total, N);
}

export function createRoute(approach: Key, keys: Key[], w: number): Route {
  const path = spline(keys);
  const last = keys.length - 1;
  // cumulative perceived length along the spline parameter t ∈ [0, last]
  const N = 1600;
  const len = new Float64Array(N + 1);
  let prev = path(0);
  for (let i = 1; i <= N; i++) {
    const c = path((i / N) * last);
    len[i] = len[i - 1] + step(prev, c, w);
    prev = c;
  }
  const total = len[N] || 1;
  const arc = table((x) => len[Math.round(x * N)] / total, N); // t/last → s
  const ease = easing(); // u → s
  const tOf = (u: number) => arc.inv(ease.fwd(clamp(u))) * last;

  const first = keys[0];
  const mix = (a: number, b: number, k: number) => a + (b - a) * k;
  const at = (u: number): Cam => {
    if (u < 0) {
      // approach: smoothstep from the lifted, flat camera onto the overview (velocity 0 at u = 0)
      const k = smoothstep(-1, 0, u);
      return {
        lng: mix(approach.lng, first.lng, k),
        lat: mix(approach.lat, first.lat, k),
        zoom: mix(approach.zoom, first.zoom, k),
        pitch: mix(approach.pitch, first.pitch, k),
        bearing: mix(approach.bearing, first.bearing, k),
        pad: first.pad,
      };
    }
    return path(tOf(u));
  };
  const stops = keys
    .map((k, i) => ({ k, i }))
    .filter(({ k }) => k.name)
    .map(({ k, i }) => ({ u: ease.inv(arc.fwd(i / last)), name: k.name as string }));
  return { at, stops };
}

/* ── The route over the San Fernando Valley ─────────────────────────────────────── */

/** Every pin fits in the overview: Thousand Oaks ↔ Pasadena, Malibu ↔ Santa Clarita. */
export const REGION = { west: -118.8376, east: -118.1445, south: 34.0259, north: 34.3917 };

export function buildRoute(env: Env, office: { lng: number; lat: number }): Route {
  const ov = fitBounds(REGION, env, env.padOverview);
  const m = env.desktop ? 0 : 1; // the phone frame is narrower: sit a little higher
  const o = env.padOverview, f = env.padFlight;
  const keys: Key[] = [
    // overview: the whole service area, barely tilted
    { lng: ov.lng, lat: ov.lat, zoom: ov.zoom, pitch: 12, bearing: 0, pad: o },
    // dive toward the east valley — most of the pan happens while still high
    { lng: -118.352, lat: 34.186, zoom: 10.05 - 0.5 * m, pitch: 28, bearing: -10, pad: f },
    // Burbank: the glide west begins
    { lng: -118.309, lat: 34.177, zoom: 11.45 - 0.55 * m, pitch: 44, bearing: -20, pad: f, name: 'Burbank' },
    // Sherman Oaks
    { lng: -118.449, lat: 34.1525, zoom: 11.75 - 0.55 * m, pitch: 50, bearing: -28, pad: f, name: 'Sherman Oaks' },
    // Encino
    { lng: -118.5012, lat: 34.1592, zoom: 12 - 0.55 * m, pitch: 53, bearing: -34, pad: f, name: 'Encino' },
    // edge of West Hills: the descent begins
    { lng: -118.598, lat: 34.185, zoom: 12.9 - 0.55 * m, pitch: 56, bearing: -40, pad: f },
    // West Hills office: buildings rise as it lands
    { lng: office.lng, lat: office.lat, zoom: 14.35 - 0.3 * m, pitch: 58, bearing: -46, pad: f, name: 'West Hills' },
  ];
  const approach: Key = { ...keys[0], zoom: ov.zoom - 0.45, pitch: 0, bearing: 6 };
  return createRoute(approach, keys, env.w);
}

/** Calm static framing for reduced motion: every pin visible, slight tilt, no scrub. */
export function staticCamera(env: Env): Cam {
  const ov = fitBounds(REGION, env, env.padOverview);
  return { lng: ov.lng, lat: ov.lat, zoom: ov.zoom, pitch: 16, bearing: -4, pad: env.padOverview };
}
