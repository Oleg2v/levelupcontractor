/** A tabletop-scale fit is a polygon test in US feet. Height and permitting are separate questions. */
import { DEFAULT_STATE, SQFT_STEP, TYPES } from '../studio/data';
import { solve } from '../studio/layout';
import { buildingArea, type LotData, type Point } from './data';
import { centerOf, classifyEdges, closestPoint, distance, dot, segments } from './edges';

export interface Pose { x: number; y: number; rotation: number }
export interface Dims { width: number; depth: number }
type Building = LotData['buildings'][number];
type Kind = 'side' | 'rear' | 'house';
export interface Dimension { kind: Kind; from: Point; to: Point; feet: number }
export interface Verdict {
  fits: boolean; reason: string; frontYard: boolean; yardLeft: number;
  clearances: Record<Kind, number | null>; dimensions: Dimension[];
}
const RAD = Math.PI/180, EPS = 1e-6, SETBACK = 4;
export function footprint(sqft: number, stories: 1|2 = 1, beds = 2): Dims {
  const two = stories === 2 && beds > 0;
  const { W, D } = solve({...DEFAULT_STATE, sqft, beds, stories: two ? 2 : 1, baths: two ? 1.5 : 1});
  return {width:W, depth:D};
}

export function rectRing(pose: Pose, dims: Dims): Point[] {
  const r = pose.rotation * RAD, c = Math.cos(r), s = Math.sin(r);
  const w = dims.width/2, d = dims.depth/2;
  return [[-w,-d],[w,-d],[w,d],[-w,d]].map(([x,y]) => [pose.x+c*x-s*y,pose.y+s*x+c*y]);
}

function bounds(points: Point[]) {
  const xs = points.map(p=>p[0]), ys = points.map(p=>p[1]);
  return {x0:Math.min(...xs), x1:Math.max(...xs), y0:Math.min(...ys), y1:Math.max(...ys)};
}
type Bounds = ReturnType<typeof bounds>;
function intersectBounds(a: Bounds, b: Bounds): boolean {
  return a.x0 <= b.x1 && b.x0 <= a.x1 && a.y0 <= b.y1 && b.y0 <= a.y1;
}
export function prepareSite(data: LotData) {
  const ring = data.lot.rings[0], box = bounds(ring), edges = classifyEdges(data);
  const buildings = data.buildings.filter(b => intersectBounds(bounds(b.ring),box));
  const own = buildings.filter(b => b.onLot).sort((a,b) => buildingArea(b)-buildingArea(a));
  const house: Building | null = own[0] ?? null;
  const garages = own.slice(1).filter(b => {
    const area = buildingArea(b);
    // The recorded centroid can be on this lot even when a wall extends onto its neighbor.
    return area >= 200 && area <= 700 && lotContains({data,ring,edges}, b.ring, segments(b.ring));
  });
  const obstacles = buildings.map(b => {
    const courts = (b.holes ?? []).map(ring => ({ring, edges:segments(ring)}));
    return { ring:b.ring, box:bounds(b.ring), courts, edges:[...segments(b.ring), ...courts.flatMap(c=>c.edges)] };
  });
  const houseShape = obstacles.find(o => o.ring === house?.ring);
  const frontage = edges.filter(e => e.kind === 'front');
  const front = frontage.reduce<Point>((sum,e) => {
    const length = distance(e.a,e.b);
    return [sum[0]+length*e.inward[0],sum[1]+length*e.inward[1]];
  },[0,0]);
  const len = Math.hypot(...front);
  const insideDirection: Point = len ? [front[0]/len,front[1]/len] : [0,1];
  // If the rear is occupied, center the ADU in the front yard instead of pressing its wall
  // against the house. Front-yard placement always carries a city-specific advisory.
  const streetDepth = Math.min(...ring.map(p=>dot(p,insideDirection)));
  const frontYardCenter = house ? (streetDepth+Math.min(...house.ring.map(p=>dot(p,insideDirection))))/2 : null;
  return { data, ring, box, edges, obstacles, house, houseShape, garages, insideDirection, frontYardCenter,
    houseDepth:house ? dot(centerOf(house.ring),insideDirection) : null,
    openArea:data.lot.area-own.reduce((area,b) => area+buildingArea(b),0) };
}
export type Site = ReturnType<typeof prepareSite>;

