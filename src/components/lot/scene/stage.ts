/** The architectural model lives entirely in survey feet. A single camera serves drafting,
 * orbit, map registration and the saved plan, so all annotations use the render's projection. */
import * as T from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { glTier } from '../../configurator/widgets';
import { RULES } from '../../studio/rules';
import { DUR, reducedMotion } from '../../../scripts/motion';
import { contains, residential, type LotData, type Pt } from '../data';
import { centerOf, distance } from '../edges';
import { daylightSun } from '../sun';
import { buildBlock } from './block';
import { clearView } from './sightline';
import type { Pose, Dims } from '../fit';
import { annotations, type Dimension } from './labels';

const RAD=Math.PI/180;
type View='orbit'|'top';
export type LotStage=ReturnType<typeof createStage>;

export function createStage(host:HTMLElement,data:LotData) {
  const reduced=reducedMotion(), high=glTier()==='gpu';
  const canvas=document.createElement('canvas');
  // Ask for the actual drawing context once. Pass it to Three so an unavailable
  // driver can take the accessible consultation path without a renderer exception.
  const context=canvas.getContext('webgl2',{antialias:high,powerPreference:'high-performance',alpha:false})
    ?? canvas.getContext('webgl2',{alpha:false});
  if(!context) throw new DOMException('WebGL 2 is unavailable.','NotSupportedError');
  const renderer=new T.WebGLRenderer({canvas,context,antialias:high,alpha:false});
  renderer.outputColorSpace=T.SRGBColorSpace;
  renderer.toneMapping=T.ACESFilmicToneMapping;
  renderer.toneMappingExposure=1.16;
  renderer.shadowMap.enabled=high;
  renderer.shadowMap.type=T.PCFShadowMap;
  renderer.shadowMap.autoUpdate=false;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,high?1.75:1));
  canvas.className='lp-model-canvas';
  canvas.style.visibility='hidden';
  canvas.setAttribute('aria-label','Site model. Drag to orbit, or use the view controls.');
  host.classList.add('lp-model-host');
  host.append(canvas);
  const scene=new T.Scene();
  scene.background=new T.Color('#dcd9d2');
  const camera=new T.PerspectiveCamera(34,1,.3,3500);
  const controls=new OrbitControls(camera,canvas);
  controls.enableDamping=true;controls.dampingFactor=.14;controls.enablePan=false;
  controls.minPolarAngle=25*RAD;controls.maxPolarAngle=75*RAD;
  controls.rotateSpeed=.65;controls.zoomSpeed=.75;
  const block=buildBlock(data,high), root=block.root;
  root.rotation.y=-.570*((data.location?.lon??-118.48)+118)*RAD;
  scene.add(root);
  const hemisphere=new T.HemisphereLight('#f5f7ff','#a79a89',1.52);
  const sun=new T.DirectionalLight('#fff2dc',2.4);
  sun.castShadow=high;
  sun.shadow.mapSize.set(1536,1536);
  const radius=Math.max(105,...data.lot.rings[0].map(p=>Math.hypot(...p)+36));
  Object.assign(sun.shadow.camera,{left:-radius,right:radius,bottom:-radius,top:radius,near:.5,far:1250});
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.normalBias=.10;sun.shadow.bias=-.00013;sun.shadow.radius=2;
  scene.add(hemisphere,sun,sun.target);
  const labels=annotations(host,high&&matchMedia('(min-width: 850px)').matches);
  const house=block.house;
  if(house) {
    const {sqft,yearBuilt}=data.lot.house;
    const name=data.manual?'House':residential(data)?'Your house':'Main building';
    labels.add({point:centerOf(house.ring),height:house.height??14,kind:'house',
      text:[name,sqft?`${sqft.toLocaleString('en-US')} sq ft`:'',yearBuilt?`built ${yearBuilt}`:''].filter(Boolean).join(' · ')});
  }
  const rear=block.edges.filter(e=>e.kind==='rear').sort((a,b)=>distance(b.a,b.b)-distance(a.a,a.b))[0];
  if(rear) labels.add({point:[(rear.a[0]+rear.b[0])/2,(rear.a[1]+rear.b[1])/2],height:.2,text:RULES.detached[1].replace(/\.$/,''),kind:'setback'});

  let width=1,height=1,frameId=0,disposed=false;
  let mode:View='orbit',clock=0,previous=0,intro=true,skipping=false;
  let finishIntro!:()=>void;
  const ready=new Promise<void>(resolve=>{finishIntro=resolve;});
  const callbacks=new Set<(time:number)=>void>();
  const probe=new T.Vector3(), ray=new T.Raycaster(), pointer=new T.Vector2(), floor=new T.Plane(new T.Vector3(0,1,0),0);
  const orbitCenter=new T.Vector3(0,3,0), target=new T.Vector3();
  const front=block.edges.filter(e=>e.kind==='front').sort((a,b)=>distance(b.a,b.b)-distance(a.a,a.b))[0];
  const [nx,ny]=front?.inward??[0,1];
  // Looking slightly from the rear, across the frontage, keeps the proposed ADU legible.
  let theta=Math.atan2(nx*.49+ny,-ny*.49+nx)+root.rotation.y, polar=52;
  const relief=Math.max(0,...block.buildings.map(b=>b.ground))-Math.min(0,...block.buildings.map(b=>b.ground));
  if(relief>45) {
    // Approach from downhill so a tall neighboring terrace cannot hide the project.
    const downhill=block.buildings.reduce((v,b)=>{
      const weight=b.ground/(b.center[0]**2+b.center[1]**2+625);
      v[0]-=b.center[0]*weight;v[1]-=b.center[1]*weight;return v;
    },[0,0]);
    theta=Math.atan2(downhill[0],-downhill[1])+root.rotation.y;polar=33;
  }
  const fitPoints:T.Vector3[]=data.lot.rings[0].flatMap(([x,y])=>[new T.Vector3(x,0,-y),new T.Vector3(x,17,-y)]);
  for(const p of fitPoints) p.applyAxisAngle(new T.Vector3(0,1,0),root.rotation.y);
  const fitCamera=new T.PerspectiveCamera();
  function modelView(name:View) {
    const angle=name==='top'?.00001:polar*RAD;
    const orientation=name==='top'?0:theta;
    const look=name==='top'?new T.Vector3():orbitCenter.clone();
    const dir=new T.Vector3().setFromSphericalCoords(1,angle,orientation);
    fitCamera.fov=camera.fov;fitCamera.aspect=width/height;fitCamera.updateProjectionMatrix();
    let lo=14,hi=1600;
    for(let i=0;i<15;i++) {
      const dist=(hi+lo)*.5;
      fitCamera.position.copy(look).addScaledVector(dir,dist);
      fitCamera.lookAt(look);fitCamera.updateMatrixWorld();
      const ok=fitPoints.every(p=>{
        probe.copy(p).project(fitCamera);
        return Math.abs(probe.x)<(width<600?.88:.80)&&Math.abs(probe.y)<.73;
      });
      if(ok) hi=dist;else lo=dist;
    }
    return {radius:hi,phi:angle,theta:orientation,look};
  }
  let tween:{start:number;duration:number;from:T.Spherical;to:T.Spherical;look:T.Vector3;end:T.Vector3}|null=null;
  let mapLocked=false, userCamera=false, pulseStart:number|null=null;
  function invalidate() { if(!disposed&&!frameId) frameId=requestAnimationFrame(render); }
  function refreshShadow(){ renderer.shadowMap.needsUpdate=true;invalidate(); }
  function view(name:View,immediate=false) {
    mode=name;mapLocked=false;
    const d=modelView(name);
    controls.minPolarAngle=.000001;
    controls.minDistance=Math.min(d.radius*.56,camera.position.distanceTo(controls.target));
    controls.maxDistance=Math.max(d.radius*1.65,camera.position.distanceTo(controls.target));
    const from=new T.Spherical().setFromVector3(target.copy(camera.position).sub(controls.target));
    let delta=d.theta-from.theta;
    delta=Math.atan2(Math.sin(delta),Math.cos(delta));
    const to=new T.Spherical(d.radius,d.phi,from.theta+delta);
    tween={start:performance.now(),duration:immediate?0:(reduced?150:600),from,to,look:controls.target.clone(),end:d.look};
    if(immediate) updateTween(performance.now());invalidate();
  }
  function framePlan(pose:Pose,dims:Dims) {
    if(userCamera || mode==='top' || mapLocked) return;
    const bearing=theta-root.rotation.y;
    const next=clearView(data,pose,dims,bearing,polar,modelView('orbit').radius);
    if(Math.abs(next.yaw-bearing)<.001 && next.polar===polar) return;
    theta=next.yaw+root.rotation.y;polar=next.polar;view('orbit');
  }
  function focusParcel(index:number) {
    const ring=data.neighbors[index];
    if(!ring) return;
    const center=centerOf(ring);
    const end=new T.Vector3(center[0],0,-center[1]).applyMatrix4(root.matrixWorld);
    const from=new T.Spherical().setFromVector3(target.copy(camera.position).sub(controls.target));
    tween={start:performance.now(),duration:reduced?150:530,from,to:from.clone(),look:controls.target.clone(),end};
    invalidate();
  }
  function pulseParcel() {pulseStart=performance.now();invalidate();}
  function updateTween(now:number) {
    if(!tween) return;
    const {from,to,look,end,duration,start}=tween;
    const t=duration?Math.min(1,Math.max(0,(now-start)/duration)):1;
    const k=t===1?1:1-2**(-10*t);
    const interp=(a:number,b:number)=>a+(b-a)*k;
    controls.target.lerpVectors(look,end,k);
    camera.position.setFromSphericalCoords(interp(from.radius,to.radius),interp(from.phi,to.phi),interp(from.theta,to.theta)).add(controls.target);
    camera.lookAt(controls.target);camera.updateMatrixWorld();
    if(t===1) {
      tween=null;controls.minDistance=to.radius*.56;controls.maxDistance=to.radius*1.65;
      controls.minPolarAngle=mode==='top'?.000001:25*RAD;
    }
  }
  function matchMap(feetPerPixel:number,bearingDeg:number,fovDeg:number,gamma:number) {
    tween=null;mapLocked=true;mode='top';
    root.rotation.y=-gamma*RAD;root.updateMatrixWorld(true);
    camera.fov=fovDeg;camera.aspect=width/height;camera.updateProjectionMatrix();
    controls.minPolarAngle=.000001;controls.minDistance=.1;controls.maxDistance=4000;
    const alt=feetPerPixel*height/(2*Math.tan(fovDeg*RAD/2));
    controls.target.set(0,0,0);
    camera.position.setFromSphericalCoords(alt,.000002,-bearingDeg*RAD);
    camera.lookAt(controls.target);camera.updateMatrixWorld();
    invalidate();
  }
  function project(x:number,y:number,z=0) {
    probe.set(x,z,-y).applyMatrix4(root.matrixWorld).project(camera);
    return {x:(probe.x+1)*width*.5,y:(1-probe.y)*height*.5};
  }
  function cast(clientX:number,clientY:number) {
    const r=canvas.getBoundingClientRect();
    pointer.set(2*(clientX-r.left)/r.width-1,1-2*(clientY-r.top)/r.height);
    ray.setFromCamera(pointer,camera);
  }
  function unproject(clientX:number,clientY:number):Pt {
    cast(clientX,clientY);
    const hit=ray.ray.intersectPlane(floor,probe);
    if(!hit) return [0,0];
    root.worldToLocal(hit);return [hit.x,-hit.z];
  }
  function pickLot(clientX:number,clientY:number) {
    const p=unproject(clientX,clientY);
    if(contains(p,data.lot.rings[0]))return -1;
    const i=data.neighbors.findIndex(r=>contains(p,r));
    return i===-1?-2:i;
  }
  function setSun(azimuthDeg:number,elevationDeg:number) {
    const a=azimuthDeg*RAD,h=elevationDeg*RAD;
    sun.position.set(Math.sin(a)*Math.cos(h),Math.sin(h),-Math.cos(a)*Math.cos(h)).multiplyScalar(540);
    const daylight=T.MathUtils.clamp(elevationDeg/22,0,1);
    sun.color.set('#ffd0a1').lerp(new T.Color('#fff2df'),daylight);
    sun.intensity=2.3*daylight;
    hemisphere.intensity=1.42+.16*daylight;
    refreshShadow();
  }
  function interrupt() { if(intro) skipping=true;invalidate(); }
  function render(now:number) {
    frameId=0;
    if(disposed) return;
    updateTween(now);
    if(!mapLocked) controls.update();
    camera.updateMatrixWorld();root.updateMatrixWorld(true);
    if(intro) {
      const dt=previous?(now-previous)/1000:0;
      clock=Math.min(DUR.hero,clock+dt*(skipping?9:1));
      block.reveal(reduced?DUR.hero:clock);
      if((reduced&&clock>=.15)||clock>=DUR.hero) { intro=false;finishIntro(); }
      renderer.shadowMap.needsUpdate=true;
    }
    previous=now;
    for(const callback of callbacks) callback(now);
    const middle=project(0,0),north=project(0,1),east=project(1,0);
    labels.draw(project,width,height,Math.atan2(north.x-middle.x,middle.y-north.y),
      Math.hypot(east.x-middle.x,north.x-middle.x),clock>1.22||!intro);
    if(!scene.fog) scene.fog=new T.Fog('#dcd9d2',1,600);
    const fog=scene.fog as T.Fog, d=camera.position.distanceTo(controls.target);
    fog.near=d+radius*.26;fog.far=d+radius*2.65;
    if(pulseStart!==null) {
      const t=Math.min(1,(now-pulseStart)/(reduced?150:800));
      block.pulse(Math.sin(Math.PI*t));
      if(t===1) pulseStart=null;else invalidate();
    }
    if(block.updateTint(now)) invalidate();
    renderer.render(scene,camera);
    if(intro||tween) invalidate();
  }
  function resize() {
    const w=Math.max(1,host.clientWidth),h=Math.max(1,host.clientHeight);
    if(w===width&&h===height) return;
    width=w;height=h;
    renderer.setSize(w,h,false);
    camera.aspect=w/h;camera.updateProjectionMatrix();
    if(!mapLocked) view(mode,true);invalidate();
  }
  const listen=new AbortController(), opts={signal:listen.signal};
  const onChange=()=>invalidate();
  const onStart=()=>{tween=null;mapLocked=false;userCamera=true;interrupt();};
  controls.addEventListener('change',onChange);controls.addEventListener('start',onStart);
  const planner=host.closest<HTMLElement>('#lot-planner')??host;
  planner.addEventListener('pointerdown',interrupt,{...opts,capture:true});
  planner.addEventListener('wheel',interrupt,{...opts,passive:true});
  window.addEventListener('keydown',interrupt,opts);
  canvas.addEventListener('webglcontextrestored',refreshShadow,opts);
  const tip=document.createElement('span');tip.className='lp-height-tip';tip.hidden=true;host.append(tip);
  const unknown=block.buildingsInfo.filter(i=>data.buildings[i.index].height==null);
  if(unknown.length) {
    const inspect=(e:PointerEvent)=>{
      tip.hidden=true;
      if(e.buttons) return;
      cast(e.clientX,e.clientY);
      const hit=ray.intersectObject(block.buildingsMesh)[0];
      const index=(hit?.faceIndex??-1)*3;
      if(!unknown.some(b=>index>=b.start&&index<b.end)) return;
      tip.textContent='Height unavailable · shown at 14 ft';
      const r=host.getBoundingClientRect();
      tip.hidden=false;tip.style.left=Math.min(width-tip.offsetWidth-6,Math.max(6,e.clientX-r.left+10))+'px';
      tip.style.top=Math.max(4,e.clientY-r.top-34)+'px';
    };
    canvas.addEventListener('pointermove',inspect,opts);
    canvas.addEventListener('pointerleave',()=>{tip.hidden=true;},opts);
  }
  const obs=new ResizeObserver(resize);obs.observe(host);resize();
  const day=daylightSun(new Date(),data.location?.lat??34.20,data.location?.lon??-118.49,.58);
  setSun(Math.atan2(day.east,day.north)/RAD,Math.asin(day.up)/RAD);
  root.updateMatrixWorld(true);
  // A fresh opaque WebGL buffer is black. Submit the prepared scene before the
  // compositor can expose it, including when one selected parcel replaces another.
  cancelAnimationFrame(frameId);
  render(performance.now());
  canvas.style.removeProperty('visibility');
  if(reduced) canvas.animate([{opacity:0},{opacity:1}],{duration:150});
  function dispose() {
    if(disposed) return;
    disposed=true;finishIntro();cancelAnimationFrame(frameId);listen.abort();obs.disconnect();callbacks.clear();
    controls.dispose();canvas.remove();tip.remove();labels.layer.remove();
    // Paint the replacement UI before blocking on a slow GL driver's resource teardown.
    setTimeout(releaseGpu,0);
  }
  function releaseGpu() {
    const mats=new Set<T.Material>();
    root.traverse(obj=>{
      if(obj instanceof T.Mesh || obj instanceof T.LineSegments) {
        obj.geometry.dispose(); for(const m of Array.isArray(obj.material)?obj.material:[obj.material]) mats.add(m);
      }
    });
    for(const m of mats)m.dispose();
    sun.shadow.dispose();renderer.dispose();renderer.forceContextLoss();
  }
  return {host,scene,root,camera,renderer,controls,ready,dispose,project,unproject,pickLot,matchMap,focusParcel,pulseParcel,
    view,interrupt,invalidate,setSun,framePlan,reserveModel:labels.reserveModel,
    setDimensions(d:Dimension[]){labels.setDimensions(d);invalidate();},
    selectBuilding(index:number|null,immediate=false){
      block.selectBuilding(index);if(immediate) block.updateTint(performance.now()+300);invalidate();
    },
    onFrame(callback:(time:number)=>void){callbacks.add(callback);invalidate();return ()=>{callbacks.delete(callback);};},
  };
}
