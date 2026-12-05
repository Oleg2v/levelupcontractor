/**
 * ADU Studio: the geometry builder. The model is thousands of boxes; drawn one mesh each (as
 * the original studio did) that is thousands of draw calls and objects per rebuild. Here every
 * box is written straight into one vertex buffer per material, so a whole design is a few dozen
 * draw calls and a rebuild allocates a few dozen buffers.
 *
 * Coordinates are feet. A box is given by its minimum corner and size. UVs are in world feet
 * (one texture tile = `unit` feet).
 */
import {
  BufferAttribute, BufferGeometry, CircleGeometry, CylinderGeometry, ExtrudeGeometry, IcosahedronGeometry,
  Matrix3, Matrix4, Quaternion, Shape, Vector2, Vector3,
} from 'three';

/** One material name, or six for a box: +x, -x, +y, -y, +z, -z. */
export type Mats = string | readonly string[];
export interface BoxOpts { cast?: boolean; unit?: number; faces?: number }
export interface LabelSpec { key: string; text: string; x: number; y: number; z: number; kind: LabelKind }
export type LabelKind = 'adu' | 'house' | 'room' | 'small' | 'lot';
export interface Part { mat: string; cast: boolean; geometry: BufferGeometry }
export interface PackedPart {
  mat: string; cast: boolean; pos: Float32Array; nor: Float32Array; uv: Float32Array; idx: Uint16Array | Uint32Array;
}
export function unpackPart(p: PackedPart): Part {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(p.pos, 3));
  geometry.setAttribute('normal', new BufferAttribute(p.nor, 3));
  geometry.setAttribute('uv', new BufferAttribute(p.uv, 2));
  geometry.setIndex(new BufferAttribute(p.idx, 1));
  return { mat: p.mat, cast: p.cast, geometry };
}
/** A span in a finished material buffer. Vertex offsets are in vertices, not floats. */
export interface SnapshotRange { bucket: string; vertexStart: number; vertexCount: number; indexStart: number; indexCount: number }
export interface SnapshotPart { key: string; kind: 'rigid' | 'deform'; matrix: number[]; signature: string; ranges: SnapshotRange[] }
export interface GeometrySnapshot { parts: Map<string, SnapshotPart> }
/** An axis-aligned box, feet. */
export interface Bounds { x0: number; y0: number; z0: number; x1: number; y1: number; z1: number }
export type DecorationKind = 'citrus' | 'tree' | 'jacaranda' | 'shrub' | 'round-shrub' | 'periwinkle' | 'pot' | 'patio-set';
export interface Decoration { key: string; kind: DecorationKind; x: number; y: number; z: number; scale: number; yaw: number }
export interface Footprint { key: string; x: number; z: number; w: number; d: number }

interface Bucket { key: string; pos: number[]; nor: number[]; uv: number[]; idx: number[]; n: number }

const _v = new Vector3(), _n = new Vector3(), _nm = new Matrix3(), _m = new Matrix4(), _q = new Quaternion(), _s = new Vector3(1, 1, 1);
const Z = new Vector3(0, 0, 1);
let ico: IcosahedronGeometry | null = null;

// Faces of a unit box: normal, then four corners as (x, y, z) picks of 0 = min / 1 = max,
// counter-clockwise seen from outside.
const FACES: [number[], number[][]][] = [
  [[1, 0, 0], [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]]],
  [[-1, 0, 0], [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]]],
  [[0, 1, 0], [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]]],
  [[0, -1, 0], [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]]],
  [[0, 0, 1], [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]]],
  [[0, 0, -1], [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]]],
];
const FACE_AXES = FACES.map(([, c]) => [c[1].map((p, i) => p - c[0][i]), c[3].map((p, i) => p - c[0][i])]);

export class Builder {
  readonly labels: LabelSpec[] = [];
  readonly decorations: Decoration[] = [];
  readonly footprints: Footprint[] = [];
  /** porch lights (world positions), nearest the entry first */
  readonly lamps: Vector3[] = [];
  /** While on, what is drawn (and the labels' points) counts toward `bounds`: what the camera frames. */
  framing = false;
  readonly bounds: Bounds = { x0: Infinity, y0: Infinity, z0: Infinity, x1: -Infinity, y1: -Infinity, z1: -Infinity };
  private buckets = new Map<string, Bucket>();
  private m = new Matrix4();
  private flat = true;
  private stack: Matrix4[] = [];
  private scopes: SnapshotPart[] = [];
  private parts = new Map<string, SnapshotPart>();
  private unscoped: SnapshotPart = { key: '__unscoped__', kind: 'deform', matrix: new Matrix4().toArray(), signature: '', ranges: [] };

