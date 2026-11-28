/** Static site: studio floor, lot slab, lawn, paving, cedar fence, planting, pool, path lights. */
import * as THREE from 'three';
import { HX, HZ, FRONT, HOUSE, POOL } from './dims';
import { box, cbox, facet, merge, paint } from './kit';
import type { Textures } from './textures';

export interface GlowSpot {
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  /** 'ground' lies flat; 'z' faces +Z / -Z; 'x' faces +-X. */
  face: 'ground' | 'z' | 'x';
  color: string;
  i: number;
}

function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function blob(r: number, detail: number, seed: number, squash = 0.8, rough = 0.16) {
  const g = new THREE.IcosahedronGeometry(r, detail);
  const p = g.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    // Position-hashed displacement: shared vertices move together, so the blob stays closed.
    const n = Math.sin(v.x * 7.1 + seed) * Math.cos(v.y * 6.3 + seed * 1.7) * Math.sin(v.z * 8.7 + seed * 0.3);
    v.multiplyScalar(1 + n * rough);
    p.setXYZ(i, v.x, v.y * squash, v.z);
  }
  return facet(g);
}

function olive(x: number, z: number, s: number, seed: number): THREE.BufferGeometry[] {
  const r = rng(seed);
  const out: THREE.BufferGeometry[] = [];
  const trunk = new THREE.CylinderGeometry(0.07 * s, 0.17 * s, 1.7 * s, 6, 3);
  const tp = trunk.attributes.position;
  for (let i = 0; i < tp.count; i++) {
    const y = tp.getY(i) / (1.7 * s) + 0.5;
    tp.setX(i, tp.getX(i) + Math.sin(y * 2.4 + seed) * 0.16 * s * y);
    tp.setZ(i, tp.getZ(i) + Math.cos(y * 1.9 + seed) * 0.1 * s * y);
  }
  trunk.translate(x, 0.85 * s, z);
  out.push(paint(facet(trunk), '#6f5f4e'));
  const tones = ['#8d9474', '#7f8767', '#989e80', '#868d6c', '#7a8262'];
  const n = 5;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + r() * 0.8;
    const rad = (0.75 + r() * 0.45) * s;
    const g = blob(rad, 1, seed + i * 3.1, 0.72);
    const off = i === 0 ? 0 : (0.55 + r() * 0.35) * s;
    g.translate(x + Math.cos(a) * off, (2.25 + (i === 0 ? 0.35 : r() * 0.3)) * s, z + Math.sin(a) * off);
    out.push(paint(g, tones[i % tones.length], 0.34));
  }
  return out;
}

function citrus(x: number, z: number, s: number, seed: number): THREE.BufferGeometry[] {
  const r = rng(seed);
  const out: THREE.BufferGeometry[] = [];
  const trunk = new THREE.CylinderGeometry(0.05 * s, 0.08 * s, 1.0 * s, 5);
  trunk.translate(x, 0.5 * s, z);
  out.push(paint(facet(trunk), '#6a5a48'));
  const g = blob(0.82 * s, 1, seed, 0.92, 0.1);
  g.translate(x, 1.55 * s, z);
  out.push(paint(g, '#5d6c44', 0.4));
  for (let i = 0; i < 7; i++) {
    const a = r() * Math.PI * 2;
    const e = (r() - 0.35) * 1.1;
    const o = new THREE.OctahedronGeometry(0.065 * s, 1);
    o.translate(x + Math.cos(a) * Math.cos(e) * 0.8 * s, 1.55 * s + Math.sin(e) * 0.7 * s, z + Math.sin(a) * Math.cos(e) * 0.8 * s);
    out.push(paint(o, '#e2792b'));
  }
  return out;
}

