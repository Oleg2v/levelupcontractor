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
import { designEase } from '../design-motion';
import { Builder, type Bounds, type LabelKind, type Decoration, type Footprint } from './batch';
import type { PhotoSky } from './photo-sky';
import type { Garden } from './garden';
import type { LookTier } from './look-assets';
import type { PreparedModel } from './model-client';
import type { Framing } from './build';
import { Materials } from './materials';
import { prepareScene } from './prepare-scene';
import { GeometryMotion } from './geometry-motion';
import { TextureMotion } from './texture-motion';

export type Mode = 'day' | 'dusk';
export interface StageOpts {
  canvas: HTMLCanvasElement;
  context: WebGL2RenderingContext;
  poster: HTMLElement;
  /** The shipped camera image can recover this exact default without a GPU readback. */
  posterMatchesDesign: () => boolean;
  labels: HTMLElement;
  state: State;
  mode?: Mode;
  reducedMotion?: boolean;
  /** A software renderer: one pixel per CSS pixel, no antialiasing, plain shadows, no turn-in or glides. */
  soft?: boolean;
  /** Called after the first visible frame, including the first frame after context restoration. */
  onReady?: () => void;
  /** The first house has drawn and the garden detail tier is known. */
  onSiteReady?: () => void;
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
interface Tag { key: string; el: HTMLSpanElement; p: Vector3; kind: LabelKind; w: number; h: number; shown: boolean; tf: string; lead: string; cssUntil: number; dx: number; dy: number; spots: [number, number][] }
/** a label's line to its point: from (x, y) on the label's edge, `len` long at `a` radians */
interface Lead { x: number; y: number; len: number; a: number }
type Rect = { x: number; y: number; w: number; h: number };
type CameraPose = { theta: number; phi: number; r: number; ty: number };
interface DesignMotion {
  start: number;
  duration: number;
  wideRefit: boolean;
  dragging: boolean;
  tracks?: LabelTrack[];
  labelStart?: number;
  labelView?: { w: number; h: number; goal: CameraPose; avoid: Rect[] };
  progress: number;
  camera: CameraPose;
  world: Vector3;
  targetWorld: Vector3;
  offsetStart?: number;
  offset: [number, number];
  targetOffset: [number, number];
  labels: { tag: Tag; from: Vector3; to: Vector3 }[];
  lamps: { lamp: PointLight; from: Vector3; to: Vector3 }[];
  reveal: { tag: Tag; from: number; threshold: number }[];
}
interface LabelTrack {
  tag: Tag;
  a: Vector3; b: Vector3;
  dx0: number; dy0: number; dx1: number; dy1: number;
  from: number; to: number; threshold: number;
  firstBlock: number; lastBlock: number;
}
interface LabelLayout {
  camera: PerspectiveCamera; world: Vector3; targets: Map<Tag, Vector3>;
  slots: Map<Tag, [number, number]>;
}
type LitMaterial = MeshLambertMaterial | MeshStandardMaterial;
interface MaterialLook { color: Color; emissive: Color; emissiveIntensity: number; roughness: number; metalness: number }
interface LightLook {
  hemi: Color; ground: Color; hemiIntensity: number; sun: Color; sunIntensity: number;
  sunPosition: Vector3; fillIntensity: number; exposure: number; lamps: number[];
  materials: Map<LitMaterial, MaterialLook>; dusk: number;
}
interface LightMotion {
  start: number; duration: number; from: LightLook; to: LightLook;
  /** Eased progress already painted, and its value when these endpoints were captured. */
  progress: number; fromProgress: number;
}

const THETA0 = 0.62, PHI_OUT = 1.16, PHI_IN = 0.62;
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
 * side. Small rooms also use that range so neighboring names can stagger with leaders. A larger
 * room's name stays close to its center. The nearest free spot wins.
 */
const SHIFTS = {
  far: [0, 0.2, -0.2, 0.38, -0.38, 0.6, -0.6, 0.85, -0.85].flatMap((x) => Array.from({ length: 19 }, (_, i) => [x, (i - 9) * 0.4] as [number, number])),
  near: [0, 0.15, -0.15].flatMap((x) => [0, -0.35, 0.35, -0.7, 0.7].map((y) => [x, y] as [number, number])),
};
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
/** Also expressed as cubic-bezier(1/3,1,2/3,1) for the plan and label transitions. */
const easeOut = (fraction: number) => 1 - Math.pow(1 - fraction, 3);
const designProgress = (fraction: number, dragging: boolean) => dragging ? easeOut(fraction) : designEase(fraction);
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
  private lookTier: 'low' | LookTier;
  private lookState: 'waiting' | 'measuring' | 'loading' | 'ready' | 'fallback' = 'waiting';
  private garden: Garden | null = null;
  private resumeLook: (() => void) | null = null;
  private warmWhenVisible = false;
  private decorations: Decoration[] = [];
  private footprints: Footprint[] = [];
  private revealTimer = 0;
  private lookAbort = new AbortController();
  private frameFence: WebGLSync | null = null;
  private fenceTimer = 0;
  private frameCosts: number[] = [];
  private slowRaster = false;
  private revealBase = false;
  private geometry: GeometryMotion;
  private textures = new TextureMotion();
  private transition: DesignMotion | null = null;
  private lightMotion: LightMotion | null = null;
  private tags: Tag[] = [];
  private pool: HTMLSpanElement[] = [];
  private retiring = new Map<Tag, { from: number; start: number; until: number }>();
  private mode: Mode;
  private photoSky?: PhotoSky;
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
  private designType?: State['type'];
  private visible = false;
  private dirty = false;
  private raf = 0;
  private last = 0;
  private presentedAt = -1;
  private touched = false;
  private compiling = false;
  private contextLost = false;
  private revealPending = true;
  private directWasFading = false;
  private disposed = false;
  private houseOnly = false;
  private siteRequested = false;
  get hasGarden() { return !!this.garden; }
  private warmGeneration = 0;
  private preparedMaterials = 0;
  private editPreparation: { generation: number; start: number; requestedAt: number; light: LightMotion | null } | null = null;
  private rangeMaterials = -1;
  private rangePreparing: Promise<void> | null = null;
  private rangeGeneration = 0;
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
  private recoveryStill: HTMLCanvasElement | null = null;
  private recoveryTimer = 0;
  /** frames rendered so far (the checks read it) */
  frames = 0;

