/** Classify recorded parcel segments without assuming the street grid points north. */
import type { LotData, Point } from './data';

export interface Edge { a: Point; b: Point; inward: Point; kind: 'front' | 'side' | 'rear'; street: boolean }

export function segments(ring: Point[]): [Point, Point][] {
  const pairs: [Point, Point][] = [];
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i], b = ring[(i + 1) % ring.length];
    if (a[0] !== b[0] || a[1] !== b[1]) pairs.push([a, b]);
  }
  return pairs;
}

function signedArea(ring: Point[]): number {
  return segments(ring).reduce((sum, [a, b]) => sum + a[0] * b[1] - b[0] * a[1], 0) * .5;
}

export const ringArea = (ring: Point[]) => Math.abs(signedArea(ring));

export function centerOf(ring: Point[]): Point {
  let x = 0, y = 0, weight = 0;
  for (const [a, b] of segments(ring)) {
    const cross = a[0] * b[1] - a[1] * b[0];
    x += (a[0] + b[0]) * cross;
    y += (a[1] + b[1]) * cross;
    weight += cross;
  }
  return weight ? [x / (3 * weight), y / (3 * weight)] : ring[0] ?? [0, 0];
}

export function closestPoint(p: Point, a: Point, b: Point): Point {
  const x = b[0] - a[0], y = b[1] - a[1];
  const t = Math.min(1, Math.max(0, ((p[0] - a[0]) * x + (p[1] - a[1]) * y) / (x*x + y*y || 1)));
  return [a[0] + t * x, a[1] + t * y];
}

export const distance = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1]);
export const dot = (a: Point, b: Point) => a[0]*b[0] + a[1]*b[1];

export function classifyEdges(data: LotData): Edge[] {
  const ring = data.lot.rings[0], winding = Math.sign(signedArea(ring));
  const neighbors = data.neighbors.flatMap(segments);
  const edges: Edge[] = segments(ring).map(([a,b]) => {
    const middle: Point = [(a[0]+b[0])/2,(a[1]+b[1])/2], len = distance(a,b);
    return {a, b, street: !neighbors.some(([c,d]) => distance(middle,closestPoint(middle,c,d)) <= 1),
      inward: [winding*(a[1]-b[1])/len,winding*(b[0]-a[0])/len], kind: 'side'};
  });

  // A rounded curb can have many tiny segments. Group its straight approaches before
  // selecting the shorter frontage, so a fillet cannot become a corner lot's front.
  const street = edges.filter(e => e.street);
  let candidates = street.filter(e => distance(e.a,e.b) >= 12);
  if (!candidates.length) candidates = street.length ? street : edges;
  const runs: {normal: Point; length: number}[] = [];
  for (const e of candidates) {
    const len = distance(e.a,e.b), run = runs.find(r => dot(r.normal,e.inward) > .9);
    if (run) {
      const x = run.normal[0] * run.length + e.inward[0]*len;
      const y = run.normal[1] * run.length + e.inward[1]*len;
      run.normal = [x/Math.hypot(x,y),y/Math.hypot(x,y)];
      run.length += len;
    } else runs.push({normal:e.inward, length:len});
  }
  let front = runs.sort((a,b) => a.length - b.length)[0]?.normal ?? [0,1] as Point;
  if (!data.neighbors.length) {
    // A manual lot has a south-facing frontage and no context parcels.
    front = [0,1];
  } else if (candidates.every(e => distance(e.a,e.b) < 12)) {
    // At the head of a cul-de-sac the chord of the full curb describes the frontage.
    const normal = street.reduce<Point>((n,e) => {
      const len = distance(e.a,e.b);
      return [n[0]+len*e.inward[0],n[1]+len*e.inward[1]];
    },[0,0]);
    const magnitude = Math.hypot(...normal);
    if (magnitude) front = [normal[0]/magnitude,normal[1]/magnitude];
  }
  for (const e of edges) {
    const alignment = dot(e.inward,front);
    e.kind = e.street && alignment > .55 ? 'front' : alignment < -.55 ? 'rear' : 'side';
  }
  // Irregular rear boundaries may consist of two oblique segments.
  if (!edges.some(e => e.kind === 'rear') && edges.length > 1) {
    const rear = edges.reduce((a,b) => dot(a.inward,front) < dot(b.inward,front) ? a : b);
    rear.kind = 'rear';
  }
  return edges;
}