function palm(x: number, z: number, h: number, seed: number): THREE.BufferGeometry[] {
  const r = rng(seed);
  const out: THREE.BufferGeometry[] = [];
  const lean = 0.3 + r() * 0.4;
  const dirA = r() * Math.PI * 2;
  const bend = (y: number) => Math.pow(y / h, 2) * lean;
  const trunk = new THREE.CylinderGeometry(0.085, 0.14, h, 7, 10);
  trunk.translate(0, h / 2, 0);
  const tp = trunk.attributes.position;
  for (let i = 0; i < tp.count; i++) {
    const b = bend(tp.getY(i));
    tp.setX(i, tp.getX(i) + Math.cos(dirA) * b);
    tp.setZ(i, tp.getZ(i) + Math.sin(dirA) * b);
  }
  trunk.translate(x, 0, z);
  out.push(paint(facet(trunk), '#8a7761', 0.2));
  const cx = x + Math.cos(dirA) * lean;
  const cz = z + Math.sin(dirA) * lean;
  const nFr = 13;
  for (let i = 0; i < nFr; i++) {
    const a = (i / nFr) * Math.PI * 2 + r() * 0.3;
    const len = 2.1 + r() * 0.7;
    const droop = 0.55 + r() * 0.5;
    const up = 0.35 + r() * 0.55;
    const f = new THREE.BoxGeometry(0.5, 0.025, len, 2, 1, 7);
    f.translate(0, 0, len / 2);
    const fp = f.attributes.position;
    for (let j = 0; j < fp.count; j++) {
      const t = fp.getZ(j) / len;
      const wdt = Math.sin(Math.min(1, t * 1.15 + 0.08) * Math.PI) * 0.9 + 0.08;
      const xx = fp.getX(j) * wdt;
      fp.setX(j, xx);
      // Arc up then droop; fold the blade into a shallow V.
      fp.setY(j, fp.getY(j) + up * t * len * 0.5 - droop * t * t * len * 0.62 - Math.abs(xx) * 0.5);
    }
    f.rotateY(a);
    f.translate(cx, h - 0.05, cz);
    out.push(paint(facet(f), i % 2 ? '#6e7a4c' : '#5f6b43', 0.2));
  }
  const crown = blob(0.26, 0, seed, 1.1, 0);
  crown.translate(cx, h - 0.1, cz);
  out.push(paint(crown, '#7a6a52'));
  return out;
}

function agave(x: number, z: number, s: number, seed: number): THREE.BufferGeometry[] {
  const r = rng(seed);
  const out: THREE.BufferGeometry[] = [];
  const n = 9;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + r() * 0.4;
    const tilt = 0.5 + r() * 0.55;
    const c = new THREE.ConeGeometry(0.075 * s, 0.62 * s, 4);
    c.translate(0, 0.31 * s, 0);
    c.rotateZ(-tilt);
    c.rotateY(a);
    c.translate(x, 0.03, z);
    out.push(paint(facet(c), i % 2 ? '#8fa08a' : '#7f917c', 0.3));
  }
  return out;
}

export interface Lot {
  group: THREE.Group;
  floor: THREE.Mesh;
  water: THREE.Mesh;
  lamps: THREE.Mesh;
  glows: GlowSpot[];
  /** Round contact shadows: [x, z, radius]. */
  contacts: [number, number, number][];
  dispose(): void;
}

