/** Survey geometry, in feet. All context plates, ink and buildings share buffers by material.
 * Building pads sit at ELEV − HEIGHT. Triangulating the land around these pads retains
 * their elevations, including where the surrounding street is many feet lower. */
import * as T from 'three';
import type { LotData, Pt, Ring } from '../data';
import { centerOf, classifyEdges, closestPoint, distance, ringArea } from '../edges';

const color = (hex: string) => new T.Color(hex);
const paper = color('#efebe2'), peach = color('#f2cbae');
const shown = (t: number) => Math.min(1, Math.max(0, t));
const DECK = .52;
const flat = (ring: Ring) => {
  const points: Ring = [];
  for (const p of ring) if (!points.length || p[0] !== points.at(-1)![0] || p[1] !== points.at(-1)![1]) points.push(p);
  if (points.length && points[0][0] === points.at(-1)![0] && points[0][1] === points.at(-1)![1]) points.pop();
  return points;
};
export function inside(x: number, y: number, ring: Ring) {
  let hit = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i], b = ring[j];
    if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) hit = !hit;
  }
  return hit;
}
type XYZ = [number, number, number];
const vertex = ([x,y]: Pt, z:number):XYZ => [x,z,-y];

/** A plain expanded triangle batch keeps per-wall normals and per-roof color independent. */
class Faces {
  positions: number[] = [];
  colors: number[] = [];
  triangle(a: XYZ,b: XYZ,c: XYZ, tint: T.Color) {
    this.positions.push(...a,...b,...c);
    for (let i=0;i<3;i++) this.colors.push(tint.r,tint.g,tint.b);
  }
  wall(a: Pt, b: Pt, aBottom: number,bBottom: number,aTop: number,bTop: number,tint:T.Color) {
    const aa=vertex(a,aTop), bb=vertex(b,bTop), cc=vertex(b,bBottom), dd=vertex(a,aBottom);
    this.triangle(aa,bb,cc,tint); this.triangle(aa,cc,dd,tint);
  }
  surface(outline:Ring, holes:Ring[], height:(p:Pt)=>number,tint:T.Color) {
    const vector=(r:Ring)=>r.map(([x,y])=>new T.Vector2(x,y));
    const triangles=T.ShapeUtils.triangulateShape(vector(outline), holes.map(vector));
    const vertices=[...outline,...holes.flat()].map(p=>vertex(p,height(p)));
    for (const [a,b,c] of triangles) this.triangle(vertices[a],vertices[b],vertices[c],tint);
  }
  mesh() {
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute(this.positions,3));
    geometry.setAttribute('color',new T.Float32BufferAttribute(this.colors,3));
    geometry.computeVertexNormals();
    const material=new T.MeshStandardMaterial({vertexColors:true,roughness:.96,side:T.DoubleSide});
    const mesh=new T.Mesh(geometry,material);
    mesh.receiveShadow=true;
    return mesh;
  }
}
function lineSegments(points:number[], ink:string, opacity:number) {
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(points,3));
  return new T.LineSegments(g,new T.LineBasicMaterial({color:ink,transparent:true,opacity,depthWrite:false}));
}
function segment(buffer:number[], a:Pt,b:Pt,za:number,zb=za) {
  buffer.push(...vertex(a,za),...vertex(b,zb));
}

