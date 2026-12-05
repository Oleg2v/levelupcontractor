/**
 * Transitions the Builder's named parts while retaining its material batching. Matched parts
 * interpolate their vertices. Changing topology is revealed by a plane shared with the
 * shadow pass. Its sampled coverage and vertices survive an interrupted transition.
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
  index: Uint16Array | Uint32Array;
  vertexStart: number;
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
  storyFloor?: number;
  band?: { lo: number; hi: number };
}
interface Tween {
  current: Shape;
  from: Shape;
  to: Shape;
  leaving: boolean;
  sectionAtEnd?: Section;
  rigid?: { a: Vector3; b: Vector3; qa: Quaternion; qb: Quaternion; localA: Float32Array[]; localB: Float32Array[] };
}
interface Batch {
  key: string;
  mesh: Mesh;
  geometry: BufferGeometry;
  material: Material;
  depth: MeshDepthMaterial | null;
  wipe: boolean;
  pos: Float32Array;
  nor: Float32Array;
  uv: Float32Array;

  wipeCoord: Float32Array | null;
  wipeCoverage: Float32Array | null;
  pieces: { tween: Tween; range: number; vertex: number }[];
}

const copyRange = (r: Range): Range => ({ ...r, pos: r.pos.slice(), nor: r.nor.slice(), uv: r.uv.slice(), wipe: r.wipe?.slice() });
const copyShape = (s: Shape): Shape => ({ ...s, matrix: s.matrix.clone(), ranges: s.ranges.map(copyRange), directFade: s.directFade && { ...s.directFade } });
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp = (v: number) => Math.max(0, Math.min(1, v));
const roof = (key: string) => key.split('/').some((part) => part.startsWith('roof-'));
interface Section { lo: number; hi: number; reverse: boolean; vertical?: boolean; axis?: 'x' | 'z' }
const alongSection = (x: number, y: number, z: number, vertical = false, axis?: Section['axis']) => axis === 'x' ? x : axis === 'z' ? z : x + (vertical ? 0 : 1.4 * y) + 0.06 * z;

/** One plane cuts the old envelope and reveals the rooms on its other side. Ranges are
 * shared across components so the roof, fascia, walls and glass stay physically connected. */
function sectionBounds(shapes: Shape[], vertical = false): Omit<Section, 'reverse'> {
  let lo = Infinity, hi = -Infinity;
  for (const shape of shapes) if (vertical || ((shape.key.startsWith('home/') || shape.key.startsWith('unit-')) && (shape.key.endsWith('/slab') || roof(shape.key)))) {
    for (const r of shape.ranges) for (let i = 0; i < r.pos.length; i += 3) {
      const d = alongSection(r.pos[i], r.pos[i + 1], r.pos[i + 2], vertical);
      lo = Math.min(lo, d); hi = Math.max(hi, d);
    }
  }
  return Number.isFinite(lo) ? { lo: lo - 0.25, hi: hi + 0.25, vertical } : { lo: -40, hi: 80, vertical };
}

function sectionCoords(shape: Shape, section: Section): void {
  if (shape.section === section) return;
  shape.section = section;
  for (const r of shape.ranges) {
    const coords = r.wipe ||= new Float32Array(r.pos.length / 3);
    for (let i = 0; i < coords.length; i++) {
      const u = clamp((alongSection(r.pos[i * 3], r.pos[i * 3 + 1], r.pos[i * 3 + 2], section.vertical, section.axis) - section.lo) / (section.hi - section.lo));
      coords[i] = section.reverse ? 1 - u : u;
    }
  }
}

/** A whole extra unit enters or leaves behind one vertical plane, so its roof remains on
 * its walls. Reuse the sampled section when a visitor reverses a partially revealed unit. */
function siteComponent(key: string): string | undefined {
  if (key.startsWith('unit-')) return key.slice(0, key.indexOf('/'));
  if (key.startsWith('site/existing-house/')) return 'site/existing-house';
  if (key.startsWith('lot/') || key.startsWith('site/')) return key;
}

/** The same home may move from its single-building coordinates to its position on a lot.
 * Its unmatched windows, wall sections and upper levels travel with its ground-floor slab. */
interface FloorFrame { x: number; z: number; w: number; d: number; eave: number }
function buildingKey(key: string): string | undefined {
  if (key.startsWith('site/existing-house/')) return 'site/existing-house';
  if (key.startsWith('home/') || key.startsWith('unit-')) return key.slice(0, key.indexOf('/'));
}
function floorFrames(shapes: Shape[]): Map<string, FloorFrame> {
  const frames = new Map<string, FloorFrame>();
  for (const shape of shapes) {
    if (!(shape.key === 'site/existing-house/slab' || /\/floor-0-[^/]+\/slab$/.test(shape.key))) continue;
    const key = buildingKey(shape.key);
    if (!key || frames.has(key)) continue;
    let x = Infinity, z = Infinity, right = -Infinity, back = -Infinity;
    for (const r of shape.ranges) for (let i = 0; i < r.pos.length; i += 3) {
      x = Math.min(x, r.pos[i]); right = Math.max(right, r.pos[i]);
      z = Math.min(z, r.pos[i + 2]); back = Math.max(back, r.pos[i + 2]);
    }
    if (right > x && back > z) frames.set(key, { x, z, w: right - x, d: back - z, eave: 0 });
  }
  for (const shape of shapes) {
    if (!shape.key.endsWith('/wall-s/corner-start')) continue;
    const frame = frames.get(buildingKey(shape.key) || '');
    if (frame) for (const r of shape.ranges) for (let i = 1; i < r.pos.length; i += 3) frame.eave = Math.max(frame.eave, r.pos[i]);
  }
  return frames;
}

