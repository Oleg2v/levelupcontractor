/** Small geometry kit: vertex-colored boxes, merging, instanced box batches. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const _c = new THREE.Color();
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _e = new THREE.Euler();

/** Paint a geometry with one color (optionally shaded lighter towards the top). */
export function paint<T extends THREE.BufferGeometry>(g: T, color: THREE.ColorRepresentation, topLift = 0): T {
  const pos = g.attributes.position;
  const arr = new Float32Array(pos.count * 3);
  _c.set(color);
  let y0 = Infinity;
  let y1 = -Infinity;
  if (topLift) for (let i = 0; i < pos.count; i++) { y0 = Math.min(y0, pos.getY(i)); y1 = Math.max(y1, pos.getY(i)); }
  for (let i = 0; i < pos.count; i++) {
    const k = topLift ? 1 - topLift * 0.5 + topLift * ((pos.getY(i) - y0) / Math.max(1e-4, y1 - y0)) : 1;
    arr[i * 3] = _c.r * k;
    arr[i * 3 + 1] = _c.g * k;
    arr[i * 3 + 2] = _c.b * k;
  }
  g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return g;
}

/** Box by min corner + size (y from `y` up), painted. */
export function box(x: number, y: number, z: number, w: number, h: number, d: number, color: THREE.ColorRepresentation) {
  const g = new THREE.BoxGeometry(w, h, d);
  g.translate(x + w / 2, y + h / 2, z + d / 2);
  return paint(g, color);
}
/** Box by center on the ground plane. */
export function cbox(cx: number, y: number, cz: number, w: number, h: number, d: number, color: THREE.ColorRepresentation) {
  return box(cx - w / 2, y, cz - d / 2, w, h, d, color);
}

export function merge(list: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const norm = list.map((g) => {
    const n = g.index ? g.toNonIndexed() : g;
    if (n !== g) g.dispose();
    for (const k of Object.keys(n.attributes)) if (!['position', 'normal', 'color'].includes(k)) n.deleteAttribute(k);
    if (!n.attributes.normal) n.computeVertexNormals();
    if (!n.attributes.color) paint(n, '#ffffff');
    return n;
  });
  const out = mergeGeometries(norm, false)!;
  norm.forEach((g) => g.dispose());
  return out;
}

/** Faceted look: drop the index, recompute flat normals. */
export function facet(g: THREE.BufferGeometry) {
  const n = g.index ? g.toNonIndexed() : g;
  if (n !== g) g.dispose();
  n.computeVertexNormals();
  return n;
}

/** A batch of unit boxes (or planes) drawn in one call, re-laid-out every time the model changes. */
export class Batch {
  mesh: THREE.InstancedMesh;
  private i = 0;
  private last = 0;
  constructor(geo: THREE.BufferGeometry, mat: THREE.Material, public capacity: number, colored = true) {
    this.mesh = new THREE.InstancedMesh(geo, mat, capacity);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    if (colored) {
      this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 3).fill(1), 3);
    }
  }
  begin(from = 0) {
    this.i = from;
  }
  get cursor() {
    return this.i;
  }
  /** Center + size, optional color and rotation (rx about X, ry about Y). */
  put(cx: number, cy: number, cz: number, sx: number, sy: number, sz: number, color?: THREE.Color, rx = 0, ry = 0) {
    if (this.i >= this.capacity) return;
    _e.set(rx, ry, 0, 'YXZ');
    _q.setFromEuler(_e);
    _m.compose(_p.set(cx, cy, cz), _q, _s.set(Math.max(sx, 1e-5), Math.max(sy, 1e-5), Math.max(sz, 1e-5)));
    this.mesh.setMatrixAt(this.i, _m);
    if (color && this.mesh.instanceColor) this.mesh.setColorAt(this.i, color);
    this.i++;
  }
  end() {
    this.mesh.count = this.i;
    this.last = this.i;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
  get used() {
    return this.last;
  }
}

export const unitBox = () => new THREE.BoxGeometry(1, 1, 1);
export const unitPlane = () => new THREE.PlaneGeometry(1, 1);
