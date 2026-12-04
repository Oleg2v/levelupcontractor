/**
 * Transitions the Builder's named parts while retaining its material batching. Matched parts
 * interpolate their vertices; parts which enter or leave are isolated in transparent batches.
 * The current arrays and opacity are retained, so a new design starts from the displayed frame.
 */
import {
  BufferAttribute, BufferGeometry, Group, Material, Matrix4, Mesh, MeshDepthMaterial, MeshLambertMaterial, MeshStandardMaterial, Quaternion, RGBADepthPacking, Vector3,
} from 'three';
import type { GeometrySnapshot, Part, SnapshotPart, SnapshotRange } from './batch';

interface Range {
  bucket: string;
  pos: Float32Array;
  nor: Float32Array;
  uv: Float32Array;
  wipe?: Float32Array;
  index: number[];
}
interface Shape {
  key: string;
  signature: string;
  kind: SnapshotPart['kind'];
  matrix: Matrix4;
  ranges: Range[];
  opacity: number;
  directFade?: { from: number; to: number; start: number };
  section?: Section;
}
interface Tween {
  current: Shape;
  from: Shape;
  to: Shape;
  leaving: boolean;
  rigid?: { a: Vector3; b: Vector3; qa: Quaternion; qb: Quaternion; localA: Float32Array[]; localB: Float32Array[] };
}
interface Batch {
  key: string;
  mesh: Mesh;
  geometry: BufferGeometry;
  material: Material;
  depth: MeshDepthMaterial | null;
  fade: boolean;
  wipe: boolean;
  pos: Float32Array;
  nor: Float32Array;
  uv: Float32Array;
  color: Float32Array | null;
  wipeCoord: Float32Array | null;
  wipeCoverage: Float32Array | null;
  pieces: { tween: Tween; range: number; vertex: number }[];
}

const copyRange = (r: Range): Range => ({ bucket: r.bucket, pos: r.pos.slice(), nor: r.nor.slice(), uv: r.uv.slice(), wipe: r.wipe?.slice(), index: r.index.slice() });
const copyShape = (s: Shape): Shape => ({ ...s, matrix: s.matrix.clone(), ranges: s.ranges.map(copyRange), directFade: s.directFade && { ...s.directFade } });
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp = (v: number) => Math.max(0, Math.min(1, v));
const roof = (key: string) => key.split('/').some((part) => part.startsWith('roof-'));
interface Section { lo: number; hi: number; reverse: boolean }
const alongSection = (x: number, y: number, z: number) => x + 1.4 * y + 0.06 * z;

/** One plane cuts the old envelope and reveals the rooms on its other side. Ranges are
 * shared across components so the roof, fascia, walls and glass stay physically connected. */
function sectionBounds(shapes: Shape[]): Omit<Section, 'reverse'> {
  let lo = Infinity, hi = -Infinity;
  for (const shape of shapes) if ((shape.key.startsWith('home/') || shape.key.startsWith('unit-')) && (shape.key.endsWith('/slab') || roof(shape.key))) {
    for (const r of shape.ranges) for (let i = 0; i < r.pos.length; i += 3) {
      const d = alongSection(r.pos[i], r.pos[i + 1], r.pos[i + 2]);
      lo = Math.min(lo, d); hi = Math.max(hi, d);
    }
  }
  return Number.isFinite(lo) ? { lo: lo - 0.25, hi: hi + 0.25 } : { lo: -40, hi: 80 };
}

function sectionCoords(shape: Shape, section: Section): void {
  if (shape.section === section) return;
  shape.section = section;
  for (const r of shape.ranges) {
    const coords = r.wipe = new Float32Array(r.pos.length / 3);
    for (let i = 0; i < coords.length; i++) {
      const u = clamp((alongSection(r.pos[i * 3], r.pos[i * 3 + 1], r.pos[i * 3 + 2]) - section.lo) / (section.hi - section.lo));
      coords[i] = section.reverse ? 1 - u : u;
    }
  }
}

