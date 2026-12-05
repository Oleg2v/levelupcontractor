/** Select an unobstructed view of the proposed footprint without changing any County massing. */
import { contains, type LotData, type Pt } from '../data';
import type { Pose, Dims } from '../fit';

function crosses(a:Pt,b:Pt,c:Pt,d:Pt):boolean {
  const side=(p:Pt,q:Pt,r:Pt)=>(q[0]-p[0])*(r[1]-p[1])-(q[1]-p[1])*(r[0]-p[0]);
  return side(a,b,c)*side(a,b,d)<0 && side(c,d,a)*side(c,d,b)<0;
}

export function clearView(data:LotData,pose:Pose,dims:Dims,yaw:number,polar:number,radius:number) {
  const radians=Math.PI/180, angle=pose.rotation*radians, c=Math.cos(angle),s=Math.sin(angle);
  const probes:{p:Pt;z:number}[]=[];
  for(const i of [-.46,0,.46]) for(const j of [-.46,0,.46]) {
    const x=i*dims.width,y=j*dims.depth;
    probes.push({p:[pose.x+c*x-s*y,pose.y+s*x+c*y],z:i===0&&j===0?11:5});
  }
  const solids=data.buildings.map(b=>{
    const z=b.onLot?0:b.ground??0;
    return {ring:b.ring,lo:z,hi:z+(b.height??14)};
  });
  function blocked(eye:Pt,altitude:number,p:Pt,z:number) {
    return solids.some(b=>{
      if(b.hi<=z||b.lo>=altitude)return false;
      const near=Math.max(0,(b.lo-z)/(altitude-z)),far=Math.min(1,(b.hi-z)/(altitude-z));
      const point=(t:number):Pt=>[p[0]+(eye[0]-p[0])*t,p[1]+(eye[1]-p[1])*t];
      const a=point(near),end=point(far);
      if(contains(a,b.ring)||contains(end,b.ring))return true;
      return b.ring.some((v,i)=>crosses(a,end,v,b.ring[(i+1)%b.ring.length]));
    });
  }
  let winner={yaw,polar},best=Infinity;
  for(const tilt of [polar,Math.min(polar,38)]) for(const offset of [0,35,-35,70,-70,110,-110,155,-155,180]){
    const azimuth=yaw+offset*radians,horizontal=radius*Math.sin(tilt*radians);
    const eye:Pt=[horizontal*Math.sin(azimuth),-horizontal*Math.cos(azimuth)];
    const altitude=3+radius*Math.cos(tilt*radians);
    const hidden=probes.filter(({p,z})=>blocked(eye,altitude,p,z)).length;
    const score=hidden+Math.abs(offset)/500+(polar-tilt)/160;
    if(score<best){best=score;winner={yaw:azimuth,polar:tilt};}
    if(score===0) return winner;
  }
  return winner;
}
