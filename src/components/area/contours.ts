/**
 * Build-time topographic contours for the map placeholder (runs in Astro frontmatter,
 * ships as a few kB of static SVG paths). A smooth height field — ridges along the
 * top and bottom edges, a low basin in the middle, like the valley between the
 * Santa Susana and Santa Monica mountains — traced with marching squares, joined,
 * simplified (Ramer–Douglas–Peucker) and drawn as quadratic curves.
 */

type Pt = [number, number];

export const VIEW = { w: 1600, h: 1000 };

function field(x: number, y: number): number {
  const u = x / VIEW.w, v = y / VIEW.h;
  const bump = (cx: number, cy: number, sx: number, sy: number, a: number) =>
    a * Math.exp(-(((u - cx) / sx) ** 2 + ((v - cy) / sy) ** 2));
  return (
    bump(0.18, -0.05, 0.34, 0.26, 1.0) + // north-west ridge
    bump(0.62, -0.12, 0.42, 0.24, 0.85) + // northern range
    bump(1.02, 0.42, 0.18, 0.4, 0.8) + // eastern hills
    bump(0.3, 1.08, 0.46, 0.28, 1.05) + // southern mountains
    bump(0.82, 1.04, 0.3, 0.22, 0.7) +
    bump(-0.06, 0.62, 0.16, 0.3, 0.65) + // western hills
    bump(0.57, 0.52, 0.07, 0.1, 0.34) + // a lone knoll on the valley floor
    0.06 * Math.sin(u * 9.1 + v * 3.3) * Math.cos(v * 7.7 - u * 2.1) +
    0.035 * Math.sin(u * 17.3 - v * 11.9)
  );
}

function march(nx: number, ny: number, level: number): Pt[][] {
  const dx = VIEW.w / (nx - 1), dy = VIEW.h / (ny - 1);
  const val: number[][] = [];
  for (let j = 0; j < ny; j++) {
    const row: number[] = [];
    for (let i = 0; i < nx; i++) row.push(field(i * dx, j * dy));
    val.push(row);
  }
  const segs: [Pt, Pt][] = [];
  const lerp = (a: Pt, b: Pt, va: number, vb: number): Pt => {
    const t = (level - va) / (vb - va || 1e-9);
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  };
  for (let j = 0; j < ny - 1; j++) {
    for (let i = 0; i < nx - 1; i++) {
      const p: Pt[] = [[i * dx, j * dy], [(i + 1) * dx, j * dy], [(i + 1) * dx, (j + 1) * dy], [i * dx, (j + 1) * dy]];
      const v = [val[j][i], val[j][i + 1], val[j + 1][i + 1], val[j + 1][i]];
      const idx = (v[0] > level ? 8 : 0) | (v[1] > level ? 4 : 0) | (v[2] > level ? 2 : 0) | (v[3] > level ? 1 : 0);
      if (idx === 0 || idx === 15) continue;
      const e = [
        () => lerp(p[0], p[1], v[0], v[1]), // top
        () => lerp(p[1], p[2], v[1], v[2]), // right
        () => lerp(p[3], p[2], v[3], v[2]), // bottom
        () => lerp(p[0], p[3], v[0], v[3]), // left
      ];
      const center = (v[0] + v[1] + v[2] + v[3]) / 4 > level;
      const table: Record<number, number[][]> = {
        1: [[3, 2]], 2: [[2, 1]], 3: [[3, 1]], 4: [[0, 1]],
        5: center ? [[3, 0], [2, 1]] : [[3, 2], [0, 1]],
        6: [[0, 2]], 7: [[3, 0]], 8: [[3, 0]], 9: [[0, 2]],
        10: center ? [[0, 1], [3, 2]] : [[3, 0], [2, 1]],
        11: [[0, 1]], 12: [[3, 1]], 13: [[2, 1]], 14: [[3, 2]],
      };
      for (const [a, b] of table[idx]) segs.push([e[a](), e[b]()]);
    }
  }
  return join(segs);
}

function join(segs: [Pt, Pt][]): Pt[][] {
  const key = (p: Pt) => `${Math.round(p[0] * 10)},${Math.round(p[1] * 10)}`;
  const ends = new Map<string, number[]>();
  segs.forEach((s, i) => {
    for (const p of s) {
      const k = key(p);
      const list = ends.get(k);
      if (list) list.push(i);
      else ends.set(k, [i]);
    }
  });
  const used = new Uint8Array(segs.length);
  const lines: Pt[][] = [];
  const extend = (line: Pt[], atEnd: boolean) => {
    for (;;) {
      const tip = atEnd ? line[line.length - 1] : line[0];
      const next = (ends.get(key(tip)) || []).find((i) => !used[i]);
      if (next === undefined) return;
      used[next] = 1;
      const [a, b] = segs[next];
      const other = key(a) === key(tip) ? b : a;
      if (atEnd) line.push(other);
      else line.unshift(other);
    }
  };
  segs.forEach((s, i) => {
    if (used[i]) return;
    used[i] = 1;
    const line: Pt[] = [s[0], s[1]];
    extend(line, true);
    extend(line, false);
    lines.push(line);
  });
  return lines;
}

function simplify(pts: Pt[], eps: number): Pt[] {
  if (pts.length < 3) return pts;
  const [a, b] = [pts[0], pts[pts.length - 1]];
  if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 1e-6) {
    // closed ring: split at the point farthest from the start and simplify both halves
    let far = 1, best = 0;
    pts.forEach((p, i) => {
      const d = Math.hypot(p[0] - a[0], p[1] - a[1]);
      if (d > best) (best = d), (far = i);
    });
    return [...simplify(pts.slice(0, far + 1), eps).slice(0, -1), ...simplify(pts.slice(far), eps)];
  }
  let max = 0, at = 0;
  const lx = b[0] - a[0], ly = b[1] - a[1], len = Math.hypot(lx, ly) || 1;
  for (let i = 1; i < pts.length - 1; i++) {
    const d = Math.abs((pts[i][0] - a[0]) * ly - (pts[i][1] - a[1]) * lx) / len;
    if (d > max) (max = d), (at = i);
  }
  if (max <= eps) return [a, b];
  return [...simplify(pts.slice(0, at + 1), eps).slice(0, -1), ...simplify(pts.slice(at), eps)];
}

const r = (n: number) => Math.round(n);

/** Smooth path through the points: quadratic segments between midpoints. */
function toPath(pts: Pt[]): string {
  if (pts.length < 3) return `M${r(pts[0][0])} ${r(pts[0][1])}L${r(pts[1][0])} ${r(pts[1][1])}`;
  let d = `M${r(pts[0][0])} ${r(pts[0][1])}`;
  for (let i = 1; i < pts.length - 1; i++) {
    const mx = (pts[i][0] + pts[i + 1][0]) / 2, my = (pts[i][1] + pts[i + 1][1]) / 2;
    d += `Q${r(pts[i][0])} ${r(pts[i][1])} ${r(mx)} ${r(my)}`;
  }
  const last = pts[pts.length - 1];
  return d + `L${r(last[0])} ${r(last[1])}`;
}

/** Contour paths, every fourth one marked as an index contour (drawn a touch stronger). */
export function contours(): { d: string; index: boolean }[] {
  const out: { d: string; index: boolean }[] = [];
  const levels = 12;
  for (let k = 1; k <= levels; k++) {
    const level = 0.06 + k * 0.075;
    const lines = march(97, 61, level)
      .map((l) => simplify(l, 2.2))
      .filter((l) => l.length > 3);
    if (!lines.length) continue;
    out.push({ d: lines.map(toPath).join(''), index: k % 4 === 0 });
  }
  return out;
}
