/** Keep the cursor-to-building offset in the lot plane; OrbitControls owns every other gesture. */
import { Raycaster, Vector2, type Object3D } from 'three';
import { closestPoint, distance } from './edges';
import { evaluateFit, type Dims, type Pose, type Site } from './fit';
import type { LotStage } from './scene/stage';
import type { Point } from './data';

type Gesture = { id: number; target: HTMLElement; start: Pose; dx: number; dy: number; turning: boolean; angle: number };

/** Sliding tangents are computed once per lot. A reversed parallel edge adds no new direction. */
export function boundarySlide(site: Site) {
  const axes: Point[] = [];
  const edges = [...site.edges.map(e=>[e.a,e.b] as const), ...site.obstacles.flatMap(o=>o.edges)];
  for (const [a,b] of edges) {
    const length = distance(a,b);
    if (!length) continue;
    const tx=(b[0]-a[0])/length, ty=(b[1]-a[1])/length;
    if (!axes.some(([x,y]) => Math.abs(tx*x+ty*y)>.999999)) axes.push([tx,ty]);
  }
  return (last:Pose,wanted:Pose,dims:Dims,keyboard=false):Pose|null => {
    const dx=wanted.x-last.x, dy=wanted.y-last.y, step=Math.hypot(dx,dy);
    let closest=Infinity, best:Pose|null=null;
    for (const [tx,ty] of axes) {
      const projected=dx*tx+dy*ty;
      const off=Math.hypot(dx-projected*tx,dy-projected*ty);
      // Pointer pulls past the limit become an invalid preview. A cardinal key nudge
      // keeps the full one- or five-foot step while following the oblique boundary.
      if (off >= closest || Math.abs(projected)<.03) continue;
      if (keyboard ? Math.abs(projected)<step*.66 : off>2.5) continue;
      const along=keyboard ? Math.sign(projected)*step : projected;
      const next={...last,x:last.x+along*tx,y:last.y+along*ty};
      if (evaluateFit(site,next,dims).fits) {closest=off;best=next;}
    }
    return best;
  };
}

export function bindDrag(stage: LotStage, site: Site, mesh: Object3D, handle: HTMLButtonElement, api: {
  slide: ReturnType<typeof boundarySlide>; pose(): Pose; dims(): Dims; available(): boolean; lastValid(): Pose | null; cancelTween(): void;
  move(p: Pose): void; release(start: Pose): void; snap(): void;
}, signal: AbortSignal) {
  const canvas = stage.renderer.domElement, ray = new Raycaster();
  const options = {capture: true, signal};
  let gesture: Gesture | null = null;
  function start(e: PointerEvent) {
    if (!api.available() || gesture || e.button !== 0 || !e.isPrimary) return;
    const target = e.currentTarget as HTMLElement;
    const turning = target === handle;
    if (!turning) {
      const r = canvas.getBoundingClientRect();
      ray.setFromCamera(new Vector2(2*(e.clientX-r.left)/r.width-1,1-2*(e.clientY-r.top)/r.height), stage.camera);
      if (!ray.intersectObject(mesh, true).length) return;
    }
    e.preventDefault(); e.stopImmediatePropagation();
    api.cancelTween();
    const start = {...api.pose()}, [x,y] = stage.unproject(e.clientX, e.clientY);
    gesture = { id:e.pointerId, target, start, turning, dx:x-start.x, dy:y-start.y, angle:Math.atan2(y-start.y,x-start.x) };
    stage.controls.enabled = false;
    target.setPointerCapture(e.pointerId);
    target.focus({preventScroll:true});
  }
  function move(e: PointerEvent) {
    if (!gesture || gesture.id !== e.pointerId) return;
    e.preventDefault(); e.stopImmediatePropagation();
    const [x,y] = stage.unproject(e.clientX,e.clientY), dims=api.dims();
    let pose = {...api.pose(),x:x-gesture.dx,y:y-gesture.dy};
    if (gesture.turning) {
      const {start, angle} = gesture;
      const degrees = start.rotation + (Math.atan2(y-start.y,x-start.x)-angle)*180/Math.PI;
      let rotation = degrees;
      if (!e.shiftKey) {
        rotation = 15*Math.round(degrees/15);
        const closest = site.edges.reduce((best,edge) =>
          distance([start.x,start.y],closestPoint([start.x,start.y],edge.a,edge.b)) <
          distance([start.x,start.y],closestPoint([start.x,start.y],best.a,best.b)) ? edge : best);
        const tangent = Math.atan2(closest.b[1]-closest.a[1],closest.b[0]-closest.a[0])*180/Math.PI;
        const aligned = tangent + 90*Math.round((degrees-tangent)/90);
        if (Math.abs(aligned-degrees) < 2) rotation = aligned;
        if (api.pose().rotation !== rotation) api.snap();
      }
      api.move({...start,rotation});
      return;
    }
    const fit = evaluateFit(site,pose,dims);
    if (fit.fits) {
      const close = fit.dimensions.find(d => d.kind !== 'house' && d.feet >= 4 && d.feet < 4.55);
      if (close) {
        const pull = (close.feet - 4.005) / close.feet;
        const next = {...pose,x:pose.x+(close.to[0]-close.from[0])*pull,y:pose.y+(close.to[1]-close.from[1])*pull};
        if (evaluateFit(site,next,dims).fits) { pose = next; api.snap(); }
      }
    } else {
      const last = api.lastValid();
      if (last) pose = api.slide(last,pose,dims) ?? pose;
    }
    api.move(pose);
  }
  function end(e: PointerEvent) {
    if (!gesture || e.pointerId !== gesture.id) return;
    const {start,target,id} = gesture;
    gesture = null;
    e.stopImmediatePropagation();
    if (target.hasPointerCapture(id)) target.releasePointerCapture(id);
    stage.controls.enabled = true;
    api.release(start);
  }
  const surfaces: HTMLElement[] = [canvas, handle];
  for (const el of surfaces) {
    el.addEventListener('pointerdown',start,options);
    el.addEventListener('pointermove',move,options);
    for (const name of ['pointerup','pointercancel','lostpointercapture'] as const) el.addEventListener(name,end,options);
  }
  signal.addEventListener('abort',() => {stage.controls.enabled = true;});
}