export function makeLot(tex: Textures, envMap: THREE.Texture): Lot {
  const group = new THREE.Group();
  const parts: THREE.BufferGeometry[] = [];
  const glows: GlowSpot[] = [];
  const contacts: [number, number, number][] = [];
  const lampHeads: THREE.BufferGeometry[] = [];
  const r = rng(7);

  const CONCRETE = '#d9d2c5';
  const PAVER = '#e2dbcf';
  const GRAVEL = '#cdbfa6';

  // — Slab (the model's plinth) —
  parts.push(box(-HX - 0.12, -0.5, -HZ - 0.12, HX * 2 + 0.24, 0.495, HZ + FRONT + 0.24, '#c4b7a2'));

  // — Driveway: scored concrete slabs —
  for (let z = HOUSE.z0 + 0.1; z < FRONT - 0.2; z += 2.98) {
    const d = Math.min(2.92, FRONT - 0.06 - z);
    parts.push(box(4.25, 0, z, 3.0, 0.03, d, CONCRETE));
  }
  // — Sidewalk —
  for (let x = -HX; x < 4.2; x += 1.52) parts.push(box(x + 0.03, 0, HZ + 0.25, Math.min(1.46, 4.2 - x), 0.03, 1.5, CONCRETE));
  // — Front walk + stoop —
  for (let i = 0; i < 6; i++) parts.push(box(-1.25, 0, 12.75 + i * 0.94, 1.3, 0.035, 0.78, PAVER));
  parts.push(box(-1.7, 0, 12.0, 2.2, 0.15, 0.7, PAVER));
  // — Patio behind the house —
  for (let i = 0; i < 4; i++)
    for (let j = 0; j < 3; j++) parts.push(box(-2.15 + i * 1.44, 0, -5.2 + j * 1.07, 1.38, 0.035, 1.01, PAVER));
  // — Stepping pads towards the ADU —
  for (let i = 0; i < 3; i++) parts.push(box(1.35, 0, -6.2 - i * 0.92, 1.1, 0.035, 0.66, PAVER));
  // — Gravel beds —
  parts.push(box(-HX + 0.08, 0, -9.0, 1.42, 0.02, 7.0, GRAVEL));
  parts.push(box(6.2, 0, -10.4, 1.32, 0.02, 8.3, GRAVEL));
  parts.push(box(HOUSE.x0, 0, 12.02, 4.3, 0.02, 0.95, GRAVEL));
  parts.push(box(0.6, 0, 12.02, 3.0, 0.02, 0.95, GRAVEL));
  parts.push(box(-HX + 0.08, 0, 13.6, 2.2, 0.02, 4.4, GRAVEL));

  // — Pool coping —
  const pc = 0.34;
  const pw = POOL.x1 - POOL.x0;
  const pd = POOL.z1 - POOL.z0;
  parts.push(box(POOL.x0 - pc, 0, POOL.z0 - pc, pw + pc * 2, 0.07, pc, PAVER));
  parts.push(box(POOL.x0 - pc, 0, POOL.z1, pw + pc * 2, 0.07, pc, PAVER));
  parts.push(box(POOL.x0 - pc, 0, POOL.z0, pc, 0.07, pd, PAVER));
  parts.push(box(POOL.x1, 0, POOL.z0, pc, 0.07, pd, PAVER));
  // Two loungers: thin slabs on low frames.
  for (const lz of [-7.4, -5.9]) {
    parts.push(box(-2.45, 0.16, lz, 1.9, 0.05, 0.62, '#efe9de'));
    parts.push(box(-2.35, 0, lz + 0.06, 1.7, 0.16, 0.5, '#3a3835'));
  }

  // — Cedar fence: long horizontal slats —
  const FH = 1.62;
  const slat = (x0: number, z0: number, x1: number, z1: number) => {
    const len = Math.hypot(x1 - x0, z1 - z0);
    const alongX = Math.abs(x1 - x0) > Math.abs(z1 - z0);
    for (let y = 0.1; y < FH; y += 0.145) {
      const tone = new THREE.Color('#b39270').offsetHSL((r() - 0.5) * 0.012, (r() - 0.5) * 0.06, (r() - 0.5) * 0.07);
      parts.push(
        alongX
          ? box(Math.min(x0, x1), y, z0 - 0.011, len, 0.112, 0.022, tone)
          : box(x0 - 0.011, y, Math.min(z0, z1), 0.022, 0.112, len, tone),
      );
    }
    const n = Math.max(1, Math.round(len / 2.4));
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const px = x0 + (x1 - x0) * t;
      const pz = z0 + (z1 - z0) * t;
      parts.push(cbox(px + (alongX ? 0 : Math.sign(-px) * 0.05), 0, pz + (alongX ? Math.sign(-pz) * 0.05 : 0), 0.08, FH + 0.05, 0.08, '#8c6e54'));
    }
  };
  const fx = HX - 0.06;
  const fz = HZ - 0.06;
  slat(-fx, -fz, fx, -fz); // rear
  slat(fx, -fz, fx, 11.6); // right
  slat(-fx, -fz, -fx, 11.6); // left
  slat(HOUSE.x1 + 0.02, 11.6, fx, 11.6); // driveway gate
  slat(-fx, 11.6, HOUSE.x0 - 0.02, 11.6);

  // — Rear hedge —
  for (let x = -6.6; x < 7.0; x += 1.7) {
    const g = blob(0.62, 1, x * 3.3, 0.85, 0.1);
    g.scale(1.45, 1, 0.62);
    g.translate(x + 0.7, 0.55, -HZ + 0.62);
    parts.push(paint(g, r() > 0.5 ? '#66724c' : '#5c6846', 0.35));
  }

  // — Planting —
  const tree = (g: THREE.BufferGeometry[], x: number, z: number, rad: number) => {
    parts.push(...g);
    contacts.push([x, z, rad]);
  };
  tree(olive(6.5, -5.6, 1.0, 3), 6.5, -5.6, 2.2);
  tree(olive(-3.6, 15.6, 1.15, 9), -3.6, 15.6, 2.5);
  tree(citrus(-6.85, -3.2, 1.0, 5), -6.85, -3.2, 1.4);
  tree(citrus(-6.85, -6.9, 0.9, 6), -6.85, -6.9, 1.3);
  tree(citrus(6.75, -9.2, 0.85, 8), 6.75, -9.2, 1.2);
  tree(palm(-6.95, -17.55, 7.0, 4), -6.95, -17.55, 0.9);
  tree(palm(-5.9, 20.6, 7.6, 13), -5.9, 20.6, 0.9);
  tree(palm(2.6, 20.7, 8.6, 21), 2.6, 20.7, 0.9);
  for (const [ax, az, as] of [
    [-6.85, -5.1, 1], [-6.9, -8.5, 0.8], [6.8, -3.0, 0.9], [6.85, -7.4, 0.75], [-5.2, 12.5, 1], [-3.4, 12.5, 0.8],
    [1.5, 12.5, 0.9], [3.0, 12.5, 0.75], [-6.6, 14.3, 1.1], [-6.4, 17.2, 0.9],
  ] as [number, number, number][])
    parts.push(...agave(ax, az, as, ax * 13 + az));
  for (const [sx, sz, ss] of [[-6.7, 15.8, 0.5], [-5.6, 16.6, 0.36], [6.9, -4.3, 0.34], [-6.8, -2.3, 0.3]] as [number, number, number][]) {
    const g = blob(ss, 1, sx + sz, 0.7, 0.12);
    g.translate(sx, ss * 0.55, sz);
    parts.push(paint(g, '#77805c', 0.35));
  }

  // — Path lights: slim bollards with a lit head, and their pools of light —
  const lamp = (x: number, z: number, pool = 2.6) => {
    parts.push(cbox(x, 0, z, 0.06, 0.42, 0.06, '#2b2927'));
    lampHeads.push(cbox(x, 0.42, z, 0.085, 0.05, 0.085, '#ffffff'));
    glows.push({ x, y: 0.075, z, w: pool, h: pool, face: 'ground', color: '#ffb066', i: 0.6 });
    glows.push({ x, y: 0.46, z, w: 0.5, h: 0.5, face: 'ground', color: '#ffd9a8', i: 0.9 });
  };
  for (let i = 0; i < 3; i++) {
    lamp(-1.75, 13.2 + i * 2.0);
    lamp(0.55, 14.2 + i * 2.0);
  }
  lamp(-2.5, -5.35);
  lamp(3.75, -5.35);
  lamp(0.9, -6.5, 2.2);
  lamp(0.9, -8.3, 2.2);
  lamp(-6.4, -4.3, 2.4);
  lamp(-6.4, -8.1, 2.4);
  lamp(6.0, -3.3, 2.4);
  lamp(6.0, -7.9, 2.4);
  lamp(4.0, 12.8, 2.4);
  lamp(4.0, 16.8, 2.4);
  // Uplights under the trees and palms.
  for (const [ux, uz, ui] of [[6.5, -5.6, 0.5], [-3.6, 15.6, 0.55], [-6.95, -17.55, 0.4], [-5.9, 20.6, 0.35], [2.6, 20.7, 0.35]] as [number, number, number][])
    glows.push({ x: ux, y: 0.08, z: uz, w: 3.4, h: 3.4, face: 'ground', color: '#ffa860', i: ui });
  // Pool: halo on the deck around the water.
  glows.push({ x: (POOL.x0 + POOL.x1) / 2, y: 0.1, z: (POOL.z0 + POOL.z1) / 2, w: pw + 4.4, h: pd + 4.4, face: 'ground', color: '#4fd6d8', i: 0.26 });

  const staticMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0 });
  const staticMesh = new THREE.Mesh(merge(parts), staticMat);
  staticMesh.castShadow = true;
  staticMesh.receiveShadow = true;
  group.add(staticMesh);

  // — Lawn —
  const lawnTex = tex.speckle;
  const lawnMat = new THREE.MeshStandardMaterial({ color: '#a9ad80', roughness: 1, map: lawnTex });
  const lawnGeo = new THREE.PlaneGeometry(HX * 2, HZ + FRONT);
  lawnGeo.rotateX(-Math.PI / 2);
  lawnGeo.translate(0, 0.004, (FRONT - HZ) / 2);
  const uv = lawnGeo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 9, uv.getY(i) * 23);
  const lawn = new THREE.Mesh(lawnGeo, lawnMat);
  lawn.receiveShadow = true;
  group.add(lawn);

  // — Studio floor —
  const floorGeo = new THREE.CircleGeometry(420, 48);
  floorGeo.rotateX(-Math.PI / 2);
  const floorMat = new THREE.MeshStandardMaterial({ color: '#d9ccb5', roughness: 1, metalness: 0 });
  const floor = new THREE.Mesh(floorGeo, floorMat);
  floor.position.y = -0.5;
  floor.receiveShadow = true;
  group.add(floor);

  // — Pool water —
  const waterGeo = new THREE.PlaneGeometry(pw, pd);
  waterGeo.rotateX(-Math.PI / 2);
  const waterMat = new THREE.MeshPhongMaterial({
    color: '#4a9698',
    emissive: '#36c2c8',
    emissiveIntensity: 0,
    envMap,
    reflectivity: 0.38,
    combine: THREE.MixOperation,
    shininess: 120,
    specular: '#fff2dc',
  });
  const water = new THREE.Mesh(waterGeo, waterMat);
  water.position.set((POOL.x0 + POOL.x1) / 2, 0.045, (POOL.z0 + POOL.z1) / 2);
  water.receiveShadow = true;
  group.add(water);

  // — Lamp heads —
  const lampMat = new THREE.MeshBasicMaterial({ color: '#3a3733' });
  const lamps = new THREE.Mesh(merge(lampHeads), lampMat);
  group.add(lamps);

  return {
    group,
    floor,
    water,
    lamps,
    glows,
    contacts,
    dispose() {
      [staticMesh, lawn, floor, water, lamps].forEach((m) => {
        m.geometry.dispose();
        (m.material as THREE.Material).dispose();
      });
    },
  };
}
