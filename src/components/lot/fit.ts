/** A tabletop-scale fit is a polygon test in US feet. Height and permitting are separate questions. */
import { DEFAULT_STATE, SQFT_STEP, TYPES } from '../studio/data';
import { solve } from '../studio/layout';
import { roofFootprint } from './roof';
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
// A design preference for the automatic drop, measured from the floor footprint.
const PREFERRED_BUILDING_GAP = 3;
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
/** The rear wall of an L-shaped house is different along each street-to-rear sightline. */
function rearProfile(house:Building, lateral:Point, inward:Point):[Point,Point][] {
  const walls=segments(house.ring.map(p=>[dot(p,lateral),dot(p,inward)]));
  const stations=[...new Set(walls.map(([p])=>p[0]))].sort((a,b)=>a-b);
  const profile:[Point,Point][]=[];
  for (let i=1;i<stations.length;i++) {
    const lo=stations[i-1], hi=stations[i], mid=(lo+hi)/2;
    let rear=-Infinity, face:[Point,Point]|null=null;
    for (const [a,b] of walls) {
      if (mid<=Math.min(a[0],b[0]) || mid>=Math.max(a[0],b[0])) continue;
      const depth=lineDepth(a,b,mid);
      if (depth>rear) {rear=depth;face=[a,b];}
    }
    if (face) profile.push([[lo,lineDepth(...face,lo)],[hi,lineDepth(...face,hi)]]);
  }
  return profile;
}

function lineDepth(a:Point,b:Point,t:number) {
  return a[1]+(b[1]-a[1])*(t-a[0])/(b[0]-a[0]);
}

