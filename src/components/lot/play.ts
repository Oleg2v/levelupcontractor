/** An editable plan owns one detachable model. Surveyed masses stay with the block. */
import { TYPES, SQFT_STEP } from '../studio/data';
import { RULES } from '../studio/rules';
import { buildingArea, residential, type LotData } from './data';
import { prepareSite, evaluateFit, footprint, rectRing, autoPlace, conversionPlan, type Pose, type Verdict } from './fit';
import { daylightSun } from './sun';
import type { LotStage } from './scene/stage';
import { createAdu } from './scene/adu';
import { bindDrag, boundarySlide } from './drag';
import { panelMarkup } from './play-panel';

const rad = Math.PI/180;
const clamp = (v:number,min:number,max:number) => Math.max(min,Math.min(max,v));
const signed = (v:number) => {
  const angle = ((v + 180) % 360 + 360) % 360 - 180;
  // Preserve the upper endpoint when a native range input reaches +180°.
  return angle === -180 && v > 0 ? 180 : angle;
};
const ease = (t:number) => t >= 1 ? 1 : 1-Math.pow(2,-10*t);
const fmtTime = new Intl.DateTimeFormat('en-US',{hour:'numeric',minute:'2-digit',timeZone:'America/Los_Angeles'});
const format = new Intl.NumberFormat('en-US',{maximumFractionDigits:0});
const feet = (n:number) => {const inches=Math.round(n*12);return Math.floor(inches/12)+'′-'+inches%12+'″';};
type Placement = ReturnType<typeof autoPlace>;