  constructor(private o: StageOpts) {
    const r = this.renderer = new WebGLRenderer({ canvas: o.canvas, context: o.context, antialias: !o.soft, alpha: true, powerPreference: 'high-performance' });
    // Reading shader logs on a linked program synchronously stalls the driver.
    // Keep detailed shader diagnostics for authoring builds.
    r.debug.checkShaderErrors = import.meta.env.DEV;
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
    const device = navigator as Navigator & { connection?: { saveData?: boolean }; deviceMemory?: number };
    this.lookTier = o.soft || device.connection?.saveData || r.capabilities.maxTextureSize < 2048 ? 'low'
      : this.phone() || window.innerWidth < 900 || matchMedia('(pointer: coarse)').matches || (device.deviceMemory || 8) <= 4 ? 'mid' : 'high';
    this.slowRaster = !!o.soft;
    this.mats = new Materials(o.state, this.lookTier !== 'low');
    this.geometry = new GeometryMotion(this.world, (name) => {
      const mat = this.mats.get(name);
      if (this.mats.blends(name)) this.textures.track(mat);
      return mat;
    }, (clone, base) => { if (this.mats.blends(base.name)) this.textures.attachClone(clone, base); });

    this.sun.position.set(-70, 96, 65);
    this.sun.castShadow = r.shadowMap.enabled;
    const sc = this.sun.shadow.camera;
    sc.left = sc.bottom = -75; sc.right = sc.top = 75; sc.near = 10; sc.far = 260;
    // The software tier uses fewer shadow pixels while retaining the same blurred fade.
    const compactShadows = o.soft || this.phone();
    const shadowSize = o.soft ? 256 : compactShadows ? 1024 : 2048;
    this.sun.shadow.mapSize.set(shadowSize, shadowSize);
    this.sun.shadow.radius = compactShadows ? 1.25 : 1.65; this.sun.shadow.blurSamples = 4;
    this.sun.shadow.bias = -0.00018; this.sun.shadow.normalBias = .055;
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
    const vis = () => { if (document.hidden) this.visible = false; else { io.unobserve(o.canvas); io.observe(o.canvas); } };
    document.addEventListener('visibilitychange', vis);
    // Keep the CPU-side geometry for three.js to re-upload when a lost context is restored.
    const lost = (e: Event) => {
      e.preventDefault();
      this.contextLost = true;
      this.rangeGeneration++; this.rangeMaterials = -1; this.rangePreparing = null;
      if (this.lookState === 'measuring') {
        this.clearFrameFence(); this.frameCosts = []; this.lookState = 'waiting';
      }
      // The restored renderer allocates fresh shadow targets on its next pass.
      this.sun.shadow.map?.depthTexture?.dispose();
      this.sun.shadow.dispose();
      this.sun.shadow.map = null; this.sun.shadow.mapPass = null;
      this.revealPending = true;
      clearTimeout(this.recoveryTimer);
      if (this.recoveryStill && !this.recoveryStill.isConnected) this.o.poster.after(this.recoveryStill);
      this.o.onContextLost?.();
      this.reducedFade?.cancel(); this.reducedFade = null; this.reducedPending = false;
      if (this.reducedStill) this.reducedStill.style.display = 'none';
      this.warmGeneration++; this.compiling = false;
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
    const pts = new Map<number, { x: number; y: number; startX: number; startY: number; orbit: boolean }>();
    let pinch = 0;
    const down = (e: PointerEvent) => {
      if (e.button !== 0) return;
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY, startX: e.clientX, startY: e.clientY, orbit: e.pointerType !== 'touch' });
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
      // A vertical touch scrolls the page. Once a horizontal swipe owns the gesture,
      // its vertical component can lower the camera to the horizon or return overhead.
      if (!p.orbit) {
        const across = Math.abs(p.x - p.startX);
        if (across < 8 || across <= Math.abs(p.y - p.startY)) return;
        p.orbit = true;
      }
      this.interacted();
      this.goal.theta -= dx * 0.009;
      this.goal.phi = clamp(this.goal.phi - dy * 0.006, 0.15, 1.42);
      if (e.pointerType === 'mouse') c.setPointerCapture?.(e.pointerId);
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
      else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        this.interacted();
        this.goal.phi = clamp(this.goal.phi + (e.key === 'ArrowUp' ? .16 : -.16), .15, 1.42);
        this.request();
      }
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
  private interacted(): void { this.revealBase = true; if (!this.touched) { this.touched = true; this.o.onInteract?.(); } }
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

  private pixelRatio(): number {
    if (this.slowRaster) return Math.min(.8, 480 / Math.max(1, this.w, this.h));
    return Math.min(window.devicePixelRatio || 1, this.phone() ? 1.5 : 2);
  }

  private resize(): void {
    const p = this.o.canvas.parentElement!;
    const w = p.clientWidth, h = p.clientHeight;
    if (!w || !h || (w === this.w && h === this.h)) return;
    const view = this.camera.view;
    const currentOffset: [number, number] = view?.enabled
      ? [view.offsetX * w / this.w, view.offsetY * h / this.h] : [0, 0];
    this.w = w; this.h = h;
    this.renderer.setPixelRatio(this.pixelRatio());
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    if (this.camera.view) this.camera.clearViewOffset();
    this.camera.updateProjectionMatrix();
    if (this.built) this.fit(false);
    const m = this.transition;
    if (m) {
      m.offsetStart = m.progress;
      m.offset = currentOffset;
      const target = this.camera.view;
      m.targetOffset = target?.enabled ? [target.offsetX, target.offsetY] : [0, 0];
      this.camera.setViewOffset(w, h, ...currentOffset, w, h);
    }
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
    const k = this.inside ? 0.035 : this.phone() ? .012 : .085;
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
    const t = designProgress(linear, m.dragging);
    m.progress = t;
    const c = this.cur, g = this.goal;
    c.theta = m.camera.theta + (g.theta - m.camera.theta) * t;
    c.phi = m.camera.phi + (g.phi - m.camera.phi) * t;
    c.r = m.camera.r + (g.r - m.camera.r) * t;
    c.ty = m.camera.ty + (g.ty - m.camera.ty) * t;
    const shift = clamp((t - (m.offsetStart || 0)) / Math.max(.0001, 1 - (m.offsetStart || 0)), 0, 1);
    if (this.w && this.h) this.camera.setViewOffset(this.w, this.h, m.offset[0] + (m.targetOffset[0] - m.offset[0]) * shift, m.offset[1] + (m.targetOffset[1] - m.offset[1]) * shift, this.w, this.h);
    this.world.position.lerpVectors(m.world, m.targetWorld, t);
    for (const l of m.labels) l.tag.p.lerpVectors(l.from, l.to, t);
    for (const { lamp, from, to } of m.lamps) lamp.position.lerpVectors(from, to, t);
    this.geometry.update(t); this.garden?.update(t);
    this.renderer.shadowMap.needsUpdate = true;
    if (t >= 1) {
      for (const tag of this.retiring.keys()) this.recycleLabel(tag);
      for (const track of m.tracks || []) if (this.tags.includes(track.tag)) {
        track.tag.el.style.opacity = String(track.to);
        track.tag.shown = !!track.to;
        track.tag.el.style.removeProperty('transition');
      }
      this.transition = null; return false;
    }
    return true;
  }
  private frame = (now: number): void => {
    this.raf = 0;
    if (!this.visible || !this.w || this.compiling || this.contextLost) { this.dirty = true; return; }
    if (this.warmWhenVisible) { this.warmWhenVisible = false; this.warmFirst(); return; }
    const c = this.cur, g = this.goal;
    const dt = this.last ? Math.min(0.1, (now - this.last) / 1000) : 1 / 60;
    const transitioning = this.advanceDesign(now);
    const changingLight = this.advanceLight(now);
    const gardenFading = this.garden?.advanceDirect(now);
    const directFading = this.geometry.advanceDirect(now) || !!gardenFading;
    if (directFading || this.directWasFading) this.renderer.shadowMap.needsUpdate = true;
    this.directWasFading = directFading;
    if (!this.transition && !transitioning) {
      const k = this.o.reducedMotion ? 1 : 1 - Math.exp(-dt * 7.7);
      c.theta += (g.theta - c.theta) * k; c.phi += (g.phi - c.phi) * k; c.r += (g.r - c.r) * k; c.ty += (g.ty - c.ty) * k;
    }
    const moving = transitioning || changingLight || directFading || this.retiring.size > 0 || Math.abs(g.theta - c.theta) + Math.abs(g.phi - c.phi) + Math.abs(g.r - c.r) / 50 + Math.abs(g.ty - c.ty) / 50 > 0.0004;
    if (!moving) Object.assign(c, g);
    this.dirty = false;
    this.draw();
    this.presentedAt = now;
    if (this.resumeLook && !this.transition && !this.lightMotion && !directFading) {
      const resume = this.resumeLook; this.resumeLook = null; resume();
    }
    if (moving) { this.last = now; this.raf = requestAnimationFrame(this.frame); }
    else {
      this.last = 0;
      this.scheduleRecoveryStill();
    }
  };