export function prepareSite(data: LotData) {
  const ring = data.lot.rings[0], box = bounds(ring), edges = classifyEdges(data);
  const own = data.buildings.filter(b => b.onLot && intersectBounds(bounds(b.ring),box)).sort((a,b) => buildingArea(b)-buildingArea(a));
  const house: Building | null = own[0] ?? null;
  const garages = own.slice(1).filter(b => {
    const area = buildingArea(b);
    // The recorded centroid can be on this lot even when a wall extends onto its neighbor.
    return area >= 200 && area <= 700 && lotContains({data,ring,edges}, b.ring, segments(b.ring));
  });
  const context = data.buildings.map(b => {
    const courts = (b.holes ?? []).map(ring => ({ring, edges:segments(ring)}));
    return { ring:b.ring, box:bounds(b.ring), courts, edges:[...segments(b.ring), ...courts.flatMap(c=>c.edges)] };
  });
  const obstacles = context.filter(o => intersectBounds(o.box,box));
  const nearby = context.filter(o => boxGapSquared(o.box,box)<=PREFERRED_BUILDING_GAP**2);
  const houseShape = obstacles.find(o => o.ring === house?.ring);
  const frontage = edges.filter(e => e.kind === 'front');
  const front = frontage.reduce<Point>((sum,e) => {
    const length = distance(e.a,e.b);
    return [sum[0]+length*e.inward[0],sum[1]+length*e.inward[1]];
  },[0,0]);
  const len = Math.hypot(...front);
  const insideDirection: Point = len ? [front[0]/len,front[1]/len] : [0,1];
  const depths = (house?.ring ?? ring).map(p => dot(p,insideDirection));
  // Without a recorded house, use the back half of the parcel for the initial study.
  const backWall = house ? Math.max(...depths) : (Math.min(...depths)+Math.max(...depths))/2;
  const lateral:Point=[-insideDirection[1],insideDirection[0]];
  const profile=house ? rearProfile(house,lateral,insideDirection) : [];
  const houseDepth=house ? dot(centerOf(house.ring),insideDirection) : null;
  const rearStart=profile.length ? Math.max(houseDepth!,Math.min(...profile.flatMap(([a,b])=>[a[1],b[1]]))) : backWall;
  const supports=edges.filter(e=>ring.every(p=>dot(p,e.inward)>=dot(e.a,e.inward)-EPS));
  return { data, ring, box, edges, supports, obstacles, nearby, context, house, houseShape, garages, insideDirection, lateral, profile, backWall, rearStart, houseDepth,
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

function collides(site:Site, rect:Point[], sides:[Point,Point][], obstacles=site.obstacles) {
  const box = bounds(rect);
  return obstacles.some(o=>intersectBounds(box,o.box) && overlapsBuilding(rect,sides,o));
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

export type PlacementSide = 'front' | 'side' | 'rear';

function behindHouse(site:Site, rect:Point[]) {
  const local:Point[]=rect.map(p=>[dot(p,site.lateral),dot(p,site.insideDirection)]);
  const start=Math.min(...local.map(p=>p[1]));
  if (start>=site.backWall-EPS) return true;
  if (start<site.rearStart-EPS) return false;
  let behindFacade=false;
  for (const [p,q] of segments(local)) {
    for (const [a,b] of site.profile) {
      const lo=Math.max(Math.min(p[0],q[0]),a[0]), hi=Math.min(Math.max(p[0],q[0]),b[0]);
      if (hi<lo) continue;
      if (hi-lo>EPS) behindFacade=true;
      if (Math.abs(p[0]-q[0])<EPS) {
        if (Math.min(p[1],q[1])<lineDepth(a,b,lo)-EPS) return false;
      } else if (lineDepth(p,q,lo)<lineDepth(a,b,lo)-EPS || lineDepth(p,q,hi)<lineDepth(a,b,hi)-EPS) {
        return false;
      }
    }
  }
  return behindFacade;
}

export function placementSide(site:Site, pose:Pose, dims:Dims):PlacementSide {
  if (behindHouse(site,rectRing(pose,dims))) return 'rear';
  return site.houseDepth !== null && dot([pose.x,pose.y],site.insideDirection) < site.houseDepth ? 'front' : 'side';
}

interface Line { normal:Point; offset:number }

/** Clip possible centers to a half plane. All four corners must clear a supporting wall. */
function clip(poly:Point[], normal:Point, offset:number):Point[] {
  const result:Point[] = [];
  for (let i=0;i<poly.length;i++) {
    const a=poly[i], b=poly[(i+1)%poly.length];
    const u=dot(a,normal)-offset, v=dot(b,normal)-offset;
    if (u>=-EPS) result.push(a);
    if ((u>EPS && v < -EPS) || (v>EPS && u < -EPS)) {
      const t=u/(u-v);
      result.push([a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t]);
    }
  }
  return result;
}

function support(n:Point, c:number, s:number, dims:Dims) {
  return (Math.abs(n[0]*c+n[1]*s)*dims.width+Math.abs(n[1]*c-n[0]*s)*dims.depth)/2;
}

function candidateRegion(site:Site, dims:Dims, c:number, s:number, rearOnly:boolean) {
  const {x0,x1,y0,y1} = site.box;
  let region:Point[] = [[x0,y0],[x1,y0],[x1,y1],[x0,y1]];
  if (rearOnly) region = clip(region,site.insideDirection,site.rearStart+support(site.insideDirection,c,s,dims));
  for (const edge of site.supports) {
    if (!region.length) break;
    const offset=dot(edge.inward,edge.a);
    region=clip(region,edge.inward,offset+support(edge.inward,c,s,dims));
  }
  return region;
}

function boxGapSquared(a:Bounds,b:Bounds) {
  const x=Math.max(0,a.x0-b.x1,b.x0-a.x1), y=Math.max(0,a.y0-b.y1,b.y0-a.y1);
  return x*x+y*y;
}

function pointSegmentSquared(p:Point,a:Point,b:Point) {
  const dx=b[0]-a[0], dy=b[1]-a[1];
  const t=Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dy)/(dx*dx+dy*dy || 1)));
  return (p[0]-a[0]-t*dx)**2+(p[1]-a[1]-t*dy)**2;
}

