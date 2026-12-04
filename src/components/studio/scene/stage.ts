/**
 * ADU Studio: the 3D stage. Renderer, lights, camera, labels and the render loop.
 *
 * It draws on demand and drives model parts, the camera and labels from one interruptible clock.
 * It does not render while the canvas is off screen or the tab is hidden.
 */
import {
  ACESFilmicToneMapping, CanvasTexture, Color, DirectionalLight, Group, HemisphereLight, LinearFilter, MeshLambertMaterial, MeshStandardMaterial, PerspectiveCamera, PointLight, VSMShadowMap,
  SRGBColorSpace, Scene, Vector3, WebGLRenderer,
} from 'three';
import type { State } from '../data';
import { Builder, type Bounds, type LabelKind } from './batch';
import type { Framing } from './build';
import { Materials } from './materials';
import { GeometryMotion } from './geometry-motion';
import { TextureMotion } from './texture-motion';

export type Mode = 'day' | 'dusk';
export interface StageOpts {
  canvas: HTMLCanvasElement;
  labels: HTMLElement;
  state: State;
  mode?: Mode;
  reducedMotion?: boolean;
  /** A software renderer: one pixel per CSS pixel, no antialiasing, plain shadows, no turn-in or glides. */
  soft?: boolean;
  /** Called after the first visible frame, including the first frame after context restoration. */
  onReady?: () => void;
  /** The canvas can no longer present the design. Show the fallback until the next onReady. */
  onContextLost?: () => void;
  /** Called the first time the visitor moves the camera. */
  onInteract?: () => void;
  /** Rectangles (in the labels layer's coordinates) that labels must stay out of. */
  avoid?: () => { x: number; y: number; w: number; h: number }[];
  /**
   * How far in from each edge of the canvas things are drawn over it (CSS px): the model is framed
   * in the rest. Without it the model is framed in the whole canvas, by its size alone.
   */
  insets?: () => Insets;
}
export interface Insets { top: number; right: number; bottom: number; left: number }
interface Tag { el: HTMLSpanElement; p: Vector3; kind: LabelKind; w: number; h: number; shown: boolean; tf: string; lead: string; spots: [number, number][] }
/** a label's line to its point: from (x, y) on the label's edge, `len` long at `a` radians */
interface Lead { x: number; y: number; len: number; a: number }
type Rect = { x: number; y: number; w: number; h: number };
type CameraPose = { theta: number; phi: number; r: number; ty: number };
interface DesignMotion {
  start: number;
  duration: number;
  progress: number;
  camera: CameraPose;
  world: Vector3;
  targetWorld: Vector3;
  offset: [number, number];
  targetOffset: [number, number];
  labels: { tag: Tag; from: Vector3; to: Vector3 }[];
  reveal: { tag: Tag; from: number; threshold: number }[];
}
type LitMaterial = MeshLambertMaterial | MeshStandardMaterial;
interface MaterialLook { color: Color; emissive: Color; emissiveIntensity: number; roughness: number; metalness: number }
interface LightLook {
  hemi: Color; ground: Color; hemiIntensity: number; sun: Color; sunIntensity: number;
  sunPosition: Vector3; fillIntensity: number; exposure: number; lamps: number[];
  materials: Map<LitMaterial, MaterialLook>; dusk: number;
}
interface LightMotion { start: number; duration: number; from: LightLook; to: LightLook }

const THETA0 = 0.62, PHI_OUT = 1.2, PHI_IN = 0.62;
/** Screen-space skies without parallax. The renderer presents the sky and the house together. */
const SKY: Record<Mode, [number, string][]> = {
  day: [[0, '#b9c6cb'], [0.46, '#dcd9cd'], [0.72, '#efdcbd'], [1, '#d8c7a8']],
  dusk: [[0, '#171b29'], [0.38, '#2b2a41'], [0.64, '#6b4553'], [0.84, '#c9764a'], [1, '#3a2a25']],
};
function skyGradient(mode: Mode): HTMLCanvasElement {
  const strip = document.createElement('canvas');
  strip.width = 1; strip.height = 256;
  const ctx = strip.getContext('2d')!;
  const gradient = ctx.createLinearGradient(0, 0, 0, strip.height);
  for (const [offset, color] of SKY[mode]) gradient.addColorStop(offset, color);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, strip.width, strip.height);
  return strip;
}
/** Which labels win a spot (lowest first). From outside, a house's name comes before the lots'. */
const PRIORITY: Record<LabelKind, number> = { adu: 0, lot: 1, room: 2, house: 3, small: 4 };
const rank = (k: LabelKind, inside: boolean) => (k === 'house' && !inside ? 0.5 : PRIORITY[k]);
/**
 * Where a label may go when its own spot is taken, as offsets from its point in label widths and
 * heights: the names of homes and lots up to 3.6 heights up or down and most of a width to the
 * side (a thin line then joins the label to its point), a room's name only a little (it stays in
 * its room). The nearest free one wins.
 */
const SHIFTS = {
  far: [0, 0.2, -0.2, 0.38, -0.38, 0.6, -0.6, 0.85, -0.85].flatMap((x) => Array.from({ length: 19 }, (_, i) => [x, (i - 9) * 0.4] as [number, number])),
  near: [0, 0.15, -0.15].flatMap((x) => [0, -0.35, 0.35, -0.7, 0.7].map((y) => [x, y] as [number, number])),
};
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
/** Also expressed as cubic-bezier(1/3,1,2/3,1) for the plan and label transitions. */
const easeOut = (fraction: number) => 1 - Math.pow(1 - fraction, 3);
const hit = (a: Rect, b: Rect) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
const LAMPS = 2;