export function initPlay(stage: LotStage,data: LotData,container = document.querySelector<HTMLElement>('#lot-play')!) {
  const site = prepareSite(data), adu = createAdu(), abort = new AbortController();
  const signal = abort.signal, reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const garage = site.garages[0], spec = TYPES.detached;
  container.innerHTML = panelMarkup(!!garage);
  const el = <T extends HTMLElement>(id:string) => container.querySelector<T>('#lot-'+id)!;
  const sizeInput = el<HTMLInputElement>('size'), angleInput = el<HTMLInputElement>('angle');
  const bedsInput = el<HTMLSelectElement>('beds'), storiesInput = el<HTMLSelectElement>('stories');
  const timeInput = el<HTMLInputElement>('time'), fitAction = el<HTMLButtonElement>('fit-action');
  const sizeChoice = el<HTMLButtonElement>('size-choice');
  const canvas = stage.renderer.domElement;
  canvas.id = 'lot-adu'; canvas.tabIndex = 0;
  canvas.setAttribute('aria-label','Place your ADU');
  canvas.setAttribute('aria-describedby','lot-keyboard-help');
  const handle = document.createElement('button');
  handle.type = 'button'; handle.setAttribute('data-lot-rotate',''); handle.hidden = true;
  handle.title = 'Turn the ADU'; handle.setAttribute('aria-label','Turn the ADU');
  handle.innerHTML = '<span aria-hidden="true">↻</span>';
  stage.host.append(handle);
  const marker = document.createElement('button');
  marker.type='button';
  marker.className = 'lot-placement-target';
  marker.hidden = true;
  marker.setAttribute('aria-label','Place the ADU at this position');
  marker.setAttribute('aria-describedby','lot-placement-help');
  stage.host.append(marker);
  stage.root.add(adu.group);
  adu.group.visible = false;

  let size=spec.def, stories: 1|2 = 1, beds=2, time=.58, converted=false, ready=false;
  let pose:Pose = {x:0,y:0,rotation:0}, dims=footprint(size,stories,beds), fit:Verdict=evaluateFit(site,pose,dims);
  let nearestSize:number|null=null, lastValid:Pose|null=null, top=false, draw={...dims,height:9.25};
  let hasPlacement=false, choosingPosition=false, placementNote='';
  let beforeManual:{size:number;pose:Pose;top:boolean}|null=null;
  let positionTween:{from:Pose;to:Pose;start:number}|null=null;
  let shapeTween:{from:typeof draw;to:typeof draw;start:number}|null=null;
  let resolvePlaced!:()=>void;
  const whenPlaced=new Promise<void>(resolve=>{resolvePlaced=resolve;});
  let opacity=1, fade:{from:number; to:number; start:number}|null=null;
  let landing:number|null=null, tickTimer=0, searchTimer=0, searchId=0, initialized=false;
  let candidate: Placement|null=null;
  let worker:Worker|undefined;
  let detached:{pose:Pose;size:number;stories:1|2;beds:number;placed:boolean;fit:Verdict;note:string;candidate:Placement|null}|null=null;
  const mainName = residential(data) ? 'your house' : 'the main building';
  const rear=site.house ? 'behind '+mainName : 'at the rear of the lot';
  const dimData = (verdict = fit) => verdict.dimensions.map(d=>({from:d.from,to:d.to,label:`${d.kind==='house' && !residential(data) ? 'Building' : d.kind[0].toUpperCase()+d.kind.slice(1)} · ${feet(d.feet)}`}));

  function isCurrent(layout:{size:number;pose:Pose|null}|null|undefined) {
    return !!layout?.pose && hasPlacement && !converted && layout.size===size &&
      pose.x===layout.pose.x && pose.y===layout.pose.y && pose.rotation===signed(layout.pose.rotation);
  }
  function refresh() {
    const title=converted ? 'Garage conversion' : 'Detached ADU';
    el('plan-name').textContent=title;
    const verdict=el('verdict');
    verdict.textContent=!initialized ? 'Placing…' : fit.fits ? 'Fits' : "Doesn’t fit as drawn";
    verdict.dataset.invalid=String(initialized && !fit.fits);
    const note=!initialized ? 'Checking the footprint against your lot lines.' : converted ? RULES.conversion[0] : fit.fits ? format.format(fit.yardLeft)+' sq ft of open yard.' : fit.reason;
    const tighter=candidate?.tighter;
    const preferredSelected=isCurrent(candidate), tighterSelected=isCurrent(tighter);
    const limitingBuilding=tighter && tighter.verdict.clearances.house!==null &&
      Math.abs(tighter.verdict.clearances.house-tighter.nearestBuilding)<.0001 ? mainName : 'another building';
    const layoutNote=tighter && tighterSelected
      ? `The ${tighter.size} sq ft layout leaves ${tighter.nearestBuilding.toFixed(2)} ft to ${limitingBuilding}.`
      : preferredSelected ? placementNote : '';
    const alternative=!fit.fits && hasPlacement && candidate?.pose && candidate.size<size
      ? `${candidate.size} sq ft fits ${rear}${tighter ? ' with at least 3 ft to every building' : ''}.` : '';
    el('fit-note').textContent=[layoutNote,note,alternative,
      initialized && fit.fits && fit.frontYard ? 'Front-yard placement depends on your city’s rules; we check this in the consultation.' : ''].filter(Boolean).join(' ');
    const available=candidate?.pose ? candidate.size : null;
    fitAction.hidden=fit.fits || available===null || !hasPlacement || converted;
    fitAction.textContent=available===size ? 'Find a fitting position' : `Place ${format.format(available ?? 0)} sq ft`;
    sizeChoice.hidden=!tighter || !ready || !fit.fits || !(preferredSelected || tighterSelected);
    if (!sizeChoice.hidden && tighter && candidate) {
      sizeChoice.textContent=tighterSelected ? `Return to ${candidate.size} sq ft with more clearance`
        : `${tighter.size} sq ft fits closer to ${limitingBuilding}`;
    }
    sizeInput.value=String(size); sizeInput.disabled=converted;
    el('size-value').textContent=format.format(size)+' sq ft'; sizeInput.setAttribute('aria-valuetext',size+' square feet');
    angleInput.value=String(signed(pose.rotation)); angleInput.disabled=converted;
    el('angle-value').textContent=Math.round(signed(pose.rotation))+'°';
    const manual = el<HTMLButtonElement>('manual-place');
    manual.hidden=!ready || hasPlacement || converted || nearestSize===null;
    manual.textContent=choosingPosition ? 'Cancel placement' : `Choose a position for ${nearestSize ?? size} sq ft`;
    el('placement-help').hidden=!choosingPosition;
    canvas.setAttribute('aria-label',hasPlacement && !converted ? 'Place your ADU' : 'Your lot model');
    canvas.setAttribute('aria-describedby',choosingPosition ? 'lot-placement-help' : !hasPlacement || converted ? 'lot-fit-note' : 'lot-keyboard-help');
    marker.hidden=!choosingPosition;
    bedsInput.value=String(beds); storiesInput.value=String(stories); storiesInput.disabled=converted;
    const button=el<HTMLButtonElement>('conversion');
    if (button) {
      const choice=button.parentElement!;
      const summary=el('fit-summary');
      const garageOffer=initialized && (!hasPlacement || (converted && !detached?.placed));
      if (garageOffer && choice.parentElement!==summary) summary.append(choice);
      else if (!garageOffer && choice.parentElement===summary) manual.before(choice);
      button.disabled=!ready;
      button.setAttribute('aria-pressed',String(converted));
      button.textContent=converted ? 'Return to detached ADU' : 'Convert my garage';
      (button.nextElementSibling as HTMLElement).hidden=!converted;
    }
    el('height').hidden=converted;
    if (ready) stage.setDimensions(hasPlacement ? dimData() : []);
    adu.invalid(!fit.fits);
    if (!converted && hasPlacement) {
      adu.group.position.set(pose.x,0,-pose.y);
      adu.group.rotation.y=pose.rotation*rad;
    }
    stage.renderer.shadowMap.needsUpdate=true;
    stage.invalidate();
  }
  function announce(prefix = '') {
    const distances=fit.dimensions.map(d=>Math.round(d.feet*10)/10+' feet from '+(d.kind==='house' ? mainName : 'the '+d.kind+' line'));
    el('live').textContent=[prefix,fit.fits ? 'Fits.' : 'Doesn’t fit as drawn.',el('fit-note').textContent,
      distances.length ? distances.join(', ')+'.' : ''].filter(Boolean).join(' ');
  }
  function place(x:number,y:number,rotation:number) {
    if (converted || ![x,y,rotation].every(Number.isFinite)) return;
    hasPlacement=true;
    pose={x,y,rotation:signed(rotation)};
    fit=evaluateFit(site,pose,dims);
    if (fit.fits) lastValid={...pose};
    refresh();
  }
  function shape(smooth:boolean) {
    const target={...dims,height:stories*9.25};
    adu.setDesign(size,stories,beds);
    if (smooth && !reduced) shapeTween={from:{...draw},to:target,start:performance.now()};
    else {shapeTween=null; draw=target; adu.shape(draw.width,draw.depth,draw.height);}
    stage.invalidate();
  }
  function sun() {
    const pt=data.location ?? {lat:34.20,lon:-118.49};
    const s=daylightSun(new Date(),pt.lat,pt.lon,time);
    stage.setSun(Math.atan2(s.east,s.north)/rad,Math.asin(s.up)/rad);
    timeInput.value=String(time);
    const reading=fmtTime.format(s.instant);
    el('time-value').textContent=reading; timeInput.setAttribute('aria-valuetext',reading+' Los Angeles time');
  }
  // Only the latest design may claim a worker result. Use a synchronous search if workers fail.
  let applyCandidate=true, workerSentSite=false;
  function endLanding() {
    ready=true;
    landing=null;
    refresh();
    announce();
    resolvePlaced();
  }
  function showLayout(layoutSize:number,layoutPose:Pose) {
    positionTween=null;
    size=layoutSize;
    dims=footprint(size,stories,beds);
    shape(false);
    place(layoutPose.x,layoutPose.y,layoutPose.rotation);
  }
  function received(id:number,result:Placement) {
    if (signal.aborted || id!==searchId || converted) return;
    candidate=result;nearestSize=result.nearestSize;
    // Keep the explanation with the returned layout when it is offered after a manual edit.
    if (result.tighter) placementNote=`You requested ${size} sq ft. The largest layout ${rear} with at least 3 ft to every building is ${result.size} sq ft.`;
    else if (result.pose && result.size<size) placementNote=`Showing ${result.size} sq ft, the largest size that fits ${rear}. The requested ${size} sq ft does not fit there.`;
    else placementNote='';
    if (applyCandidate) {
      const first=!initialized;
      const alreadyPlaced=hasPlacement;
      initialized=true;
      choosingPosition=false;
      hasPlacement=result.pose!==null;
      fit=result.verdict;
      if (result.pose) {
        showLayout(result.size,result.pose);
        if (first || !alreadyPlaced) stage.framePlan(result.pose,dims);
      } else {
        lastValid=null;
        adu.group.visible=false;
        const reason=result.nearestSize===null
          ? `No detached layout from ${spec.min} to ${size} sq ft fits on this lot.`
          : `No detached footprint of ${spec.min} sq ft or more fits ${rear}.`;
        const garageOption=garage ? `Explore the recorded ${format.format(buildingArea(garage))} sq ft accessory building for conversion.` : '';
        const elsewhere=result.nearestSize===null ? '' : `Up to ${result.nearestSize} sq ft fits elsewhere on the lot.`;
        fit={...result.verdict,reason:[reason,garageOption,elsewhere].filter(Boolean).join(' ')};
      }
      if (first || (!alreadyPlaced && hasPlacement)) {
        void stage.ready.then(()=>{
          if (signal.aborted || converted) return;
          if (!hasPlacement) {endLanding();return;}
          landing=performance.now();
          adu.elevation(reduced ? 0 : 30);
          opacity=reduced ? 0 : 1;
          adu.opacity(opacity);
          stage.invalidate();
        });
      }
    }
    refresh(); announce();
  }
  function search(apply:boolean,delay=0) {
    clearTimeout(searchTimer);
    const id=++searchId;
    candidate=null;nearestSize=null;applyCandidate=apply;
    searchTimer=window.setTimeout(()=>{
      const runHere=()=>received(id,autoPlace(site,size,stories,beds));
      try {
        if (!worker) {
          worker=new Worker(new URL('./place.worker.ts',import.meta.url),{type:'module'});
          worker.onmessage=e=>received(e.data.id,e.data.result);
          worker.onerror=e=>{
            e.preventDefault(); worker?.terminate(); worker=undefined; workerSentSite=false;
            if (!signal.aborted && !converted) received(searchId,autoPlace(site,size,stories,beds));
          };
        }
        worker.postMessage({id,size,beds,stories,...(workerSentSite ? {} : {lot:data})});
        workerSentSite=true;
      } catch {runHere();}
    },delay);
  }
  function conversion(enable:boolean) {
    if (!garage || converted===enable || !ready) return;
    ++searchId; clearTimeout(searchTimer);
    positionTween=null;shapeTween=null;landing=null;converted=enable;
    if (choosingPosition) cancelManualPlacement();
    if (enable) {
      detached={pose:{...pose},size,stories,beds,placed:hasPlacement,fit,note:placementNote,candidate};
      candidate=null;nearestSize=null;
      const p=conversionPlan(site,garage);
      pose=p.pose;dims={width:p.width,depth:p.depth};size=Math.round(p.area);stories=1;fit=p.verdict;hasPlacement=true;
      stage.selectBuilding(data.buildings.indexOf(garage));
      if (!detached.placed) stage.framePlan(pose,dims);
    } else if (detached) {
      ({size,stories,beds}=detached);dims=footprint(size,stories,beds);pose=detached.pose;
      hasPlacement=detached.placed;fit=detached.fit;placementNote=detached.note;
      candidate=detached.candidate;nearestSize=candidate?.nearestSize ?? null;
      lastValid=fit.fits ? {...pose} : null;
      stage.selectBuilding(null); shape(false);
      if (hasPlacement && !fit.fits) search(false);
    }
    // Returning from an offer with no detached placement must leave the board empty.
    if (detached?.placed) fade={from:opacity,to:enable ? 0 : 1,start:performance.now()};
    else {fade=null;opacity=0;adu.opacity(0);}
    refresh();announce();
  }
  function set(key:string,value:unknown) {
    if (key==='conversion' || key==='type') {conversion(value===true || value==='conversion');return;}
    const n=Number(value); if (!Number.isFinite(n)) return;
    if (key==='time') {time=clamp(n,0,1);sun();return;}
    if (converted) {
      if (key==='beds' || key==='bedrooms') {beds=clamp(Math.round(n),0,3);refresh();}
      return;
    }
    if (key==='rotation') {
      positionTween=null;
      if (!hasPlacement) {pose={...pose,rotation:signed(n)};refresh();return;}
      place(pose.x,pose.y,n);
      if (initialized) {
        // An explicit turn supersedes a pending move, but the panel can still
        // offer a fitting position for the current footprint.
        applyCandidate=false;
        if (!fit.fits && !candidate) search(false,180);
      }
      announce();
      return;
    }
    if (key==='size' || key==='sqft') size=clamp(Math.round(n/SQFT_STEP)*SQFT_STEP,spec.min,spec.max);
    else if (key==='stories') {stories=n>=2 ? 2 : 1;if(stories===2 && beds===0) beds=1;}
    else if (key==='beds' || key==='bedrooms') {beds=clamp(Math.round(n),0,3);if(!beds) stories=1;}
    else return;
    choosingPosition=false;placementNote='';positionTween=null;dims=footprint(size,stories,beds);
    if (hasPlacement) fit=evaluateFit(site,pose,dims);
    lastValid=fit.fits ? {...pose} : null;
    shape(key!=='size' && key!=='sqft');
    if (!fit.fits || !hasPlacement) search(!hasPlacement,180);
    else {++searchId;clearTimeout(searchTimer);candidate=null;nearestSize=null;}
    refresh();announce();
  }

  function view(which:'orbit'|'top') {
    top=which==='top';stage.view(which);
    el('top').setAttribute('aria-pressed',String(top));el('top').textContent=top ? 'Orbit view' : 'Top view';
  }
  function displayPose(p:Pose) {
    adu.group.position.set(p.x,0,-p.y);
    adu.group.rotation.y=p.rotation*rad;
    stage.renderer.shadowMap.needsUpdate=true;
    stage.invalidate();
  }
  function interruptReturn() {
    if (!positionTween) return;
    positionTween=null;
    place(adu.group.position.x,-adu.group.position.z,adu.group.rotation.y/rad);
  }
  function release(start:Pose) {
    if (fit.fits) {announce();return;}
    const to=lastValid ?? start;
    const from={...pose}, reason=fit.reason;
    // Commit the accepted drop immediately. Its display may still be gliding home when
    // a form opens or a second gesture starts on a device rendering long frames.
    positionTween={from,to:{...to},start:performance.now()};
    place(to.x,to.y,to.rotation);
    displayPose(from);
    announce('Move returned. '+reason+' ');
  }
  const slide=boundarySlide(site);
  bindDrag(stage,site,adu.body,handle,{
    slide,
    pose:()=>pose,dims:()=>dims,lastValid:()=>lastValid,available:()=>hasPlacement && !converted && ready,
    cancelTween:()=>{applyCandidate=false;interruptReturn();},move:p=>place(p.x,p.y,p.rotation),release,
    snap:()=>{handle.dataset.snap='true';clearTimeout(tickTimer);tickTimer=window.setTimeout(()=>delete handle.dataset.snap,180);},
  },signal);
  function keydown(e:KeyboardEvent) {
    if (choosingPosition) {
      if (e.key==='Enter' || e.key===' ') {
        e.preventDefault();e.stopImmediatePropagation();manualDrop(pose.x,pose.y);return;
      }
      if (e.key==='Escape') {
        e.preventDefault();cancelManualPlacement();el('manual-place').focus();return;
      }
    }
    if (converted || !ready || (!hasPlacement && !choosingPosition) || !['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','q','e','Q','E'].includes(e.key)) return;
    e.preventDefault();e.stopImmediatePropagation();
    applyCandidate=false;
    interruptReturn();
    const start={...pose},n=e.shiftKey ? 5 : 1;
    const dx=e.key==='ArrowLeft' ? -n : e.key==='ArrowRight' ? n : 0;
    const dy=e.key==='ArrowDown' ? -n : e.key==='ArrowUp' ? n : 0;
    const turn=e.key.toLowerCase()==='q' ? 15 : e.key.toLowerCase()==='e' ? -15 : 0;
    let next={x:pose.x+dx,y:pose.y+dy,rotation:pose.rotation+turn};
    if (choosingPosition) {
      pose=next;refresh();
      el('live').textContent=`Placement marker ${Math.round(pose.x)} feet east and ${Math.round(pose.y)} feet north of the lot center. Press Enter to place.`;
      return;
    }
    if (!turn && fit.fits && !evaluateFit(site,next,dims).fits) next=slide(pose,next,dims,true) ?? next;
    place(next.x,next.y,next.rotation);release(start);
  }
  canvas.addEventListener('keydown',keydown,{capture:true,signal});
  handle.addEventListener('keydown',keydown,{signal});
  marker.addEventListener('keydown',keydown,{signal});
  marker.addEventListener('click',()=>{if (choosingPosition) manualDrop(pose.x,pose.y);},{signal});
  handle.addEventListener('click',e=>{if(e.detail===0) {const start={...pose};place(pose.x,pose.y,pose.rotation+15);release(start);}},{signal});
  for (const [input,key] of [[sizeInput,'size'],[angleInput,'rotation'],[timeInput,'time'],[bedsInput,'beds'],[storiesInput,'stories']] as const)
    input.addEventListener('input',()=>set(key,Number(input.value)),{signal});
  fitAction.addEventListener('click',()=>{
    if (!candidate?.pose || fitAction.hidden) return;
    showLayout(candidate.size,candidate.pose);
    announce();
  },{signal});
  sizeChoice.addEventListener('click',()=>{
    if (!candidate?.pose || !candidate.tighter || sizeChoice.hidden) return;
    const layout=isCurrent(candidate.tighter) ? candidate : candidate.tighter;
    if (layout.pose) showLayout(layout.size,layout.pose);
    announce();
  },{signal});
  function manualDrop(x:number,y:number) {
    const next={x,y,rotation:pose.rotation};
    const verdict=evaluateFit(site,next,dims);
    if (!verdict.fits) {
      pose=next;
      el('placement-help').textContent=verdict.reason+' Choose another position or turn the footprint.';
      el('live').textContent=el('placement-help').textContent;
      stage.invalidate();
      return;
    }
    const focusCanvas=document.activeElement===marker;
    choosingPosition=false;placementNote='';applyCandidate=false;lastValid=null;
    place(x,y,pose.rotation);
    opacity=1;adu.opacity(1);adu.elevation(0);announce();
    if (focusCanvas) canvas.focus({preventScroll:true});
  }
  function cancelManualPlacement() {
    choosingPosition=false;
    if (beforeManual) {
      size=beforeManual.size;pose=beforeManual.pose;dims=footprint(size,stories,beds);
      if (!beforeManual.top && top) view('orbit');
      beforeManual=null;
    }
    refresh();
  }
  const manualHelp=el('placement-help').textContent;
  el('manual-place').addEventListener('click',()=>{
    if (choosingPosition) {cancelManualPlacement();return;}
    beforeManual={size,pose:{...pose},top};choosingPosition=true;
    size=nearestSize ?? size;dims=footprint(size,stories,beds);shape(false);
    if (candidate?.alternative) pose={...candidate.alternative.pose};
    view('top');
    el('placement-help').textContent=manualHelp;
    refresh();
    marker.focus({preventScroll:true});
  },{signal});
  canvas.addEventListener('pointerdown',e=>{
    if (!choosingPosition || !e.isPrimary || e.button!==0) return;
    e.preventDefault();e.stopImmediatePropagation();
    const [x,y]=stage.unproject(e.clientX,e.clientY);
    manualDrop(x,y);
  },{capture:true,signal});
  el('conversion')?.addEventListener('click',()=>conversion(!converted),{signal});
  el('top').addEventListener('click',()=>view(top ? 'orbit' : 'top'),{signal});
  el('reset').addEventListener('click',()=>view('orbit'),{signal});
  const off=stage.onFrame(now=>{
    if (fade) {
      const t=clamp((now-fade.start)/(reduced ? 150 : 300),0,1);
      opacity=fade.from+(fade.to-fade.from)*ease(t);
      adu.opacity(opacity);
      stage.renderer.shadowMap.needsUpdate=true;
      if (t>=1) fade=null; else stage.invalidate();
    }
    if (landing!==null) {
      const t=clamp((now-landing)/(reduced ? 150 : 650),0,1);
      adu.elevation(reduced ? 0 : 30*(1-ease(t)));
      if (reduced && !converted) {opacity=t;adu.opacity(t);}
      stage.renderer.shadowMap.needsUpdate=true;
      if (t>=1) endLanding();
      else stage.invalidate();
    }
    if (positionTween) {
      const {from,to,start}=positionTween, t=clamp((now-start)/(reduced ? 100 : 300),0,1), f=ease(t);
      const shown={x:from.x+(to.x-from.x)*f,y:from.y+(to.y-from.y)*f,rotation:from.rotation+signed(to.rotation-from.rotation)*f};
      displayPose(shown);
      const measures=evaluateFit(site,shown,dims);
      stage.setDimensions(dimData(measures));
      if (t>=1) positionTween=null;
    }
    if (shapeTween) {
      const {from,to,start}=shapeTween,t=clamp((now-start)/360,0,1),f=ease(t);
      draw={width:from.width+(to.width-from.width)*f,depth:from.depth+(to.depth-from.depth)*f,height:from.height+(to.height-from.height)*f};
      adu.shape(draw.width,draw.depth,draw.height);
      stage.renderer.shadowMap.needsUpdate=true;
      if(t>=1) shapeTween=null; else stage.invalidate();
    }
    if(converted && garage) stage.reserveModel(garage.ring,0,garage.height??14);
    else if(adu.group.visible) {
      const feet=adu.body.position.y;
      const shown={x:adu.group.position.x,y:-adu.group.position.z,rotation:adu.group.rotation.y/rad};
      const ring=rectRing(shown,{width:draw.width+1,depth:draw.depth+1});
      stage.reserveModel(ring,feet,feet+draw.height+draw.depth*.105+.8);
    } else stage.reserveModel([],0,0);
    if (choosingPosition) {
      const p=stage.project(pose.x,pose.y,0);
      marker.style.transform=`translate3d(${p.x-22}px,${p.y-22}px,0)`;
    }
    handle.hidden=!ready || converted || !hasPlacement;
    if (!handle.hidden) {
      const angle=adu.group.rotation.y;
      const x=adu.group.position.x+Math.cos(angle)*draw.width*.44, y=-adu.group.position.z+Math.sin(angle)*draw.width*.44;
      const p=stage.project(x,y,draw.height+1.8);
      handle.style.transform=`translate3d(${p.x-22}px,${p.y-22}px,0)`;
    }
  });
  /** A consultation thumbnail and its serialized state must describe the same instant. */
  function settleForCapture() {
    if (!ready || signal.aborted) return;
    positionTween=null;shapeTween=null;fade=null;
    opacity=converted || !hasPlacement ? 0 : 1;
    adu.opacity(opacity);
    stage.selectBuilding(converted ? data.buildings.indexOf(garage) : null,true);
    if (!converted && hasPlacement) {
      draw={...dims,height:stories*9.25};
      adu.shape(draw.width,draw.depth,draw.height);
      adu.elevation(0);
    }
    refresh();
    stage.root.updateMatrixWorld(true);
  }
  shape(false);sun();refresh();search(true);
  return {get state() {return {type:converted ? 'conversion' as const : 'detached' as const,size,stories,beds,pose:hasPlacement ? {...pose} : null,...dims,fit,nearestSize,time,ready};},
    whenPlaced,settleForCapture,set,place:(x:number,y:number,r:number)=>{
      if (converted || ![x,y,r].every(Number.isFinite)) return;
      positionTween=null;applyCandidate=false;
      if (!hasPlacement) {pose={x,y,rotation:r};manualDrop(x,y);return;}
      place(x,y,r);announce();
    },view,
    dispose() {
      abort.abort();resolvePlaced();off();worker?.terminate();clearTimeout(tickTimer);clearTimeout(searchTimer);
      handle.remove();marker.remove();adu.dispose();container.replaceChildren();
    },
  };
}