  constructor(readonly hidePropFallbacks = false) {}

  /** Give a logical component a stable identity, independent of its position in a batch. */
  part(key: string, kind: SnapshotPart['kind'], draw: () => void): void {
    const parent = this.scopes[this.scopes.length - 1];
    const path = parent ? `${parent.key}/${key}` : key;
    if (this.parts.has(path)) throw new Error(`Duplicate scene part: ${path}`);
    const part: SnapshotPart = { key: path, kind, matrix: this.m.toArray(), signature: '', ranges: [] };
    this.parts.set(path, part);
    this.scopes.push(part);
    try { draw(); } finally { this.scopes.pop(); }
  }

  /** Metadata referring to the buffers returned by finish(); call before finish(). */
  snapshot(): GeometrySnapshot {
    if (this.unscoped.ranges.length) this.parts.set(this.unscoped.key, this.unscoped);
    return { parts: this.parts };
  }

  private record(b: Bucket, v: number, i: number, shape: string, samePrimitive = false): void {
    const p = this.scopes[this.scopes.length - 1] || this.unscoped;
    p.signature += `${b.key}:${shape};`;
    // Consecutive faces of the same material are one span. The transition only needs
    // separate typed-array views when another material or another component intervenes.
    const previous = p.ranges[p.ranges.length - 1];
    if (samePrimitive && previous?.bucket === b.key) {
      previous.vertexCount += b.n - v;
      previous.indexCount += b.idx.length - i;
      return;
    }
    p.ranges.push({ bucket: b.key, vertexStart: v, vertexCount: b.n - v, indexStart: i, indexCount: b.idx.length - i });
  }

  /** Everything until pop() is placed at (x, y, z) and turned about Y, then X, then Z. */
  push(x: number, y: number, z: number, ry = 0, rx = 0, rz = 0): void {
    this.stack.push(this.m.clone());
    _m.makeTranslation(x, y, z);
    this.m.multiply(_m);
    if (ry) this.m.multiply(_m.makeRotationY(ry));
    if (rx) this.m.multiply(_m.makeRotationX(rx));
    if (rz) this.m.multiply(_m.makeRotationZ(rz));
    this.flat = false;
  }
  pop(): void {
    this.m.copy(this.stack.pop()!);
    this.flat = this.stack.length === 0;
  }

  private grow(x: number, y: number, z: number): void {
    const b = this.bounds;
    if (x < b.x0) b.x0 = x; if (x > b.x1) b.x1 = x;
    if (y < b.y0) b.y0 = y; if (y > b.y1) b.y1 = y;
    if (z < b.z0) b.z0 = z; if (z > b.z1) b.z1 = z;
  }

  private bucket(mat: string, cast: boolean): Bucket {
    const key = mat + (cast ? '|1' : '|0');
    let b = this.buckets.get(key);
    if (!b) this.buckets.set(key, (b = { key, pos: [], nor: [], uv: [], idx: [], n: 0 }));
    return b;
  }