  /** Keep the last settled design available when the GPU can no longer draw it. */
  private scheduleRecoveryStill(): void {
    clearTimeout(this.recoveryTimer);
    if (this.revealPending) return;
    if (!this.touched && this.o.posterMatchesDesign()) {
      this.recoveryStill?.remove(); this.recoveryStill = null;
      return;
    }
    const frame = this.frames;
    const capture = () => {
      if (frame !== this.frames || this.raf || this.dirty || !this.visible || document.hidden
        || this.disposed || this.compiling || this.contextLost || this.revealPending) return;
      const src = this.o.canvas, scale = Math.min(1, 960 / Math.max(src.width, src.height));
      const w = Math.max(1, Math.round(src.width * scale)), h = Math.max(1, Math.round(src.height * scale));
      const previous = this.recoveryStill;
      let still = previous;
      if (!still || still.width !== w || still.height !== h) {
        still = document.createElement('canvas');
        still.width = w; still.height = h;
        // Occupy the poster's existing layer, below controls and its loading status.
        still.className = this.o.poster.className; still.setAttribute('aria-hidden', 'true');
        Object.assign(still.style, { width: '100%', height: '100%', pointerEvents: 'none' });
      }
      const x = still.getContext('2d');
      if (!x) return;
      // The default framebuffer can be discarded after presentation. Redraw only in this
      // idle task and copy before returning to the browser, without re-running the shadow pass.
      try {
        this.renderer.render(this.scene, this.camera);
        if (this.renderer.getContext().isContextLost() || x.isContextLost?.()) return;
        x.drawImage(src, 0, 0, w, h);
      } catch { return; } // A device that cannot allocate the copy keeps its existing poster.
      if (previous !== still && previous?.isConnected) previous.replaceWith(still);
      this.recoveryStill = still;
    };
    this.recoveryTimer = window.setTimeout(() => {
      if (window.requestIdleCallback) window.requestIdleCallback(capture);
      else capture();
    }, 180);
  }
  private placeCamera(): void {
    const c = this.cur, sp = Math.sin(c.phi);
    this.camera.position.set(c.r * sp * Math.sin(c.theta), c.ty + c.r * Math.cos(c.phi), c.r * sp * Math.cos(c.theta));
    this.camera.lookAt(0, c.ty, 0);
  }
  private draw(reveal = true): void {
    this.placeCamera();
    this.garden?.orient(this.camera, this.duskAmount);
    this.paintSky();
    const measure = reveal && this.lookState === 'waiting' && this.lookTier !== 'low';
    const start = measure ? performance.now() : 0;
    this.renderer.render(this.scene, this.camera);
    if (measure) this.measureBaseFrame(start);
    this.placeLabels();
    this.frames++;
    if (this.lookTier === 'low') this.requestSite();
    if (reveal && !this.houseOnly && this.revealPending && (this.lookTier === 'low' || this.lookState === 'ready' || this.lookState === 'fallback' || this.revealBase)) {
      this.revealPending = false;
      this.o.onReady?.();
    }
    if (reveal && this.reducedPending) this.revealReduced();
  }

  private requestSite(): boolean {
    if (!this.houseOnly) return false;
    if (!this.siteRequested) { this.siteRequested = true; this.o.onSiteReady?.(); }
    return true;
  }

  private beginLook(): void {
    const tier = this.lookTier;
    if (tier === 'low') return;
    this.lookState = 'loading';
    this.revealTimer = window.setTimeout(() => {
      this.lookState = 'fallback'; this.lookAbort.abort(); if (!this.requestSite()) this.request();
    }, 6500);
    void this.enrich(tier);
  }

  private clearFrameFence(): void {
    clearTimeout(this.fenceTimer);
    const gl = this.renderer.getContext();
    if (this.frameFence && !this.contextLost && 'deleteSync' in gl) gl.deleteSync(this.frameFence);
    this.frameFence = null;
  }