function floorSection(frame: FloorFrame, reverse: boolean): Section {
  const lo = alongSection(frame.x, 0, frame.z, true);
  const hi = alongSection(frame.x + frame.w, 0, frame.z + frame.d, true);
  return { lo: lo - 2, hi: hi + 2, vertical: true, reverse };
}

interface Jamb { key: string; at: number; width: number }
interface Elevation { face: string; axis: 'x' | 'z'; side: string; jambs: Jamb[]; lo: number; hi: number; projection?: { frame: FloorFrame; peer?: Elevation; at: (p: number) => number } }
function elevations(shapes: Shape[]): Map<string, Elevation> {
  const result = new Map<string, Elevation>();
  for (const shape of shapes) {
    const match = /^(.*\/elevation-([nsew])):[^/]*\/(.*)$/.exec(shape.key);
    if (!match) continue;
    const [, face, side, component] = match, id = shape.key.slice(0, -component.length - 1);
    let e = result.get(id);
    if (!e) { e = { face, side, axis: 'ns'.includes(side) ? 'x' : 'z', jambs: [], lo: Infinity, hi: -Infinity }; result.set(id, e); }
    if (component.endsWith('/after-start') || component.endsWith('/before-end')) {
      const axis = e.axis === 'x' ? 0 : 2;
      for (const r of shape.ranges) for (let i = axis; i < r.pos.length; i += 3) { e.lo = Math.min(e.lo, r.pos[i]); e.hi = Math.max(e.hi, r.pos[i]); }
    }
    const opening = /-([nsew])-(?:window|slider|door|garage)-([\d.]+)-/.exec(component);
    if (opening) e.jambs.push({ key: component, at: shape.matrix.elements[e.axis === 'x' ? 12 : 14], width: Number(opening[2]) });
  }
  return result;
}
function elevationFor(shape: Shape, lookup: Map<string, Elevation>): Elevation | undefined {
  const start = shape.key.indexOf('/elevation-');
  if (start >= 0) return lookup.get(shape.key.slice(0, shape.key.indexOf('/', start + 1)));
}
function elevationSection(e: Elevation, frame: FloorFrame, reverse: boolean): Section {
  const lo = frame[e.axis], span = e.axis === 'x' ? frame.w : frame.d;
  return { axis: e.axis, lo: lo - .25, hi: lo + span + .25, reverse };
}

/** Each solid pier stretches between two jambs. A window and both edges of its
 * opening translate together, including while a neighboring window is replaced. */
function jambProjection(e: Elevation, to: Elevation | undefined, a: FloorFrame, b: FloorFrame) {
  if (e.projection?.frame === b && e.projection.peer === to) return e.projection.at;
  const axis = e.axis, span = axis === 'x' ? 'w' : 'd';
  const lo = Number.isFinite(e.lo) ? e.lo : a[axis], hi = Number.isFinite(e.hi) ? e.hi : a[axis] + a[span];
  const start = lo + b[axis] - a[axis], end = hi + b[axis] + b[span] - a[axis] - a[span];
  const ordered = [...e.jambs].sort((a, b) => a.at - b.at);
  const glazing = ordered.reduce((sum, j) => sum + j.width, 0);
  const gap = Math.max(0, Math.min(.4, (end - start - glazing) / (ordered.length + 1),
    ...ordered.map((j, i) => j.at - j.width / 2 - (i ? ordered[i - 1].at + ordered[i - 1].width / 2 : lo)),
    hi - (ordered.length ? ordered[ordered.length - 1].at + ordered[ordered.length - 1].width / 2 : lo)));
  // Remove the rigid widths and narrowest piers from the coordinate line. In
  // these coordinates, any nondecreasing set of anchors is a buildable facade.
  let fixed = gap;
  const bays = ordered.map((jamb) => {
    const offset = fixed + jamb.width / 2;
    fixed += jamb.width + gap;
    return { jamb, offset, x: jamb.at - lo - offset, dest: to?.jambs.find((j) => j.key === jamb.key)?.at };
  });
  const pins = [{ i: -1, x: 0, y: 0 }, { i: bays.length, x: Math.max(0, hi - lo - fixed), y: Math.max(0, end - start - fixed) }];
  const priority = (key: string) => key.startsWith('opening-living-front-0-') ? 0 : key.includes('-door-') ? 1 : 2;
  const shared = bays.map((bay, i) => ({ ...bay, i })).filter((bay) => bay.dest !== undefined);
  for (const bay of [...shared].sort((a, b) => priority(a.jamb.key) - priority(b.jamb.key))) {
    // A room moved past a neighbor: exchange its aperture at the new location
    // instead of dragging two panes through each other and across the entry.
    if (shared.some((j) => (j.i - bay.i) * (j.dest! - bay.dest!) < 0)) continue;
    const k = pins.findIndex((p) => p.i > bay.i);
    pins.splice(k, 0, { i: bay.i, x: bay.x, y: Math.max(pins[k - 1].y, Math.min(pins[k].y, bay.dest! - start - bay.offset)) });
  }
  const knots = [[lo, start]];
  for (const [i, bay] of bays.entries()) {
    const k = pins.findIndex((p) => p.i >= i), left = pins[k - 1], right = pins[k];
    const solid = right.i === i ? right.y : lerp(left.y, right.y, clamp((bay.x - left.x) / Math.max(.00001, right.x - left.x)));
    const dest = start + bay.offset + solid;
    for (const offset of [-bay.jamb.width / 2, bay.jamb.width / 2]) knots.push([bay.jamb.at + offset, dest + offset]);
  }
  knots.push([hi, end]);
  const at = (p: number) => {
    let i = 1;
    while (i < knots.length - 1 && knots[i][0] < p) i++;
    const [x, y] = knots[i - 1], [x1, y1] = knots[i];
    return lerp(y, y1, (p - x) / Math.max(.00001, x1 - x));
  };
  e.projection = { frame: b, peer: to, at };
  return at;
}