/** A separate part key may own faces in several material buckets. */
function readShapes(snapshot: GeometrySnapshot, parts: Part[]): Shape[] {
  const geometries = new Map(parts.map((p) => [`${p.mat}|${p.cast ? 1 : 0}`, p.geometry]));
  const read = (r: SnapshotRange): Range => {
    const g = geometries.get(r.bucket);
    if (!g || !g.index) throw new Error(`Missing scene bucket: ${r.bucket}`);
    const position = g.getAttribute('position'), normal = g.getAttribute('normal'), uv = g.getAttribute('uv');
    // Builder.finish owns these tightly packed Float32Arrays. The source buffers never enter
    // the renderer, so their typed views can become the new target without another vertex copy.
    const end = r.vertexStart + r.vertexCount;
    const pos = (position.array as Float32Array).subarray(r.vertexStart * 3, end * 3);
    const nor = (normal.array as Float32Array).subarray(r.vertexStart * 3, end * 3);
    const tex = (uv.array as Float32Array).subarray(r.vertexStart * 2, end * 2);
    const index = Array.from({ length: r.indexCount }, (_, i) => g.index!.getX(r.indexStart + i) - r.vertexStart);
    return { bucket: r.bucket, pos, nor, uv: tex, index };
  };
  const shapes: Shape[] = [];
  for (const p of snapshot.parts.values()) if (p.ranges.length) {
    const shape: Shape = { key: p.key, kind: p.kind, signature: p.signature, matrix: new Matrix4().fromArray(p.matrix), ranges: p.ranges.map(read), opacity: 1 };
    shapes.push(shape);
  }
  for (const p of parts) p.geometry.dispose();
  return shapes;
}

function compatible(a: Shape, b: Shape): boolean {
  return a.key !== '__unscoped__' && a.kind === b.kind && a.signature === b.signature && a.ranges.length === b.ranges.length
    && a.ranges.every((r, i) => r.bucket === b.ranges[i].bucket && r.pos.length === b.ranges[i].pos.length && r.index.length === b.ranges[i].index.length);
}

function localPositions(shape: Shape): Float32Array[] {
  const inverse = shape.matrix.clone().invert(), p = new Vector3();
  return shape.ranges.map((r) => {
    const out = new Float32Array(r.pos.length);
    for (let i = 0; i < r.pos.length; i += 3) {
      p.fromArray(r.pos, i).applyMatrix4(inverse).toArray(out, i);
    }
    return out;
  });
}

function prepare(from: Shape, to: Shape, leaving: boolean, section?: Section): Tween {
  if (section) { sectionCoords(from, section); sectionCoords(to, section); }
  const fixed = from.ranges === to.ranges;
  const current = fixed ? { ...from } : copyShape(from), tween: Tween = { current, from, to, leaving };
  if (!fixed && from.kind === 'rigid' && !leaving) {
    const a = new Vector3(), b = new Vector3(), qa = new Quaternion(), qb = new Quaternion(), scale = new Vector3();
    from.matrix.decompose(a, qa, scale); to.matrix.decompose(b, qb, scale);
    tween.rigid = { a, b, qa, qb, localA: localPositions(from), localB: localPositions(to) };
  }
  return tween;
}

/** Both warmup and live fade meshes use this exact shader hook and program cache key. */
function fadeDepth(): MeshDepthMaterial {
  const depth = new MeshDepthMaterial({ depthPacking: RGBADepthPacking });
  depth.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 color; varying float vPartAlpha;')
      .replace('#include <begin_vertex>', 'vPartAlpha = color.a;\n#include <begin_vertex>');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vPartAlpha;')
      .replace('#include <alphatest_fragment>', `
        float partNoise = fract(sin(dot(floor(gl_FragCoord.xy), vec2(12.9898, 78.233))) * 43758.5453);
        if (vPartAlpha <= partNoise) discard;
        #include <alphatest_fragment>`);
  };
  return depth;
}