function gapSquared(sides:[Point,Point][], a:Point, b:Point) {
  let best=Infinity;
  for (const [p,q] of sides) {
    if (crosses(p,q,a,b)) return 0;
    best=Math.min(best,pointSegmentSquared(p,a,b),pointSegmentSquared(a,p,q),pointSegmentSquared(b,p,q));
  }
  return best;
}

function obstacleGap(sides:[Point,Point][], obstacle:Site['obstacles'][number]) {
  let gap=Infinity;
  for (const [a,b] of obstacle.edges) gap=Math.min(gap,gapSquared(sides,a,b));
  return Math.sqrt(gap);
}

// A feasibility search only needs distances up to its target. During ranking,
// a candidate can be discarded as soon as any wall falls below the incumbent.
function nearestBuildingGap(site:Site, rect:Point[], sides:[Point,Point][], ceiling=Infinity, rejectBelow=0) {
  const box=bounds(rect);
  let gap=ceiling;
  for (const obstacle of site.context) {
    if (boxGapSquared(box,obstacle.box)>=gap*gap) continue;
    gap=Math.min(gap,obstacleGap(sides,obstacle));
    if (gap<rejectBelow) break;
  }
  return gap;
}

interface RankedPose { pose:Pose; gap:number; corner:number }

function improvement(next:RankedPose, old:RankedPose|null) {
  if (!old) return true;
  if (next.gap>old.gap+.002) return true;
  if (old.gap>next.gap+.002) return false;
  return next.corner<old.corner-.002;
}

function orientations(site:Site) {
  const edges=[...site.edges].sort((a,b)=>distance(b.a,b.b)-distance(a.a,a.b));
  const angles:number[]=[];
  const add=(angle:number) => {
    const r=((angle%180)+180)%180;
    if (!angles.some(a=>Math.min(Math.abs(a-r),180-Math.abs(a-r))<.2)) angles.push(r);
  };
  const baseline=Math.atan2(edges[0].b[1]-edges[0].a[1],edges[0].b[0]-edges[0].a[0])/RAD;
  for (const {a,b} of edges.slice(0,12)) {
    if (distance(a,b)<6) continue;
    const r=Math.atan2(b[1]-a[1],b[0]-a[0])/RAD;
    add(r);add(r+90);
  }
  const wallSegments=site.nearby.flatMap(o=>o.edges).sort(([a,b],[c,d])=>distance(c,d)-distance(a,b));
  for (const [a,b] of wallSegments.slice(0,18)) {
    const r=Math.atan2(b[1]-a[1],b[0]-a[0])/RAD;
    add(r);add(r+90);
  }
  for (let r=0;r<180;r+=15) add(baseline+r);
  return angles;
}

/** Edge/corner contact positions preserve thin feasible strips between the buildings and setbacks. */
function contactLines(site:Site,dims:Dims,c:number,s:number,region:Point[],minGap:number) {
  const xAxis:Point=[c,s], yAxis:Point=[-s,c];
  const lines:Line[]=[], seen=new Set<string>();
  const add=(normal:Point,offset:number)=>{
    if (!region.some(p=>dot(p,normal)>=offset-EPS) || !region.some(p=>dot(p,normal)<=offset+EPS)) return;
    const key=[normal[0],normal[1],offset].map(n=>Math.round(n*10000)).join(',');
    if (!seen.has(key)) {seen.add(key);lines.push({normal,offset});}
  };
  const addCorners=(p:Point,margin:number,shape=dims) => {
    for (const axis of [xAxis,yAxis]) {
      const offset=dot(axis,p),reach=support(axis,c,s,shape)+margin;
      add(axis,offset+reach);add(axis,offset-reach);
    }
  };
  const depthReach=support(site.insideDirection,c,s,dims);
  add(site.insideDirection,site.rearStart+depthReach);
  add(site.insideDirection,site.backWall+depthReach);
  const across=support(site.lateral,c,s,dims);
  for (const [a,b] of site.profile) {
    add(site.lateral,a[0]-across);add(site.lateral,b[0]+across);
  }
  for (const e of site.edges) {
    const margin=e.kind==='front' ? 0 : SETBACK;
    add(e.inward,dot(e.inward,e.a)+support(e.inward,c,s,dims)+margin);
    addCorners(e.a,margin);
  }
  const margin=minGap || .001;
  const shape=minGap ? dims : roofFootprint(dims);
  for (const o of site.nearby) {
    for (const [a,b] of o.edges) {
      const len=distance(a,b),n:Point=[(b[1]-a[1])/len,(a[0]-b[0])/len];
      const reach=support(n,c,s,shape)+margin;
      add(n,dot(n,a)+reach);add(n,dot(n,a)-reach);
      addCorners(a,margin,shape);
    }
  }
  return lines;
}

