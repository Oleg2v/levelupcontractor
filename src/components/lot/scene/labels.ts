/** Drafting marks stay in screen pixels while their witnesses stay attached to the plan.
 * Route callouts into free space on the drawing, with leaders back to their survey points. */
import type { Pt } from '../data';

export interface Dimension { from:Pt; to:Pt; label:string }
type Projection = (x:number,y:number,height?:number)=>{x:number;y:number};
type Rect = [number, number, number, number];
type Anchor = {point:Pt; height:number; text:string; kind:string};
const ns='http://www.w3.org/2000/svg';
function path(cls:string) {
  const p=document.createElementNS(ns,'path');
  p.setAttribute('class',cls);
  return p;
}
export function annotations(host:HTMLElement, supportsBlur:boolean) {
  const layer=document.createElement('div');
  layer.className='lp-drawing';
  const svg=document.createElementNS(ns,'svg');
  svg.setAttribute('aria-hidden','true');
  const marks=path('lp-measure-lines'), leaders=path('lp-leaders');
  svg.append(marks,leaders);
  layer.append(svg);
  const north=document.createElement('div');
  north.className='lp-north';
  north.innerHTML='<span>N</span><i></i>';
  const scale=document.createElement('div');
  scale.className='lp-scale';
  const bar=document.createElement('i'), length=document.createElement('span');
  scale.append(bar,length);
  layer.append(north,scale);
  if(supportsBlur) layer.classList.add('lp-tilt');
  host.append(layer);
  const records:{el:HTMLElement;anchor:Anchor;width:number;height:number}[]=[];
  let staticCount=0, dimensions:Dimension[]=[];
  let modelRing:Pt[] = [], bottom=0, roof=0;
  function reserveModel(ring:Pt[],base:number,top:number) {
    modelRing=ring; bottom=base; roof=top;
  }
  function record(anchor:Anchor) {
    const el=document.createElement('span');
    el.dataset.lotLabel=anchor.kind;
    el.className='lp-tag lp-'+anchor.kind;
    el.textContent=anchor.text;
    layer.append(el);
    return {el,anchor,width:0,height:0};
  }
  function add(anchor:Anchor) {
    records.push(record(anchor));staticCount=records.length;
  }
  function setDimensions(next:Dimension[]) {
    dimensions=next;
    while(records.length>staticCount+next.length) records.pop()!.el.remove();
    next.forEach((d,i)=>{
      const anchor:Anchor={point:[(d.from[0]+d.to[0])*.5,(d.from[1]+d.to[1])*.5],height:.6,text:d.label,kind:'dimension'};
      const existing=records[staticCount+i];
      if(!existing) {records.push(record(anchor));return;}
      existing.anchor=anchor;
      if(existing.el.textContent!==anchor.text) {existing.el.textContent=anchor.text;existing.width=0;}
    });
  }
  function draw(project:Projection,width:number,height:number,angle:number,scalePixels:number,ready:boolean) {
    north.style.setProperty('--north',angle+'rad');
    const feet=scalePixels*20>94?10:20;
    bar.style.width=Math.max(5,feet*scalePixels)+'px';length.textContent=feet+' ft';
    let ink='';
    for(const d of dimensions) {
      const a=project(...d.from,.7),b=project(...d.to,.7);
      const l=Math.hypot(b.y-a.y,b.x-a.x);
      if(l<.5) continue;
      const nx=(b.y-a.y)/l*3.5,ny=(a.x-b.x)/l*3.5;
      ink+='M'+a.x+' '+a.y+'L'+b.x+' '+b.y+'M'+(a.x-nx)+' '+(a.y-ny)+'l'+2*nx+' '+2*ny+'M'+(b.x-nx)+' '+(b.y-ny)+'l'+2*nx+' '+2*ny;
    }
    marks.setAttribute('d',ink);
    const occupied:Rect[]=[[0,height-66,120,height],[0,0,width,38]];
    // Reserve the projected silhouette's envelope as the building moves, lands and turns.
    if(modelRing.length) {
      const box:Rect=[Infinity,Infinity,-Infinity,-Infinity];
      for(const [x,y] of modelRing) for(const z of [bottom,roof]) {
        const p=project(x,y,z);
        box[0]=Math.min(box[0],p.x);box[1]=Math.min(box[1],p.y);
        box[2]=Math.max(box[2],p.x);box[3]=Math.max(box[3],p.y);
      }
      occupied.push(box);
    }
    const handle=host.querySelector<HTMLElement>('[data-lot-rotate]:not([hidden])');
    if(handle) {
      const r=handle.getBoundingClientRect(),stage=host.getBoundingClientRect();
      occupied.push([r.left-stage.left-3,r.top-stage.top-3,r.right-stage.left+3,r.bottom-stage.top+3]);
    }
    let lead='';
    // Keep dimensions ahead of the secondary setback caption when space is tight.
    const ordered=[...records.filter(r=>r.anchor.kind!=='setback'),...records.filter(r=>r.anchor.kind==='setback')];
    for(const r of ordered) {
      const p=project(...r.anchor.point,r.anchor.height);
      const el=r.el, isDim=r.anchor.kind==='dimension';
      if(!r.width) {r.width=el.offsetWidth;r.height=el.offsetHeight;}
      const w=r.width,h=r.height,pad=7;
      const visible=ready && p.x>=0 && p.x<=width && p.y>=0 && p.y<=height;
      let spot:Rect|undefined;
      const clear=(x:number,y:number) => x>=pad && x+w<=width-pad && y>=pad && y+h<=height-pad &&
        !occupied.some(([l,t,right,b]) => x<right+3 && x+w>l-3 && y<b+3 && y+h>t-3);
      if(visible) {
        const shifts=isDim?[[0,-h-4],[0,5],[-w*.63,6],[w*.63,6],[0,-h-24],[0,24]]
          :r.anchor.kind==='house'?[[0,-h-16],[-w*.24,-h-28],[w*.24,-h-28],[0,15]]
          :[[0,16],[0,-h-16],[w*.38,18],[-w*.38,-h-20]];
        for(const [dx,dy] of shifts) {
          const x=Math.max(pad,Math.min(width-w-pad,p.x-w/2+dx)),y=p.y+dy;
          if(!clear(x,y)) continue;
          spot=[x,y,x+w,y+h];break;
        }
        if(!spot && w<=width-2*pad) {
          // Project onto the boundaries of the remaining free regions. Long house pills
          // can sit beside a roof or above the drawing with a witness back to the house.
          const left=Math.max(pad,Math.min(width-w-pad,p.x-w/2)), top=p.y-h-5;
          const xs=[left,pad,width-w-pad], ys=[top,pad,height-h-pad];
          for(const [l,t,right,b] of occupied) {xs.push(l-w-4,right+4);ys.push(t-h-4,b+4);}
          let best=Infinity;
          for(const x of xs) for(const y of ys) {
            const score=(x-left)**2+(y-top)**2;
            if(score<best && clear(x,y)) {spot=[x,y,x+w,y+h];best=score;}
          }
        }
      }
      el.style.opacity=spot?'1':'0';
      if(!spot) continue;
      occupied.push(spot);
      el.style.transform='translate3d('+spot[0]+'px,'+spot[1]+'px,0)';
      const toX=Math.max(spot[0]+4,Math.min(spot[2]-4,p.x)),toY=p.y<spot[1]?spot[1]:spot[3];
      if(!isDim||Math.hypot(toX-p.x,toY-p.y)>12) lead+='M'+p.x+' '+p.y+'L'+toX+' '+toY;
    }
    leaders.setAttribute('d',lead);
  }
  return {add,setDimensions,reserveModel,draw,layer};
}