/** A roof is covered or discarded spatially, never alpha-blended over the rooms below it. */
function installRoofWipe(material: Material): void {
  const previous = material.onBeforeCompile, previousKey = material.customProgramCacheKey();
  material.onBeforeCompile = (shader, renderer) => {
    previous.call(material, shader, renderer);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float roofWipeCoord; attribute float roofWipeCoverage; varying float vRoofWipeCoord; varying float vRoofWipeCoverage;')
      .replace('#include <begin_vertex>', 'vRoofWipeCoord = roofWipeCoord; vRoofWipeCoverage = roofWipeCoverage;\n#include <begin_vertex>');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vRoofWipeCoord; varying float vRoofWipeCoverage;')
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (vRoofWipeCoverage < 0.0001 || vRoofWipeCoord > vRoofWipeCoverage) discard;');
  };
  material.customProgramCacheKey = () => `${previousKey}|studio-roof-wipe-v1`;
  material.needsUpdate = true;
}

function roofWipeDepth(): MeshDepthMaterial {
  const depth = new MeshDepthMaterial({ depthPacking: RGBADepthPacking });
  installRoofWipe(depth);
  return depth;
}

export class GeometryMotion {
  private states: Shape[] = [];
  private tweens: Tween[] = [];
  private batches: Batch[] = [];
  private complete = true;
  private warmup: {
    root: Group; geometry: BufferGeometry; fades: Material[]; depths: MeshDepthMaterial[];
    entries: Map<Material, { opaque: Mesh; transient: Mesh; wipe: Mesh }>;
  } | null = null;

  constructor(private world: Group, private getMaterial: (name: string) => Material, private prepareFade?: (fade: Material, base: Material) => void) {}