/** Extend each face's original UV projection to its intermediate footprint, so a tile
 * keeps its size while a wall pier moves with an opening that is being replaced. */
function projectUVs(source: Range, mapped: Range): void {
  const ab = new Vector3(), ac = new Vector3(), delta = new Vector3(), origin = new Vector3();
  const index = source.index, uv = source.uv;
  for (let i = 0; i < index.length; i += 3) {
    const a = index[i] - source.vertexStart, b = index[i + 1] - source.vertexStart, c = index[i + 2] - source.vertexStart;
    origin.fromArray(source.pos, a * 3);
    ab.fromArray(source.pos, b * 3).sub(origin); ac.fromArray(source.pos, c * 3).sub(origin);
    const bb = ab.lengthSq(), bc = ab.dot(ac), cc = ac.lengthSq(), determinant = bb * cc - bc * bc;
    if (determinant < 1e-12) continue;
    for (let j = i; j < i + 3; j++) {
      const k = index[j] - source.vertexStart, p = 3 * k;
      delta.set(mapped.pos[p] - source.pos[p], mapped.pos[p + 1] - source.pos[p + 1], mapped.pos[p + 2] - source.pos[p + 2]);
      const db = delta.dot(ab), dc = delta.dot(ac);
      const x = (cc * db - bc * dc) / determinant, y = (bb * dc - bc * db) / determinant;
      for (let axis = 0; axis < 2; axis++) {
        const start = uv[2 * a + axis];
        mapped.uv[2 * k + axis] = uv[2 * k + axis] + x * (uv[2 * b + axis] - start) + y * (uv[2 * c + axis] - start);
      }
    }
  }
}

function followFloor(shape: Shape, a?: FloorFrame, b?: FloorFrame, e?: Elevation, destination?: Elevation): Shape {
  // A bedroom change can rearrange every opening inside an identical footprint.
  // Its donor elevation still needs to meet the persistent sashes and entry.
  if (!a || !b || ((!e || !destination) && a.x === b.x && a.z === b.z && a.w === b.w && a.d === b.d && a.eave === b.eave)) return { ...shape };
  const sx = b.w / a.w, sz = b.d / a.d;
  const projectX = e?.axis === 'x' ? jambProjection(e, destination, a, b)
    : (x: number) => e ? x + b.x - a.x + (e.side === 'e' ? b.w - a.w : 0) : b.x + (x - a.x) * sx;
  const projectZ = e?.axis === 'z' ? jambProjection(e, destination, a, b)
    : (z: number) => e ? z + b.z - a.z + (e.side === 's' ? b.d - a.d : 0) : b.z + (z - a.z) * sz;
  const isRoof = roof(shape.key);
  const projectY = (y: number) => {
    if (!a.eave || !b.eave) return y;
    if (isRoof || /\/floor-[1-9]/.test(shape.key)) return y + b.eave - a.eave;
    return a.eave > b.eave ? Math.min(y, b.eave) : y;
  };
  const mapped = copyShape(shape);
  const origin = shape.matrix.elements;
  if (shape.kind === 'rigid' || shape.key.includes('/interior/fixture-')) {
    // Move the jamb's anchor with the facade. Scaling its vertices with the footprint
    // changes the width of the glazing, especially on the way to a two-home lot.
    const dx = projectX(origin[12]) - origin[12], dz = projectZ(origin[14]) - origin[14];
    const dy = isRoof || /\/floor-[1-9]/.test(shape.key) ? b.eave - a.eave : 0;
    mapped.matrix.elements[12] += dx; mapped.matrix.elements[13] += dy; mapped.matrix.elements[14] += dz;
    for (const r of mapped.ranges) for (let i = 0; i < r.pos.length; i += 3) {
      r.pos[i] += dx; r.pos[i + 1] += dy; r.pos[i + 2] += dz;
    }
    return mapped;
  }
  mapped.matrix.elements[12] = projectX(mapped.matrix.elements[12]);
  mapped.matrix.elements[13] = projectY(mapped.matrix.elements[13]);
  mapped.matrix.elements[14] = projectZ(mapped.matrix.elements[14]);
  for (const r of mapped.ranges) for (let i = 0; i < r.pos.length; i += 3) {
    r.pos[i] = projectX(r.pos[i]);
    r.pos[i + 1] = projectY(r.pos[i + 1]);
    r.pos[i + 2] = projectZ(r.pos[i + 2]);
  }
  mapped.ranges.forEach((r, i) => projectUVs(shape.ranges[i], r));
  return mapped;
}

/** The new upper floor grows out of the lower eave, at the same height as the rising roof. */
function changesStory(shape: Shape, tall?: FloorFrame, low?: FloorFrame): boolean {
  return !!tall && !!low?.eave && tall.eave > low.eave + .01 && /\/floor-[1-9]/.test(shape.key);
}

/** A new partition rises on its own footprint. Its furnishings emerge from the same
 * floor, so an edit never takes a horizontal slice through a neighboring bed or table. */
