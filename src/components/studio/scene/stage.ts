/**
 * ADU Studio: the 3D stage. Renderer, lights, camera, labels and the render loop.
 *
 * It draws on demand: a frame is rendered only while the camera is still moving or after
 * something changed, and never while the canvas is off screen or the tab is hidden. Shadows are
 * rendered once per change, not per frame. Geometry comes from a Builder (one buffer per
 * material), and the buffers of the previous design are disposed on every rebuild.
 *
 * A change dissolves instead of cutting: a still of the last frame is laid over the canvas and
 * faded out once the new design is drawn (one extra frame per change, none while a slider is
 * dragged, none with reduced motion or a software renderer).
 */
import {
  ACESFilmicToneMapping, BasicShadowMap, DirectionalLight, Group, HemisphereLight, Mesh, PCFShadowMap, PerspectiveCamera, PointLight,
  SRGBColorSpace, Scene, Vector3, WebGLRenderer,
} from 'three';
import type { State } from '../data';
import { Builder, type LabelKind } from './batch';
import type { Framing } from './build';
import { Materials } from './materials';

export type Mode = 'day' | 'dusk';
export interface StageOpts {
  canvas: HTMLCanvasElement;
  labels: HTMLElement;
  state: State;
  mode?: Mode;
  reducedMotion?: boolean;
  /** A software renderer: one pixel per CSS pixel, no antialiasing, plain shadows, no turn-in or glides. */
  soft?: boolean;
  /** Called once, after the first frame is on screen. */
  onReady?: () => void;
  /** Called the first time the visitor moves the camera. */
  onInteract?: () => void;
  /** Rectangles (in the labels layer's coordinates) that labels must stay out of. */
  avoid?: () => { x: number; y: number; w: number; h: number }[];
}
interface Tag { el: HTMLSpanElement; p: Vector3; kind: LabelKind; w: number; h: number; shown: boolean; tf: string }