function cross(a:Point,b:Point,c:Point) {
  return (b[0]-a[0])*(c[1]-a[1]) - (b[1]-a[1])*(c[0]-a[0]);
}
function crosses(a:Point,b:Point,c:Point,d:Point) {
  return cross(a,b,c)*cross(a,b,d) < -EPS && cross(c,d,a)*cross(c,d,b) < -EPS;
}
function inside(p:Point, ring:Point[]) {
  let odd = false;
  for (let i = 0, j = ring.length-1; i < ring.length; j=i++) {
    const a = ring[j], b = ring[i];
    if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < (b[0]-a[0])*(p[1]-a[1])/(b[1]-a[1])+a[0]) odd = !odd;
  }
  return odd;
}

function overlaps(rect:Point[], sides:[Point,Point][], ring:Point[], edges:[Point,Point][]) {
  return rect.some(p=>inside(p,ring)) || ring.some(p=>inside(p,rect)) ||
    sides.some(([a,b])=>edges.some(([c,d])=>crosses(a,b,c,d))) || inside(centerOf(rect),ring);
}

function nearest(sides:[Point,Point][], a: Point, b: Point, kind:Kind): Dimension {
  let feet = Infinity, from: Point = sides[0][0], to = a;
  const consider = (p:Point,q:Point) => {
    const d = distance(p,q);
    if (d < feet) { feet = d; from=p; to=q; }
  };
  for (const [p,q] of sides) {
    if (crosses(p,q,a,b)) {
      const t = cross(a,b,p)/(cross(a,b,p)-cross(a,b,q));
      const intersection: Point = [p[0]+t*(q[0]-p[0]),p[1]+t*(q[1]-p[1])];
      return {kind,feet:0,from:intersection,to:intersection};
    }
    consider(p,closestPoint(p,a,b));
    consider(closestPoint(a,p,q),a);
    consider(closestPoint(b,p,q),b);
  }
  return {kind,feet,from,to};
}

function lotContains(site:{data:LotData;ring:Point[];edges:ReturnType<typeof classifyEdges>}, rect:Point[], sides:[Point,Point][]) {
  if (!rect.every(p => inside(p,site.ring) || site.edges.some(e => distance(p,closestPoint(p,e.a,e.b)) < EPS))) return false;
  if (site.edges.some(e=>sides.some(([a,b])=>crosses(a,b,e.a,e.b)))) return false;
  // Treat interior rings conservatively as unavailable space.
  return site.data.lot.rings.slice(1).every(ring => !overlaps(rect,sides,ring,segments(ring)));
}

function overlapsBuilding(rect:Point[], sides:[Point,Point][], obstacle:Site['obstacles'][number]) {
  if (!overlaps(rect,sides,obstacle.ring,obstacle.edges)) return false;
  return !obstacle.courts.some(court =>
    rect.every(p => inside(p,court.ring) || court.edges.some(([a,b])=>distance(p,closestPoint(p,a,b))<EPS)) &&
    !court.edges.some(([a,b])=>sides.some(([p,q])=>crosses(a,b,p,q))));
}

function collides(site:Site, rect:Point[], sides:[Point,Point][]) {
  const box = bounds(rect);
  return site.obstacles.some(o=>intersectBounds(box,o.box) && overlapsBuilding(rect,sides,o));
}

function measurePlan(site: Site, rect: Point[], sides: [Point,Point][]) {
  const measurements: Partial<Record<Kind, Dimension>> = {};
  function measure(kind:Kind,a:Point,b:Point) {
    const d = nearest(sides,a,b,kind);
    if (!measurements[kind] || d.feet < measurements[kind]!.feet) measurements[kind] = d;
  }
  for (const e of site.edges) if (e.kind !== 'front') measure(e.kind,e.a,e.b);
  if (site.houseShape) {
    for (const [a,b] of site.houseShape.edges) measure('house',a,b);
    if (measurements.house && overlapsBuilding(rect,sides,site.houseShape)) {
      measurements.house.feet = 0;
      measurements.house.to = measurements.house.from;
    }
  }
  const dimensions = Object.values(measurements);
  const clearances = {side:measurements.side?.feet ?? null,rear:measurements.rear?.feet ?? null,house:measurements.house?.feet ?? null};
  return {dimensions,clearances};
}

