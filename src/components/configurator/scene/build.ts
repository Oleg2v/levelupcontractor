/**
 * Scene assembly: renderer, camera rig, light mode, and the state machine that turns
 * an AduConfig into tweened model state. Loaded only through ./index (dynamic import).
 */
import * as THREE from 'three';
import { gsap } from 'gsap';
import type { AduConfig, AduType, LightMode, SceneApi, SceneOptions } from '../types';
import { HOUSE, POOL, clamp, detachedDims, garageDims, jaduDims, lerp } from './dims';
import { makeTextures } from './textures';
import { makeSky } from './sky';
import { makeLot, type GlowSpot } from './lot';
import { makeHouse, type HouseState } from './house';
import { makeAdu, type AduState, type FinishName } from './adu';
import { Batch, unitPlane } from './kit';

// The site's motion system (src/scripts/motion.ts): one curve, one set of durations.
const EASE = 'expo.out';
const DUR = { micro: 0.45, ui: 0.8, reveal: 1.2, hero: 1.6 } as const;

const FOV = 30;
const rad = THREE.MathUtils.degToRad;

interface View {
  az: number;
  el: number;
  zoom: number;
  tx: number;
  ty: number;
  tz: number;
  r: number;
}

const WOOD: Record<string, string> = { essential: '#dcc9a9', signature: '#c5a176', luxe: '#99693f' };