  box(x: number, y: number, z: number, w: number, h: number, d: number, mat: Mats, { cast = true, unit = 4, faces = 63 }: BoxOpts = {}): void {
    if (!(w > 0 && h > 0 && d > 0)) return;
    const one = typeof mat === 'string' ? this.bucket(mat, cast) : null;
    const e = this.m.elements, flat = this.flat, fr = this.framing;
    const rigid = this.scopes[this.scopes.length - 1]?.kind === 'rigid';
    const dimensions = rigid ? `:${w},${h},${d}` : '';
    let firstFace = true;
    for (let f = 0; f < 6; f++) {
      if (!(faces & (1 << f))) continue;
      const b = one || this.bucket((mat as readonly string[])[f], cast);
      const startV = b.n, startI = b.idx.length;
      const [nrm, corners] = FACES[f];
      let nx = nrm[0], ny = nrm[1], nz = nrm[2];
      if (!flat) {
        const tx = e[0] * nx + e[4] * ny + e[8] * nz, ty = e[1] * nx + e[5] * ny + e[9] * nz, tz = e[2] * nx + e[6] * ny + e[10] * nz;
        nx = tx; ny = ty; nz = tz;
      }
      // Project onto the face's fixed axes, instead of restarting a tile at each box.
      // Rigid components use their local frame so their finish travels with them.
      // Rotation preserves dot products. Projecting the world position onto the rotated
      // axes equals projecting the local vertex plus the projected world translation.
      const [u, v] = FACE_AXES[f];
      let uOffset = 0, vOffset = 0;
      if (!flat && !rigid) {
        const tx = e[12] * e[0] + e[13] * e[1] + e[14] * e[2];
        const ty = e[12] * e[4] + e[13] * e[5] + e[14] * e[6];
        const tz = e[12] * e[8] + e[13] * e[9] + e[14] * e[10];
        uOffset = tx * u[0] + ty * u[1] + tz * u[2];
        vOffset = tx * v[0] + ty * v[1] + tz * v[2];
      }
      for (let k = 0; k < 4; k++) {
        const c = corners[k];
        let px = x + c[0] * w, py = y + c[1] * h, pz = z + c[2] * d;
        const lx = px, ly = py, lz = pz;
        if (!flat) {
          const tx = e[0] * px + e[4] * py + e[8] * pz + e[12], ty = e[1] * px + e[5] * py + e[9] * pz + e[13], tz = e[2] * px + e[6] * py + e[10] * pz + e[14];
          px = tx; py = ty; pz = tz;
        }
        b.pos.push(px, py, pz); b.nor.push(nx, ny, nz);
        b.uv.push((lx * u[0] + ly * u[1] + lz * u[2] + uOffset) / unit, (lx * v[0] + ly * v[1] + lz * v[2] + vOffset) / unit);
        if (fr) this.grow(px, py, pz);
      }
      const i = b.n; b.n += 4;
      b.idx.push(i, i + 1, i + 2, i, i + 2, i + 3);
      this.record(b, startV, startI, `box${f}${dimensions}`, !firstFace);
      firstFace = false;
    }
  }

  /** Any geometry, placed by `local` inside the current frame. The geometry is not kept. */
  private add(geo: BufferGeometry, mat: string, cast: boolean, local: Matrix4 | null): void {
    const b = this.bucket(mat, cast);
    const startV = b.n, startI = b.idx.length;
    const M = local ? _m.copy(this.m).multiply(local) : this.m;
    _nm.getNormalMatrix(M);
    const pos = geo.attributes.position, nor = geo.attributes.normal, uv = geo.attributes.uv;
    for (let i = 0; i < pos.count; i++) {
      _v.fromBufferAttribute(pos, i).applyMatrix4(M);
      _n.fromBufferAttribute(nor, i).applyMatrix3(_nm).normalize();
      b.pos.push(_v.x, _v.y, _v.z); b.nor.push(_n.x, _n.y, _n.z);
      if (this.framing) this.grow(_v.x, _v.y, _v.z);
      b.uv.push(uv ? uv.getX(i) : 0, uv ? uv.getY(i) : 0);
    }
    const base = b.n; b.n += pos.count;
    if (geo.index) for (let i = 0; i < geo.index.count; i++) b.idx.push(base + geo.index.getX(i));
    else for (let i = 0; i < pos.count; i++) b.idx.push(base + i);
    let hash = 2166136261;
    if (geo.index) for (let i = 0; i < geo.index.count; i++) hash = Math.imul(hash ^ geo.index.getX(i), 16777619);
    this.record(b, startV, startI, `geometry:${pos.count}:${geo.index?.count ?? 0}:${hash >>> 0}`);
  }