function atInteriorFloor(shape: Shape, floor: number, clearance: number): Shape {
  const flat = copyShape(shape);
  const fixture = shape.key.includes('/interior/fixture-');
  // Every sub-piece uses its assembly's pivot. Lower the whole fixture past the
  // opaque floor, preserving the headboard, mattress and pillow dimensions.
  const dy = floor - clearance - shape.matrix.elements[13];
  if (fixture) flat.matrix.elements[13] += dy;
  for (const range of flat.ranges) for (let i = 1; i < range.pos.length; i += 3) {
    range.pos[i] = fixture ? range.pos[i] + dy : floor - .05;
  }
  return flat;
}
function wholeUnitSections(previous: Shape[], next: Shape[]): Map<string, Section> {
  const groups = (shapes: Shape[]) => {
    const byUnit = new Map<string, Shape[]>();
    for (const shape of shapes) {
      const unit = siteComponent(shape.key);
      if (!unit) continue;
      const group = byUnit.get(unit);
      if (group) group.push(shape); else byUnit.set(unit, [shape]);
    }
    return byUnit;
  };
  const before = groups(previous), after = groups(next), sections = new Map<string, Section>();
  for (const [unit, shapes] of before) if (!after.has(unit)) {
    sections.set(unit, shapes.find((s) => s.section?.vertical)?.section || { ...sectionBounds(shapes, true), reverse: false });
  }
  for (const [unit, shapes] of after) if (!before.has(unit)) sections.set(unit, { ...sectionBounds(shapes, true), reverse: false });
  return sections;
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
    const index = (g.index.array as Uint16Array | Uint32Array).subarray(r.indexStart, r.indexStart + r.indexCount);
    return { bucket: r.bucket, pos, nor, uv: tex, index, vertexStart: r.vertexStart };
  };
  const shapes: Shape[] = [];
  for (const p of snapshot.parts.values()) if (p.ranges.length) {
    const key = p.key.replace(/\/roof-(?:gable|shed|flat)\/(panel-|infill-)/, '/roof-shell/$1');
    const shape: Shape = { key, kind: p.kind, signature: p.signature, matrix: new Matrix4().fromArray(p.matrix), ranges: p.ranges.map(read), opacity: 1 };
    shapes.push(shape);
  }
  for (const p of parts) p.geometry.dispose();
  return shapes;
}

/** Sample both roof pitches from the displayed decks, including a half-finished edit.
 * Accessories keep contact with those surfaces when the next roof has a different pitch. */
function roofProfiles(shapes: Shape[]) {
  const profiles = new Map<string, { back?: (z: number) => number; front?: (z: number) => number; ridge: number }>();
  for (const s of shapes) {
    const side = /^(.*)\/roof-shell\/panel-(-?1)-2$/.exec(s.key);
    if (!side) continue;
    const p = s.ranges[0].pos;
    let lo = 0, hi = 0;
    for (let i = 3; i < p.length; i += 3) {
      if (p[i + 2] < p[lo + 2]) lo = i;
      if (p[i + 2] > p[hi + 2]) hi = i;
    }
    const z0 = p[lo + 2], z1 = p[hi + 2], y0 = p[lo + 1], slope = (p[hi + 1] - y0) / Math.max(.001, z1 - z0);
    let profile = profiles.get(side[1]);
    if (!profile) profiles.set(side[1], profile = { ridge: z0 });
    const plane = (z: number) => y0 + (z - z0) * slope;
    if (side[2] === '1') { profile.front = plane; profile.ridge = z0; }
    else profile.back = plane;
  }
  return profiles;
}

function followRoof(shape: Shape, from: ReturnType<typeof roofProfiles>, to: ReturnType<typeof roofProfiles>, eave?: number): Shape {
  const key = /^(.*)\/roof-(?:gable|shed|flat)(?:\/|$)/.exec(shape.key)?.[1];
  const a = key && from.get(key), b = key && to.get(key);
  if (!a || !b || !a.front || !a.back || !b.front || !b.back || !eave) return shape;
  const delta = (z: number) => (z < b.ridge ? b.back! : b.front!)(z) - (z < a.ridge ? a.back! : a.front!)(z);
  if ([a.ridge, a.ridge - 10, a.ridge + 10].every((z) => Math.abs(delta(z)) < .001)) return shape;
  const mapped = copyShape(shape);
  if (shape.kind === 'rigid') {
    const center = new Vector3().setFromMatrixPosition(shape.matrix), z = center.z;
    const before = z < a.ridge ? a.back : a.front, after = z < b.ridge ? b.back : b.front;
    const angle = Math.atan(before(z + 1) - before(z)) - Math.atan(after(z + 1) - after(z));
    const transform = new Matrix4().makeTranslation(center.x, center.y + delta(z), z)
      .multiply(new Matrix4().makeRotationX(angle)).multiply(new Matrix4().makeTranslation(-center.x, -center.y, -z));
    mapped.matrix.premultiply(transform);
    const point = new Vector3();
    for (const r of mapped.ranges) for (let i = 0; i < r.pos.length; i += 3) {
      point.fromArray(r.pos, i).applyMatrix4(transform).toArray(r.pos, i);
      point.fromArray(r.nor, i).transformDirection(transform).toArray(r.nor, i);
    }
    return mapped;
  }
  // Downspout feet remain on the ground. The upper fitting follows its eave.
  for (const r of mapped.ranges) for (let i = 0; i < r.pos.length; i += 3) {
    r.pos[i + 1] += delta(r.pos[i + 2]) * clamp(r.pos[i + 1] / eave);
  }
  return mapped;
}

/** Membrane and shingle batches retain their own material while their physical
 * deck faces follow exactly the same interpolated vertices. */