function findPlacement(site:Site,dims:Dims,rearOnly:boolean,rank:boolean,minGap=0):Pose|null {
  const roofDims=roofFootprint(dims);
  const rearCorners=site.edges.filter(e=>e.kind==='rear').flatMap(e=>[e.a,e.b]);
  let best:RankedPose|null=null;
  function inspect(pose:Pose):boolean {
    const rect=rectRing(pose,dims), sides=segments(rect);
    if (rearOnly && !behindHouse(site,rect)) return false;
    if (!lotContains(site,rect,sides)) return false;
    const roof=rectRing(pose,roofDims);
    if (collides(site,roof,segments(roof),site.context)) return false;
    if (site.edges.some(e=>e.kind!=='front' && gapSquared(sides,e.a,e.b)<(SETBACK-EPS)**2)) return false;
    if (!rank && !minGap) return true;
    const rejectBelow=Math.max(minGap-EPS,best ? best.gap-.002 : 0);
    const gap=nearestBuildingGap(site,rect,sides,rank ? Infinity : minGap,rejectBelow);
    if (gap<rejectBelow) return false;
    if (!rank) return true;
    const corner=Math.min(...rearCorners.map(p=>distance([pose.x,pose.y],p)));
    const candidate={pose,gap,corner};
    if (improvement(candidate,best)) best=candidate;
    return true;
  }

  for (const rotation of orientations(site)) {
    const c=Math.cos(rotation*RAD),s=Math.sin(rotation*RAD);
    const region=candidateRegion(site,dims,c,s,rearOnly);
    if (!region.length) continue;
    const box=bounds(region), seen=new Set<string>();
    function tryCenter(x:number,y:number) {
      if (x<box.x0-EPS || x>box.x1+EPS || y<box.y0-EPS || y>box.y1+EPS) return false;
      const key=Math.round(x*1000)+','+Math.round(y*1000);
      if (seen.has(key)) return false;
      seen.add(key);
      return inspect({x,y,rotation}) && !rank;
    }
    for (const p of [centerOf(region),...region]) if (tryCenter(...p)) return {x:p[0],y:p[1],rotation};
    const step=Math.max(3,Math.max(box.x1-box.x0,box.y1-box.y0)/18);
    for (let y=box.y0;y<=box.y1+EPS;y+=step) {
      for (let x=box.x0;x<=box.x1+EPS;x+=step) if (tryCenter(x,y)) return {x,y,rotation};
    }
    // Avoid a quadratic contact arrangement on a park-sized record. Exact polygon
    // checks still apply to every sampled position and to all pointer edits.
    if (site.edges.length>120) continue;
    const lines=contactLines(site,dims,c,s,region,minGap);
    for (let i=0;i<lines.length;i++) for (let j=0;j<i;j++) {
      const {normal:[a,b],offset:k}=lines[i], {normal:[e,f],offset:l}=lines[j];
      const det=a*f-b*e;
      if (Math.abs(det)<1e-6) continue;
      const x=(k*f-b*l)/det, y=(a*l-k*e)/det;
      if (tryCenter(x,y)) return {x,y,rotation};
    }
  }
  // Interior maxima (between two buildings) need not touch any surveyed edge.
  // Refine the strongest seed at progressively finer translation and angle steps.
  let winner=best as RankedPose|null;
  if (winner && rank) {
    for (const step of [2,1,.5,.25,.125,.0625]) {
      for (let i=0;i<8;i++) {
        const origin=winner.pose;
        for (const dx of [-step,0,step]) for (const dy of [-step,0,step]) {
          for (const turn of [-step,0,step]) inspect({x:origin.x+dx,y:origin.y+dy,rotation:origin.rotation+turn});
        }
        winner=best ?? winner;
        if (winner.pose===origin) break;
      }
    }
  }
  return winner?.pose ?? null;
}