  /** A renderer name cannot measure throughput. Sample a completed, warmed base scene before
   * downloading higher detail. Polling a fence leaves the main thread available for controls. */
  private measureBaseFrame(start: number): void {
    const gl = this.renderer.getContext();
    if (!('fenceSync' in gl)) { this.beginLook(); return; }
    const fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    if (!fence) { this.beginLook(); return; }
    this.lookState = 'measuring'; this.frameFence = fence;
    let busy = performance.now() - start;
    gl.flush();
    const poll = () => {
      if (this.disposed || this.contextLost) return;
      if (!this.visible || document.hidden) {
        this.clearFrameFence(); this.lookState = 'waiting'; this.frameCosts = []; this.request(); return;
      }
      const result = gl.clientWaitSync(fence, 0, 0);
      if (result === gl.TIMEOUT_EXPIRED) {
        // Record only time for which the GPU was demonstrably busy. A late JS timer that
        // finds an already signaled fence cannot misclassify a healthy device.
        busy = performance.now() - start;
        if (busy < 650) {
          this.fenceTimer = window.setTimeout(poll, 12);
          return;
        }
        // A still-unsignaled fence already proves this frame is slow. Stop polling and
        // finish the sample so a GPU that never signals cannot hold the poster forever.
      }
      this.clearFrameFence();
      if (result === gl.WAIT_FAILED) { this.beginLook(); return; }
      this.frameCosts.push(Math.round(busy));
      if (busy <= 60) { this.beginLook(); return; }
      if (this.frameCosts.length === 1) {
        // Shader warmup can still be queued on the first frame. Confirm on a new shadow pass.
        this.lookState = 'waiting'; this.renderer.shadowMap.needsUpdate = true; this.request(); return;
      }
      this.lookTier = 'low'; this.lookState = 'fallback'; this.slowRaster = true;
      this.renderer.setPixelRatio(this.pixelRatio());
      const shadow = this.sun.shadow;
      shadow.map?.depthTexture?.dispose(); shadow.dispose(); shadow.map = null; shadow.mapPass = null;
      shadow.mapSize.set(256, 256); this.renderer.shadowMap.needsUpdate = true;
      if (!this.requestSite()) this.request();
    };
    this.fenceTimer = window.setTimeout(poll, 8);
  }

  private async enrich(tier: LookTier): Promise<void> {
    try {
      const [{ loadLook, PhotoSky }, { Garden }] = await Promise.all([import('./look-assets'), import('./garden')]);
      if (this.lookAbort.signal.aborted) return;
      const assets = await loadLook(tier, this.renderer, this.lookAbort.signal);
      window.clearTimeout(this.revealTimer);
      if (this.disposed || this.lookAbort.signal.aborted) { assets.dispose(); return; }
      const garden = await Garden.create(assets);
      // A late delivery adopts the latest design after its current finish and geometry motion.
      if (!this.disposed && (!this.visible || document.hidden || this.contextLost || this.compiling || this.transition || this.lightMotion || this.directWasFading)) {
        await new Promise<void>((resolve) => { this.resumeLook = resolve; this.request(); });
      }
      if (this.disposed || this.lookAbort.signal.aborted) { garden.dispose(); return; }
      // If the visitor already chose to interact with the base scene, blend in the richer surfaces.
      if (!this.revealPending) this.captureReduced(true);
      this.garden = garden;
      this.world.add(this.garden.root);
      this.garden.set(this.decorations, this.footprints, true);
      this.garden.update(1);
      this.mats.enhance(assets);
      this.scene.environment = assets.environment;
      if (assets.clouds) {
        this.photoSky = new PhotoSky(assets.clouds, this.camera);
        this.scene.add(this.photoSky);
        this.scene.background = null;
      }
      this.geometry.syncMaterials();
      this.lookState = 'ready';
      this.renderer.shadowMap.needsUpdate = true;
      // The unedited starting house is already covered by its matching photograph.
      // Attach the finished site once with the selected detail, avoiding a full GPU upload
      // and shadow pass for a disposable version of every neighbor and tree.
      if (!this.requestSite() && !this.contextLost) this.warmFirst();
    } catch (error) {
      if (this.disposed) return;
      this.lookState = 'fallback';
      if (!this.lookAbort.signal.aborted) console.warn('[studio] Detailed materials and planting were unavailable', error);
      if (!this.requestSite()) this.request();
    } finally { window.clearTimeout(this.revealTimer); }
  }

  /** A single small, opaque strip avoids a dark gap between two independently fading skies. */
  private paintSky(): void {
    if (this.photoSky) { this.photoSky.dusk(this.duskAmount); return; }
    if (this.duskAmount === this.drawnDusk) return;
    const ctx = (this.sky.image as HTMLCanvasElement).getContext('2d')!;
    ctx.globalAlpha = 1; ctx.drawImage(this.skyDay, 0, 0);
    ctx.globalAlpha = this.duskAmount; ctx.drawImage(this.skyDusk, 0, 0);
    this.sky.needsUpdate = true;
    this.drawnDusk = this.duskAmount;
  }