function followPanel(shape: Shape, peer?: Shape): Shape {
  if (!peer || !shape.key.includes('/roof-shell/panel-')) return shape;
  const mapped = copyShape(shape);
  mapped.ranges.forEach((r, i) => { const p = peer.ranges[i]; r.pos.set(p.pos); r.nor.set(p.nor); r.uv.set(p.uv); });
  return mapped;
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
  if (section) {
    // On interruption the clipped edge is already attached to these corresponding vertices.
    // Carry it to their new positions even when the entire footprint changes coordinates.
    sectionCoords(from, section);
    to.section = section;
    to.ranges.forEach((range, i) => { range.wipe = from.ranges[i].wipe; });
  }
  const fixed = from.ranges === to.ranges;
  const current = fixed ? { ...from } : copyShape(from), tween: Tween = { current, from, to, leaving };
  if (!fixed && from.kind === 'rigid') {
    const a = new Vector3(), b = new Vector3(), qa = new Quaternion(), qb = new Quaternion(), scale = new Vector3();
    from.matrix.decompose(a, qa, scale); to.matrix.decompose(b, qb, scale);
    tween.rigid = { a, b, qa, qb, localA: localPositions(from), localB: localPositions(to) };
  }
  return tween;
}

/** A moving edge preserves the solid surface and its depth, including on interior cutaways. */
function installRoofWipe(material: Material): void {
  const previous = material.onBeforeCompile, previousKey = material.customProgramCacheKey();
  material.onBeforeCompile = (shader, renderer) => {
    previous.call(material, shader, renderer);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float roofWipeCoord; attribute float roofWipeCoverage; varying float vRoofWipeCoord; varying float vRoofWipeCoverage;')
      .replace('#include <begin_vertex>', 'vRoofWipeCoord = roofWipeCoord; vRoofWipeCoverage = roofWipeCoverage;\n#include <begin_vertex>');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vRoofWipeCoord; varying float vRoofWipeCoverage;')
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (vRoofWipeCoverage < 0.0001 || vRoofWipeCoord < 0.0 || vRoofWipeCoord > vRoofWipeCoverage) discard;');
  };
  material.customProgramCacheKey = () => `${previousKey}|studio-roof-wipe-v2`;
  material.needsUpdate = true;
}

function roofWipeDepth(): MeshDepthMaterial {
  const depth = new MeshDepthMaterial({ depthPacking: RGBADepthPacking });
  installRoofWipe(depth);
  return depth;
}

/** Keep transition and warmup clones on the same shader features as the material they draw. */
function syncSurface(target: Material, source: Material): void {
  target.opacity = source.opacity;
  target.visible = source.visible;
  if (!(source instanceof MeshLambertMaterial || source instanceof MeshStandardMaterial)
    || !(target instanceof MeshLambertMaterial || target instanceof MeshStandardMaterial)) return;
  target.color.copy(source.color);
  target.emissive.copy(source.emissive);
  target.emissiveIntensity = source.emissiveIntensity;
  if (target.map?.channel !== source.map?.channel) target.needsUpdate = true;
  target.map = source.map;
  if (source instanceof MeshStandardMaterial && target instanceof MeshStandardMaterial) {
    if (target.normalMap?.channel !== source.normalMap?.channel || target.normalMapType !== source.normalMapType) target.needsUpdate = true;
    target.normalMap = source.normalMap;
    target.normalMapType = source.normalMapType;
    target.normalScale.copy(source.normalScale);
    target.roughness = source.roughness;
    target.metalness = source.metalness;
    target.envMapIntensity = source.envMapIntensity;
  }
}