export function buildBlock(data:LotData, contactShadows:boolean) {
  const root=new T.Group();
  const outline=flat(data.lot.rings[0]);
  const house=data.buildings.filter(b=>b.onLot).sort((a,b)=>Math.abs(ringArea(b.ring))-Math.abs(ringArea(a.ring)))[0];
  const datum=house?.ground??0;
  const buildings=data.buildings.map((b,index)=>({
    ...b,index,ring:flat(b.ring),center:centerOf(b.ring),ground:(b.ground??datum)-datum,
  })).filter(b=>b.ring.length>=3);
  // The selected lot is a level pad. Its accessories are seated on that same pad.
  for (const b of buildings) if (b.onLot) b.ground=0;
  const rings=[outline,...data.neighbors.map(flat)];
  const heights=new Map<Pt,number>();
  for (const b of buildings) for (const p of b.ring) heights.set(p,b.ground);
  const lotEdges=classifyEdges(data);
  function ground(p:Pt) {
    const recorded=heights.get(p);
    if (recorded!==undefined) return recorded;
    if (inside(p[0],p[1],outline)) return 0;
    let sum=0,weight=0;
    for (const b of buildings) {
      const d2=(p[0]-b.center[0])**2+(p[1]-b.center[1])**2+25;
      const w=1/(d2*d2);
      sum+=w*b.ground; weight+=w;
    }
    // The selected pad is level right up to its boundary. Transition the interpolated
    // hillside back into the shared plate edges, keeping the street mesh below the pad.
    let boundaryDistance=Infinity;
    for(const e of lotEdges) boundaryDistance=Math.min(boundaryDistance,distance(p,closestPoint(p,e.a,e.b)));
    const blend=shown((boundaryDistance-12)/36);
    return sum/(weight||1)*blend*blend*(3-2*blend);
  }
  const pads=new Faces(), focusPad=new Faces(), masses=new Faces();
  const neighborhoodInk:number[]=[], orangeInk:number[]=[], hatching:number[]=[];
  const ordered=rings.slice(1).sort((a,b)=>Math.hypot(...centerOf(a))-Math.hypot(...centerOf(b)));
  for (const [i,ring] of [outline,...ordered].entries()) {
    if (ring.length<3) continue;
    const focus=i===0, faces=focus?focusPad:pads;
    const height=focus?()=>0:ground;
    const owned=buildings.filter(b=>inside(...b.center,ring)&&b.ring.every(p=>inside(...p,ring)));
    const exclusions=focus ? data.lot.rings.slice(1).map(flat) : [];
    const holes=[...exclusions,...owned.map(b=>b.ring)];
    faces.surface(ring,holes,height,paper);
    for (const b of owned) faces.surface(b.ring,[],()=>b.ground,paper);
    for (let j=0;j<ring.length;j++) {
      const a=ring[j],b=ring[(j+1)%ring.length], za=height(a),zb=height(b);
      faces.wall(a,b,za-DECK-2,zb-DECK-2,za,zb,color('#c2bcb0'));
      segment(focus?orangeInk:neighborhoodInk,a,b,za+.035,zb+.035);
    }
  }
  const plates=pads.mesh(), selected=focusPad.mesh();
  root.add(plates,selected);
  const selectedColors=selected.geometry.getAttribute('color');
  const initialColors=new Float32Array(selectedColors.array);
  const warmRatio=new T.Color(peach.r/paper.r,peach.g/paper.g,peach.b/paper.b);
  const buildingsInfo:{start:number;end:number;base:number;delay:number;index:number}[]=[];
  const contactPositions:number[]=[],contactColors:number[]=[];
  const roofEdge:number[]=[], lineInfo:{start:number;end:number;base:number;delay:number}[]=[];
  for (const b of buildings) {
    const start=masses.positions.length/3, ls=roofEdge.length;
    const z=b.ground,roof=z+(b.height??14);
    const wallInk=b.height==null?'#f5f0e6':'#e9e3d8', roofInk=b.height==null?'#fffdf4':'#f7f3e9';
    masses.surface(b.ring,[],()=>roof,color(roofInk));
    for (let i=0;i<b.ring.length;i++) {
      const a=b.ring[i],c=b.ring[(i+1)%b.ring.length];
      masses.wall(a,c,z-.02,z-.02,roof,roof,color(wallInk));
      segment(roofEdge,a,c,roof+.025);
    }
    // A small occlusion gradient at the foot of each wall seats the white paper
    // mass on its plate even where it faces away from the sun.
    if(contactShadows) {
      const ccw=b.ring.reduce((sum,a,i)=>{const c=b.ring[(i+1)%b.ring.length];return sum+a[0]*c[1]-c[0]*a[1];},0)>0;
      for(let i=0;i<b.ring.length;i++) {
        const a=b.ring[i],c=b.ring[(i+1)%b.ring.length];
        const dx=c[0]-a[0],dy=c[1]-a[1],scale=(ccw?1:-1)*1.35/(Math.hypot(dx,dy)||1);
        const ao:Pt=[a[0]+dy*scale,a[1]-dx*scale],co:Pt=[c[0]+dy*scale,c[1]-dx*scale];
        for(const [p,alpha] of [[a,.20],[ao,0],[co,0],[a,.20],[co,0],[c,.20]] as [Pt,number][]) {
          contactPositions.push(...vertex(p,z+.025));contactColors.push(.055,.043,.035,alpha);
        }
      }
    }
    const delay=Math.min(.48, Math.hypot(...b.center)*.002);
    buildingsInfo.push({start,end:masses.positions.length/3,base:z,delay,index:b.index});
    lineInfo.push({start:ls/3,end:roofEdge.length/3,base:z,delay});
  }
  const buildingsMesh=masses.mesh();
  buildingsMesh.castShadow=true;
  const roofLines=lineSegments(roofEdge,'#5e5649',.19);
  const outlines=lineSegments(neighborhoodInk,'#5e5749',.48);
  const selection=lineSegments(orangeInk,'#d2560b',1);
  const edges=lotEdges;
  for (const e of edges) {
    if (e.kind==='front') continue;
    const [dx,dy]=[e.b[0]-e.a[0],e.b[1]-e.a[1]],length=Math.hypot(dx,dy);
    if (length<.02) continue;
    const point=(along:number,inset:number):Pt=>[e.a[0]+along*dx/length+inset*e.inward[0],e.a[1]+along*dy/length+inset*e.inward[1]];
    segment(hatching,point(0,4),point(length,4),.055);
    for (let s=1;s<length-1;s+=2) {
      const diagonal=Math.min(4,length-s);
      const end=point(s+diagonal,diagonal);
      if(inside(...end,outline)) segment(hatching,point(s,0),end,.05);
    }
  }
  if(contactShadows && contactPositions.length) {
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute(contactPositions,3));
    geometry.setAttribute('color',new T.Float32BufferAttribute(contactColors,4));
    root.add(new T.Mesh(geometry,new T.MeshBasicMaterial({vertexColors:true,transparent:true,side:T.DoubleSide,depthWrite:false})));
  }
  // A real-width strip survives WebGL's one-device-pixel line width on Retina phones.
  const rimFaces=new Faces();
  for(const edge of edges) {
    const a=vertex(edge.a,.07),b=vertex(edge.b,.07),width=.33;
    const c:XYZ=[b[0]+edge.inward[0]*width,.07,b[2]-edge.inward[1]*width];
    const d:XYZ=[a[0]+edge.inward[0]*width,.07,a[2]-edge.inward[1]*width];
    rimFaces.triangle(a,b,c,paper);rimFaces.triangle(a,c,d,paper);
  }
  const rimGeometry=new T.BufferGeometry();
  rimGeometry.setAttribute('position',new T.Float32BufferAttribute(rimFaces.positions,3));
  const rim=new T.Mesh(rimGeometry,new T.MeshBasicMaterial({color:'#de610c',side:T.DoubleSide,toneMapped:false}));
  root.add(rim);
  const hatch=lineSegments(hatching,'#a4673a',.55);
  root.add(buildingsMesh, roofLines,outlines,selection,hatch);
  // A continuous street surface beneath the plates extends into the scene fog.
  const terrain=new T.PlaneGeometry(1600,1600,80,80);
  terrain.rotateX(-Math.PI/2);
  const terrainPos=terrain.getAttribute('position');
  const steep=Math.max(...buildings.map(b=>Math.abs(b.ground)),0)>14;
  for(let i=0;i<terrainPos.count;i++) {
    const p:Pt=[terrainPos.getX(i),-terrainPos.getZ(i)];
    terrainPos.setY(i,ground(p)-(steep?9:.12)-DECK);
  }
  terrain.computeVertexNormals();
  const street=new T.Mesh(terrain,new T.MeshStandardMaterial({color:'#d4d0c8',roughness:1}));
  street.receiveShadow=true;root.add(street);
  const position=buildingsMesh.geometry.getAttribute('position'), roofPosition=roofLines.geometry.getAttribute('position');
  const source=new Float32Array(position.array), rawColors=new Float32Array(buildingsMesh.geometry.getAttribute('color').array);
  const edgeSource=new Float32Array(roofPosition.array);
  function reveal(time:number) {
    const rise=(delay:number)=>1-(1-shown((time-.20-delay)/.64))**4;
    for(const b of buildingsInfo) {
      const scale=rise(b.delay);
      for(let i=b.start;i<b.end;i++) position.setY(i,b.base+(source[i*3+1]-b.base)*scale);
    }
    for(const b of lineInfo) {
      const scale=rise(b.delay);
      for(let i=b.start;i<b.end;i++) roofPosition.setY(i,b.base+(edgeSource[i*3+1]-b.base)*scale);
    }
    position.needsUpdate=roofPosition.needsUpdate=true;
    const draw=(line:T.LineSegments,progress:number)=>line.geometry.setDrawRange(0,2*Math.floor(line.geometry.getAttribute('position').count/2*shown(progress)));
    draw(outlines,time/.78);draw(selection,(time-.62)/.44);draw(hatch,(time-.94)/.48);
    rimGeometry.setDrawRange(0,6*Math.floor(edges.length*shown((time-.62)/.44)));
    const warmth=shown((time-.7)/.55);
    for(let i=0;i<selectedColors.count;i++) selectedColors.setXYZ(i,
      initialColors[i*3]*(1+warmth*(warmRatio.r-1)),
      initialColors[i*3+1]*(1+warmth*(warmRatio.g-1)),
      initialColors[i*3+2]*(1+warmth*(warmRatio.b-1)));
    selectedColors.needsUpdate=true;
  }
  function pulse(weight:number) {
    rim.material.color.set('#de610c').lerp(new T.Color('#ff960f'),weight);
    selected.material.emissive.set('#c58542');
    selected.material.emissiveIntensity=weight*.32;
  }
  const tint=color('#bb895e');
  const weights=new Map<number,number>();
  let conversion:number|null=null,startTime=0;
  function selectBuilding(index:number|null) {
    conversion=index;startTime=performance.now();
    if(index!==null && !weights.has(index)) weights.set(index,0);
  }
  function updateTint(now:number) {
    if(!weights.size) return false;
    let moving=false;
    const colors=buildingsMesh.geometry.getAttribute('color');
    for(const b of buildingsInfo) {
      const current=weights.get(b.index);
      if(current===undefined) continue;
      const target=b.index===conversion?1:0;
      if(current===target) continue;
      const k=Math.min(1,Math.max(0,(now-startTime)/260));
      const weight=current+(target-current)*k;
      for(let i=b.start;i<b.end;i++) colors.setXYZ(i,rawColors[i*3]*(1+weight*(tint.r-1)),rawColors[i*3+1]*(1+weight*(tint.g-1)),rawColors[i*3+2]*(1+weight*(tint.b-1)));
      colors.needsUpdate=true;
      if(k<1) moving=true;
      if(k===1 && target===0) weights.delete(b.index);
      else weights.set(b.index,weight);
    }
    return moving;
  }
  return {root,reveal,selectBuilding,updateTint,pulse,house,edges,buildings,buildingsMesh,buildingsInfo};
}