export function evaluateFit(site: Site, pose: Pose, dims: Dims): Verdict {
  const rect = rectRing(pose,dims), sides = segments(rect), {dimensions,clearances} = measurePlan(site,rect,sides);
  const reason = !lotContains(site,rect,sides) ? 'The footprint crosses the lot line.' :
    collides(site,rect,sides) ? 'The footprint overlaps a building.' :
    dimensions.some(d=>d.kind !== 'house' && d.feet < SETBACK-EPS) ? 'The footprint enters the 4-ft setback.' : '';
  return { fits:!reason, reason, clearances,
    dimensions, yardLeft:Math.max(0,Math.round(site.openArea-dims.width*dims.depth)),
    frontYard:site.houseDepth !== null && dot([pose.x,pose.y],site.insideDirection) < site.houseDepth };
}

// Contact equations for a translating rectangle. Intersections include flush placements
// that a sampled XY grid would miss, including very narrow rotated yards.
interface Line { normal:Point; offset:number }
function contactLines(site:Site, dims:Dims, rotation:number) {
  const c = Math.cos(rotation*RAD), s = Math.sin(rotation*RAD);
  const xAxis:Point = [c,s], yAxis:Point = [-s,c];
  const support = (n: Point) => .5*(Math.abs(dot(n,xAxis))*dims.width + Math.abs(dot(n,yAxis))*dims.depth);
  const lines:Line[] = [], seen = new Set<string>();
  const add = (normal: Point, offset: number) => {
    const key = [normal[0],normal[1],offset].map(n=>Math.round(n*1000)).join(',');
    if (!seen.has(key)) { seen.add(key); lines.push({normal,offset}); }
  };
  const addCorners = (p:Point,margin:number) => {
    for (const axis of [xAxis,yAxis]) {
      const offset = dot(axis,p), reach = support(axis)+margin;
      add(axis,offset+reach); add(axis,offset-reach);
    }
  };
  if (site.frontYardCenter !== null) add(site.insideDirection,site.frontYardCenter);
  for (const e of site.edges) {
    const margin = e.kind === 'front' ? .015 : SETBACK+.001;
    add(e.inward,dot(e.inward,e.a)+support(e.inward)+margin);
    addCorners(e.a,margin);
  }
  for (const obstacle of site.obstacles) {
    for (const [a,b] of obstacle.edges) {
      const len = distance(a,b), n: Point = [(b[1]-a[1])/len,(a[0]-b[0])/len];
      // Real footprint vertices are rounded to a tenth of a foot. Keep a small
      // construction tolerance for tangencies without treating separation as a rule.
      add(n,dot(n,a)+support(n)+.02); add(n,dot(n,a)-support(n)-.02);
      addCorners(a,.02);
    }
  }
  return lines;
}