export class GeometryMotion {
  private facadeBands: Shape[][] = [];
  private states: Shape[] = [];
  private tweens: Tween[] = [];
  private batches: Batch[] = [];
  private complete = true;
  private warmup: {
    root: Group; geometry: BufferGeometry; fades: Material[]; depths: MeshDepthMaterial[];
    entries: Map<Material, { opaque: Mesh; wipe: Mesh<BufferGeometry, Material> }>;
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
      // Far outside the view and shadow frusta, yet submitted for compilation.
      const far = 1_000_000;
      geometry.setAttribute('position', new BufferAttribute(new Float32Array([far, far, far, far + 1, far, far, far, far + 1, far]), 3));
      geometry.setAttribute('normal', new BufferAttribute(new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1]), 3));
      geometry.setAttribute('uv', new BufferAttribute(new Float32Array([0, 0, 1, 0, 0, 1]), 2));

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
      const wipeMaterial = base.clone();
      wipeMaterial.vertexColors = false;
      this.prepareFade?.(wipeMaterial, base); installRoofWipe(wipeMaterial);
      warmup.fades.push(wipeMaterial);
      const wipe = new Mesh(warmup.geometry, wipeMaterial);
      wipe.receiveShadow = true; wipe.frustumCulled = false;
      warmup.root.add(wipe);
      warmup.entries.set(base, { opaque, wipe });
    }
    for (const [base, { opaque, wipe }] of warmup.entries) {

      syncSurface(wipe.material, base);
      opaque.castShadow = shadows; wipe.castShadow = shadows;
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
    // A drag can produce hundreds of named parts per frame. Only interrupted wipes can
    // leave multiple candidates for a key; prefer the one that is already most visible.
    const byKey = new Map<string, Shape[]>();
    for (const shape of old) {
      const candidates = byKey.get(shape.key);
      if (candidates) candidates.push(shape);
      else byKey.set(shape.key, [shape]);
    }
    for (const candidates of byKey.values()) if (candidates.length > 1) candidates.sort((a, b) => b.opacity - a.opacity);
    const match = (next: Shape) => byKey.get(next.key)?.find((s) => !used.has(s) && compatible(s, next));
    const getElevations = () => {
      const previous = elevations(old), next = elevations(target);
      return { previous, next, oldByFace: new Map([...previous.values()].map((e) => [e.face, e])), newByFace: new Map([...next.values()].map((e) => [e.face, e])) };
    };
    if (direct) {
      const now = performance.now(), tweens: Tween[] = [];
      // Most slider frames keep the same topology. Preserve the existing GPU buffers and copy
      // just the newly solved coordinates into them, while keeping any running part fades.
      if (this.complete && target.length === old.length) {
        const pairs: [Shape, Shape][] = [];
        for (const next of target) {
          const previous = match(next);
          if (!previous) break;
          used.add(previous); pairs.push([previous, next]);
        }
        if (pairs.length === target.length) {
          for (const [previous, next] of pairs) {
            previous.matrix.copy(next.matrix);
            if (previous.section) next.ranges.forEach((r, i) => { r.wipe = previous.ranges[i].wipe; });
            previous.ranges = next.ranges;
            if (previous.directFade?.to === 0) previous.directFade = { from: previous.opacity, to: 1, start: now };
          }
          this.complete = true;
          this.upload();
          return;
        }
        used.clear();
      }
      const facades = getElevations(), oldFrames = floorFrames(old), newFrames = floorFrames(target);
      const fadeTo = (shape: Shape, goal: number, previous?: Shape) => {
        const existing = previous?.directFade;
        shape.directFade = existing?.to === goal ? { ...existing } : Math.abs(shape.opacity - goal) > 0.001
          ? { from: shape.opacity, to: goal, start: now } : undefined;
        const from = { ...shape, opacity: shape.opacity }, to = { ...shape, opacity: goal };
        const e = elevationFor(shape, goal ? facades.next : facades.previous);
        const frame = newFrames.get(buildingKey(shape.key) || '');
        if (shape.directFade && e && frame) sectionCoords(shape, elevationSection(e, frame, previous?.section?.reverse ?? !goal));
        else if (shape.directFade && !shape.section) sectionCoords(shape, { ...sectionBounds([shape], true), reverse: false });
        tweens.push({ current: shape, from, to, leaving: goal === 0 });
      };
      for (const next of target) {
        if (next.key === '__unscoped__') {
          // Fallback geometry has no reliable identities. Replace it directly rather than
          // accumulating a new translucent copy on every slider input.
          for (const previous of old) if (previous.key === next.key) used.add(previous);
          next.opacity = 1; fadeTo(next, 1); continue;
        }
        const previous = match(next);
        if (previous) {
          used.add(previous); next.opacity = previous.opacity; next.band = previous.band;
          if (previous.section) sectionCoords(next, previous.section);
        }
        else next.opacity = 0;
        fadeTo(next, 1, previous);
      }
      for (const previous of old) if (!used.has(previous) && previous.opacity > 0.001) {
        const key = buildingKey(previous.key) || '';
        const e = elevationFor(previous, facades.previous);
        const leaving = followFloor(previous, oldFrames.get(key), newFrames.get(key), e, e && facades.newByFace.get(e.face));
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
    const units = wholeUnitSections(old, target);
    const oldFrames = floorFrames(old), newFrames = floorFrames(target);
    const previousRoof = roofProfiles(old), nextRoof = roofProfiles(target);
    const panels = new Map(target.filter(s => s.key.includes('/roof-shell/panel-')).map(s => [s.key, s]));
    const facades = getElevations();
    const floorY = new Map<string, number>();
    const fixtureTop = new Map<string, number>();
    const floorKey = (s: Shape) => s.key.slice(0, s.key.indexOf('/interior/') + '/interior'.length);
    for (const s of [...old, ...target]) if (s.key.endsWith('/interior') && s.ranges.length) {
      const pos = s.ranges[0].pos;
      let base = Infinity;
      for (let i = 1; i < pos.length; i += 3) base = Math.min(base, pos[i]);
      floorY.set(s.key, base);
    } else if (s.key.includes('/interior/fixture-')) {
      const key = floorKey(s);
      let top = fixtureTop.get(key) ?? -Infinity;
      for (const r of s.ranges) for (let i = 1; i < r.pos.length; i += 3) top = Math.max(top, r.pos[i]);
      fixtureTop.set(key, top);
    }
    const lower = (s: Shape) => {
      const key = floorKey(s), y = floorY.get(key) ?? s.matrix.elements[13];
      return atInteriorFloor(s, y, (fixtureTop.get(key) ?? y) - y + .06);
    };
    // Surrounding street and landscaping can change with a view, but lie outside its envelope.
    const sectioned = (shape: Shape) => roof(shape.key) || (!!cutaway && (shape.key.startsWith('home/') || shape.key.startsWith('unit-') || shape.key === 'site/porch-canopy'));
    const sectionFor = (shape: Shape, frame: FloorFrame | undefined, leaving: boolean) => {
      const unit = units.get(siteComponent(shape.key) || '');
      if (unit) return unit;
      if (cutaway && sectioned(shape)) return leaving ? outgoing : incoming;
      if (/\/(skylight|solar)-[^/]+$/.test(shape.key)) return { ...sectionBounds([shape], true), reverse: leaving };
      if (frame) return floorSection(frame, leaving);
      return { ...sectionBounds([shape], true), reverse: leaving };
    };
    for (const next of target) {
      const previous = match(next);
      if (previous) {
        used.add(previous);
        const tw = prepare(previous, next, false, previous.section);
        const e = elevationFor(next, facades.next), frame = newFrames.get(buildingKey(next.key) || '');
        if (previous.section?.axis && e && frame) tw.sectionAtEnd = elevationSection(e, frame, previous.section.reverse);
        tweens.push(tw);
      }
      else {
        // Furnish the closed rooms before the cut reaches them. Furniture, partitions and
        // finished floors must already be solid behind the moving envelope.
        const interior = next.key.includes('/interior/');
        const enclosed = !!cutaway && (next.key.endsWith('/interior') || interior);
        const key = buildingKey(next.key) || '', frame = newFrames.get(key), oldFrame = oldFrames.get(key);
        const e = elevationFor(next, facades.next);
        const peer = e && facades.oldByFace.get(e.face);
        const swapping = !cutaway && peer && e && frame && oldFrame;
        const extruded = !cutaway && changesStory(next, frame, oldFrame);
        if (swapping) sectionCoords(next, elevationSection(e!, frame!, false));
        else if (!enclosed && !extruded && !interior) {
          sectionCoords(next, sectionFor(next, frame, false));
        }
        let start = followFloor(next, frame, oldFrame, e, peer);
        if (frame?.eave === oldFrame?.eave) start = followRoof(start, nextRoof, previousRoof, frame?.eave);
        start = followPanel(start, byKey.get(next.key)?.[0]);
        if (interior && !enclosed && !extruded) start = lower(start);
        if (swapping) sectionCoords(start, elevationSection(e!, oldFrame!, false));
        start.opacity = enclosed || extruded || interior ? 1 : 0;
        const tw = prepare(start, next, false);
        if (extruded) tw.current.storyFloor = oldFrame!.eave;
        if (swapping) tw.sectionAtEnd = next.section;
        tweens.push(tw);
      }
    }
    for (const previous of old) if (!used.has(previous) && previous.opacity > 0.001) {
      const interior = previous.key.includes('/interior/');
      const enclosed = !!cutaway && (previous.key.endsWith('/interior') || interior);
      const key = buildingKey(previous.key) || '', frame = oldFrames.get(key), newFrame = newFrames.get(key);
      const e = elevationFor(previous, facades.previous);
      const peer = e && facades.newByFace.get(e.face);
      const swapping = !cutaway && peer && e && frame && newFrame;
      const extruded = !cutaway && changesStory(previous, frame, newFrame);
      if (swapping && !previous.section) sectionCoords(previous, elevationSection(e!, frame!, true));
      else if (!enclosed && !extruded && !previous.section && !interior) {
        sectionCoords(previous, sectionFor(previous, frame, true));
      }
      let end = followFloor(previous, frame, newFrame, e, peer);
      if (frame?.eave === newFrame?.eave) end = followRoof(end, previousRoof, nextRoof, frame?.eave);
      end = followPanel(end, panels.get(previous.key));
      if (interior && !enclosed && !extruded) end = lower(end);
      end.opacity = enclosed || extruded || interior ? 1 : 0;
      const tw = prepare(previous, end, true);
      if (extruded) tw.current.storyFloor = newFrame!.eave;
      if (swapping && previous.section?.axis) tw.sectionAtEnd = elevationSection(e!, newFrame!, previous.section.reverse);
      tweens.push(tw);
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
      // Give the piers room to expand before exchanging window patterns. A newly
      // introduced sash should not pass through the entry while the bay is still narrow.
      const coverage = tw.sectionAtEnd ? clamp((t - .42) / .56) : t;
      current.opacity = lerp(from.opacity, to.opacity, coverage);
      if (from.ranges === to.ranges) continue;
      if (rigid) {
        p.copy(rigid.a).lerp(rigid.b, movement); q.copy(rigid.qa).slerp(rigid.qb, movement);
        current.matrix.compose(p, q, scale);
      } else if (current.key.includes('/interior/fixture-')) {
        current.matrix.elements[13] = lerp(from.matrix.elements[13], to.matrix.elements[13], movement);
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
      const start = from.section, end = tw.sectionAtEnd;
      if (start && end) sectionCoords(current, { ...end, lo: lerp(start.lo, end.lo, t), hi: lerp(start.hi, end.hi, t) });
    }
    this.upload();
    if (t >= 1) {
      this.states = this.tweens.filter((tw) => !tw.leaving).map((tw) => tw.current);
      for (const state of this.states) {
        state.section = undefined; state.storyFloor = undefined;
        for (const r of state.ranges) r.wipe = undefined;
      }
      this.complete = true;
      // Promote finished translucent batches back to opaque material batches.
      for (const tween of this.tweens) {
        tween.from = tween.to = tween.current;
        tween.rigid = undefined;
      }
      if (this.batches.some((batch) => batch.wipe) || this.tweens.some((t) => t.leaving)) {
        this.tweens = this.states.map((current) => ({ current, from: current, to: current, leaving: false }));
        this.rebuildBatches();
        this.upload();
      }
    }
  }

  private upload(): void {
    for (const variants of this.facadeBands) {
      const sum = variants.reduce((total, s) => total + s.opacity, 0);
      let edge = 0;
      for (const s of variants) {
        s.band!.lo = edge;
        edge += sum ? s.opacity / sum : 0;
        s.band!.hi = edge;
      }
    }
    for (const batch of this.batches) {
      for (const piece of batch.pieces) {
        const s = piece.tween.current, r = s.ranges[piece.range], v0 = piece.vertex;
        batch.pos.set(r.pos, v0 * 3); batch.nor.set(r.nor, v0 * 3); batch.uv.set(r.uv, v0 * 2);

        if (s.storyFloor !== undefined && batch.wipeCoord && batch.wipeCoverage) {
          // Both sashes and the wall around each opening clear the same fixed eave.
          // Use feet relative to the eave as the varying so the cut also holds inside a triangle.
          const count = r.pos.length / 3;
          for (let i = 0; i < count; i++) batch.wipeCoord[v0 + i] = r.pos[i * 3 + 1] - s.storyFloor;
          batch.wipeCoverage.fill(1000, v0, v0 + count);
        } else if (r.wipe && batch.wipeCoord && batch.wipeCoverage) {
          if (s.band) {
            const { lo, hi } = s.band, reverse = s.section?.reverse;
            for (let i = 0; i < r.wipe.length; i++) batch.wipeCoord[v0 + i] = (reverse ? 1 - r.wipe[i] : r.wipe[i]) - lo;
            batch.wipeCoverage.fill(hi - lo, v0, v0 + r.wipe.length);
          } else {
            batch.wipeCoord.set(r.wipe, v0);
            batch.wipeCoverage.fill(s.opacity, v0, v0 + r.wipe.length);
          }
        }
      }
      for (const name of ['position', 'normal', 'uv']) batch.geometry.getAttribute(name).needsUpdate = true;
      if (batch.wipe) {
        batch.geometry.getAttribute('roofWipeCoord').needsUpdate = true;
        batch.geometry.getAttribute('roofWipeCoverage').needsUpdate = true;
      }
    }
  }

  /** Copy updated finish/daylight properties into temporary fade materials. */
  syncMaterials(): void {
    for (const b of this.batches) if (b.wipe) syncSurface(b.material, this.getMaterial(b.key.slice(0, -2)));
  }

  private clearBatches(): void {
    for (const b of this.batches) {
      this.world.remove(b.mesh); b.geometry.dispose();
      if (b.wipe) b.material.dispose();
      b.depth?.dispose();
    }
    this.batches = [];
  }

  private rebuildBatches(): void {
    this.clearBatches();
    // A face can have more than two live opening patterns during a fast scrub.
    // Partition its entire width between the sampled variants; independently fading
    // just their leading edges would expose whatever lies between the second and third.
    const faces = new Map<string, Map<string, Shape[]>>();
    for (const shape of this.states) {
      const match = shape.section?.axis && /^(.*\/elevation-[nsew]):([^/]*)\//.exec(shape.key);
      if (!match) { shape.band = undefined; continue; }
      const [, face, key] = match;
      let variants = faces.get(face);
      if (!variants) faces.set(face, variants = new Map());
      const group = variants.get(key);
      if (group) group.push(shape); else variants.set(key, [shape]);
    }
    this.facadeBands = [];
    for (const variants of faces.values()) {
      if (variants.size < 2) {
        for (const group of variants.values()) for (const s of group) s.band = undefined;
        continue;
      }
      const leaders = [...variants.values()].map((group) => {
        const s = group[0], lo = s.band?.lo ?? (s.opacity < .001 ? -1 : 0), hi = s.band?.hi ?? 1;
        const band = { lo, hi };
        for (const part of group) part.band = band;
        return s;
      });
      leaders.sort((a, b) => a.band!.lo - b.band!.lo || a.band!.hi - b.band!.hi);
      this.facadeBands.push(leaders);
    }
    const groups = new Map<string, { key: string; wipe: boolean; pieces: Batch['pieces']; vertices: number; indices: number[] }>();
    for (const tw of this.tweens) tw.current.ranges.forEach((r, range) => {
      const wipe = tw.current.storyFloor !== undefined || tw.from.opacity < 0.999 || tw.to.opacity < 0.999;
      const id = `${r.bucket}|${wipe ? 'wipe' : 'solid'}`;
      let group = groups.get(id);
      if (!group) groups.set(id, (group = { key: r.bucket, wipe, pieces: [], vertices: 0, indices: [] }));
      const vertex = group.vertices;
      group.pieces.push({ tween: tw, range, vertex });
      group.vertices += r.pos.length / 3;
      for (const i of r.index) group.indices.push(vertex + i - r.vertexStart);
    });
    for (const group of groups.values()) {
      const geometry = new BufferGeometry();
      const pos = new Float32Array(group.vertices * 3), nor = new Float32Array(group.vertices * 3), uv = new Float32Array(group.vertices * 2);

      const wipeCoord = group.wipe ? new Float32Array(group.vertices) : null;
      const wipeCoverage = group.wipe ? new Float32Array(group.vertices) : null;
      geometry.setAttribute('position', new BufferAttribute(pos, 3));
      geometry.setAttribute('normal', new BufferAttribute(nor, 3));
      geometry.setAttribute('uv', new BufferAttribute(uv, 2));

      if (wipeCoord && wipeCoverage) {
        geometry.setAttribute('roofWipeCoord', new BufferAttribute(wipeCoord, 1));
        geometry.setAttribute('roofWipeCoverage', new BufferAttribute(wipeCoverage, 1));
      }
      geometry.setIndex(new BufferAttribute(group.vertices > 65535 ? new Uint32Array(group.indices) : new Uint16Array(group.indices), 1));
      const base = this.getMaterial(group.key.slice(0, -2));
      const material = group.wipe ? base.clone() : base;
      if (group.wipe) {
        this.prepareFade?.(material, base);
        installRoofWipe(material);
      }
      const mesh = new Mesh(geometry, material);
      mesh.castShadow = group.key.endsWith('1'); mesh.receiveShadow = true;
      let depth: MeshDepthMaterial | null = null;
      if (group.wipe) {
        // VSM also draws shadow receivers into its depth pass, including skylight
        // glass that does not cast a conventional shadow.
        depth = roofWipeDepth();
        mesh.customDepthMaterial = depth;
      }
      mesh.frustumCulled = false; mesh.matrixAutoUpdate = false;
      this.world.add(mesh);
      this.batches.push({ key: group.key, mesh, geometry, material, depth, wipe: group.wipe, pos, nor, uv, wipeCoord, wipeCoverage, pieces: group.pieces });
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