export class Stage {
  private renderer: WebGLRenderer;
  private scene = new Scene();
  private camera = new PerspectiveCamera(32, 1, 0.5, 3000);
  private hemi = new HemisphereLight(0xdfeaf5, 0x6b5a45, 1.6);
  private sun = new DirectionalLight(0xfff3e2, 2.6);
  private fill = new DirectionalLight(0xbfd4ff, 0.5);
  private lamps: PointLight[] = [];
  private world = new Group();
  private mats: Materials;
  private geometry: GeometryMotion;
  private textures = new TextureMotion();
  private transition: DesignMotion | null = null;
  private lightMotion: LightMotion | null = null;
  private tags: Tag[] = [];
  private pool: HTMLSpanElement[] = [];
  private retiring = new Map<Tag, number>();
  private mode: Mode;
  private skyDay = skyGradient('day');
  private skyDusk = skyGradient('dusk');
  private sky = new CanvasTexture(this.skyDay.cloneNode() as HTMLCanvasElement);
  private duskAmount = 0;
  private drawnDusk = -1;
  private cur = { theta: THETA0, phi: PHI_OUT, r: 120, ty: 8 };
  private goal = { ...this.cur };
  private zoom = 1;
  private fitR = 120;
  private span = 40;
  /** what must be in view, around the point the camera turns about (null: frame by `span`) */
  private box: Bounds | null = null;
  private targetY = 8;
  private inside = false;
  private built = false;
  private visible = true;
  private dirty = false;
  private raf = 0;
  private last = 0;
  private touched = false;
  private compiling = false;
  private contextLost = false;
  private revealPending = true;
  private directWasFading = false;
  private disposed = false;
  private warmGeneration = 0;
  private warmDirty = false;
  private w = 0;
  private h = 0;
  private off: (() => void)[] = [];
  /** A short, reduced-motion-only crossfade between two settled camera views. */
  private reducedStill: HTMLCanvasElement | null = null;
  private reducedScratch: HTMLCanvasElement | null = null;
  private reducedFade: Animation | null = null;
  private reducedPending = false;
  private reducedTags = new Set<HTMLElement>();
  /** frames rendered so far (the checks read it) */
  frames = 0;

  constructor(private o: StageOpts) {
    const r = this.renderer = new WebGLRenderer({ canvas: o.canvas, antialias: !o.soft, alpha: true, powerPreference: 'high-performance' });
    // Variance shadows need a floating-point render target. On unsupported devices omit shadows
    // instead of showing unfiltered, stippled transition shadows.
    r.shadowMap.enabled = r.extensions.has('EXT_color_buffer_float');
    r.shadowMap.type = VSMShadowMap;
    r.shadowMap.autoUpdate = false;
    r.outputColorSpace = SRGBColorSpace;
    r.toneMapping = ACESFilmicToneMapping;
    this.mode = o.mode || 'day';
    this.sky.colorSpace = SRGBColorSpace;
    this.sky.minFilter = LinearFilter;
    this.sky.generateMipmaps = false;
    this.scene.background = this.sky;
    this.mats = new Materials(o.state);
    this.geometry = new GeometryMotion(this.world, (name) => {
      const mat = this.mats.get(name); this.textures.track(mat); return mat;
    }, (clone, base) => this.textures.attachClone(clone, base));

    this.sun.position.set(45, 90, 60);
    this.sun.castShadow = r.shadowMap.enabled;
    const sc = this.sun.shadow.camera;
    sc.left = sc.bottom = -75; sc.right = sc.top = 75; sc.near = 10; sc.far = 260;
    // The software tier uses fewer shadow pixels while retaining the same blurred fade.
    const compactShadows = o.soft || this.phone();
    const shadowSize = compactShadows ? 512 : 1024;
    this.sun.shadow.mapSize.set(shadowSize, shadowSize);
    this.sun.shadow.radius = compactShadows ? 2 : 4; this.sun.shadow.blurSamples = compactShadows ? 4 : 8;
    this.sun.shadow.bias = -0.0004; this.sun.shadow.normalBias = 0.25;
    this.fill.position.set(-60, 40, -30);
    this.scene.add(this.hemi, this.sun, this.sun.target, this.fill, this.world);
    // Porch lights: a fixed pair, moved to the doors, so the number of lights (and with it
    // every shader) never changes.
    for (let i = 0; i < LAMPS; i++) {
      const pl = new PointLight(0xffb565, 0, 22, 1.6);
      this.lamps.push(pl); this.world.add(pl);
    }

    this.bind();
    const parent = o.canvas.parentElement!;
    const ro = new ResizeObserver(() => this.resize());
    ro.observe(parent);
    const io = new IntersectionObserver((es) => { this.visible = es[es.length - 1].isIntersecting && !document.hidden; if (this.visible && this.dirty) this.request(); });
    io.observe(o.canvas);
    const vis = () => { if (document.hidden) this.visible = false; else { this.visible = true; io.unobserve(o.canvas); io.observe(o.canvas); } };
    document.addEventListener('visibilitychange', vis);
    // Keep the CPU-side geometry for three.js to re-upload when a lost context is restored.
    const lost = (e: Event) => {
      e.preventDefault();
      this.contextLost = true;
      this.revealPending = true;
      this.o.onContextLost?.();
      this.reducedFade?.cancel(); this.reducedFade = null; this.reducedPending = false;
      if (this.reducedStill) this.reducedStill.style.display = 'none';
      this.warmGeneration++; this.geometry.detachWarmup(); this.compiling = false;
      cancelAnimationFrame(this.raf); this.raf = 0; this.dirty = true;
    };
    const restored = () => {
      this.contextLost = false; this.renderer.shadowMap.needsUpdate = true;
      if (this.built) this.warmFirst();
    };
    o.canvas.addEventListener('webglcontextlost', lost);
    o.canvas.addEventListener('webglcontextrestored', restored);
    this.off.push(
      () => ro.disconnect(), () => io.disconnect(), () => document.removeEventListener('visibilitychange', vis),
      () => o.canvas.removeEventListener('webglcontextlost', lost), () => o.canvas.removeEventListener('webglcontextrestored', restored),
    );
    this.resize();
  }

  private phone() { return Math.min(window.innerWidth, window.innerHeight) < 700; }