const THETA0 = 0.62, PHI_OUT = 1.2, PHI_IN = 0.62;
/** The sky behind the canvas (.cfg-sky in configurator.css), painted under a still of the view. */
const SKY: Record<Mode, [number, string][]> = {
  day: [[0, '#b9c6cb'], [0.46, '#dcd9cd'], [0.72, '#efdcbd'], [1, '#d8c7a8']],
  dusk: [[0, '#171b29'], [0.38, '#2b2a41'], [0.64, '#6b4553'], [0.84, '#c9764a'], [1, '#3a2a25']],
};
const PRIORITY: Record<LabelKind, number> = { adu: 0, lot: 1, room: 2, house: 3, small: 4 };
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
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
  private tags: Tag[] = [];
  private pool: HTMLSpanElement[] = [];
  private mode: Mode;
  private cur = { theta: THETA0, phi: PHI_OUT, r: 120, ty: 8 };
  private goal = { ...this.cur };
  private zoom = 1;
  private fitR = 120;
  private span = 40;
  private targetY = 8;
  private inside = false;
  private built = false;
  private visible = true;
  private dirty = false;
  private raf = 0;
  private last = 0;
  private touched = false;
  private compiling = false;
  private w = 0;
  private h = 0;
  private off: (() => void)[] = [];
  /** the still of the last frame laid over the canvas while a change dissolves in */
  private veil: HTMLCanvasElement | null = null;
  private veilFade: Animation | null = null;
  /** a veil is up and waits for the new design's first frame */
  private veiled = false;
  private lastChange = 0;
  /** frames rendered so far (the checks read it) */
  frames = 0;

  constructor(private o: StageOpts) {
    const r = this.renderer = new WebGLRenderer({ canvas: o.canvas, antialias: !o.soft, alpha: true, powerPreference: 'high-performance' });
    r.shadowMap.enabled = true;
    r.shadowMap.type = o.soft ? BasicShadowMap : PCFShadowMap;
    r.shadowMap.autoUpdate = false;
    r.outputColorSpace = SRGBColorSpace;
    r.toneMapping = ACESFilmicToneMapping;
    this.mode = o.mode || 'day';
    this.mats = new Materials(o.state);

    this.sun.position.set(45, 90, 60);
    this.sun.castShadow = true;
    const sc = this.sun.shadow.camera;
    sc.left = sc.bottom = -75; sc.right = sc.top = 75; sc.near = 10; sc.far = 260;
    const small = this.phone() || !!o.soft;
    this.sun.shadow.mapSize.set(small ? 1024 : 2048, small ? 1024 : 2048);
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
    // A lost GPU context (a phone under memory pressure, a driver reset): three.js stops drawing
    // and sets itself up again when the context comes back, then uploads everything anew. What
    // was on the GPU is let go while the context is gone (deletes are no-ops then): let go after
    // the restore, three.js would ask the new context to delete things it never had.
    const lost = () => {
      cancelAnimationFrame(this.raf); this.raf = 0; this.dirty = true;
      for (const m of this.world.children) if (m instanceof Mesh) m.geometry.dispose();
      this.sun.shadow.map?.dispose(); this.sun.shadow.map = null;
    };
    const restored = () => { this.renderer.shadowMap.needsUpdate = true; this.request(); };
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
    this.camera.updateProjectionMatrix();
    if (this.built) this.fit(false);
    this.request();
  }

  private fit(jump: boolean): void {
    const vHalf = (this.camera.fov / 2) * Math.PI / 180;
    const half = Math.min(vHalf, Math.atan(Math.tan(vHalf) * this.camera.aspect));
    this.fitR = (this.span * 0.5) / Math.tan(half) * (this.inside ? 1.0 : 1.22);
    this.goal.r = this.fitR * this.zoom;
    this.goal.ty = this.targetY;
    if (jump) Object.assign(this.cur, this.goal);
  }

  // ---------- render loop (on demand) ----------
  private request(): void {
    this.dirty = true;
    if (!this.raf && this.visible && this.built && !this.compiling) this.raf = requestAnimationFrame(this.frame);
  }
  private frame = (now: number): void => {
    this.raf = 0;
    if (!this.visible || !this.w) return;
    const c = this.cur, g = this.goal;
    const dt = this.last ? Math.min(0.1, (now - this.last) / 1000) : 1 / 60;
    // (a software renderer draws a frame in ~50 ms: the camera goes straight to its goal there)
    const k = this.o.reducedMotion || this.o.soft ? 1 : 1 - Math.exp(-dt * 7.7);
    c.theta += (g.theta - c.theta) * k; c.phi += (g.phi - c.phi) * k; c.r += (g.r - c.r) * k; c.ty += (g.ty - c.ty) * k;
    const moving = Math.abs(g.theta - c.theta) + Math.abs(g.phi - c.phi) + Math.abs(g.r - c.r) / 50 + Math.abs(g.ty - c.ty) / 50 > 0.0004;
    if (!moving) Object.assign(c, g);
    this.dirty = false;
    this.draw();
    if (moving) { this.last = now; this.raf = requestAnimationFrame(this.frame); } else this.last = 0;
  };
  private draw(): void {
    const c = this.cur, sp = Math.sin(c.phi);
    this.camera.position.set(c.r * sp * Math.sin(c.theta), c.ty + c.r * Math.cos(c.phi), c.r * sp * Math.cos(c.theta));
    this.camera.lookAt(0, c.ty, 0);
    this.renderer.render(this.scene, this.camera);
    this.placeLabels();
    if (!this.frames++) this.o.onReady?.();
    if (this.veiled && !this.compiling) this.unveil();
  }

  // ---------- dissolve between designs ----------
  /**
   * Lays a still of the current frame over the canvas, to be faded out by the next frame. Not on
   * the first design, off screen, with reduced motion or a software renderer, and not for a
   * change that comes within 180 ms of the last one (a slider being dragged: those cut, and an
   * earlier veil just finishes fading).
   */
  private hold(): void {
    const now = performance.now(), rapid = now - this.lastChange < 180;
    this.lastChange = now;
    if (rapid || this.o.reducedMotion || this.o.soft || !this.built || !this.visible || !this.w || this.compiling) return;
    const src = this.o.canvas;
    let v = this.veil;
    if (!v) {
      v = this.veil = document.createElement('canvas');
      v.setAttribute('aria-hidden', 'true');
      Object.assign(v.style, { position: 'absolute', inset: '0', width: '100%', height: '100%', pointerEvents: 'none' });
      src.after(v);
    }
    const x = v.getContext('2d');
    if (!x) return;
    // (the buffer can only be copied in the task that drew it; half size is plenty for a fade)
    this.draw();
    const k = src.width > 1200 ? 0.5 : 1;
    const vw = Math.round(src.width * k), vh = Math.round(src.height * k);
    if (v.width !== vw || v.height !== vh) { v.width = vw; v.height = vh; } else x.clearRect(0, 0, vw, vh);
    x.drawImage(src, 0, 0, vw, vh);
    this.veilFade?.cancel(); this.veilFade = null;
    // (shown and hidden with display: the site's base styles make every canvas display:block,
    // which beats the hidden attribute)
    v.style.opacity = '1'; v.style.display = 'block';
    this.veiled = true;
  }
  private unveil(): void {
    this.veiled = false;
    const v = this.veil;
    if (!v) return;
    const a = this.veilFade = v.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 280, easing: 'cubic-bezier(.33,0,.2,1)', fill: 'forwards' });
    // (hidden first, then the finished fade let go, so it never shows again at full opacity)
    a.onfinish = () => { if (this.veilFade === a) { v.style.opacity = '0'; v.style.display = 'none'; a.cancel(); this.veilFade = null; } };
  }

  /**
   * A still of the current view (for the lead form), at most 960 px wide. The canvas is
   * transparent where the sky is (the page's sky shows through it), so the sky is painted under it.
   */
  snapshot(): string {
    if (!this.built) return '';
    this.draw();
    try {
      const src = this.o.canvas, k = Math.min(1, 960 / src.width);
      const out = document.createElement('canvas');
      out.width = Math.round(src.width * k); out.height = Math.round(src.height * k);
      const x = out.getContext('2d');
      if (!x || !out.width || !out.height) return '';
      const g = x.createLinearGradient(0, 0, 0, out.height);
      for (const [at, c] of SKY[this.mode]) g.addColorStop(at, c);
      x.fillStyle = g;
      x.fillRect(0, 0, out.width, out.height);
      x.drawImage(src, 0, 0, out.width, out.height);
      return out.toDataURL('image/jpeg', 0.85);
    } catch { return ''; }
  }

  // ---------- labels (HTML pills that follow 3D points) ----------
  private setLabels(list: Builder['labels'], cx: number, cz: number): void {
    const host = this.o.labels;
    for (const t of this.tags) { t.el.remove(); this.pool.push(t.el); }
    this.tags = list.map((l) => {
      const el = this.pool.pop() || document.createElement('span');
      el.className = `st-tag st-tag--${l.kind}`;
      el.textContent = l.text;
      el.style.opacity = '0';
      host.appendChild(el);
      return { el, p: new Vector3(l.x - cx, l.y, l.z - cz), kind: l.kind, w: 0, h: 0, shown: false, tf: '' };
    });
    this.tags.sort((a, b) => PRIORITY[a.kind] - PRIORITY[b.kind]);
  }
  private placeLabels(): void {
    if (!this.tags.length) return;
    const w = this.w, h = this.h, v = new Vector3();
    // (sizes are read once per design, here, just before the browser lays the page out anyway)
    if (!this.tags[0].w) for (const t of this.tags) { t.w = t.el.offsetWidth; t.h = t.el.offsetHeight; }
    const taken = this.o.avoid ? this.o.avoid() : [];
    const kept: { x: number; y: number; w: number; h: number }[] = [];
    for (const t of this.tags) {
      v.copy(t.p).project(this.camera);
      const x = (v.x * 0.5 + 0.5) * w, y = (-v.y * 0.5 + 0.5) * h;
      const box = { x: x - t.w / 2 - 3, y: y - t.h / 2 - 2, w: t.w + 6, h: t.h + 4 };
      const hit = (q: { x: number; y: number; w: number; h: number }) => box.x < q.x + q.w && box.x + box.w > q.x && box.y < q.y + q.h && box.y + box.h > q.y;
      // A label is shown if it is on screen and clear of the controls and of every label
      // that matters more (the list is sorted by importance).
      const show = v.z < 1 && box.x >= 0 && box.y >= 0 && box.x + box.w <= w && box.y + box.h <= h && !taken.some(hit) && !kept.some(hit);
      if (show) kept.push(box);
      const tf = `translate(${Math.round(x - t.w / 2)}px,${Math.round(y - t.h / 2)}px)`;
      if (show && tf !== t.tf) { t.el.style.transform = tf; t.tf = tf; }
      if (show !== t.shown) { t.el.style.opacity = show ? '1' : '0'; t.shown = show; }
    }
  }

  // ---------- day / dusk ----------
  setMode(mode: Mode): void { this.hold(); this.applyMode(mode); }
  private applyMode(mode: Mode): void {
    this.mode = mode;
    const dusk = mode === 'dusk';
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
  setFinish(s: State): void { this.hold(); this.mats.apply(s); this.request(); }

  // ---------- build ----------
  /** Replace the model. `compose` writes it into the Builder and says how to frame it. */
  build(s: State, compose: (b: Builder) => Framing): void {
    this.hold();
    const b = new Builder();
    const f = compose(b);
    this.mats.apply(s);
    for (const m of this.world.children.slice()) {
      if (m instanceof Mesh) { m.geometry.dispose(); this.world.remove(m); }
    }
    for (const part of b.finish()) {
      const mesh = new Mesh(part.geometry, this.mats.get(part.mat));
      mesh.castShadow = part.cast; mesh.receiveShadow = true;
      mesh.matrixAutoUpdate = false;
      this.world.add(mesh);
    }
    this.world.position.set(-f.cx, 0, -f.cz);
    this.world.updateMatrixWorld(true);
    this.lamps.forEach((l, i) => {
      const p = b.lamps[i];
      l.userData.on = !!p;
      if (p) l.position.copy(p);
    });
    this.setLabels(b.labels, f.cx, f.cz);

    const viewChanged = f.inside !== this.inside;
    this.inside = f.inside; this.span = f.span; this.targetY = f.targetY;
    if (viewChanged) this.goal.phi = f.inside ? PHI_IN : PHI_OUT;
    const first = !this.built;
    this.fit(first);
    if (first) {
      this.cur.phi = this.goal.phi;
      // a short turn into place shows that the model is 3D (the original turned forever)
      if (!this.o.reducedMotion && !this.o.soft && !this.touched) this.cur.theta = this.goal.theta - 0.45;
    }
    // shadows: fit the sun's frustum to the model
    const sc = this.sun.shadow.camera, B = Math.max(60, this.span * 0.75);
    sc.left = sc.bottom = -B; sc.right = sc.top = B; sc.far = Math.max(260, B * 4);
    sc.updateProjectionMatrix();
    this.sun.position.setLength(Math.max(110, B * 1.6));
    this.applyMode(this.mode);

    if (first) {
      // Compile the shaders off the main thread where the browser can, then show the first frame.
      this.built = true;
      if (this.renderer.extensions.has('KHR_parallel_shader_compile')) {
        this.compiling = true;
        const done = () => { this.compiling = false; this.request(); };
        this.renderer.compileAsync(this.scene, this.camera).then(done, done);
      }
    }
    this.request();
  }

  /** Numbers for the checks: what the renderer holds and how much it has drawn. */
  stats() {
    const i = this.renderer.info;
    return { frames: this.frames, geometries: i.memory.geometries, textures: i.memory.textures, programs: i.programs?.length || 0, calls: i.render.calls, triangles: i.render.triangles };
  }

  dispose(): void {
    cancelAnimationFrame(this.raf);
    this.veilFade?.cancel(); this.veil?.remove();
    for (const f of this.off) f();
    for (const m of this.world.children) if (m instanceof Mesh) m.geometry.dispose();
    this.mats.dispose();
    this.renderer.dispose();
  }
}