function findPlacement(site: Site, dims:Dims): Pose {
  const baseline = site.edges.reduce((a,b)=>distance(a.a,a.b) >= distance(b.a,b.b) ? a : b);
  const angles = [baseline, ...site.edges.filter(e=>distance(e.a,e.b)>12)]
    .map(e=> Math.atan2(e.b[1]-e.a[1],e.b[0]-e.a[0])/RAD);
  const complexity = site.edges.length + site.obstacles.reduce((sum,o)=>sum+o.edges.length,0);
  // Some public parcels span an entire park. Bound search time and memory there.
  // All verdicts, including pointer edits, still use the complete recorded polygons.
  const largeRecord = complexity > 80;
  const rotations: number[] = [];
  for (const angle of angles) for (const r of [angle,angle+90]) {
    const deg = ((r%180)+180)%180;
    if (rotations.length < (largeRecord ? 2 : 12) && !rotations.some(v=>Math.min(Math.abs(deg-v),180-Math.abs(deg-v))<2)) rotations.push(deg);
  }
  const samples: {pose:Pose; score:number}[] = [];
  const {x0,x1,y0,y1} = site.box;
  const maxSpan = Math.max(1,x1-x0,y1-y0);
  for (const rotation of rotations) {
    const addSample = (x:number,y:number) => {
      const depth = dot([x,y],site.insideDirection);
      const across = Math.abs(-x*site.insideDirection[1]+y*site.insideDirection[0]);
      // Favor the rear first, then a corner, preserving contiguous open space.
      const forward = site.houseDepth !== null && depth < site.houseDepth;
      const longitudinal = forward ? -2-Math.abs(depth-site.frontYardCenter!)/maxSpan : depth/maxSpan;
      samples.push({pose:{x,y,rotation},score:longitudinal + .18*across/maxSpan});
    };
    if (largeRecord) {
      for (let i=0; i<20; i++) for (let j=0; j<20; j++) {
        addSample(x0+(i+.5)*(x1-x0)/20,y0+(j+.5)*(y1-y0)/20);
      }
      continue;
    }
    const lines = contactLines(site,dims,rotation);
    const seen = new Set<string>();
    for (let i=0; i<lines.length; i++) for (let j=0; j<i; j++) {
      const {normal:[a,b],offset:k} = lines[i], {normal:[e,f],offset:l} = lines[j];
      const det = a*f-b*e;
      if (Math.abs(det)<1e-5) continue;
      const x = (k*f-b*l)/det, y=(a*l-k*e)/det;
      if (x<x0 || y<y0 || x>x1 || y>y1) continue;
      const key = Math.round(x*100)+','+Math.round(y*100);
      if (seen.has(key)) continue;
      seen.add(key);
      addSample(x,y);
    }
  }
  samples.sort((a,b)=>b.score-a.score);
  let fallback:Pose | null = null;
  for (const {pose} of samples) {
    const ring = rectRing(pose,dims), sides = segments(ring);
    if (!lotContains(site,ring,sides)) continue;
    if (!fallback) fallback=pose;
    if (collides(site,ring,sides)) continue;
    if (site.edges.every(e=>e.kind === 'front' || nearest(sides,e.a,e.b,e.kind).feet >= SETBACK-EPS)) return pose;
  }
  return fallback ?? {x:0,y:0,rotation:rotations[0] ?? 0};
}

export function autoPlace(site:Site, sqft = TYPES.detached.def, stories:1|2 = 1, beds=2) {
  const dims = footprint(sqft,stories,beds), pose = findPlacement(site,dims), verdict = evaluateFit(site,pose,dims);
  let nearestSize:number|null = null;
  if (!verdict.fits) {
    // A larger design cannot create more horizontal space. Search the Studio's 10 sq ft steps.
    let lo = TYPES.detached.min/SQFT_STEP, hi=Math.ceil(sqft/SQFT_STEP)-1;
    while (lo<=hi) {
      const mid = Math.floor((lo+hi)/2), size = mid*SQFT_STEP, small = footprint(size,stories,beds);
      if (evaluateFit(site,findPlacement(site,small),small).fits) {
        nearestSize=size; lo=mid+1;
      } else hi=mid-1;
    }
  }
  return {pose,verdict,nearestSize};
}

/** Keep the surveyed walls in place. Oriented extents describe the recorded polygon in the lead. */
export function conversionPlan(site: Site, building = site.garages[0]) {
  if (!building || !site.garages.includes(building)) throw new RangeError('No accessory footprint selected.');
  const sides = segments(building.ring);
  let width = Infinity, depth = Infinity, pose:Pose = {x:0,y:0,rotation:0};
  for (const [a,b] of sides) {
    const angle = Math.atan2(b[1]-a[1],b[0]-a[0]), c = Math.cos(angle), s = Math.sin(angle);
    const box = bounds(building.ring.map(([x,y])=>[x*c+y*s,-x*s+y*c]));
    const w = box.x1-box.x0, d=box.y1-box.y0;
    if (w*d >= width*depth) continue;
    const x = (box.x0+box.x1)/2, y=(box.y0+box.y1)/2;
    width=w; depth=d; pose={x:x*c-y*s,y:x*s+y*c,rotation:angle/RAD};
  }
  const verdict:Verdict = {fits:true, reason:'', frontYard:false, yardLeft:Math.max(0,Math.round(site.openArea)),
    ...measurePlan(site,building.ring,sides)};
  return {pose,width,depth,area:buildingArea(building),verdict};
}