  // ---------- camera / interaction ----------
  private bind(): void {
    const c = this.o.canvas;
    const pts = new Map<number, { x: number; y: number; type: string }>();
    let pinch = 0;
    const down = (e: PointerEvent) => {
      if (e.button !== 0) return;
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY, type: e.pointerType });
      pinch = 0;
    };
    const move = (e: PointerEvent) => {
      const p = pts.get(e.pointerId);
      if (!p) return;
      const dx = e.clientX - p.x, dy = e.clientY - p.y;
      p.x = e.clientX; p.y = e.clientY;
      if (pts.size === 2) {
        const [a, b] = [...pts.values()];
        const dist = Math.hypot(a.x - b.x, a.y - b.y);
        if (pinch && dist) this.zoomBy(pinch / dist);
        pinch = dist;
        return;
      }
      this.interacted();
      this.goal.theta -= dx * 0.009;
      // (a finger moves the page up and down; a mouse or a pen also tilts the camera)
      if (p.type !== 'touch') this.goal.phi = clamp(this.goal.phi - dy * 0.006, 0.15, 1.42);
      if (p.type === 'mouse') c.setPointerCapture?.(e.pointerId);
      this.request();
    };
    const end = (e: PointerEvent) => { pts.delete(e.pointerId); pinch = 0; };
    // Pinch on a trackpad arrives as ctrl+wheel; a plain wheel scrolls the page.
    const wheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      this.zoomBy(Math.exp(e.deltaY * 0.01));
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') this.rotateBy(-0.3);
      else if (e.key === 'ArrowRight') this.rotateBy(0.3);
      else if (e.key === '+' || e.key === '=') this.zoomBy(0.85);
      else if (e.key === '-') this.zoomBy(1.18);
      else if (e.key === '0') this.resetView();
      else return;
      e.preventDefault();
    };
    c.addEventListener('pointerdown', down);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
    c.addEventListener('wheel', wheel, { passive: false });
    c.addEventListener('keydown', key);
    this.off.push(() => {
      c.removeEventListener('pointerdown', down); window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', end); window.removeEventListener('pointercancel', end);
      c.removeEventListener('wheel', wheel); c.removeEventListener('keydown', key);
    });
  }
  private interacted(): void { if (!this.touched) { this.touched = true; this.o.onInteract?.(); } }
  rotateBy(a: number): void { this.interacted(); this.goal.theta += a; this.request(); }
  zoomBy(f: number): void { this.interacted(); this.zoom = clamp(this.zoom * f, 0.45, 1.8); this.goal.r = this.fitR * this.zoom; this.request(); }
  resetView(): void {
    this.zoom = 1;
    // (the shortest way round to the starting angle)
    this.goal.theta = this.cur.theta + Math.atan2(Math.sin(THETA0 - this.cur.theta), Math.cos(THETA0 - this.cur.theta));
    this.goal.phi = this.inside ? PHI_IN : PHI_OUT;
    this.goal.r = this.fitR;
    this.request();
  }
  /** The camera's angle around the building, for the share link. */
  get angle(): number { const t = this.goal.theta % (Math.PI * 2); return +(t < 0 ? t + Math.PI * 2 : t).toFixed(2); }
  set angle(t: number) { if (Number.isFinite(t)) { this.goal.theta = this.cur.theta = t; this.touched = true; this.request(); } }

  private resize(): void {
    const p = this.o.canvas.parentElement!;
    const w = p.clientWidth, h = p.clientHeight;
    if (!w || !h || (w === this.w && h === this.h)) return;
    this.w = w; this.h = h;
    this.renderer.setPixelRatio(this.o.soft ? 1 : Math.min(window.devicePixelRatio || 1, this.phone() ? 1.5 : 2));
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    if (this.camera.view) this.camera.clearViewOffset();
    this.camera.updateProjectionMatrix();
    if (this.built) this.fit(false);
    this.request();
  }

  private fit(jump: boolean): void {
    const ins = this.box && this.o.insets && this.w && this.h ? this.o.insets() : null;
    if (ins) this.fitBox(this.box!, ins);
    else {
      if (this.camera.view) this.camera.clearViewOffset();
      const vHalf = (this.camera.fov / 2) * Math.PI / 180;
      const half = Math.min(vHalf, Math.atan(Math.tan(vHalf) * this.camera.aspect));
      this.fitR = (this.span * 0.5) / Math.tan(half) * (this.inside ? 1.0 : 1.22);
      this.goal.ty = this.targetY;
    }
    this.goal.r = this.fitR * this.zoom;
    if (jump) Object.assign(this.cur, this.goal);
  }

  /**
   * Fits the box into the clear part of the canvas (inside the insets, less a margin): the centre
   * of that part becomes the centre of the picture (the camera's view is shifted there), the
   * distance is the least that keeps the box in it from every side the camera can turn to, and
   * the point the camera turns about is raised or lowered until the box sits in the middle of it
   * at the current angle.
   */
  private fitBox(B: Bounds, ins: Insets): void {
    const w = this.w, h = this.h;
    const aw = Math.max(60, w - ins.left - ins.right), ah = Math.max(60, h - ins.top - ins.bottom);
    const k = this.inside ? 0.035 : 0.085;
    const hw = aw / 2 - Math.max(12, aw * k), hh = ah / 2 - Math.max(12, ah * k);
    const pcx = Math.min(w - 30, ins.left + aw / 2), pcy = Math.min(h - 30, ins.top + ah / 2);
    this.camera.setViewOffset(w, h, w / 2 - pcx, h / 2 - pcy, w, h);
    const f = h / 2 / Math.tan(this.camera.fov * Math.PI / 360);
    const phi = this.inside ? PHI_IN : PHI_OUT, sp = Math.sin(phi), cp = Math.cos(phi);
    const xs = [B.x0, B.x1], ys = [B.y0, B.y1], zs = [B.z0, B.z1];
    // (corner by corner: X along the camera's right, Y along its up, Z toward it)
    const need = (th: number, ty: number) => {
      const st = Math.sin(th), ct = Math.cos(th);
      let r = 0;
      for (const x of xs) for (const y of ys) for (const z of zs) {
        const X = x * ct - z * st, Y = -(x * st + z * ct) * cp + (y - ty) * sp, Z = (x * st + z * ct) * sp + (y - ty) * cp;
        r = Math.max(r, Z + Math.abs(X) * f / hw, Z + Math.abs(Y) * f / hh);
      }
      return r;
    };
    const far = (ty: number) => { let r = 0; for (let i = 0; i < 24; i++) r = Math.max(r, need(i * Math.PI / 12, ty)); return r; };
    const th = this.goal.theta, st = Math.sin(th), ct = Math.cos(th);
    let ty = (B.y0 + B.y1) / 2, r = far(ty);
    for (let i = 0; i < 4; i++) {
      let lo = Infinity, hi = -Infinity;
      for (const x of xs) for (const y of ys) for (const z of zs) {
        const Y = -(x * st + z * ct) * cp + (y - ty) * sp, Z = (x * st + z * ct) * sp + (y - ty) * cp;
        const sy = -Y / (r - Z) * f;
        lo = Math.min(lo, sy); hi = Math.max(hi, sy);
      }
      const c = (lo + hi) / 2;
      if (Math.abs(c) < 0.5) break;
      ty -= c * r / (sp * f);
      r = far(ty);
    }
    this.fitR = r;
    this.goal.ty = ty;
  }

  // ---------- render loop (on demand) ----------
  private request(): void {
    this.dirty = true;
    if (!this.raf && this.visible && this.built && !this.compiling && !this.contextLost) this.raf = requestAnimationFrame(this.frame);
  }
  /** Sample the current design before retargeting it, so interruptions start on the visible frame. */
  private advanceDesign(now: number): boolean {
    const m = this.transition;
    if (!m) return false;
    const linear = clamp((now - m.start) / m.duration, 0, 1);
    const t = easeOut(linear);
    m.progress = t;
    const c = this.cur, g = this.goal;
    c.theta = m.camera.theta + (g.theta - m.camera.theta) * t;
    c.phi = m.camera.phi + (g.phi - m.camera.phi) * t;
    c.r = m.camera.r + (g.r - m.camera.r) * t;
    c.ty = m.camera.ty + (g.ty - m.camera.ty) * t;
    if (this.w && this.h) this.camera.setViewOffset(this.w, this.h, m.offset[0] + (m.targetOffset[0] - m.offset[0]) * t, m.offset[1] + (m.targetOffset[1] - m.offset[1]) * t, this.w, this.h);
    this.world.position.lerpVectors(m.world, m.targetWorld, t);
    for (const l of m.labels) l.tag.p.lerpVectors(l.from, l.to, t);
    this.geometry.update(t);
    this.renderer.shadowMap.needsUpdate = true;
    if (t >= 1) {
      for (const item of m.reveal) {
        item.tag.el.style.removeProperty('transition');
        item.tag.el.style.opacity = item.tag.shown ? '1' : '0';
      }
      this.transition = null; return false;
    }
    return true;
  }
  private frame = (now: number): void => {
    this.raf = 0;
    if (!this.visible || !this.w) return;
    const c = this.cur, g = this.goal;
    const dt = this.last ? Math.min(0.1, (now - this.last) / 1000) : 1 / 60;
    const transitioning = this.advanceDesign(now);
    const changingLight = this.advanceLight(now);
    const directFading = this.geometry.advanceDirect(now);
    if (directFading || this.directWasFading) this.renderer.shadowMap.needsUpdate = true;
    this.directWasFading = directFading;
    if (!this.transition && !transitioning) {
      const k = this.o.reducedMotion ? 1 : 1 - Math.exp(-dt * 7.7);
      c.theta += (g.theta - c.theta) * k; c.phi += (g.phi - c.phi) * k; c.r += (g.r - c.r) * k; c.ty += (g.ty - c.ty) * k;
    }
    const moving = transitioning || changingLight || directFading || Math.abs(g.theta - c.theta) + Math.abs(g.phi - c.phi) + Math.abs(g.r - c.r) / 50 + Math.abs(g.ty - c.ty) / 50 > 0.0004;
    if (!moving) Object.assign(c, g);
    this.dirty = false;
    this.draw();
    if (moving) { this.last = now; this.raf = requestAnimationFrame(this.frame); } else this.last = 0;
  };
  private placeCamera(): void {
    const c = this.cur, sp = Math.sin(c.phi);
    this.camera.position.set(c.r * sp * Math.sin(c.theta), c.ty + c.r * Math.cos(c.phi), c.r * sp * Math.cos(c.theta));
    this.camera.lookAt(0, c.ty, 0);
  }
  private draw(reveal = true): void {
    this.placeCamera();
    this.paintSky();
    this.renderer.render(this.scene, this.camera);
    this.placeLabels();
    this.frames++;
    if (reveal && this.revealPending) {
      this.revealPending = false;
      this.o.onReady?.();
    }
    if (reveal && this.reducedPending) this.revealReduced();
  }

  /** A single small, opaque strip avoids a dark gap between two independently fading skies. */
  private paintSky(): void {
    if (this.duskAmount === this.drawnDusk) return;
    const ctx = (this.sky.image as HTMLCanvasElement).getContext('2d')!;
    ctx.globalAlpha = 1; ctx.drawImage(this.skyDay, 0, 0);
    ctx.globalAlpha = this.duskAmount; ctx.drawImage(this.skyDusk, 0, 0);
    this.sky.needsUpdate = true;
    this.drawnDusk = this.duskAmount;
  }

  /** Capture the visible composite before a reduced-motion change, including an earlier fade. */
  private captureReduced(): void {
    if (!this.o.reducedMotion || !this.built || !this.frames || !this.visible || !this.w || this.contextLost || this.compiling) return;
    const src = this.o.canvas;
    let still = this.reducedStill;
    if (!still) {
      still = this.reducedStill = document.createElement('canvas');
      still.setAttribute('aria-hidden', 'true');
      Object.assign(still.style, { position: 'absolute', inset: '0', width: '100%', height: '100%', pointerEvents: 'none' });
      src.after(still);
    }
    const scratch = this.reducedScratch ||= document.createElement('canvas');
    const sx = scratch.getContext('2d'), x = still.getContext('2d');
    if (!sx || !x) return;
    this.draw(false);
    if (scratch.width !== src.width || scratch.height !== src.height) { scratch.width = src.width; scratch.height = src.height; }
    else sx.clearRect(0, 0, scratch.width, scratch.height);
    sx.globalAlpha = 1; sx.drawImage(src, 0, 0);
    if (still.style.display === 'block') {
      sx.globalAlpha = clamp(Number.parseFloat(getComputedStyle(still).opacity) || 0, 0, 1);
      sx.drawImage(still, 0, 0, scratch.width, scratch.height); sx.globalAlpha = 1;
    }
    if (still.width !== src.width || still.height !== src.height) { still.width = src.width; still.height = src.height; }
    else x.clearRect(0, 0, still.width, still.height);
    x.drawImage(scratch, 0, 0);
    this.reducedFade?.cancel(); this.reducedFade = null;
    still.style.opacity = '1'; still.style.display = 'block'; this.reducedPending = true;
  }
  private revealReduced(): void {
    this.reducedPending = false;
    const still = this.reducedStill;
    if (!still) return;
    const fade = this.reducedFade = still.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 120, easing: 'ease-out', fill: 'forwards' });
    fade.onfinish = () => { if (this.reducedFade === fade) { still.style.display = 'none'; fade.cancel(); this.reducedFade = null; } };
  }
  /** Preserve outgoing HTML pills at their actual opacity while new anchors are placed. */
  private captureReducedLabels(): void {
    for (const tag of this.tags) {
      const opacity = Number.parseFloat(getComputedStyle(tag.el).opacity) || 0;
      if (!opacity) continue;
      const ghost = tag.el.cloneNode(true) as HTMLElement;
      ghost.style.opacity = String(opacity); ghost.setAttribute('aria-hidden', 'true');
      this.o.labels.appendChild(ghost); this.reducedTags.add(ghost);
      const fade = ghost.animate([{ opacity }, { opacity: 0 }], { duration: 120, easing: 'ease-out', fill: 'forwards' });
      fade.onfinish = () => { ghost.remove(); this.reducedTags.delete(ghost); };
    }
  }

  /** A still of the current view (for the lead form), at most 960 px wide. */
  snapshot(): string {
    if (!this.built || this.contextLost || this.compiling) return '';
    this.draw();
    try {
      const src = this.o.canvas, k = Math.min(1, 960 / src.width);
      const out = document.createElement('canvas');
      out.width = Math.round(src.width * k); out.height = Math.round(src.height * k);
      const x = out.getContext('2d');
      if (!x || !out.width || !out.height) return '';
      x.drawImage(src, 0, 0, out.width, out.height);
      return out.toDataURL('image/jpeg', 0.85);
    } catch { return ''; }
  }

  // ---------- labels (HTML pills that follow 3D points) ----------
  private setLabels(list: Builder['labels'], cx: number, cz: number, inside: boolean): void {
    const host = this.o.labels;
    // Keep matching labels in place: replacing every node makes an unchanged name blink each
    // time a slider or option rebuilds the model. Queues handle repeated names on multi-home lots.
    const old = new Map<string, Tag[]>();
    for (const t of this.tags) {
      const key = `${t.kind}|${t.el.textContent}`;
      const same = old.get(key) || [];
      same.push(t); old.set(key, same);
    }
    this.tags = list.map((l) => {
      let existing = old.get(`${l.kind}|${l.text}`)?.shift();
      if (!existing) {
        existing = [...this.retiring.keys()].find((t) => t.kind === l.kind && t.el.textContent === l.text);
        if (existing) {
          clearTimeout(this.retiring.get(existing)); this.retiring.delete(existing);
          existing.shown = false;
        }
      }
      if (existing) { existing.p.set(l.x - cx, l.y, l.z - cz); return existing; }
      const el = this.pool.pop() || document.createElement('span');
      el.className = `st-tag st-tag--${l.kind}`;
      el.textContent = l.text;
      el.style.opacity = '0';
      host.appendChild(el);
      el.removeAttribute('data-lead');
      return { el, p: new Vector3(l.x - cx, l.y, l.z - cz), kind: l.kind, w: 0, h: 0, shown: false, tf: '', lead: '', spots: [] };
    });
    for (const same of old.values()) for (const t of same) {
      t.el.style.opacity = '0';
      // Leave the retiring pill in collision avoidance until its CSS fade finishes.
      const timer = window.setTimeout(() => {
        this.retiring.delete(t); t.el.remove(); this.pool.push(t.el); this.request();
      }, this.o.reducedMotion ? 140 : 500);
      this.retiring.set(t, timer);
    }
    this.tags.sort((a, b) => rank(a.kind, inside) - rank(b.kind, inside));
  }
  private placeLabels(): void {
    if (!this.tags.length) return;
    const w = this.w, h = this.h, v = new Vector3();
    // New labels are measured once; retained labels already have their size and candidate spots.
    for (const t of this.tags) if (!t.w) {
      t.w = t.el.offsetWidth; t.h = t.el.offsetHeight;
      const far = t.kind !== 'room' && t.kind !== 'small';
      t.spots = SHIFTS[far ? 'far' : 'near'].map(([x, y]) => [Math.round(x * t.w), Math.round(y * t.h)] as [number, number])
        .sort((a, b) => Math.hypot(a[0] * 0.7, a[1]) - Math.hypot(b[0] * 0.7, b[1]) || a[1] - b[1]);
    }
    const taken = this.o.avoid ? [...this.o.avoid()] : [];
    if (this.retiring.size) {
      const host = this.o.labels.getBoundingClientRect();
      for (const t of this.retiring.keys()) {
        const r = t.el.getBoundingClientRect();
        taken.push({ x: r.left - host.left, y: r.top - host.top, w: r.width, h: r.height });
      }
    }
    const kept: Rect[] = [];
    /** points along the lines drawn so far */
    const inked: { x: number; y: number }[] = [];
    // (the points the names of homes and lots stand for: no other label or line may cover one,
    // or that name could only be shown with its line starting under the other label)
    const at = this.tags.map((t) => {
      v.copy(t.p).project(this.camera);
      return { x: (v.x * 0.5 + 0.5) * w, y: (-v.y * 0.5 + 0.5) * h, on: v.z < 1, far: t.kind !== 'room' && t.kind !== 'small' };
    });
    const pins = at.filter((p) => p.on && p.far && p.x >= 0 && p.x <= w && p.y >= 0 && p.y <= h);
    const inBox = (p: { x: number; y: number }, q: Rect, m = 0) => p.x > q.x - m && p.x < q.x + q.w + m && p.y > q.y - m && p.y < q.y + q.h + m;
    const clear = (q: Rect, own: { x: number; y: number }) => q.x >= 0 && q.y >= 0 && q.x + q.w <= w && q.y + q.h <= h
      && !taken.some((a) => hit(q, a)) && !kept.some((a) => hit(q, a))
      && !pins.some((p) => p !== own && inBox(p, q, 3)) && !inked.some((p) => inBox(p, q, 1));
    /** points along a line, every 3 px (the end at the point itself left out) */
    const along = (l: Lead) => Array.from({ length: Math.max(1, Math.floor(l.len / 3)) }, (_, i) => ({ x: l.x + Math.cos(l.a) * i * 3, y: l.y + Math.sin(l.a) * i * 3 }));
    const free = (l: Lead, own: { x: number; y: number }) => along(l).every((p) => p.x >= 0 && p.y >= 0 && p.x <= w && p.y <= h
      && !taken.some((q) => inBox(p, q)) && !kept.some((q) => inBox(p, q, 1)) && !pins.some((q) => q !== own && Math.hypot(q.x - p.x, q.y - p.y) < 4));
    for (const [i, t] of this.tags.entries()) {
      const pt = at[i], { x, y } = pt;
      // A label is shown on its point, or near it, where it is on screen and clear of the
      // controls and of every label (and line) that matters more: the list is sorted by
      // importance. Off its point, a line joins it to the point: from the nearest point of the
      // pill's edge (the pill is every point within half its height of its middle line).
      let show = false, dx = 0, dy = 0, lead: Lead | null = null;
      if (pt.on) for ([dx, dy] of t.spots) {
        const box = { x: x + dx - t.w / 2 - 3, y: y + dy - t.h / 2 - 2, w: t.w + 6, h: t.h + 4 };
        if (!clear(box, pt)) continue;
        const r = t.h / 2, sx = clamp(x, x + dx - t.w / 2 + r, x + dx + t.w / 2 - r), sy = y + dy;
        const d = Math.hypot(x - sx, y - sy);
        lead = d > r + 3 ? { x: sx + (x - sx) / d * r, y: sy + (y - sy) / d * r, len: d - r, a: Math.atan2(y - sy, x - sx) } : null;
        if (lead && !free(lead, pt)) continue;
        show = true; kept.push(box);
        if (lead) inked.push(...along(lead));
        break;
      }
      const tf = `translate(${Math.round(x + dx - t.w / 2)}px,${Math.round(y + dy - t.h / 2)}px)`;
      if (show && tf !== t.tf) { t.el.style.transform = tf; t.tf = tf; }
      // (the line is drawn by the label's ::after, from its edge, in the label's own frame)
      const key = show && lead ? `${Math.round(lead.x - x - dx + t.w / 2)} ${Math.round(lead.y - y - dy + t.h / 2)} ${Math.round(lead.len)} ${lead.a.toFixed(3)}` : '';
      if (key !== t.lead) {
        t.lead = key;
        if (key) {
          const [lx, ly, len, a] = key.split(' '), st = t.el.style;
          t.el.dataset.lead = '';
          st.setProperty('--st-lx', `${lx}px`); st.setProperty('--st-ly', `${ly}px`);
          st.setProperty('--st-ll', `${len}px`); st.setProperty('--st-la', `${a}rad`);
        } else t.el.removeAttribute('data-lead');
      }
      const reveal = this.transition?.reveal.find((item) => item.tag === t);
      if (reveal) {
        const progress = clamp((this.transition!.progress - reveal.threshold) / (1 - reveal.threshold), 0, 1);
        t.el.style.transition = 'none';
        t.el.style.opacity = show ? String(reveal.from + (1 - reveal.from) * progress) : '0';
        t.shown = show;
      } else if (show !== t.shown) { t.el.style.opacity = show ? '1' : '0'; t.shown = show; }
    }
  }

  // ---------- day / dusk ----------
  private captureLight(): LightLook {
    const materials = new Map<LitMaterial, MaterialLook>();
    for (const mat of this.mats.values()) {
      materials.set(mat, {
        color: mat.color.clone(), emissive: mat.emissive.clone(), emissiveIntensity: mat.emissiveIntensity,
        roughness: mat instanceof MeshStandardMaterial ? mat.roughness : 0,
        metalness: mat instanceof MeshStandardMaterial ? mat.metalness : 0,
      });
    }
    return {
      hemi: this.hemi.color.clone(), ground: this.hemi.groundColor.clone(), hemiIntensity: this.hemi.intensity,
      sun: this.sun.color.clone(), sunIntensity: this.sun.intensity, sunPosition: this.sun.position.clone(),
      fillIntensity: this.fill.intensity, exposure: this.renderer.toneMappingExposure,
      lamps: this.lamps.map((l) => l.intensity), materials, dusk: this.duskAmount,
    };
  }
  private paintLight(a: LightLook, b: LightLook, t: number): void {
    const mix = (x: number, y: number) => x + (y - x) * t;
    this.duskAmount = mix(a.dusk, b.dusk);
    this.hemi.color.lerpColors(a.hemi, b.hemi, t); this.hemi.groundColor.lerpColors(a.ground, b.ground, t);
    this.hemi.intensity = mix(a.hemiIntensity, b.hemiIntensity);
    this.sun.color.lerpColors(a.sun, b.sun, t); this.sun.intensity = mix(a.sunIntensity, b.sunIntensity);
    this.sun.position.lerpVectors(a.sunPosition, b.sunPosition, t);
    this.fill.intensity = mix(a.fillIntensity, b.fillIntensity);
    this.renderer.toneMappingExposure = mix(a.exposure, b.exposure);
    this.lamps.forEach((l, i) => { l.intensity = mix(a.lamps[i] || 0, b.lamps[i] || 0); });
    for (const [mat, end] of b.materials) {
      const start = a.materials.get(mat);
      if (!start) continue;
      mat.color.lerpColors(start.color, end.color, t); mat.emissive.lerpColors(start.emissive, end.emissive, t);
      mat.emissiveIntensity = mix(start.emissiveIntensity, end.emissiveIntensity);
      if (mat instanceof MeshStandardMaterial) {
        mat.roughness = mix(start.roughness, end.roughness);
        mat.metalness = mix(start.metalness, end.metalness);
      }
    }
    this.geometry.syncMaterials();
    this.renderer.shadowMap.needsUpdate = true;
  }
  private advanceLight(now: number): boolean {
    const m = this.lightMotion;
    if (!m) return false;
    const linear = clamp((now - m.start) / m.duration, 0, 1);
    const eased = easeOut(linear);
    this.textures.update(eased);
    this.paintLight(m.from, m.to, eased);
    if (eased >= 1) { this.lightMotion = null; return false; }
    return true;
  }
  private lightChanged(a: LightLook, b: LightLook): boolean {
    if (!a.hemi.equals(b.hemi) || !a.ground.equals(b.ground) || !a.sun.equals(b.sun)
      || a.hemiIntensity !== b.hemiIntensity || a.sunIntensity !== b.sunIntensity || a.fillIntensity !== b.fillIntensity
      || a.exposure !== b.exposure || a.dusk !== b.dusk || !a.sunPosition.equals(b.sunPosition)
      || a.lamps.some((value, i) => value !== b.lamps[i])) return true;
    for (const [mat, end] of b.materials) {
      const start = a.materials.get(mat);
      if (start && (!start.color.equals(end.color) || !start.emissive.equals(end.emissive) || start.emissiveIntensity !== end.emissiveIntensity || start.roughness !== end.roughness || start.metalness !== end.metalness)) return true;
    }
    return false;
  }
  private changeLight(change: () => void): void {
    const now = performance.now();
    if (this.o.reducedMotion && this.built) {
      // Reduced motion swaps the settled lighting/material state behind a short crossfade,
      // including any composite still visible from an interrupted earlier change.
      this.captureReduced();
      const maps = this.textures.capture();
      change();
      this.textures.retarget(maps, true); this.textures.update(1);
      this.geometry.syncMaterials(); this.lightMotion = null;
      this.request();
      return;
    }
    const from = this.captureLight();
    const maps = this.textures.capture();
    // Compose the new request with the previous destination. The displayed frame is only the
    // interpolation origin: using it as the destination freezes untouched channels halfway.
    if (this.lightMotion) this.paintLight(this.lightMotion.to, this.lightMotion.to, 1);
    change();
    this.textures.retarget(maps, true);
    const to = this.captureLight();
    if (!this.built) { this.textures.update(1); return; }
    this.lightMotion = { start: now, duration: 500, from, to };
    this.paintLight(from, to, 0);
    this.request();
  }
  setMode(mode: Mode): void { this.changeLight(() => this.applyMode(mode)); }
  private applyMode(mode: Mode): void {
    this.mode = mode;
    const dusk = mode === 'dusk';
    this.duskAmount = dusk ? 1 : 0;
    this.hemi.color.set(dusk ? 0x8d86b3 : 0xdfeaf5);
    this.hemi.groundColor.set(dusk ? 0x3b2a2a : 0x6b5a45);
    this.hemi.intensity = dusk ? 0.75 : 1.6;
    this.sun.color.set(dusk ? 0xff9a5a : 0xfff3e2);
    this.sun.intensity = dusk ? 0.9 : 2.6;
    const len = this.sun.position.length() || 110;
    this.sun.position.set(dusk ? -70 : 45, dusk ? 28 : 90, dusk ? 40 : 60).setLength(len);
    this.fill.intensity = dusk ? 0.25 : 0.5;
    this.renderer.toneMappingExposure = dusk ? 1.05 : 1;
    this.mats.setDusk(dusk);
    for (const l of this.lamps) l.intensity = dusk && l.userData.on ? 26 : 0;
    this.renderer.shadowMap.needsUpdate = true;
    this.request();
  }

  /** Only the finish levels changed: recolor, no rebuild. */
  setFinish(s: State): void { this.changeLight(() => { this.mats.apply(s); this.geometry.syncMaterials(); }); }

  // ---------- build ----------
  /** Compile representative fade programs and render the shadow pass behind the initial poster. */
  private warmFirst(): void {
    if (this.disposed || this.contextLost) return;
    const generation = ++this.warmGeneration;
    this.compiling = true;
    this.geometry.attachWarmup(this.renderer.shadowMap.enabled && this.sun.castShadow);
    this.placeCamera();
    const finish = (error?: unknown) => {
      if (generation !== this.warmGeneration || this.disposed || this.contextLost) return;
      if (error) console.warn('[studio] Shader warmup was unavailable', error);
      if (this.warmDirty) {
        this.warmDirty = false; this.geometry.detachWarmup(); this.compiling = false; this.warmFirst(); return;
      }
      try {
        // The canvas remains hidden by the poster until draw() calls onReady. A real screen render
        // uses the same color/tone program keys and initializes custom depth and VSM blur shaders.
        this.renderer.shadowMap.needsUpdate = true;
        this.placeCamera(); this.paintSky(); this.renderer.render(this.scene, this.camera);
      } catch (err) {
        console.warn('[studio] Shadow warmup was unavailable', err);
      } finally {
        this.geometry.detachWarmup(); this.compiling = false;
        this.renderer.shadowMap.needsUpdate = true; this.request();
      }
    };
    try {
      if (this.renderer.extensions.has('KHR_parallel_shader_compile')) {
        this.renderer.compileAsync(this.scene, this.camera).then(() => finish(), finish);
      } else {
        this.renderer.compile(this.scene, this.camera);
        requestAnimationFrame(() => finish());
      }
    } catch (err) { finish(err); }
  }

  /** Replace the model. `compose` writes it into the Builder and says how to frame it. */
  build(s: State, compose: (b: Builder) => Framing, options: { direct?: boolean } = {}): void {
    const now = performance.now();
    const previousLight = this.captureLight();
    const light = this.lightMotion && { from: previousLight, remaining: Math.max(1, this.lightMotion.start + this.lightMotion.duration - now) };
    const first = !this.built;
    // If a pointer catches an in-flight change, keep its remaining time. Resetting the
    // camera and all matched parts directly to their destinations would jump on first input.
    const remaining = options.direct && this.transition ? Math.max(0, this.transition.start + this.transition.duration - now) : 0;
    const direct = (!!options.direct && !remaining) || !!this.o.reducedMotion || (!first && !this.frames);
    if (!first && !this.frames && this.compiling) this.warmDirty = true;
    const priorReveal = new Map((this.transition?.reveal || []).map(({ tag }) => [tag, Number.parseFloat(tag.el.style.opacity) || 0]));
    for (const tag of priorReveal.keys()) tag.el.style.removeProperty('transition');
    const reducedChange = !!this.o.reducedMotion && !options.direct;
    if (!first && reducedChange) { this.captureReduced(); this.captureReducedLabels(); }
    const fromCamera = { ...this.cur };
    const fromWorld = this.world.position.clone();
    const fromOffset: [number, number] = this.camera.view?.enabled ? [this.camera.view.offsetX, this.camera.view.offsetY] : [0, 0];
    const fromLabels = new Map(this.tags.map((t) => [t, t.p.clone()]));
    const b = new Builder();
    const f = compose(b);
    const maps = this.textures.capture();
    this.mats.apply(s);
    const mapsChanged = this.textures.retarget(maps, !!light);
    const snapshot = b.snapshot(), parts = b.finish();
    const viewChanged = f.inside !== this.inside;
    this.geometry.set(snapshot, parts, first || direct, reducedChange, viewChanged ? (f.inside ? 'inside' : 'outside') : undefined);
    // (the camera turns about the middle of what it frames)
    const fb = f.box && this.o.insets && f.box.x0 <= f.box.x1 ? f.box : null;
    const cx = fb ? (fb.x0 + fb.x1) / 2 : f.cx, cz = fb ? (fb.z0 + fb.z1) / 2 : f.cz;
    this.box = fb && { x0: fb.x0 - cx, x1: fb.x1 - cx, y0: fb.y0, y1: fb.y1, z0: fb.z0 - cz, z1: fb.z1 - cz };
    const targetWorld = new Vector3(-cx, 0, -cz);
    if (first || direct) this.world.position.copy(targetWorld);
    this.world.updateMatrixWorld(true);
    this.lamps.forEach((l, i) => {
      const p = b.lamps[i];
      l.userData.on = !!p;
      if (p) l.position.copy(p);
    });
    this.setLabels(b.labels, cx, cz, f.inside);
    const enteringInside = !first && !this.inside && f.inside && !direct;
    const reveal = this.tags.flatMap((tag) => {
      const from = priorReveal.get(tag);
      if (from !== undefined && !direct) return [{ tag, from, threshold: 0 }];
      if (enteringInside && !fromLabels.has(tag)) return [{ tag, from: 0, threshold: 0.6 }];
      if (from !== undefined) tag.shown = false;
      return [];
    });
    const labelMotion = this.tags.flatMap((tag) => {
      const from = fromLabels.get(tag);
      if (!from) return [];
      const to = tag.p.clone();
      if (!first && !direct) tag.p.copy(from);
      return [{ tag, from, to }];
    });
    if (!first && reducedChange) {
      for (const tag of this.tags) { tag.el.style.opacity = '0'; tag.shown = false; }
      // Establish opacity zero before placement in the next frame starts the new pill fade.
      void this.o.labels.offsetWidth;
    }

    this.inside = f.inside; this.span = f.span; this.targetY = f.targetY;
    if (viewChanged) this.goal.phi = f.inside ? PHI_IN : PHI_OUT;
    this.fit(first);
    const targetOffset: [number, number] = this.camera.view?.enabled ? [this.camera.view.offsetX, this.camera.view.offsetY] : [0, 0];
    // shadows: fit the sun's frustum to the model
    const sc = this.sun.shadow.camera, B = Math.max(60, this.span * 0.75);
    sc.left = sc.bottom = -B; sc.right = sc.top = B; sc.far = Math.max(260, B * 4);
    sc.updateProjectionMatrix();
    this.sun.position.setLength(Math.max(110, B * 1.6));
    this.applyMode(this.mode);
    if (light) {
      const to = this.captureLight();
      this.lightMotion = { start: now, duration: light.remaining, from: light.from, to };
      this.paintLight(light.from, to, 0);
    } else if (!first && (!direct || mapsChanged)) {
      const to = this.captureLight();
      if (mapsChanged || this.lightChanged(previousLight, to)) {
        this.lightMotion = { start: now, duration: this.o.reducedMotion ? 120 : 500, from: previousLight, to };
        this.paintLight(previousLight, to, 0);
      }
    } else if (first) {
      this.textures.update(1);
    }

    if (!first && !direct) {
      this.transition = { start: now, duration: remaining || 500, progress: 0, camera: fromCamera, world: fromWorld, targetWorld, offset: fromOffset, targetOffset, labels: labelMotion, reveal };
      if (this.w && this.h) this.camera.setViewOffset(this.w, this.h, ...fromOffset, this.w, this.h);
      this.geometry.update(0);
    } else {
      this.transition = null;
      if (!first) Object.assign(this.cur, this.goal);
      this.geometry.update(1);
    }

    if (first) {
      this.built = true;
      this.warmFirst();
    }
    this.request();
  }

  /** Numbers for the checks: what the renderer holds and how much it has drawn. */
  stats() {
    const i = this.renderer.info;
    return { frames: this.frames, geometries: i.memory.geometries, textures: i.memory.textures, programs: i.programs?.length || 0, calls: i.render.calls, triangles: i.render.triangles, textureIssues: [...this.textures.issues] };
  }

  dispose(): void {
    this.disposed = true; this.warmGeneration++;
    cancelAnimationFrame(this.raf);
    this.reducedFade?.cancel(); this.reducedStill?.remove();
    for (const tag of this.reducedTags) tag.remove();
    this.reducedTags.clear();
    for (const [t, timer] of this.retiring) { clearTimeout(timer); t.el.remove(); }
    this.retiring.clear();
    for (const f of this.off) f();
    this.geometry.dispose();
    this.textures.dispose();
    this.mats.dispose();
    this.sky.dispose();
    this.renderer.dispose();
  }
}