  /** A bar from a to b, tw wide and th tall. */
  beam(a: [number, number, number], b: [number, number, number], tw: number, th: number, mat: string): void {
    const dir = _v.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const len = dir.length();
    _q.setFromUnitVectors(Z, dir.normalize());
    const local = new Matrix4().compose(new Vector3((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2), _q, _s);
    this.stack.push(this.m.clone());
    this.m.multiply(local); this.flat = false;
    this.box(-tw / 2, -th / 2, -len / 2, tw, th, len, mat);
    this.pop();
  }

  sphere(x: number, y: number, z: number, r: number, mat: string, sy = 1): void {
    ico ||= new IcosahedronGeometry(1, 1);
    this.add(ico, mat, true, new Matrix4().compose(new Vector3(x, y, z), _q.identity(), new Vector3(r, r * sy, r)));
  }

  /** A cylinder standing on y. `turnZ` lays it on its side, centered on y instead. */
  cyl(x: number, y: number, z: number, r1: number, r2: number, h: number, mat: string, seg = 8, turnZ = false): void {
    const geo = new CylinderGeometry(r1, r2, h, seg);
    const local = new Matrix4().makeTranslation(x, turnZ ? y : y + h / 2, z);
    if (turnZ) local.multiply(new Matrix4().makeRotationZ(Math.PI / 2));
    this.add(geo, mat, true, local);
    geo.dispose();
  }

  /** A flat disc on the ground (the lawn), centered at (x, z). */
  disc(x: number, z: number, r: number, mat: string, tile: number): void {
    const geo = new CircleGeometry(r, 48);
    const pos = geo.attributes.position, uv = geo.attributes.uv, unit = 2 * r / tile;
    for (let i = 0; i < pos.count; i++) {
      _v.set(x + pos.getX(i), 0, z - pos.getY(i)).applyMatrix4(this.m);
      uv.setXY(i, _v.x / unit, _v.z / unit);
    }
    this.add(geo, mat, false, new Matrix4().makeTranslation(x, 0, z).multiply(new Matrix4().makeRotationX(-Math.PI / 2)));
    geo.dispose();
  }

  /** A polygon prism along x (gable ends): pts are [z, y], from x0 to x0 + thick. */
  prismX(pts: [number, number][], x0: number, thick: number, mat: string, unit = 4): void {
    const shape = new Shape(pts.map(([z, y]) => new Vector2(z, y)));
    const geo = new ExtrudeGeometry(shape, { depth: thick, bevelEnabled: false });
    geo.rotateY(-Math.PI / 2);          // shape x -> world z, extrusion -> world -x
    geo.translate(x0 + thick, 0, 0);    // extrusion now spans x0 .. x0 + thick
    const pos = geo.attributes.position, uv = geo.attributes.uv;
    for (let i = 0; i < pos.count; i++) {
      _v.fromBufferAttribute(pos, i).applyMatrix4(this.m);
      uv.setXY(i, _v.z / unit, _v.y / unit);
    }
    geo.computeVertexNormals();
    this.add(geo, mat, true, null);
    geo.dispose();
  }

  /** Counts a point (in the current frame) toward `bounds`, drawn or not. */
  include(x: number, y: number, z: number): void {
    _v.set(x, y, z).applyMatrix4(this.m);
    this.grow(_v.x, _v.y, _v.z);
  }
  label(text: string, x: number, y: number, z: number, kind: LabelKind, key = text): void {
    _v.set(x, y, z).applyMatrix4(this.m);
    this.labels.push({ key, text, x: _v.x, y: _v.y, z: _v.z, kind });
    if (this.framing) this.grow(_v.x, _v.y, _v.z);
  }
  lamp(x: number, y: number, z: number): void {
    this.lamps.push(new Vector3(x, y, z).applyMatrix4(this.m));
  }

  /** Grounded, instanced props use the same local frame and named part as their fallback. */
  decorate(kind: DecorationKind, x: number, y: number, z: number, scale = 1, yaw = 0): void {
    _v.set(x, y, z).applyMatrix4(this.m);
    const basis = this.m.elements, parent = this.scopes[this.scopes.length - 1];
    this.decorations.push({ key: `${parent.key}/${kind}`, kind, x: _v.x, y: _v.y, z: _v.z, scale, yaw: yaw + Math.atan2(basis[8], basis[10]) });
  }

  /** A ground-floor slab reserves its world-space rectangle for contact shade and lawn. */
  footprint(x: number, z: number, w: number, d: number): void {
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (const [dx, dz] of [[0, 0], [w, 0], [0, d], [w, d]]) {
      _v.set(x + dx, 0, z + dz).applyMatrix4(this.m);
      x0 = Math.min(x0, _v.x); x1 = Math.max(x1, _v.x);
      z0 = Math.min(z0, _v.z); z1 = Math.max(z1, _v.z);
    }
    this.footprints.push({ key: this.scopes[this.scopes.length - 1].key, x: x0, z: z0, w: x1 - x0, d: z1 - z0 });
  }

  /** One geometry per material (and per shadow-casting flag). */
  pack(): PackedPart[] {
    const out: PackedPart[] = [];
    for (const [key, b] of this.buckets) {
      if (!b.n) continue;
      out.push({
        mat: key.slice(0, -2), cast: key.endsWith('1'),
        pos: new Float32Array(b.pos), nor: new Float32Array(b.nor), uv: new Float32Array(b.uv),
        idx: b.n > 65535 ? new Uint32Array(b.idx) : new Uint16Array(b.idx),
      });
    }
    this.buckets.clear();
    return out;
  }
  finish(): Part[] { return this.pack().map(unpackPart); }
}
