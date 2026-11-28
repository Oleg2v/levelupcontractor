/**
 * Main house: a single-story LA ranch (hip roof, smooth stucco, deep eaves).
 * Drawn twice from the same geometry with complementary clipping planes: piece A is
 * the house minus its rear-left corner, piece B is that corner. For the JADU cutaway
 * B lifts and is wiped away from below, A turns to a clay "ghost", and the JADU
 * volume inside is revealed.
 */
import * as THREE from 'three';
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { HOUSE, WALL_H, lerp, smooth } from './dims';
import { box, merge, paint, unitBox } from './kit';
import { makeClad, ghostable, type Look } from './clad';
import type { Textures } from './textures';
import type { GlowSpot } from './lot';

const H = WALL_H;
const T = 0.2;
const FRAME = '#2a2826';

export interface HouseState {
  cut: number; // 0 closed .. 1 cutaway open
  xj: number;
  zj: number;
  bed: number; // bedroom partition presence
}

export interface House {
  group: THREE.Group;
  glows: GlowSpot[];
  /** k = dusk glow amount 0..1 */
  update(s: HouseState, k: number): void;
  setWood(c: THREE.Color): void;
  wood: THREE.Color;
  setResolution(w: number, h: number): void;
  dispose(): void;
}

export function makeHouse(tex: Textures, envMap: THREE.Texture): House {
  const { x0, x1, z0, z1, eave, pitch } = HOUSE;
  const group = new THREE.Group();
  const glows: GlowSpot[] = [];
  const stucco: THREE.BufferGeometry[] = [];
  const trim: THREE.BufferGeometry[] = [];
  const lit: THREE.BufferGeometry[] = [];
  const dark: THREE.BufferGeometry[] = [];

  // — Walls —
  stucco.push(box(x0, 0, z1 - T, x1 - x0, H, T, '#fff'));
  stucco.push(box(x0, 0, z0, x1 - x0, H, T, '#fff'));
  stucco.push(box(x0, 0, z0 + T, T, H, z1 - z0 - 2 * T, '#fff'));
  stucco.push(box(x1 - T, 0, z0 + T, T, H, z1 - z0 - 2 * T, '#fff'));
  // Chimney
  stucco.push(box(1.7, H - 0.3, 6.9, 1.0, 2.55, 0.62, '#fff'));
  trim.push(box(1.64, H + 2.25, 6.84, 1.12, 0.08, 0.74, '#cfc6b6'));

  // — Openings: frame proud of the wall, flush glass —
  type Face = 'front' | 'back' | 'left' | 'right';
  const opening = (face: Face, u: number, sill: number, w: number, h: number, isLit: boolean, glow = true, bars = 0) => {
    const glass = isLit ? lit : dark;
    const f = 0.055;
    const alongX = face === 'front' || face === 'back';
    const sgn = face === 'front' || face === 'right' ? 1 : -1;
    const plane = face === 'front' ? z1 : face === 'back' ? z0 : face === 'left' ? x0 : x1;
    const put = (list: THREE.BufferGeometry[], a0: number, y: number, aw: number, ah: number, proud: number, depth: number, color: string) => {
      const p0 = sgn > 0 ? plane + proud - depth : plane - proud;
      list.push(alongX ? box(a0, y, p0, aw, ah, depth, color) : box(p0, y, a0, depth, ah, aw, color));
    };
    put(glass, u - w / 2, sill, w, h, 0.018, 0.03, '#ffffff');
    put(trim, u - w / 2 - f, sill - f, w + 2 * f, f, 0.05, 0.08, FRAME);
    put(trim, u - w / 2 - f, sill + h, w + 2 * f, f, 0.05, 0.08, FRAME);
    put(trim, u - w / 2 - f, sill, f, h, 0.05, 0.08, FRAME);
    put(trim, u + w / 2, sill, f, h, 0.05, 0.08, FRAME);
    for (let i = 1; i <= bars; i++) put(trim, u - w / 2 + (w * i) / (bars + 1) - 0.02, sill, 0.04, h, 0.04, 0.06, FRAME);
    if (isLit && glow) {
      const off = sgn * 0.09;
      glows.push({
        x: alongX ? u : plane + off,
        y: sill + h / 2,
        z: alongX ? plane + off : u,
        w: w * 1.5 + 0.8,
        h: h * 1.7 + 0.6,
        face: alongX ? 'z' : 'x',
        color: '#ffb469',
        i: 0.42,
      });
    }
  };
  opening('front', -3.5, 0.62, 3.0, 1.6, true, true, 2);
  opening('front', 2.0, 0.9, 1.5, 1.3, false);
  opening('front', 0.28, 0.2, 0.36, 1.98, true, false);
  opening('left', 9.3, 0.9, 1.7, 1.3, false);
  opening('left', 5.4, 0.9, 1.7, 1.3, true);
  opening('left', 0.5, 0.9, 1.5, 1.3, false);
  opening('right', 8.6, 1.0, 1.2, 1.2, false);
  opening('right', 2.4, 1.0, 1.2, 1.2, true);
  opening('back', 1.35, 0.1, 3.2, 2.15, true, true, 2);
  opening('back', -4.3, 0.9, 1.5, 1.3, false);
  // Front door (the one terracotta accent) and the JADU's own entry at the back.
  trim.push(box(-1.1, 0.15, z1 - 0.02, 1.0, 2.1, 0.06, '#a64a28'));
  trim.push(box(-1.17, 0.15, z1 - 0.02, 0.07, 2.17, 0.08, FRAME), box(-0.1, 0.15, z1 - 0.02, 0.07, 2.17, 0.08, FRAME), box(-1.17, 2.25, z1 - 0.02, 1.14, 0.07, 0.08, FRAME));
  trim.push(box(-2.75, 0.1, z0 - 0.04, 0.95, 2.1, 0.06, '#4e533a'));
  trim.push(box(-2.82, 0.1, z0 - 0.06, 0.07, 2.17, 0.08, FRAME), box(-1.8, 0.1, z0 - 0.06, 0.07, 2.17, 0.08, FRAME), box(-2.82, 2.2, z0 - 0.06, 1.09, 0.07, 0.08, FRAME));
  // Entry canopy over the front door: a slim slab.
  trim.push(box(-1.9, 2.42, z1, 2.6, 0.08, 1.15, '#3a3733'));
  glows.push({ x: -0.6, y: 0.09, z: z1 + 1.3, w: 3.6, h: 3.2, face: 'ground', color: '#ffb469', i: 0.6 });
  glows.push({ x: 1.35, y: 0.09, z: z0 - 1.9, w: 5.2, h: 4.6, face: 'ground', color: '#ffb469', i: 0.55 });
  glows.push({ x: -3.5, y: 0.09, z: z1 + 1.5, w: 4.6, h: 3.6, face: 'ground', color: '#ffb469', i: 0.34 });

  // — Hip roof —
  const cx = (x0 + x1) / 2;
  const cz = (z0 + z1) / 2;
  const a = (x1 - x0) / 2 + eave;
  const b = (z1 - z0) / 2 + eave;
  const rl = b - a;
  const yE = H + 0.03;
  const yR = yE + a * pitch;
  const tris: number[] = [];
  const tri = (p: number[][]) => {
    // keep faces pointing up
    const [A, B, Cc] = p;
    const ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2];
    const vx = Cc[0] - A[0], vy = Cc[1] - A[1], vz = Cc[2] - A[2];
    const ny = uz * vx - ux * vz;
    void uy; void vy;
    const o = ny >= 0 ? [A, B, Cc] : [A, Cc, B];
    o.forEach((q) => tris.push(q[0] + cx, q[1], q[2] + cz));
  };
  const quad = (p: number[][]) => {
    tri([p[0], p[1], p[2]]);
    tri([p[0], p[2], p[3]]);
  };
  quad([[-a, yE, -b], [-a, yE, b], [0, yR, rl], [0, yR, -rl]]);
  quad([[a, yE, b], [a, yE, -b], [0, yR, -rl], [0, yR, rl]]);
  tri([[-a, yE, b], [a, yE, b], [0, yR, rl]]);
  tri([[a, yE, -b], [-a, yE, -b], [0, yR, -rl]]);
  const roofGeo = new THREE.BufferGeometry();
  roofGeo.setAttribute('position', new THREE.Float32BufferAttribute(tris, 3));
  roofGeo.computeVertexNormals();
  // Fascia + soffit as one thin slab under the roof edge.
  trim.push(box(cx - a, yE - 0.2, cz - b, a * 2, 0.2, b * 2, '#efe8db'));

  // — Clipping planes —
  const pAx = new THREE.Plane(new THREE.Vector3(1, 0, 0), 0);
  const pAz = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
  const pBx = new THREE.Plane(new THREE.Vector3(-1, 0, 0), 0);
  const pBz = new THREE.Plane(new THREE.Vector3(0, 0, -1), 0);
  const pBy = new THREE.Plane(new THREE.Vector3(0, 1, 0), 1);
  const clipA = { clippingPlanes: [pAx, pAz], clipIntersection: true, clipShadows: true, side: THREE.DoubleSide };
  const clipB = { clippingPlanes: [pBx, pBz, pBy], clipIntersection: false, clipShadows: true, side: THREE.DoubleSide };

  const stuccoLook: Look = { map: tex.stucco, color: '#ece3d3', scale: [0.9, 0.9], rough: 0.94 };
  const roofLook: Look = { map: tex.speckle, color: '#8d8377', scale: [0.55, 0.55], rough: 0.88 };
  const mk = (clip: typeof clipA | typeof clipB, key: string) => {
    const st = makeClad(stuccoLook, clip);
    const rf = makeClad(roofLook, clip);
    const tr = ghostable(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, ...clip }), `t${key}`);
    const glass = (emissive: number) =>
      ghostable(
        new THREE.MeshPhongMaterial({
          color: '#20282b',
          envMap,
          reflectivity: 0.62,
          combine: THREE.MixOperation,
          shininess: 90,
          specular: '#ffe9c8',
          emissive: '#ffa24a',
          emissiveIntensity: 0,
          ...clip,
        }),
        `g${key}${emissive}`,
      );
    return { st, rf, tr, gl: glass(1), gd: glass(0) };
  };
  const A = mk(clipA, 'A');
  const B = mk(clipB, 'B');
  const geos = { st: merge(stucco), tr: merge(trim), gl: merge(lit), gd: merge(dark), rf: roofGeo };
  const meshes: THREE.Mesh[] = [];
  const pieceA = new THREE.Group();
  const pieceB = new THREE.Group();
  for (const [piece, set] of [[pieceA, A], [pieceB, B]] as const) {
    for (const [k, mat] of [['st', set.st.mat], ['rf', set.rf.mat], ['tr', set.tr.mat], ['gl', set.gl.mat], ['gd', set.gd.mat]] as const) {
      const m = new THREE.Mesh(geos[k], mat);
      m.castShadow = true;
      m.receiveShadow = true;
      piece.add(m);
      meshes.push(m);
    }
  }
  group.add(pieceA, pieceB);

  // — JADU interior, revealed by the cutaway —
  const jadu = new THREE.Group();
  jadu.visible = false;
  const ub = unitBox();
  const wood = new THREE.Color('#c9a67c');
  const mWood = new THREE.MeshStandardMaterial({ color: wood.clone(), roughness: 0.6, emissive: '#ff9a4a', emissiveIntensity: 0 });
  const mClay = new THREE.MeshStandardMaterial({ color: '#efe8dc', roughness: 0.95, emissive: '#ff9a4a', emissiveIntensity: 0 });
  const mDark = new THREE.MeshStandardMaterial({ color: '#7d6f60', roughness: 0.7 });
  const mLinen = new THREE.MeshStandardMaterial({ color: '#f1ebe0', roughness: 0.95 });
  const mk2 = (mat: THREE.Material, cast = true) => {
    const m = new THREE.Mesh(ub, mat);
    m.castShadow = cast;
    m.receiveShadow = true;
    jadu.add(m);
    return m;
  };
  const floor = mk2(mWood, false);
  const partX = mk2(mClay);
  const partZ = mk2(mClay);
  const bath = mk2(mClay);
  const bedWall = mk2(mClay);
  const counter = mk2(mDark);
  const counterTop = mk2(mLinen);
  const bed = mk2(mLinen);
  const head = mk2(mDark);
  const sofa = mk2(mDark);

  const volMat = new THREE.MeshBasicMaterial({ color: '#f87108', transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, fog: false });
  const vol = new THREE.Mesh(ub, volMat);
  vol.renderOrder = 4;
  jadu.add(vol);
  const edges = new THREE.EdgesGeometry(ub);
  const lineGeo = new LineSegmentsGeometry().setPositions(edges.attributes.position.array as Float32Array);
  edges.dispose();
  const lineMat = new LineMaterial({ color: 0xc8552b, linewidth: 2, transparent: true, opacity: 0, depthTest: true, fog: false });
  const outline = new LineSegments2(lineGeo, lineMat);
  outline.renderOrder = 5;
  jadu.add(outline);
  group.add(jadu);

  const place = (m: THREE.Object3D, cx_: number, y: number, cz_: number, w: number, h: number, d: number) => {
    m.position.set(cx_, y + h / 2, cz_);
    m.scale.set(Math.max(w, 1e-4), Math.max(h, 1e-4), Math.max(d, 1e-4));
  };
  const cOut = new THREE.Color();
  const cDayLine = new THREE.Color('#b8502a');
  const cDuskLine = new THREE.Color('#ff9a4f');
  const TOP = yR + 0.2;
  const LIFT = 2.8;

  const update = (s: HouseState, k: number) => {
    const { cut, xj, zj } = s;
    pAx.constant = -xj;
    pAz.constant = -zj;
    pBx.constant = xj;
    pBz.constant = zj;
    pieceB.position.y = cut * LIFT;
    pBy.constant = -(-0.6 + cut * (TOP + LIFT + 0.8));
    pieceB.visible = cut < 0.999;
    const ghost = smooth(0, 0.8, cut) * 0.82;
    A.st.u.uGhost.value = ghost;
    A.rf.u.uGhost.value = ghost;
    A.tr.ghost.value = ghost * 0.9;
    A.gl.ghost.value = ghost * 0.8;
    A.gd.ghost.value = ghost * 0.8;
    const litK = k * (1 - ghost * 0.75);
    A.gl.mat.emissiveIntensity = B.gl.mat.emissiveIntensity = 1.5 * litK;
    A.gl.mat.reflectivity = B.gl.mat.reflectivity = A.gd.mat.reflectivity = B.gd.mat.reflectivity = lerp(0.62, 0.4, k);

    jadu.visible = cut > 0.001;
    if (!jadu.visible) return;
    const jx0 = x0 + T;
    const jz0 = z0 + T;
    const w = xj - jx0;
    const d = zj - jz0;
    const hI = 2.5;
    place(floor, jx0 + w / 2, 0.1, jz0 + d / 2, w, 0.05, d);
    place(partX, xj + 0.07, 0, jz0 + d / 2 + 0.07, 0.14, H, d + 0.14);
    place(partZ, jx0 + w / 2, 0, zj + 0.07, w, H, 0.14);
    // Bath core in the inner corner; kitchenette along the inner wall; bed by the window wall.
    const bw = Math.min(1.9, w * 0.36);
    const bd = Math.min(2.4, d * 0.42);
    place(bath, xj - bw / 2, 0.15, zj - bd / 2, bw, hI - 0.3, bd);
    const cl = Math.max(1.4, Math.min(2.6, d - bd - 0.9));
    place(counter, xj - 0.33, 0.15, jz0 + 0.5 + cl / 2, 0.62, 0.86, cl);
    place(counterTop, xj - 0.33, 1.01, jz0 + 0.5 + cl / 2, 0.66, 0.04, cl + 0.04);
    const bz_ = zj - 1.25;
    place(bed, jx0 + 1.25, 0.15, bz_, 2.0, 0.42, 1.55);
    place(head, jx0 + 0.2, 0.15, bz_, 0.08, 0.95, 1.65);
    place(sofa, jx0 + 0.55, 0.15, jz0 + 1.7, 0.85, 0.62, 1.9);
    const bwLen = (w - bw - 0.9) * s.bed;
    place(bedWall, jx0 + bwLen / 2, 0.15, zj - 2.3, bwLen, (hI - 0.3) * smooth(0, 0.6, s.bed), 0.1);
    bedWall.visible = s.bed > 0.01;
    const reveal = smooth(0.25, 1, cut);
    place(vol, jx0 + w / 2, 0.12, jz0 + d / 2, w * lerp(0.9, 1, reveal), hI * reveal, d * lerp(0.9, 1, reveal));
    volMat.opacity = reveal * lerp(0.1, 0.2, k);
    outline.position.copy(vol.position);
    outline.scale.copy(vol.scale);
    lineMat.opacity = reveal;
    cOut.lerpColors(cDayLine, cDuskLine, k);
    lineMat.color.copy(cOut);
    mWood.emissiveIntensity = 0.5 * k;
    mClay.emissiveIntensity = 0.32 * k;
  };

  return {
    group,
    glows,
    update,
    wood,
    setWood(c) {
      mWood.color.copy(c);
    },
    setResolution(w, h) {
      lineMat.resolution.set(w, h);
    },
    dispose() {
      Object.values(geos).forEach((g) => g.dispose());
      ub.dispose();
      lineGeo.dispose();
      [A, B].forEach((s) => [s.st.mat, s.rf.mat, s.tr.mat, s.gl.mat, s.gd.mat].forEach((m) => m.dispose()));
      [mWood, mClay, mDark, mLinen, volMat, lineMat].forEach((m) => m.dispose());
    },
  };
}