interface Placement {
  pose:Pose|null;
  size:number;
  verdict:Verdict;
  nearestSize:number|null;
  alternative:{pose:Pose;size:number;side:PlacementSide}|null;
  tighter:{pose:Pose;size:number;verdict:Verdict;nearestBuilding:number}|null;
}

export function autoPlace(site:Site,sqft=TYPES.detached.def,stories:1|2=1,beds=2):Placement {
  const designs:{size:number;dims:Dims}[]=[];
  for (let size=sqft;size>=TYPES.detached.min;size-=SQFT_STEP)
    designs.push({size,dims:footprint(size,stories,beds)});

  function largest(rearOnly:boolean,minGap=0,count=designs.length) {
    function tryDesign(i:number) {
      const {size,dims}=designs[i], pose=findPlacement(site,dims,rearOnly,false,minGap);
      return pose ? {size,dims,pose} : null;
    }
    // Find the largest fitting Studio step in each run of nested footprints.
    // A different interior layout can change the aspect ratio, starting a new run.
    let first=0;
    while (first<count) {
      const requested=tryDesign(first);
      if (requested) return requested;
      let end=first+1;
      while (end<count && designs[end].dims.width<=designs[end-1].dims.width+EPS &&
          designs[end].dims.depth<=designs[end-1].dims.depth+EPS) end++;
      if (end>first+1) {
        let fit=tryDesign(end-1);
        if (fit) {
          let lo=first,hi=end-1;
          while (hi-lo>1) {
            const mid=Math.floor((lo+hi)/2), trial=tryDesign(mid);
            if (trial) {fit=trial;hi=mid;} else lo=mid;
          }
          return fit;
        }
      }
      first=end;
    }
    return null;
  }
  function rank(design:{size:number;dims:Dims;pose:Pose},minGap:number) {
    const {size,dims}=design;
    const pose=findPlacement(site,dims,true,true,minGap) ?? design.pose;
    const rect=rectRing(pose,dims);
    return {size,pose,verdict:evaluateFit(site,pose,dims),nearestBuilding:nearestBuildingGap(site,rect,segments(rect))};
  }

  const spacious=largest(true,PREFERRED_BUILDING_GAP);
  const largerCount=spacious ? designs.findIndex(design=>design.size===spacious.size) : designs.length;
  const larger=largest(true,0,largerCount);
  const largerPlan=larger ? rank(larger,0) : null;
  // Ranking refines the sampled poses. If that reveals a roomy spot at a
  // larger size, it also qualifies as the default.
  let selected=largerPlan;
  if (spacious && (!selected || selected.nearestBuilding<PREFERRED_BUILDING_GAP-EPS)) {
    selected=rank(spacious,PREFERRED_BUILDING_GAP);
  }
  if (selected) {
    const {pose,size,verdict}=selected;
    return {pose,size,verdict,nearestSize:size<sqft ? size : null,alternative:null,
      tighter:largerPlan && largerPlan.size>size ? largerPlan : null};
  }
  const other=largest(false);
  return {size:sqft,pose:null,tighter:null,nearestSize:other?.size ?? null,
    alternative:other ? {pose:other.pose,size:other.size,side:placementSide(site,other.pose,other.dims)} : null,
    verdict:{fits:false,reason:'No detached layout of 400 sq ft or more fits in the rear yard.',frontYard:false,
      dimensions:[],clearances:{side:null,rear:null,house:null},yardLeft:Math.max(0,Math.round(site.openArea))}};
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