  /** Capture the visible composite before a reduced-motion change, including an earlier fade. */
  private captureReduced(enrichingVisibleScene = false): void {
    if ((!enrichingVisibleScene && !this.o.reducedMotion) || !this.built || !this.frames || !this.visible || !this.w || this.contextLost || this.compiling) return;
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
  private labelOpacity(tag: Tag): number {
    // Only a live CSS transition differs from the inline opacity. Reading computed
    // style on settled pills would flush unrelated panel changes during a rebuild.
    return performance.now() < tag.cssUntil
      ? Number(getComputedStyle(tag.el).opacity) : Number(tag.el.style.opacity);
  }
  private recycleLabel(t: Tag): void {
    this.retiring.delete(t);
    t.el.remove();
    t.el.style.removeProperty('transition');
    this.pool.push(t.el);
  }
  private setLabels(list: Builder['labels'], inside: boolean, animated: boolean): void {
    const host = this.o.labels;
    const now = performance.now();
    // A new discrete edit takes ownership of any outgoing fade at its displayed opacity.
    for (const [tag, fade] of this.retiring) {
      const alpha = Number(tag.el.style.opacity);
      if (alpha < 1 / 255) this.recycleLabel(tag);
      else if (animated) {
        // The tab may have paused with a visible frame. Revive a matching pill at its
        // displayed opacity; give an overdue, still-departing pill time to fade.
        if (now >= fade.until) fade.until = now + 500;
        fade.from = alpha; fade.start = now;
      }
    }
    // Keep matching labels in place: replacing every node makes an unchanged name blink each
    // time a slider or option rebuilds the model. Queues handle repeated names on multi-home lots.
    const old = new Map<string, Tag[]>();
    for (const t of this.tags) {
      const key = t.key;
      const same = old.get(key) || [];
      same.push(t); old.set(key, same);
    }
    this.tags = list.map((l) => {
      const key = `${l.kind}|${l.key}`;
      let existing = old.get(key)?.shift();
      if (!existing) {
        existing = [...this.retiring.keys()].find((t) => t.key === key);
        if (existing) {
          this.retiring.delete(existing);
          existing.el.style.removeProperty('transition');
          existing.shown = false;
        }
      }
      if (existing) {
        if (existing.el.textContent !== l.text) { existing.el.textContent = l.text; existing.w = 0; }
        existing.p.set(l.x, l.y, l.z); return existing;
      }
      const el = this.pool.pop() || document.createElement('span');
      el.className = `st-tag st-tag--${l.kind}`;
      el.textContent = l.text;
      el.style.opacity = '0';
      host.appendChild(el);
      el.removeAttribute('data-lead');
      return { key, el, p: new Vector3(l.x, l.y, l.z), kind: l.kind, w: 0, h: 0, shown: false, tf: '', lead: '', cssUntil: 0, dx: 0, dy: 0, spots: [] };
    });
    for (const same of old.values()) for (const t of same) {
      const from = this.labelOpacity(t);
      t.cssUntil = 0;
      if (!from || this.o.reducedMotion) { this.recycleLabel(t); continue; }
      t.el.style.transition = 'none';
      t.el.style.opacity = String(from);
      this.retiring.set(t, { from, start: now, until: now + 700 });
    }
    this.tags.sort((a, b) => rank(a.kind, inside) - rank(b.kind, inside));
  }
  private placeLabels(layout?: LabelLayout): void {
    if (!layout && this.transition) {
      const m = this.transition, view = m.labelView, g = this.goal, avoid = this.o.avoid?.() || [];
      if (!view || view.w !== this.w || view.h !== this.h || view.goal.theta !== g.theta
          || view.goal.phi !== g.phi || view.goal.r !== g.r || view.goal.ty !== g.ty
          || avoid.length !== view.avoid.length || avoid.some((r, i) => {
            const old = view.avoid[i];
            return r.x !== old.x || r.y !== old.y || r.w !== old.w || r.h !== old.h;
          })) {
        m.labelStart = m.tracks ? m.progress : 0;
        m.tracks = this.planLabelMotion(m, avoid);
        m.labelView = { w: this.w, h: this.h, goal: { ...g }, avoid: avoid.map((r) => ({ ...r })) };
      }
      this.paintMovingLabels(m);
      return;
    }
    if (!this.tags.length && !this.retiring.size) return;
    const w = this.w, h = this.h, v = new Vector3();
    // New labels are measured once; retained labels already have their size and candidate spots.
    for (const t of this.tags) if (!t.w) {
      t.w = t.el.offsetWidth; t.h = t.el.offsetHeight;
      const far = t.kind !== 'room';
      t.spots = SHIFTS[far ? 'far' : 'near'].map(([x, y]) => [Math.round(x * t.w), Math.round(y * t.h)] as [number, number])
        .sort((a, b) => Math.hypot(a[0] * 0.7, a[1]) - Math.hypot(b[0] * 0.7, b[1]) || a[1] - b[1]);
    }
    const taken = this.o.avoid ? [...this.o.avoid()] : [];
    // Keep the outgoing pill and its leader on their old geometry-local pin during refits.
    // Only direct pointer edits use their own fade clock, since those have no DesignMotion.
    const now = performance.now();
    if (!layout) for (const [tag, fade] of this.retiring) {
      const progress = easeOut(clamp((now - fade.start) / 500, 0, 1));
      if (progress >= 1) { this.recycleLabel(tag); continue; }
      v.copy(tag.p).add(this.world.position).project(this.camera);
      const x = Math.round((v.x * .5 + .5) * w + tag.dx - tag.w / 2);
      const y = Math.round((.5 - v.y * .5) * h + tag.dy - tag.h / 2);
      const box = { x, y, w: tag.w, h: tag.h };
      // The host clips at its edges as the camera moves, so an outgoing label can slide
      // naturally out of frame without disappearing while most of it is still visible.
      const visible = v.z < 1 && x < w && y < h && x + tag.w > 0 && y + tag.h > 0 && !taken.some((r) => hit(box, r));
      tag.tf = `translate(${x}px,${y}px)`;
      tag.el.style.transform = tag.tf;
      tag.el.style.opacity = visible ? String(fade.from * (1 - progress)) : '0';
      if (visible) taken.push(box);
    }
    const kept: Rect[] = [];
    /** points along the lines drawn so far */
    const inked: { x: number; y: number }[] = [];
    // (the points the names of homes, lots and small rooms stand for: no other label or line may cover one,
    // or that name could only be shown with its line starting under the other label)
    const at = this.tags.map((t) => {
      v.copy(layout?.targets.get(t) || t.p).add(layout?.world || this.world.position).project(layout?.camera || this.camera);
      return { x: (v.x * 0.5 + 0.5) * w, y: (-v.y * 0.5 + 0.5) * h, on: v.z < 1, far: t.kind !== 'room' };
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
      if (layout) {
        if (show) layout.slots.set(t, [dx, dy]);
        continue;
      }
      if (show) this.positionLabel(t, x, y, dx, dy, lead);
      const opacity = show ? '1' : '0';
      if (t.el.style.opacity !== opacity) {
        t.el.style.opacity = opacity;
        t.cssUntil = now + (this.o.reducedMotion ? 140 : 500);
      }
      t.shown = show;
    }
  }

  private positionLabel(t: Tag, x: number, y: number, dx: number, dy: number, lead: Lead | null): void {
    const tf = `translate(${Math.round(x + dx - t.w / 2)}px,${Math.round(y + dy - t.h / 2)}px)`;
    t.dx = dx; t.dy = dy;
    if (tf !== t.tf) { t.el.style.transform = tf; t.tf = tf; }
    // (the line is drawn by the label's ::after, from its edge, in the label's own frame)
    const key = lead ? `${Math.round(lead.x - x - dx + t.w / 2)} ${Math.round(lead.y - y - dy + t.h / 2)} ${Math.round(lead.len)} ${lead.a.toFixed(3)}` : '';
    if (key !== t.lead) {
      t.lead = key;
      if (key) {
        const [lx, ly, len, a] = key.split(' '), st = t.el.style;
        t.el.dataset.lead = '';
        st.setProperty('--st-lx', `${lx}px`); st.setProperty('--st-ly', `${ly}px`);
        st.setProperty('--st-ll', `${len}px`); st.setProperty('--st-la', `${a}rad`);
      } else t.el.removeAttribute('data-lead');
    }
  }

  /** Compute visibility before a refit, so a pill can fade before two moving paths meet. */
  private planLabelMotion(m: DesignMotion, avoid: Rect[]): LabelTrack[] {
    const camera = this.camera.clone(), world = new Vector3(), point = new Vector3();
    const start = m.labelStart || 0;
    const pose = (local: number) => {
      const p = start + local * (1 - start);
      const mix = (a: number, b: number) => a + (b - a) * p;
      const theta = mix(m.camera.theta, this.goal.theta), phi = mix(m.camera.phi, this.goal.phi);
      const r = mix(m.camera.r, this.goal.r), ty = mix(m.camera.ty, this.goal.ty);
      camera.position.set(r * Math.sin(phi) * Math.sin(theta), ty + r * Math.cos(phi), r * Math.sin(phi) * Math.cos(theta));
      camera.lookAt(0, ty, 0);
      const shift = clamp((p - (m.offsetStart || 0)) / Math.max(.0001, 1 - (m.offsetStart || 0)), 0, 1);
      camera.setViewOffset(this.w, this.h, m.offset[0] + (m.targetOffset[0] - m.offset[0]) * shift, m.offset[1] + (m.targetOffset[1] - m.offset[1]) * shift, this.w, this.h);
      camera.updateMatrixWorld();
      world.lerpVectors(m.world, m.targetWorld, p);
    };
    pose(1);
    const slots = new Map<Tag, [number, number]>(), targets = new Map(m.labels.map((l) => [l.tag, l.to]));
    this.placeLabels({ camera, world, slots, targets });
    const tracks: LabelTrack[] = [...this.tags, ...this.retiring.keys()].map((tag) => {
      const move = m.labels.find((l) => l.tag === tag), reveal = m.reveal.find((l) => l.tag === tag);
      const from = m.tracks ? Number(tag.el.style.opacity)
        : this.retiring.get(tag)?.from ?? reveal?.from ?? this.labelOpacity(tag);
      const retiring = this.retiring.get(tag);
      const deadline = retiring ? clamp((retiring.until - m.start) / m.duration, 0, 1) : 1;
      const stop = designProgress(deadline, m.dragging);
      const slot = slots.get(tag), dx1 = slot?.[0] ?? tag.dx, dy1 = slot?.[1] ?? tag.dy;
      return { tag, a: start ? tag.p.clone() : move?.from || tag.p, b: move?.to || tag.p,
        dx0: from ? tag.dx : dx1, dy0: from ? tag.dy : dy1, dx1, dy1,
        from, to: slot ? 1 : 0, threshold: clamp(((reveal?.threshold || 0) - start) / Math.max(.0001, 1 - start), 0, .9999), firstBlock: deadline < 1 ? clamp((stop - start) / Math.max(.0001, 1 - start), 0, 1) : Infinity, lastBlock: -Infinity };
    });
    const departing = [...tracks].sort((a, b) => b.from - a.from);
    const steps = 32;
    for (let i = 0; i <= steps; i++) {
      const p = i / steps;
      pose(p);
      const taken = [...avoid];
      // The departing labels have priority at the start. The destination has priority at the end.
      const ordered = p < .5 ? departing : tracks;
      for (const t of ordered) {
        if (!t.from && !t.to) continue;
        point.lerpVectors(t.a, t.b, p).add(world).project(camera);
        const x = (point.x * .5 + .5) * this.w + t.dx0 + (t.dx1 - t.dx0) * p - t.tag.w / 2;
        const y = (.5 - point.y * .5) * this.h + t.dy0 + (t.dy1 - t.dy0) * p - t.tag.h / 2;
        const box = { x: x - 2, y: y - 2, w: t.tag.w + 4, h: t.tag.h + 4 };
        const blocked = point.z >= 1 || x < 0 || x + t.tag.w > this.w || y < 0 || y + t.tag.h > this.h || taken.some((r) => hit(box, r));
        // The current frame and the verified destination already have collision-free
        // placements. Preserve their exact alphas even when the next sample is blocked.
        if (blocked && !(i === 0 && t.from) && !(i === steps && t.to)) {
          const pad = 1 / steps;
          t.firstBlock = Math.min(t.firstBlock, Math.max(p * .5, p - pad));
          t.lastBlock = Math.max(t.lastBlock, Math.min((1 + p) * .5, p + pad));
        } else if ((p < 1 && t.from) || (p > t.threshold && t.to)) taken.push(box);
      }
    }
    return tracks;
  }

  private paintMovingLabels(m: DesignMotion): void {
    const start = m.labelStart || 0;
    const p = clamp((m.progress - start) / Math.max(.0001, 1 - start), 0, 1), point = new Vector3();
    for (const t of m.tracks || []) {
      const tag = t.tag, dx = t.dx0 + (t.dx1 - t.dx0) * p, dy = t.dy0 + (t.dy1 - t.dy0) * p;
      point.copy(tag.p).add(this.world.position).project(this.camera);
      const x = (point.x * .5 + .5) * this.w, y = (.5 - point.y * .5) * this.h;
      const radius = tag.h / 2;
      const sx = clamp(x, x + dx - tag.w / 2 + radius, x + dx + tag.w / 2 - radius), sy = y + dy;
      const d = Math.hypot(x - sx, y - sy);
      const lead = d > radius + 3 ? { x: sx + (x - sx) / d * radius, y: sy + (y - sy) / d * radius, len: d - radius, a: Math.atan2(y - sy, x - sx) } : null;
      this.positionLabel(tag, x, y, dx, dy, lead);
      const phase = clamp((p - t.threshold) / (1 - t.threshold), 0, 1);
      let opacity = t.from + (t.to - t.from) * phase;
      if (Number.isFinite(t.firstBlock)) {
        // Be fully transparent over the collision interval. A pill can leave on the
        // early side and return on the late side, even when the edit is interrupted.
        const before = clamp(1 - p / Math.max(.0001, t.firstBlock), 0, 1);
        const afterStart = Math.max(t.threshold, t.lastBlock);
        const after = clamp((p - afterStart) / Math.max(.0001, 1 - afterStart), 0, 1);
        opacity = t.from * before + t.to * after;
      }
      tag.el.style.transition = 'none'; tag.cssUntil = 0;
      tag.el.style.opacity = String(opacity); tag.shown = opacity > 0;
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
    this.scene.environmentIntensity = .24 + (.045 - .24) * this.duskAmount;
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
    // Ease into both directions. A quick day/dusk reversal must not flash the
    // facade and windows at the full initial speed of an ease-out.
    const eased = Math.max(m.progress, designEase(linear));
    m.progress = eased;
    this.textures.update(eased);
    this.paintLight(m.from, m.to, (eased - m.fromProgress) / (1 - m.fromProgress));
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
    this.lightMotion = { start: now, duration: 500, from, to, progress: 0, fromProgress: 0 };
    this.paintLight(from, to, 0);
    this.request();
  }
  setMode(mode: Mode): void { if (this.built) this.revealBase = true; this.changeLight(() => this.applyMode(mode)); }
  private applyMode(mode: Mode): void {
    this.mode = mode;
    const dusk = mode === 'dusk';
    this.duskAmount = dusk ? 1 : 0;
    this.scene.environmentIntensity = dusk ? .045 : .24;
    this.hemi.color.set(dusk ? 0x8d86b3 : 0xdfeaf5);
    this.hemi.groundColor.set(dusk ? 0x3b2a2a : 0x6b674c);
    this.hemi.intensity = dusk ? 0.65 : .66;
    this.sun.color.set(dusk ? 0xff9a5a : 0xfff3e2);
    this.sun.intensity = dusk ? 0.9 : 3.0;
    const len = this.sun.position.length() || 110;
    this.sun.position.set(-70, dusk ? 28 : 96, dusk ? 40 : 65).setLength(len);
    this.fill.intensity = dusk ? 0.2 : .16;
    this.renderer.toneMappingExposure = dusk ? 1.05 : 1;
    this.mats.setDusk(dusk);
    for (const l of this.lamps) l.intensity = dusk && l.userData.on ? 26 : 0;
    this.renderer.shadowMap.needsUpdate = true;
    this.request();
  }

  /** Only the finish levels changed: recolor, no rebuild. */
  setFinish(s: State): void { this.changeLight(() => { this.mats.apply(s); this.geometry.syncMaterials(); }); }

  // ---------- build ----------
  /** Compile only the current draw list. Its first presentation also initializes shadows. */
  private warmFirst(): void {
    if (this.disposed || this.contextLost) return;
    if (!this.visible || document.hidden) { this.warmWhenVisible = true; this.request(); return; }
    const generation = ++this.warmGeneration;
    this.compiling = true;
    // fit/applyMode may have queued a frame while assembling the replacement. It must
    // not draw half-prepared materials at the first yield in prepareScene.
    cancelAnimationFrame(this.raf); this.raf = 0;
    this.placeCamera();
    this.garden?.orient(this.camera, this.duskAmount);
    const finish = (error?: unknown) => {
      if (generation !== this.warmGeneration || this.disposed || this.contextLost) return;
      this.compiling = false;
      if (error) console.warn('[studio] Shader warmup was unavailable', error);
      if (!this.visible || document.hidden) { this.warmWhenVisible = true; this.request(); return; }
      if (this.warmDirty) { this.warmDirty = false; this.warmFirst(); return; }
      this.renderer.shadowMap.needsUpdate = true;
      this.request();
    };
    this.paintSky();
    const current = () => generation === this.warmGeneration && !this.disposed && !this.contextLost && this.visible && !document.hidden;
    prepareScene(this.renderer, this.scene, this.camera, current).then(() => finish(), finish);
  }

  /** Hold the last painted pose until the GPU can draw the selected edit. Move the label and
   * lighting clocks past this pause, including a light change made while shaders were linking. */
  private resumeEdit(now: number): void {
    const job = this.editPreparation;
    this.editPreparation = null;
    if (!job || job.generation !== this.warmGeneration) return;
    this.warmGeneration++;
    this.compiling = false;
    // Linking is part of the wait after a selection. Spend the remaining budget on the
    // visible transition, keeping at least 350 ms for the actual camera and geometry motion.
    const duration = (original: number) => Math.min(original, Math.max(350, original - (now - job.requestedAt)));
    if (this.transition) {
      this.transition.duration = duration(this.transition.duration);
      this.transition.start = now;
    }
    const light = this.lightMotion;
    if (light && light === job.light) { light.duration = duration(light.duration); light.start = now; }
    else if (light) light.start += now - Math.max(job.start, light.start);
    for (const fade of this.retiring.values()) {
      const delay = now - Math.max(job.start, fade.start);
      fade.start += delay; fade.until += delay;
    }
  }

  /** Link the current house's size-morph programs on mouse, keyboard or touch intent.
   * The existing model can still paint and receive input while the driver links them. */
  prepareRange(): void {
    if (!this.frames || this.compiling || this.contextLost || this.disposed || !this.visible
      || this.rangePreparing || this.rangeMaterials === this.geometry.materialRevision) return;
    const generation = this.rangeGeneration;
    const previousRevision = this.geometry.materialRevision;
    const current = () => generation === this.rangeGeneration && !this.disposed && !this.contextLost;
    const meshes = this.geometry.rangeMeshes(), revision = this.geometry.materialRevision;
    this.rangePreparing = prepareScene(this.renderer, this.scene, this.camera, current, meshes).then(() => {
      if (current()) {
        this.rangeMaterials = revision;
        if (this.preparedMaterials === previousRevision) this.preparedMaterials = revision;
      }
    }).catch(error => {
      if (current()) console.warn('[studio] Range shader preparation was unavailable', error);
    }).finally(() => { if (current()) this.rangePreparing = null; });
  }

  private prepareEdit(requestedAt: number, light: LightMotion | null): void {
    const revision = this.geometry.materialRevision;
    const job = this.editPreparation = { generation: ++this.warmGeneration, start: performance.now(), requestedAt, light };
    this.compiling = true;
    const current = () => job.generation === this.warmGeneration && !this.disposed && !this.contextLost;
    const finish = (error?: unknown) => {
      if (!current()) return;
      if (error) console.warn('[studio] Edit shader preparation was unavailable', error);
      else this.preparedMaterials = revision;
      this.resumeEdit(performance.now());
      this.request();
    };
    const compile = () => current() ? prepareScene(this.renderer, this.scene, this.camera, current) : undefined;
    // Clicking a track can begin this discrete move while the pointer-enter job is already
    // linking its materials. A following native drag can use that same job without restarting it.
    const preparation = this.rangePreparing ? this.rangePreparing.then(compile) : compile();
    preparation?.then(() => finish(), finish);
  }

  build(s: State, source: PreparedModel | ((b: Builder) => Framing), options: { direct?: boolean; frameTime?: number; requestedAt?: number; covered?: boolean; houseOnly?: boolean } = {}): void {
    if (this.editPreparation) this.resumeEdit(performance.now());
    if (options.direct && !this.revealPending && !options.covered) this.prepareRange();
    const completingSite = this.houseOnly && !options.houseOnly && this.revealPending;
    this.houseOnly = !!options.houseOnly;
    const now = performance.now();
    const previousLight = this.captureLight();
    const light = this.lightMotion;
    const first = !this.built;
    const typeChanged = !first && this.designType !== s.type;
    this.designType = s.type;
    // If a pointer catches an in-flight change, keep its remaining time. Resetting the
    // camera and all matched parts directly to their destinations would jump on first input.
    const remaining = options.direct && this.transition ? Math.max(0, this.transition.start + this.transition.duration - now) : 0;
    const direct = !!options.covered || (!!options.direct && !remaining) || !!this.o.reducedMotion || (!first && !this.frames);
    if (!first && this.compiling) this.warmDirty = true;
    const priorReveal = new Map((this.transition?.tracks || []).map(({ tag }) => [tag, Number.parseFloat(tag.el.style.opacity) || 0]));
    for (const tag of this.retiring.keys()) priorReveal.set(tag, Number(tag.el.style.opacity));
    if (direct) for (const tag of priorReveal.keys()) tag.el.style.removeProperty('transition');
    const reducedChange = !!this.o.reducedMotion && !options.direct && !options.covered && this.visible && !document.hidden && !this.contextLost && !!this.frames;
    if (!first && reducedChange) { this.captureReduced(); this.captureReducedLabels(); }
    const fromCamera = { ...this.cur };
    const fromWorld = this.world.position.clone();
    const fromOffset: [number, number] = this.camera.view?.enabled ? [this.camera.view.offsetX, this.camera.view.offsetY] : [0, 0];
    const fromLabels = new Map([...this.tags, ...this.retiring.keys()].map((t) => [t, t.p.clone()]));
    if (!first && !options.covered) this.revealBase = true;
    let b: PreparedModel;
    if (typeof source === 'function') {
      const builder = new Builder(!!this.garden);
      const framing = source(builder);
      b = { framing, decorations: builder.decorations, footprints: builder.footprints, labels: builder.labels,
        lamps: builder.lamps, snapshot: builder.snapshot(), parts: builder.finish() };
    } else {
      b = source;
    }
    const f = b.framing;
    this.decorations = b.decorations; this.footprints = b.footprints;
    this.garden?.set(b.decorations, b.footprints, first || direct, !first && direct && !!options.direct && !this.o.reducedMotion);
    const maps = this.textures.capture();
    this.mats.apply(s);
    const mapsChanged = this.textures.retarget(maps, false, light?.progress ?? 0);
    const { snapshot, parts } = b;
    const viewChanged = f.inside !== this.inside;
    this.geometry.set(snapshot, parts, first || direct, reducedChange || options.covered, viewChanged ? (f.inside ? 'inside' : 'outside') : undefined);
    // (the camera turns about the middle of what it frames)
    const fb = f.box && this.o.insets && f.box.x0 <= f.box.x1 ? f.box : null;
    const cx = fb ? (fb.x0 + fb.x1) / 2 : f.cx, cz = fb ? (fb.z0 + fb.z1) / 2 : f.cz;
    this.box = fb && { x0: fb.x0 - cx, x1: fb.x1 - cx, y0: fb.y0, y1: fb.y1, z0: fb.z0 - cz, z1: fb.z1 - cz };
    const targetWorld = new Vector3(-cx, 0, -cz);
    if (first || direct) this.world.position.copy(targetWorld);
    this.world.updateMatrixWorld(true);
    const lampMotion: DesignMotion['lamps'] = [];
    this.lamps.forEach((l, i) => {
      const p = b.lamps[i];
      if (p) {
        if (first || direct || (!l.userData.on && l.intensity === 0)) l.position.copy(p);
        else lampMotion.push({ lamp: l, from: l.position.clone(), to: p });
      }
      l.userData.on = !!p;
    });
    this.setLabels(b.labels, f.inside, !first && !direct);
    if (options.covered) for (const tag of this.retiring.keys()) this.recycleLabel(tag);
    const enteringInside = !first && !this.inside && f.inside && !direct;
    const reveal = this.tags.flatMap((tag) => {
      const from = priorReveal.get(tag);
      if (from !== undefined && !direct) return [{ tag, from, threshold: 0 }];
      if (!first && !direct && !fromLabels.has(tag)) return [{ tag, from: 0, threshold: enteringInside ? 0.6 : 0 }];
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
    const sc = this.sun.shadow.camera, B = Math.max(46, this.span * 0.72);
    sc.left = sc.bottom = -B; sc.right = sc.top = B; sc.far = Math.max(260, B * 4);
    sc.updateProjectionMatrix();
    this.sun.position.setLength(Math.max(110, B * 1.6));
    this.applyMode(this.mode);
    if (light) {
      // New walls may move a lamp or change its finish. Rebase its endpoints on the
      // last displayed sample, keeping the original light curve and deadline.
      light.from = previousLight;
      light.to = this.captureLight();
      light.fromProgress = light.progress;
      this.paintLight(light.from, light.to, 0);
    } else if (!first && (!direct || mapsChanged)) {
      const to = this.captureLight();
      if (mapsChanged || this.lightChanged(previousLight, to)) {
        this.lightMotion = { start: now, duration: this.o.reducedMotion ? 120 : 500, from: previousLight, to, progress: 0, fromProgress: 0 };
        this.paintLight(previousLight, to, 0);
      }
    } else if (first) {
      this.textures.update(1);
    }

    if (!first && !direct) {
      const wideRefit = !remaining && (typeChanged || Math.max(fromCamera.r, this.goal.r) > Math.min(fromCamera.r, this.goal.r) * 1.55);
      // Building both batch sets can take a frame. Count motion after preparation so the
      // first visible frame starts at the displayed camera even on a complex multi-home lot.
      const start = performance.now();
      // Repeated drag events share the original deadline even when preparing the new
      // geometry costs part of a frame. Otherwise the model can trail the pointer indefinitely.
      const duration = remaining ? Math.max(1, now + remaining - start) : wideRefit ? 650 : 500;
      this.transition = { start, duration, wideRefit, dragging: !!remaining, progress: 0, camera: fromCamera, world: fromWorld, targetWorld, offset: fromOffset, targetOffset, labels: labelMotion, lamps: lampMotion, reveal };
      if (this.w && this.h) this.camera.setViewOffset(this.w, this.h, ...fromOffset, this.w, this.h);
      this.garden?.update(0);
    } else {
      this.transition = null;
      if (!first) Object.assign(this.cur, this.goal);
      this.geometry.update(1); this.garden?.update(1);
    }

    if (first || completingSite) {
      this.built = true;
      this.preparedMaterials = this.geometry.materialRevision;
      this.warmFirst();
    } else if (this.transition && !options.direct && !this.compiling && !this.contextLost && this.visible
      && this.preparedMaterials !== this.geometry.materialRevision) {
      this.prepareEdit(options.requestedAt ?? now, light === this.lightMotion ? null : this.lightMotion);
    }
    // The pointer already scheduled a display frame. An idle stage can show it now,
    // without waiting another vsync or painting twice in a frame that already drew.
    if (!first && direct && options.frameTime !== undefined && this.presentedAt !== options.frameTime && !this.raf
      && this.visible && !this.compiling && !this.contextLost) this.frame(options.frameTime);
    else this.request();
  }

  /** Numbers for the checks: what the renderer holds and how much it has drawn. */
  stats() {
    const i = this.renderer.info;
    return { lookTier: this.lookTier, lookState: this.lookState, baseFrameMs: [...this.frameCosts], frames: this.frames, geometries: i.memory.geometries, textures: i.memory.textures, programs: i.programs?.length || 0, calls: i.render.calls, triangles: i.render.triangles, textureIssues: [...this.textures.issues] };
  }

  dispose(): void {
    this.disposed = true; this.warmGeneration++; this.clearFrameFence();
    cancelAnimationFrame(this.raf);
    clearTimeout(this.recoveryTimer); this.recoveryStill?.remove(); this.recoveryStill = null;
    this.reducedFade?.cancel(); this.reducedStill?.remove();
    for (const tag of this.reducedTags) tag.remove();
    this.reducedTags.clear();
    for (const t of this.retiring.keys()) t.el.remove();
    this.retiring.clear();
    for (const f of this.off) f();
    clearTimeout(this.revealTimer); this.lookAbort.abort(); this.resumeLook?.(); this.resumeLook = null; this.garden?.dispose();
    this.geometry.dispose();
    this.textures.dispose();
    this.mats.dispose();
    this.photoSky?.dispose();
    this.sky.dispose();
    this.renderer.dispose();
  }
}