  /**
   * Attach representative materials before the first compile/render. The caller hides the canvas
   * behind the poster, compiles/renders the real scene, and then detaches these dummies. Their
   * materials stay alive until disposal so three.js keeps the compiled program references.
   */
  attachWarmup(shadows: boolean): void {
    if (!this.warmup) {
      const root = new Group(), geometry = new BufferGeometry(), fades: Material[] = [], depths: MeshDepthMaterial[] = [];
      // Far outside the view and shadow frusta, yet submitted for compilation. Alpha is zero
      // for fade/depth variants as an additional safeguard if the camera is changed meanwhile.
      const far = 1_000_000;
      geometry.setAttribute('position', new BufferAttribute(new Float32Array([far, far, far, far + 1, far, far, far, far + 1, far]), 3));
      geometry.setAttribute('normal', new BufferAttribute(new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1]), 3));
      geometry.setAttribute('uv', new BufferAttribute(new Float32Array([0, 0, 1, 0, 0, 1]), 2));
      geometry.setAttribute('color', new BufferAttribute(new Float32Array([1, 1, 1, 0, 1, 1, 1, 0, 1, 1, 1, 0]), 4));
      geometry.setAttribute('roofWipeCoord', new BufferAttribute(new Float32Array([0, 0, 0]), 1));
      geometry.setAttribute('roofWipeCoverage', new BufferAttribute(new Float32Array([0, 0, 0]), 1));
      geometry.setIndex([0, 1, 2]);
      this.warmup = { root, geometry, fades, depths, entries: new Map() };
    }
    const warmup = this.warmup;
    // Cover Lambert, Standard and transparent Standard even if not currently visible; augment
    // with current batches when an early design change happens during the first compile.
    const bases = new Set<Material>(['siding', 'roof', 'showerGlass'].map((name) => this.getMaterial(name)));
    for (const batch of this.batches) bases.add(this.getMaterial(batch.key.slice(0, -2)));
    for (const base of bases) if (!warmup.entries.has(base)) {
      const opaque = new Mesh(warmup.geometry, base);
      opaque.receiveShadow = true; opaque.frustumCulled = false;
      warmup.root.add(opaque);
      const fade = base.clone();
      fade.transparent = true; fade.depthWrite = false; fade.vertexColors = true;
      this.prepareFade?.(fade, base);
      warmup.fades.push(fade);
      const transient = new Mesh(warmup.geometry, fade);
      transient.receiveShadow = true; transient.frustumCulled = false;
      warmup.root.add(transient);
      const wipeMaterial = base.clone();
      wipeMaterial.vertexColors = false;
      this.prepareFade?.(wipeMaterial, base); installRoofWipe(wipeMaterial);
      warmup.fades.push(wipeMaterial);
      const wipe = new Mesh(warmup.geometry, wipeMaterial);
      wipe.receiveShadow = true; wipe.frustumCulled = false;
      warmup.root.add(wipe);
      warmup.entries.set(base, { opaque, transient, wipe });
    }
    for (const { opaque, transient, wipe } of warmup.entries.values()) {
      opaque.castShadow = shadows; transient.castShadow = shadows; wipe.castShadow = shadows;
      if (shadows && !transient.customDepthMaterial) {
        const depth = fadeDepth(); warmup.depths.push(depth); transient.customDepthMaterial = depth;
      }
      if (shadows && !wipe.customDepthMaterial) {
        const depth = roofWipeDepth(); warmup.depths.push(depth); wipe.customDepthMaterial = depth;
      }
    }
    this.world.add(warmup.root);
  }

  /** Remove dummies after the hidden render, retaining their compiled material programs. */
  detachWarmup(): void { if (this.warmup) this.world.remove(this.warmup.root); }

  /** Prepare a target. `update()` is called with the same progress used by camera and labels. */
  set(snapshot: GeometrySnapshot, parts: Part[], direct = false, instant = false, cutaway?: 'inside' | 'outside'): void {
    const target = readShapes(snapshot, parts);
    const old = this.states.slice(), used = new Set<Shape>();
    if (!old.length || instant) {
      // Drag frames and the first reveal already have their final geometry. Build each bucket
      // once, without constructing tweens or promoting a second set of identical buffers.
      this.states = target;
      this.tweens = target.map((current) => ({ current, from: current, to: current, leaving: false }));
      this.complete = true;
      this.rebuildBatches();
      this.upload();
      return;
    }
    if (direct) {
      const now = performance.now(), tweens: Tween[] = [];
      // Most slider frames keep the same topology. Preserve the existing GPU buffers and copy
      // just the newly solved coordinates into them, while keeping any running part fades.
      if (this.complete && target.length === old.length) {
        const pairs: [Shape, Shape][] = [], matched = new Set<Shape>();
        for (const next of target) {
          const previous = old.find((s) => !matched.has(s) && s.key === next.key && compatible(s, next));
          if (!previous) break;
          matched.add(previous); pairs.push([previous, next]);
        }
        if (pairs.length === target.length) {
          for (const [previous, next] of pairs) {
            previous.matrix.copy(next.matrix);
            for (let i = 0; i < previous.ranges.length; i++) {
              previous.ranges[i].pos.set(next.ranges[i].pos);
              previous.ranges[i].nor.set(next.ranges[i].nor);
              previous.ranges[i].uv.set(next.ranges[i].uv);
              if (previous.ranges[i].wipe && next.ranges[i].wipe) previous.ranges[i].wipe!.set(next.ranges[i].wipe!);
            }
            if (previous.directFade?.to === 0) previous.directFade = { from: previous.opacity, to: 1, start: now };
          }
          this.complete = true;
          this.upload();
          return;
        }
      }
      const fadeTo = (shape: Shape, goal: number, previous?: Shape) => {
        const existing = previous?.directFade;
        shape.directFade = existing?.to === goal ? { ...existing } : Math.abs(shape.opacity - goal) > 0.001
          ? { from: shape.opacity, to: goal, start: now } : undefined;
        const from = { ...shape, opacity: shape.opacity }, to = { ...shape, opacity: goal };
        tweens.push({ current: shape, from, to, leaving: goal === 0 });
      };
      for (const next of target) {
        if (next.key === '__unscoped__') {
          // Fallback geometry has no reliable identities. Replace it directly rather than
          // accumulating a new translucent copy on every slider input.
          for (const previous of old) if (previous.key === next.key) used.add(previous);
          next.opacity = 1; fadeTo(next, 1); continue;
        }
        const matches = old.filter((s) => !used.has(s) && s.key === next.key && compatible(s, next));
        matches.sort((a, b) => b.opacity - a.opacity);
        const previous = matches[0];
        if (previous) {
          used.add(previous); next.opacity = previous.opacity;
          if (previous.section) sectionCoords(next, previous.section);
        }
        else next.opacity = 0;
        fadeTo(next, 1, previous);
      }
      for (const previous of old) if (!used.has(previous) && previous.opacity > 0.001) {
        // Its last geometry stays in place while its opacity falls; other parts keep following
        // the finger. Retaining the original timer avoids restarting on every input event.
        const leaving = copyShape(previous);
        fadeTo(leaving, 0, previous);
      }
      this.tweens = tweens; this.states = tweens.map((t) => t.current);
      this.complete = true;
      this.rebuildBatches(); this.upload();
      return;
    }
    // A discrete transition takes ownership of any in-progress drag fade from its sampled alpha.
    for (const previous of old) previous.directFade = undefined;
    const tweens: Tween[] = [];
    const bounds = sectionBounds([...old, ...target]);
    const incoming = { ...bounds, reverse: cutaway !== 'outside' };
    const outgoing = { ...bounds, reverse: !incoming.reverse };
    // Surrounding street and landscaping can change with a view, but lie outside its envelope.
    const sectioned = (shape: Shape) => roof(shape.key) || (!!cutaway && (shape.key.startsWith('home/') || shape.key.startsWith('unit-') || shape.key === 'site/entry-features'));
    for (const next of target) {
      const matches = old.filter((s) => !used.has(s) && s.key === next.key && compatible(s, next));
      matches.sort((a, b) => b.opacity - a.opacity);
      const previous = matches[0];
      if (previous) {
        used.add(previous);
        tweens.push(prepare(previous, next, false, previous.section));
      }
      else {
        // Furnish the closed rooms before the cut reaches them. Furniture, partitions and
        // finished floors must already be solid behind the moving envelope.
        const enclosed = !!cutaway && next.key.endsWith('/interior');
        const start = { ...next, opacity: enclosed ? 1 : 0 };
        tweens.push(prepare(start, next, false, !enclosed && sectioned(next) ? incoming : undefined));
      }
    }
    for (const previous of old) if (!used.has(previous) && previous.opacity > 0.001) {
      const enclosed = !!cutaway && previous.key.endsWith('/interior');
      const end = { ...previous, opacity: enclosed ? 1 : 0 };
      tweens.push(prepare(previous, end, true, previous.section || (!enclosed && sectioned(previous) ? outgoing : undefined)));
    }
    this.tweens = tweens;
    this.states = tweens.map((t) => t.current);
    this.complete = false;
    this.rebuildBatches();
    this.update(0);
  }

  /** During a direct drag only added/removed parts fade; all matched geometry stays under input. */
  advanceDirect(now: number): boolean {
    let running = false, finished = false;
    for (const state of this.states) if (state.directFade) {
      const fade = state.directFade, t = clamp((now - fade.start) / 350);
      const eased = 1 - Math.pow(1 - t, 3);
      state.opacity = lerp(fade.from, fade.to, eased);
      if (t >= 1) { state.directFade = undefined; finished = true; }
      else running = true;
    }
    if (finished) {
      this.states = this.states.filter((s) => s.opacity > 0.001 || !!s.directFade);
      this.tweens = this.states.map((current) => ({
        current, from: { ...current, opacity: current.opacity },
        to: { ...current, opacity: current.directFade?.to ?? current.opacity }, leaving: current.directFade?.to === 0,
      }));
      this.rebuildBatches();
    }
    if (finished || running) this.upload();
    return running;
  }

  /** Update in place, including an interrupted part's current opacity and matrix. */
  update(progress: number): void {
    if (this.complete) return;
    const t = clamp(progress), p = new Vector3(), q = new Quaternion(), v = new Vector3(), scale = new Vector3(1, 1, 1);
    for (const tw of this.tweens) {
      const { current, from, to, rigid } = tw;
      const movement = t;
      current.opacity = lerp(from.opacity, to.opacity, t);
      if (from.ranges === to.ranges) continue;
      if (rigid) {
        p.copy(rigid.a).lerp(rigid.b, movement); q.copy(rigid.qa).slerp(rigid.qb, movement);
        current.matrix.compose(p, q, scale);
      }
      current.ranges.forEach((r, ri) => {
        const a = from.ranges[ri], b = to.ranges[ri];
        for (let i = 0; i < r.pos.length; i += 3) {
          if (rigid) {
            const x = rigid.localA[ri], y = rigid.localB[ri];
            v.set(lerp(x[i], y[i], movement), lerp(x[i + 1], y[i + 1], movement), lerp(x[i + 2], y[i + 2], movement)).applyMatrix4(current.matrix).toArray(r.pos, i);
          } else {
            r.pos[i] = lerp(a.pos[i], b.pos[i], movement); r.pos[i + 1] = lerp(a.pos[i + 1], b.pos[i + 1], movement); r.pos[i + 2] = lerp(a.pos[i + 2], b.pos[i + 2], movement);
          }
          v.set(lerp(a.nor[i], b.nor[i], movement), lerp(a.nor[i + 1], b.nor[i + 1], movement), lerp(a.nor[i + 2], b.nor[i + 2], movement)).normalize().toArray(r.nor, i);
        }
        for (let i = 0; i < r.uv.length; i++) r.uv[i] = lerp(a.uv[i], b.uv[i], movement);
        if (r.wipe && a.wipe && b.wipe) for (let i = 0; i < r.wipe.length; i++) r.wipe[i] = lerp(a.wipe[i], b.wipe[i], movement);
      });
    }
    this.upload();
    if (t >= 1) {
      this.states = this.tweens.filter((tw) => !tw.leaving).map((tw) => tw.current);
      for (const state of this.states) {
        state.section = undefined;
        for (const r of state.ranges) r.wipe = undefined;
      }
      this.complete = true;
      // Promote finished translucent batches back to opaque material batches.
      for (const tween of this.tweens) {
        tween.from = tween.to = tween.current;
        tween.rigid = undefined;
      }
      if (this.batches.some((batch) => batch.fade) || this.tweens.some((t) => t.leaving)) {
        this.tweens = this.states.map((current) => ({ current, from: current, to: current, leaving: false }));
        this.rebuildBatches();
        this.upload();
      }
    }
  }

  private upload(): void {
    for (const batch of this.batches) {
      for (const piece of batch.pieces) {
        const s = piece.tween.current, r = s.ranges[piece.range], v0 = piece.vertex;
        batch.pos.set(r.pos, v0 * 3); batch.nor.set(r.nor, v0 * 3); batch.uv.set(r.uv, v0 * 2);
        if (batch.color) for (let i = 0; i < r.pos.length / 3; i++) batch.color[(v0 + i) * 4 + 3] = s.opacity;
        if (r.wipe && batch.wipeCoord && batch.wipeCoverage) {
          batch.wipeCoord.set(r.wipe, v0);
          batch.wipeCoverage.fill(s.opacity, v0, v0 + r.wipe.length);
        }
      }
      for (const name of ['position', 'normal', 'uv', ...(batch.color ? ['color'] : [])]) batch.geometry.getAttribute(name).needsUpdate = true;
      if (batch.wipe) {
        batch.geometry.getAttribute('roofWipeCoord').needsUpdate = true;
        batch.geometry.getAttribute('roofWipeCoverage').needsUpdate = true;
      }
    }
  }

  /** Copy updated finish/daylight properties into temporary fade materials. */
  syncMaterials(): void {
    for (const b of this.batches) if (b.fade) {
      const source = this.getMaterial(b.key.slice(0, -2)), target = b.material;
      target.opacity = source.opacity;
      if ((source instanceof MeshLambertMaterial || source instanceof MeshStandardMaterial)
        && (target instanceof MeshLambertMaterial || target instanceof MeshStandardMaterial)) {
        target.color.copy(source.color); target.emissive.copy(source.emissive); target.emissiveIntensity = source.emissiveIntensity;
        if (!!target.map !== !!source.map) target.needsUpdate = true;
        target.map = source.map;
        if (source instanceof MeshStandardMaterial && target instanceof MeshStandardMaterial) {
          target.roughness = source.roughness; target.metalness = source.metalness;
        }
      }
    }
  }

  private clearBatches(): void {
    for (const b of this.batches) {
      this.world.remove(b.mesh); b.geometry.dispose();
      if (b.fade) b.material.dispose();
      b.depth?.dispose();
    }
    this.batches = [];
  }

  private rebuildBatches(): void {
    this.clearBatches();
    const groups = new Map<string, { key: string; fade: boolean; wipe: boolean; pieces: Batch['pieces']; vertices: number; indices: number[] }>();
    for (const tw of this.tweens) tw.current.ranges.forEach((r, range) => {
      const fade = tw.from.opacity < 0.999 || tw.to.opacity < 0.999;
      const wipe = fade && !!r.wipe && !!tw.current.section;
      const id = `${r.bucket}|${wipe ? 'wipe' : fade ? 'fade' : 'solid'}`;
      let group = groups.get(id);
      if (!group) groups.set(id, (group = { key: r.bucket, fade, wipe, pieces: [], vertices: 0, indices: [] }));
      const vertex = group.vertices;
      group.pieces.push({ tween: tw, range, vertex });
      group.vertices += r.pos.length / 3;
      for (const i of r.index) group.indices.push(vertex + i);
    });
    for (const group of groups.values()) {
      const geometry = new BufferGeometry();
      const pos = new Float32Array(group.vertices * 3), nor = new Float32Array(group.vertices * 3), uv = new Float32Array(group.vertices * 2);
      const color = group.fade && !group.wipe ? new Float32Array(group.vertices * 4).fill(1) : null;
      const wipeCoord = group.wipe ? new Float32Array(group.vertices) : null;
      const wipeCoverage = group.wipe ? new Float32Array(group.vertices) : null;
      geometry.setAttribute('position', new BufferAttribute(pos, 3));
      geometry.setAttribute('normal', new BufferAttribute(nor, 3));
      geometry.setAttribute('uv', new BufferAttribute(uv, 2));
      if (color) geometry.setAttribute('color', new BufferAttribute(color, 4));
      if (wipeCoord && wipeCoverage) {
        geometry.setAttribute('roofWipeCoord', new BufferAttribute(wipeCoord, 1));
        geometry.setAttribute('roofWipeCoverage', new BufferAttribute(wipeCoverage, 1));
      }
      geometry.setIndex(new BufferAttribute(group.vertices > 65535 ? new Uint32Array(group.indices) : new Uint16Array(group.indices), 1));
      const base = this.getMaterial(group.key.slice(0, -2));
      const material = group.fade ? base.clone() : base;
      if (group.fade) {
        material.transparent = group.wipe ? base.transparent : true;
        material.depthWrite = group.wipe ? base.depthWrite : false;
        material.vertexColors = !group.wipe;
        this.prepareFade?.(material, base);
        if (group.wipe) installRoofWipe(material);
      }
      const mesh = new Mesh(geometry, material);
      mesh.castShadow = group.key.endsWith('1'); mesh.receiveShadow = true;
      let depth: MeshDepthMaterial | null = null;
      if (group.fade && mesh.castShadow) {
        // Shadow maps cannot blend transparent depths. Stable light-space coverage dithering
        // lets PCF filter the departing/arriving shadow instead of switching it in one frame.
        depth = group.wipe ? roofWipeDepth() : fadeDepth();
        mesh.customDepthMaterial = depth;
      }
      mesh.frustumCulled = false; mesh.matrixAutoUpdate = false;
      this.world.add(mesh);
      this.batches.push({ key: group.key, mesh, geometry, material, depth, fade: group.fade, wipe: group.wipe, pos, nor, uv, color, wipeCoord, wipeCoverage, pieces: group.pieces });
    }
  }

  dispose(): void {
    this.clearBatches();
    if (this.warmup) {
      this.detachWarmup(); this.warmup.geometry.dispose();
      for (const material of this.warmup.fades) material.dispose();
      for (const material of this.warmup.depths) material.dispose();
      this.warmup = null;
    }
    this.states = []; this.tweens = [];
  }
}