export async function build(
  canvas: HTMLCanvasElement,
  initial: AduConfig,
  initialMode: LightMode,
  options: SceneOptions,
): Promise<SceneApi> {
  const rm = !!options.reducedMotion;
  const D = (d: number) => (rm ? 0 : d);
  const coarse = window.matchMedia('(pointer: coarse)').matches;

  // — Renderer —
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, stencil: false, powerPreference: 'high-performance' });
  const dpr = () => Math.min(window.devicePixelRatio || 1, Math.min(options.maxDpr || 2, 2));
  renderer.setPixelRatio(dpr());
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.localClippingEnabled = true;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.setClearColor(0xf3dfc0, 1);
  if (!canvas.hasAttribute('aria-label') && !canvas.hasAttribute('aria-hidden')) canvas.setAttribute('aria-hidden', 'true');
  canvas.style.touchAction = 'pan-y';

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(FOV, 1, 1, 900);

  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const tex = makeTextures(aniso);
  const sky = makeSky(renderer, scene, coarse ? 1536 : 2048);
  const lot = makeLot(tex, sky.envMap);
  const house = makeHouse(tex, sky.envMap);
  scene.add(lot.group, house.group);

  // — Additive glows (window halos, pools of light): one instanced draw —
  const glowGeo = unitPlane();
  const glowMat = new THREE.MeshBasicMaterial({
    map: tex.glow,
    color: 0x000000,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    fog: false,
  });
  const glow = new Batch(glowGeo, glowMat, 128);
  glow.mesh.renderOrder = 3;
  glow.mesh.visible = false;
  scene.add(glow.mesh);
  const gc = new THREE.Color();
  const putGlow = (g: GlowSpot) => {
    gc.set(g.color).multiplyScalar(g.i);
    if (g.face === 'ground') glow.put(g.x, g.y, g.z, g.w, g.h, 1, gc, -Math.PI / 2);
    else if (g.face === 'z') glow.put(g.x, g.y, g.z, g.w, g.h, 1, gc);
    else glow.put(g.x, g.y, g.z, g.w, g.h, 1, gc, 0, Math.PI / 2);
  };
  glow.begin();
  [...lot.glows, ...house.glows].forEach(putGlow);
  const glowBase = glow.cursor;
  glow.end();

  // — Contact shadows: soft box under the house, round ones under the trees —
  const contactGeo = unitPlane();
  const roundMat = new THREE.MeshBasicMaterial({ map: tex.glow, color: 0x000000, transparent: true, opacity: 0.42, depthWrite: false, fog: false });
  const rounds = new Batch(contactGeo, roundMat, 16, false);
  rounds.mesh.renderOrder = 1;
  rounds.begin();
  lot.contacts.forEach(([x, z, r]) => rounds.put(x, 0.014, z, r * 2, r * 2, 1, undefined, -Math.PI / 2));
  rounds.end();
  const boxMat = new THREE.MeshBasicMaterial({ map: tex.softbox, color: 0x000000, transparent: true, opacity: 0.5, depthWrite: false, fog: false });
  const houseContact = new THREE.Mesh(contactGeo, boxMat);
  houseContact.rotation.x = -Math.PI / 2;
  houseContact.position.set((HOUSE.x0 + HOUSE.x1) / 2, 0.012, (HOUSE.z0 + HOUSE.z1) / 2);
  houseContact.scale.set((HOUSE.x1 - HOUSE.x0 + 0.5) / 0.6, (HOUSE.z1 - HOUSE.z0 + 0.5) / 0.6, 1);
  houseContact.renderOrder = 1;
  scene.add(rounds.mesh, houseContact);

  let dirty = true;
  const touch = () => (dirty = true);
  const adu = makeAdu(tex, sky.envMap, glow, glowBase, touch);
  scene.add(adu.group);

  // — Model state —
  let config: AduConfig = { ...initial };
  let type: AduType = initial.type;
  let mode: LightMode = initialMode;
  const light = { k: initialMode === 'dusk' ? 1 : 0 };
  let glowK = 0;

  function target(c: AduConfig): { a: AduState; h: Partial<HouseState>; finish: FinishName } {
    const opt = {
      porch: c.porch ? 1 : 0,
      sky: c.skylights ? 1 : 0,
      island: c.kitchen === 'full' ? 1 : 0,
      laundry: c.laundry ? 1 : 0,
      cler: c.baths >= 2 ? 1 : 0,
    };
    if (c.type === 'garage') {
      const d = garageDims(c.sqft);
      return {
        a: { ...d, g: 1, t: 0, conv: 1, entry: 0, winS: c.beds >= 1 ? 1 : 0, winF: c.beds >= 2 ? 1 : 0, ...opt },
        h: { cut: 0 },
        finish: c.finish,
      };
    }
    if (c.type === 'detached') {
      const d = detachedDims(c.sqft);
      return {
        a: { ...d, g: c.roof === 'gable' ? 1 : 0, t: 1, conv: 1, entry: 1, winF: c.beds >= 1 ? 1 : 0, winS: c.beds >= 2 ? 1 : 0, ...opt },
        h: { cut: 0 },
        finish: c.finish,
      };
    }
    const j = jaduDims(c.sqft);
    return {
      a: { ...garageDims(400), g: 1, t: 0, conv: 0, entry: 0, winF: 0, winS: 0, cler: 0, porch: 0, sky: 0, island: 0, laundry: 0 },
      h: { cut: 1, xj: j.xj, zj: j.zj, bed: c.beds >= 1 ? 1 : 0 },
      finish: 'original',
    };
  }

  /** The "before" picture each type starts from, so the first view tells the story. */
  function before(c: AduConfig): { a: AduState; h: HouseState } {
    const t = target(c);
    const j = jaduDims(c.type === 'jadu' ? c.sqft : 380);
    const h: HouseState = { cut: 0, xj: j.xj, zj: j.zj, bed: c.type === 'jadu' && c.beds >= 1 ? 1 : 0 };
    if (c.type === 'garage') return { a: { ...t.a, conv: 0, winF: 0, winS: 0, cler: 0, porch: 0, sky: 0 }, h };
    if (c.type === 'detached') return { a: { ...t.a, winF: 0, winS: 0, cler: 0, porch: 0, sky: 0 }, h };
    return { a: t.a, h };
  }

  const first = before(config);
  const s: AduState = { ...first.a };
  const hs: HouseState = { ...first.h };
  const woodNow = new THREE.Color(WOOD[config.finish] || WOOD.signature);
  house.setWood(woodNow);
  let introDone = rm;
  if (rm) {
    const t = target(config);
    Object.assign(s, t.a);
    Object.assign(hs, t.h);
    adu.setFinish(t.finish, 0);
  }

  // — Camera rig —
  function framing(c: AduConfig): View {
    if (c.type === 'garage') {
      const d = garageDims(c.sqft);
      return { az: rad(-40), el: rad(27), zoom: 1, tx: d.bx - 1.9, ty: 1.1, tz: d.bz + 2.4, r: 7.4 + d.w * 0.16 };
    }
    if (c.type === 'detached') {
      const d = detachedDims(c.sqft);
      return { az: rad(-36), el: rad(28), zoom: 1, tx: -0.8, ty: 1.1, tz: d.bz + 1.9, r: 6.4 + d.w * 0.36 };
    }
    const j = jaduDims(c.sqft);
    return { az: rad(-132), el: rad(40), zoom: 1, tx: (HOUSE.x0 + j.xj) / 2 + 0.6, ty: 1.0, tz: (HOUSE.z0 + j.zj) / 2 + 0.8, r: 7.6 + j.d * 0.32 };
  }
  let home = framing(config);
  const goal: View = { ...home };
  const cam: View = { ...home };
  if (!rm) {
    goal.zoom = cam.zoom = 1.16;
    goal.az = cam.az = home.az - 0.32;
    goal.el = cam.el = home.el + 0.06;
  }
  let aspect = 1;
  const fit = (r: number) => {
    const half = Math.min(rad(FOV / 2), Math.atan(Math.tan(rad(FOV / 2)) * aspect));
    return (r / Math.sin(half)) * 0.8;
  };
  let camTween: gsap.core.Tween | null = null;
  // True while the camera is travelling to a new type's framing (a user drag ends it).
  let reframing = false;
  const moveCamera = (to: Partial<View>, duration: number, reframe = false) => {
    camTween?.kill();
    reframing = reframe;
    camTween = gsap.to(goal, { ...to, duration: D(duration), ease: EASE, overwrite: 'auto', onComplete: () => (reframing = false) });
  };

  // — Interaction: horizontal drag rotates; vertical swipes on touch keep scrolling the page —
  const pointers = new Map<number, { x: number; y: number }>();
  let pinch = 0;
  let interacting = false;
  let lastInput = performance.now();
  let auto = { on: false, center: 0, phase: 0, ramp: 0 };
  const setInteracting = (v: boolean) => {
    if (v === interacting) return;
    interacting = v;
    options.onInteract?.(v);
  };
  const stopAuto = () => {
    auto.on = false;
    lastInput = performance.now();
  };
  const onDown = (e: PointerEvent) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (e.pointerType === 'mouse') canvas.setPointerCapture?.(e.pointerId);
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      pinch = Math.hypot(a.x - b.x, a.y - b.y);
    }
    stopAuto();
  };
  const onMove = (e: PointerEvent) => {
    const p = pointers.get(e.pointerId);
    if (!p) return;
    const dx = e.clientX - p.x;
    const dy = e.clientY - p.y;
    p.x = e.clientX;
    p.y = e.clientY;
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinch > 0 && d > 0) {
        camTween?.kill();
        goal.zoom = clamp(goal.zoom * (pinch / d), 0.6, 1.5);
      }
      pinch = d;
      setInteracting(true);
      return;
    }
    if (!interacting && Math.abs(dx) < 2 && Math.abs(dy) < 2) return;
    camTween?.kill();
    setInteracting(true);
    const speed = 2.7 / Math.max(320, Math.min(900, canvas.clientWidth));
    goal.az = clamp(goal.az - dx * speed, home.az - 1.6, home.az + 1.6);
    if (e.pointerType === 'mouse') goal.el = clamp(goal.el + dy * 0.004, rad(9), rad(64));
    stopAuto();
  };
  const onUp = (e: PointerEvent) => {
    pointers.delete(e.pointerId);
    pinch = 0;
    if (!pointers.size) setInteracting(false);
    lastInput = performance.now();
  };
  const onWheel = (e: WheelEvent) => {
    if (!(e.ctrlKey || e.metaKey)) return; // plain wheel scrolls the page
    e.preventDefault();
    camTween?.kill();
    goal.zoom = clamp(goal.zoom * Math.exp(e.deltaY * 0.0022), 0.6, 1.5);
    stopAuto();
  };
  canvas.addEventListener('pointerdown', onDown, { passive: true });
  canvas.addEventListener('pointermove', onMove, { passive: true });
  canvas.addEventListener('pointerup', onUp, { passive: true });
  canvas.addEventListener('pointercancel', onUp, { passive: true });
  canvas.addEventListener('lostpointercapture', onUp, { passive: true });
  canvas.addEventListener('wheel', onWheel, { passive: false });

  const tgtV = new THREE.Vector3();
  function updateCamera(dt: number) {
    const now = performance.now();
    if (!rm && introDone && !interacting && !(camTween && camTween.isActive()) && now - lastInput > 4000) {
      if (!auto.on) auto = { on: true, center: goal.az, phase: 0, ramp: 0 };
      auto.ramp = Math.min(1, auto.ramp + dt / 3);
      auto.phase += dt * 0.15;
      const amp = 0.2;
      const c = clamp(auto.center, home.az - 1.6 + amp, home.az + 1.6 - amp);
      auto.center = lerp(auto.center, c, Math.min(1, dt));
      goal.az = auto.center + Math.sin(auto.phase) * amp * auto.ramp * auto.ramp * (3 - 2 * auto.ramp);
    }
    const f = rm ? 1 : 1 - Math.exp(-dt * 6.5);
    cam.az += (goal.az - cam.az) * f;
    cam.el += (goal.el - cam.el) * f;
    cam.zoom += (goal.zoom - cam.zoom) * f;
    cam.tx += (goal.tx - cam.tx) * f;
    cam.ty += (goal.ty - cam.ty) * f;
    cam.tz += (goal.tz - cam.tz) * f;
    cam.r += (goal.r - cam.r) * f;
    const dist = fit(cam.r) * cam.zoom;
    const ce = Math.cos(cam.el);
    camera.position.set(cam.tx + Math.sin(cam.az) * ce * dist, cam.ty + Math.sin(cam.el) * dist, cam.tz + Math.cos(cam.az) * ce * dist);
    camera.lookAt(tgtV.set(cam.tx, cam.ty, cam.tz));
    sky.setFog(dist);
  }

  // — Light mode —
  const lampOff = new THREE.Color('#3a3733');
  const lampOn = new THREE.Color(3.2, 2.3, 1.3);
  const floorMat = lot.floor.material as THREE.MeshStandardMaterial;
  const waterMat = lot.water.material as THREE.MeshPhongMaterial;
  const lampMat = lot.lamps.material as THREE.MeshBasicMaterial;
  function applyLight() {
    glowK = sky.apply(light.k);
    glowMat.color.setScalar(glowK);
    glow.mesh.visible = glowK > 0.001;
    lampMat.color.lerpColors(lampOff, lampOn, glowK);
    floorMat.color.copy(sky.floorColor);
    waterMat.emissiveIntensity = 0.3 * glowK;
    waterMat.reflectivity = lerp(0.5, 0.25, glowK);
    dirty = true;
  }
  let lightTween: gsap.core.Tween | null = null;

  // — Transitions —
  let convTl: gsap.core.Timeline | null = null;
  const woodTo = new THREE.Color();
  function go(c: AduConfig, fromIntro = false) {
    const prev = type;
    const t = target(c);
    const typeChanged = prev !== c.type || fromIntro;
    const dur = D(typeChanged ? DUR.hero : DUR.reveal);
    const { conv, ...rest } = t.a;
    // When the garage is about to be converted, openings wait for the new cladding to start.
    const converting = conv === 1 && s.conv < 0.5 && c.type === 'garage';
    gsap.to(s, { ...rest, duration: dur, delay: converting ? D(0.55) : 0, ease: EASE, overwrite: 'auto', onUpdate: touch });
    gsap.to(hs, { ...t.h, duration: D(DUR.hero), ease: EASE, overwrite: 'auto', onUpdate: touch });

    // Garage door <-> glass wall
    let finishDelay = 0;
    if (Math.abs(s.conv - conv) > 0.001 || convTl?.isActive()) {
      convTl?.kill();
      convTl = gsap.timeline({ defaults: { ease: EASE, onUpdate: touch } });
      if (conv === 1 && c.type === 'garage' && prev === 'detached' && !fromIntro) {
        // Coming from the detached ADU: show the garage as it is today, then convert it.
        convTl.to(s, { conv: 0, duration: D(DUR.ui) }).to(s, { conv: 1, duration: D(DUR.hero) }, `+=${D(0.15)}`);
      } else if (conv === 1) {
        finishDelay = D(0.3);
        convTl.to(s, { conv: 1, duration: D(DUR.hero), delay: finishDelay });
      } else {
        convTl.to(s, { conv: 0, duration: D(DUR.reveal) });
      }
    }
    adu.setFinish(t.finish, D(typeChanged ? DUR.hero : DUR.reveal), finishDelay);
    woodTo.set(WOOD[c.finish] || WOOD.signature);
    gsap.to(woodNow, { r: woodTo.r, g: woodTo.g, b: woodTo.b, duration: D(DUR.ui), ease: EASE, overwrite: 'auto', onUpdate: () => house.setWood(woodNow) });

    // Camera: full reframe when the type changes, otherwise just follow the footprint.
    const prevHome = home;
    home = framing(c);
    stopAuto();
    // A change made while the camera is still travelling to a new type must not strand it
    // half-way: keep heading for the full framing.
    const travelling = reframing && !!camTween?.isActive();
    if (typeChanged || travelling) moveCamera({ az: home.az, el: home.el, zoom: 1, tx: home.tx, ty: home.ty, tz: home.tz, r: home.r }, typeChanged ? DUR.hero : DUR.reveal, true);
    else moveCamera({ az: clamp(goal.az + (home.az - prevHome.az), home.az - 1.6, home.az + 1.6), tx: home.tx, ty: home.ty, tz: home.tz, r: home.r }, DUR.reveal);
    type = c.type;
  }

  // — Size —
  function resize() {
    const w = Math.max(1, canvas.clientWidth);
    const h = Math.max(1, canvas.clientHeight);
    renderer.setPixelRatio(dpr());
    renderer.setSize(w, h, false);
    aspect = w / h;
    camera.aspect = aspect;
    // Nudge the picture so the model sits in the part of the canvas the UI leaves free.
    const ins = options.viewInset?.();
    const top = clamp(ins?.top ?? 0, 0, h * 0.3);
    const bottom = clamp(ins?.bottom ?? 0, 0, h * 0.3);
    const shift = Math.round((bottom - top) / 2);
    if (shift) camera.setViewOffset(w, h, 0, shift, w, h);
    else camera.clearViewOffset();
    camera.updateProjectionMatrix();
    house.setResolution(w, h);
    if (!running) frame(0, true);
  }

  // — Loop —
  let running = false;
  let active = true;
  let raf = 0;
  let last = 0;
  let disposed = false;
  function frame(now: number, once = false) {
    if (disposed) return;
    if (!once) raf = requestAnimationFrame(frame);
    const dt = once ? 0 : Math.min(0.05, (now - last) / 1000 || 0.016);
    last = now;
    updateCamera(dt);
    if (dirty) {
      dirty = false;
      adu.layout(s, glowK);
      house.update(hs, glowK);
      renderer.shadowMap.needsUpdate = true;
    }
    renderer.render(scene, camera);
  }
  const start = () => {
    if (running || disposed || !active) return;
    running = true;
    last = performance.now();
    lastInput = last;
    raf = requestAnimationFrame(frame);
  };
  const stop = () => {
    running = false;
    cancelAnimationFrame(raf);
  };

  // First view: play the story once the canvas is actually on screen.
  let io: IntersectionObserver | null = null;
  const intro = () => {
    if (introDone) return;
    introDone = true;
    go(config, true);
  };
  if (!rm) {
    io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          io?.disconnect();
          io = null;
          gsap.delayedCall(0.35, intro);
        }
      },
      { threshold: 0.3 },
    );
    io.observe(canvas);
  }

  const onLost = (e: Event) => {
    e.preventDefault();
    stop();
  };
  const onRestored = () => {
    dirty = true;
    applyLight();
    start();
  };
  canvas.addEventListener('webglcontextlost', onLost);
  canvas.addEventListener('webglcontextrestored', onRestored);

  // — First frame —
  applyLight();
  resize();
  cam.r = goal.r = home.r;
  updateCamera(0);
  adu.layout(s, glowK);
  house.update({ ...hs, cut: 0.5 }, glowK); // touch every material once so nothing compiles mid-transition
  glow.mesh.visible = true;
  if (renderer.extensions.has('KHR_parallel_shader_compile')) await renderer.compileAsync(scene, camera);
  else renderer.compile(scene, camera);
  glow.mesh.visible = glowK > 0.001;
  dirty = true;
  frame(performance.now(), true);
  start();

  const same = (a: AduConfig, b: AduConfig) => (Object.keys(a) as (keyof AduConfig)[]).every((k) => a[k] === b[k]);

  return {
    setConfig(c) {
      if (same(c, config)) return;
      const next = { ...c };
      if (!introDone) {
        // Not seen yet: just re-seat the "before" picture for the new config.
        config = next;
        type = next.type;
        const b = before(next);
        Object.assign(s, b.a);
        Object.assign(hs, b.h);
        home = framing(next);
        Object.assign(goal, home, { zoom: 1.16, az: home.az - 0.32, el: home.el + 0.06 });
        Object.assign(cam, goal);
        dirty = true;
        return;
      }
      config = next;
      go(next);
    },
    setMode(m) {
      if (m === mode && !lightTween?.isActive()) return;
      mode = m;
      lightTween?.kill();
      lightTween = gsap.to(light, { k: m === 'dusk' ? 1 : 0, duration: D(DUR.hero), ease: 'sine.inOut', onUpdate: applyLight });
      if (rm) applyLight();
    },
    resize,
    setActive(a) {
      active = a;
      if (a) start();
      else stop();
    },
    focus() {
      stopAuto();
      moveCamera({ az: home.az, el: home.el, zoom: 1, tx: home.tx, ty: home.ty, tz: home.tz, r: home.r }, DUR.reveal);
    },
    dispose() {
      disposed = true;
      stop();
      io?.disconnect();
      camTween?.kill();
      lightTween?.kill();
      convTl?.kill();
      gsap.killTweensOf([s, hs, goal, woodNow, light]);
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerup', onUp);
      canvas.removeEventListener('pointercancel', onUp);
      canvas.removeEventListener('lostpointercapture', onUp);
      canvas.removeEventListener('wheel', onWheel);
      canvas.removeEventListener('webglcontextlost', onLost);
      canvas.removeEventListener('webglcontextrestored', onRestored);
      adu.dispose();
      house.dispose();
      lot.dispose();
      sky.dispose();
      tex.dispose();
      glowGeo.dispose();
      glowMat.dispose();
      contactGeo.dispose();
      roundMat.dispose();
      boxMat.dispose();
      renderer.dispose();
    },
    // Not part of the contract: read by the lab page only.
    ...({
      __info: () => ({ calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, geometries: renderer.info.memory.geometries, textures: renderer.info.memory.textures, dpr: renderer.getPixelRatio(), running }),
      __view: (p?: Partial<View>) => {
        if (p) {
          camTween?.kill();
          Object.assign(goal, p);
          Object.assign(cam, p);
          stopAuto();
        }
        return { ...cam };
      },
    } as object),
  };
}
