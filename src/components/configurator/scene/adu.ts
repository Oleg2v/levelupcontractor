/**
 * The backyard building. One parametric volume that is, depending on the state:
 * the original two-car garage (door closed), the converted garage (door morphed into a
 * glass wall), or a new detached ADU (flat or gable roof). Every dimension and every
 * element's presence is a number in `AduState`, so GSAP can tween between any two configs.
 */
import * as THREE from 'three';
import { gsap } from 'gsap';
import { WALL_H, clamp, lerp, smooth } from './dims';
import { Batch, box, merge, unitBox } from './kit';
import { makeClad, type Look } from './clad';
import type { Textures } from './textures';

export interface AduState {
  bx: number;
  bz: number;
  w: number;
  d: number;
  /** 0 flat roof with parapet .. 1 gable */
  g: number;
  /** 0 garage layout .. 1 detached layout */
  t: number;
  /** 0 garage door .. 1 glass wall */
  conv: number;
  entry: number;
  winF: number;
  winS: number;
  cler: number;
  porch: number;
  sky: number;
  island: number;
  laundry: number;
}

export type FinishName = 'original' | 'essential' | 'signature' | 'luxe';

const H = WALL_H;
const T = 0.16;
const OH = 2.42; // opening head
const FL = 0.12; // floor slab
const PITCH = 0.4;
const TH = 0.14;

export interface Adu {
  group: THREE.Group;
  layout(s: AduState, k: number): void;
  setFinish(name: FinishName, duration: number, delay?: number): void;
  finish: FinishName;
  /** true while a wipe / color tween runs (shadow map must follow) */
  busy(): boolean;
  dispose(): void;
}

export function makeAdu(tex: Textures, envMap: THREE.Texture, glow: Batch, glowBase: number, onChange: () => void): Adu {
  const group = new THREE.Group();
  const LOOKS: Record<FinishName, { wall: Look; roof: Look; frame: string; fascia: string }> = {
    original: {
      wall: { map: tex.stucco, color: '#ece3d3', scale: [0.9, 0.9], rough: 0.94 },
      roof: { map: tex.speckle, color: '#8d8377', scale: [0.55, 0.55], rough: 0.88 },
      frame: '#2a2826',
      fascia: '#efe8db',
    },
    essential: {
      wall: { map: tex.stucco, color: '#f4eee3', scale: [0.9, 0.9], rough: 0.93 },
      roof: { map: tex.seam, color: '#6a665f', scale: [1 / 0.45, 1], rough: 0.5 },
      frame: '#1d1c1a',
      fascia: '#262422',
    },
    signature: {
      wall: { map: tex.bnb, color: '#b3b8a3', scale: [1 / 0.4, 1], rough: 0.85 },
      roof: { map: tex.seam, color: '#6f6b64', scale: [1 / 0.45, 1], rough: 0.48 },
      frame: '#1d1c1a',
      fascia: '#22211f',
    },
    luxe: {
      wall: { map: tex.cedar, color: '#b9977a', scale: [1 / 2.24, 1 / 1.12], rough: 0.72 },
      roof: { map: tex.seam, color: '#574a3f', scale: [1 / 0.45, 1], rough: 0.42 },
      frame: '#3d3229',
      fascia: '#5c4636',
    },
  };

  const wallClad = makeClad(LOOKS.original.wall);
  const roofClad = makeClad(LOOKS.original.roof);
  const cFrame = new THREE.Color(LOOKS.original.frame);
  const cFascia = new THREE.Color(LOOKS.original.fascia);
  const fasciaMat = new THREE.MeshStandardMaterial({ color: cFascia.clone(), roughness: 0.6 });

  // — Batches —
  const ub = unitBox();
  const walls = new Batch(ub, wallClad.mat, 8, false);
  walls.mesh.castShadow = walls.mesh.receiveShadow = true;
  const solidMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.55, metalness: 0.1 });
  const solids = new Batch(ub, solidMat, 96);
  solids.mesh.castShadow = solids.mesh.receiveShadow = true;
  const glassMat = new THREE.MeshPhongMaterial({
    color: '#27323a',
    envMap,
    reflectivity: 0.5,
    combine: THREE.MixOperation,
    shininess: 110,
    specular: '#ffe9c8',
    emissive: '#ff9c48',
    emissiveIntensity: 0,
    transparent: true,
    opacity: 0.46,
    depthWrite: false,
  });
  const glass = new Batch(ub, glassMat, 16, false);
  glass.mesh.renderOrder = 2;
  const insideMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const inside = new Batch(ub, insideMat, 32);
  group.add(walls.mesh, solids.mesh, inside.mesh, glass.mesh);

  // — Roof: a small dynamic geometry, three material groups —
  const NQ = 12; // quads
  const NT = 2; // gable triangles
  const rpos = new Float32Array((NQ * 6 + NT * 3) * 3);
  const roofGeo = new THREE.BufferGeometry();
  roofGeo.setAttribute('position', new THREE.BufferAttribute(rpos, 3).setUsage(THREE.DynamicDrawUsage));
  roofGeo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(rpos.length), 3).setUsage(THREE.DynamicDrawUsage));
  roofGeo.addGroup(0, 2 * 6, 0);
  roofGeo.addGroup(2 * 6, 10 * 6, 1);
  roofGeo.addGroup(12 * 6, NT * 3, 2);
  const roof = new THREE.Mesh(roofGeo, [roofClad.mat, fasciaMat, wallClad.mat]);
  roof.castShadow = roof.receiveShadow = true;
  roof.frustumCulled = false;
  group.add(roof);
  let ri = 0;
  const V = (x: number, y: number, z: number) => {
    rpos[ri++] = x;
    rpos[ri++] = y;
    rpos[ri++] = z;
  };
  type P3 = [number, number, number];
  const triN = (a: P3, b: P3, c: P3, nx: number, ny: number, nz: number) => {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    const dot = (uy * vz - uz * vy) * nx + (uz * vx - ux * vz) * ny + (ux * vy - uy * vx) * nz;
    V(...a);
    if (dot >= 0) { V(...b); V(...c); } else { V(...c); V(...b); }
  };
  const quadN = (a: P3, b: P3, c: P3, d: P3, nx: number, ny: number, nz: number) => {
    triN(a, b, c, nx, ny, nz);
    triN(a, c, d, nx, ny, nz);
  };
  const roofY = { base: H, rise: 0, hd: 1 };
  const roofTop = (z: number) => roofY.base + roofY.rise * (1 - Math.abs(z) / roofY.hd) + TH;

  function updateRoof(s: AduState, Hw: number) {
    const hw = s.w / 2;
    const hd = s.d / 2;
    const rise = s.g * PITCH * hd;
    const o = lerp(-0.1, 0.45, s.g);
    const r = lerp(-0.1, 0.32, s.g);
    const base = H - (1 - s.g) * 0.03;
    roofY.base = base;
    roofY.rise = rise;
    roofY.hd = hd;
    const xa = hw + r;
    const ze = hd + o;
    const yEb = base + rise * (1 - ze / hd);
    const yRb = base + rise;
    const yEt = yEb + TH;
    const yRt = yRb + TH;
    ri = 0;
    // 0: top
    quadN([-xa, yEt, ze], [xa, yEt, ze], [xa, yRt, 0], [-xa, yRt, 0], 0, 1, 0.2);
    quadN([-xa, yEt, -ze], [xa, yEt, -ze], [xa, yRt, 0], [-xa, yRt, 0], 0, 1, -0.2);
    // 1: soffit, eave fascia, rakes
    quadN([-xa, yEb, ze], [xa, yEb, ze], [xa, yRb, 0], [-xa, yRb, 0], 0, -1, 0);
    quadN([-xa, yEb, -ze], [xa, yEb, -ze], [xa, yRb, 0], [-xa, yRb, 0], 0, -1, 0);
    quadN([-xa, yEb, ze], [xa, yEb, ze], [xa, yEt, ze], [-xa, yEt, ze], 0, 0, 1);
    quadN([-xa, yEb, -ze], [xa, yEb, -ze], [xa, yEt, -ze], [-xa, yEt, -ze], 0, 0, -1);
    for (const sx of [-1, 1]) {
      quadN([sx * xa, yEb, ze], [sx * xa, yRb, 0], [sx * xa, yRt, 0], [sx * xa, yEt, ze], sx, 0, 0);
      quadN([sx * xa, yEb, -ze], [sx * xa, yRb, 0], [sx * xa, yRt, 0], [sx * xa, yEt, -ze], sx, 0, 0);
    }
    // ridge cap
    const rc = 0.1 * s.g;
    const ry = yRt + 0.014 * s.g;
    quadN([-xa, ry, 0], [xa, ry, 0], [xa, ry - rc * 0.3, rc], [-xa, ry - rc * 0.3, rc], 0, 1, 0);
    quadN([-xa, ry, 0], [xa, ry, 0], [xa, ry - rc * 0.3, -rc], [-xa, ry - rc * 0.3, -rc], 0, 1, 0);
    // 2: gable infill above the wall plate, under the roof
    const lift = Hw - base;
    const zc = rise > lift + 1e-4 ? hd * (1 - lift / rise) : 0;
    const apex = zc > 0 ? yRb : Hw;
    for (const sx of [-1, 1]) triN([sx * hw, Hw, -zc], [sx * hw, Hw, zc], [sx * hw, apex, 0], sx, 0, 0);
    roofGeo.attributes.position.needsUpdate = true;
    roofGeo.computeVertexNormals();
    roofGeo.attributes.normal.needsUpdate = true;
  }

  // — Garage door: four sections, slides up behind the header (clipped at the head) —
  const doorClip = new THREE.Plane(new THREE.Vector3(0, -1, 0), OH);
  const doorMat = new THREE.MeshStandardMaterial({ color: '#ebe5d9', roughness: 0.6, clippingPlanes: [doorClip], clipShadows: true });
  const dh = (OH - FL) / 4;
  const doorParts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 4; i++) {
    doorParts.push(box(-0.5, i * dh + 0.006, -0.02, 1, dh - 0.012, 0.04, '#ffffff'));
    doorParts.push(box(-0.47, i * dh + dh * 0.22, 0.02, 0.94, dh * 0.56, 0.008, '#f4f0e8'));
  }
  const doorGeo = merge(doorParts);
  const door = new THREE.Mesh(doorGeo, doorMat);
  door.castShadow = door.receiveShadow = true;
  group.add(door);

  // — Contact shadow under the volume —
  const contactMat = new THREE.MeshBasicMaterial({ map: tex.softbox, color: 0x000000, transparent: true, opacity: 0.5, depthWrite: false, fog: false });
  const contactGeo = new THREE.PlaneGeometry(1, 1);
  contactGeo.rotateX(-Math.PI / 2);
  const contact = new THREE.Mesh(contactGeo, contactMat);
  contact.renderOrder = 1;
  group.add(contact);

  // — Colors —
  const cConc = new THREE.Color('#d6cfc2');
  const cWood = new THREE.Color('#9a7655');
  const cFloor = new THREE.Color('#b9966f');
  const cWall = new THREE.Color('#f3e9d8');
  const cCeil = new THREE.Color('#fff6e6');
  const cDark = new THREE.Color('#4a423a');
  const cLight = new THREE.Color('#e9dcc6');
  const cPend = new THREE.Color(2.6, 2.1, 1.4);
  const cWin = new THREE.Color(0.3, 0.31, 0.33);
  const cWinDusk = new THREE.Color(0.62, 0.6, 0.56);
  const cGlowWarm = new THREE.Color('#ffae62');
  const cTmp = new THREE.Color();
  const insideDay = new THREE.Color(0.1, 0.1, 0.105);
  const insideDusk = new THREE.Color(2.4, 1.6, 0.85);

  /** One small window: backing, flush glass, four frame bars. axis 'z' = on the front wall, 'x' = on the left wall. */
  function win(axis: 'z' | 'x', u: number, cy: number, plane: number, wdt: number, hgt: number, p: number, k: number) {
    if (p < 0.002 || wdt < 0.3) return;
    const w = wdt * p;
    const h = hgt * p;
    const f = 0.05 * Math.min(1, p * 2.5);
    const sgn = axis === 'z' ? 1 : -1;
    const B = (b: Batch, du: number, dy: number, bw: number, bh: number, proud: number, depth: number, c?: THREE.Color) => {
      const off = plane + sgn * (proud - depth / 2);
      if (axis === 'z') b.put(u + du, cy + dy, off, bw, bh, depth, c);
      else b.put(off, cy + dy, u + du, depth, bh, bw, c);
    };
    B(inside, 0, 0, w, h, 0.006, 0.012, cTmp.copy(cWin).lerp(cWinDusk, k));
    B(glass, 0, 0, w, h, 0.022, 0.012);
    B(solids, 0, h / 2 + f / 2, w + 2 * f, f, 0.045, 0.07, cFrame);
    B(solids, 0, -h / 2 - f / 2, w + 2 * f, f, 0.045, 0.07, cFrame);
    B(solids, -w / 2 - f / 2, 0, f, h, 0.045, 0.07, cFrame);
    B(solids, w / 2 + f / 2, 0, f, h, 0.045, 0.07, cFrame);
    if (k > 0.001) {
      cTmp.copy(cGlowWarm).multiplyScalar(0.4 * p);
      const off = plane + sgn * 0.1;
      if (axis === 'z') glow.put(u, cy, off, w * 1.6 + 0.8, h * 1.8 + 0.6, 1, cTmp);
      else glow.put(off, cy, u, w * 1.6 + 0.8, h * 1.8 + 0.6, 1, cTmp, 0, Math.PI / 2);
    }
  }

  function layout(s: AduState, k: number) {
    const x0 = s.bx - s.w / 2;
    const x1 = s.bx + s.w / 2;
    const zf = s.bz + s.d / 2;
    const zb = s.bz - s.d / 2;
    const Hw = H + (1 - s.g) * 0.38;
    const gw = lerp(4.88, 4.4, s.t);
    const gx1 = x1 - lerp(0.61, 0.95, s.t);
    const gx0 = gx1 - gw;
    const gcx = (gx0 + gx1) / 2;
    const zw = zf - T / 2; // wall centerline, front
    wallClad.u.uOrigin.value.set(s.bx, 0, s.bz);
    roofClad.u.uOrigin.value.set(s.bx, 0, s.bz);

    // Walls
    walls.begin();
    walls.put(s.bx, Hw / 2, zb + T / 2, s.w, Hw, T);
    walls.put(x0 + T / 2, Hw / 2, s.bz, T, Hw, s.d - 2 * T);
    walls.put(x1 - T / 2, Hw / 2, s.bz, T, Hw, s.d - 2 * T);
    walls.put((x0 + gx0) / 2, Hw / 2, zw, gx0 - x0, Hw, T);
    walls.put((gx1 + x1) / 2, Hw / 2, zw, x1 - gx1, Hw, T);
    walls.put(gcx, (OH + Hw) / 2, zw, gw, Hw - OH, T);
    walls.end();

    roof.position.set(s.bx, 0, s.bz);
    updateRoof(s, Hw);

    solids.begin();
    glass.begin();
    inside.begin();
    glow.begin(glowBase);

    // Slab and terrace
    const e = s.entry;
    const gxE = gx0 - 1.55 * e;
    solids.put(s.bx, FL / 2, s.bz, s.w + 0.1, FL, s.d + 0.1, cConc);
    const td = lerp(1.7, 2.75, s.porch);
    const tx0 = gxE - 0.45;
    const tx1 = gx1 + 0.45;
    solids.put((tx0 + tx1) / 2, 0.04, zf + td / 2, tx1 - tx0, 0.08, td, cConc);

    // Parapet coping (flat roof only)
    const cp = 1 - s.g;
    if (cp > 0.002) {
      const hc = 0.05 * Math.min(1, cp * 3);
      const y = Hw + hc / 2;
      solids.put(s.bx, y, zw, s.w + 0.06, hc, T + 0.06, cFrame);
      solids.put(s.bx, y, zb + T / 2, s.w + 0.06, hc, T + 0.06, cFrame);
      solids.put(x0 + T / 2, y, s.bz, T + 0.06, hc, s.d - 2 * T, cFrame);
      solids.put(x1 - T / 2, y, s.bz, T + 0.06, hc, s.d - 2 * T, cFrame);
    }

    // Glass wall: four panes rise one after another, mullions with them
    const c: number[] = [];
    for (let i = 0; i < 4; i++) c.push(clamp(s.conv * 1.45 - i * 0.15));
    const ph = OH - FL - 0.05;
    const pw = gw / 4;
    for (let i = 0; i < 4; i++) {
      if (c[i] < 0.002) continue;
      glass.put(gx0 + (i + 0.5) * pw, FL + (ph * c[i]) / 2, zw, pw - 0.05, ph * c[i], 0.02);
    }
    for (let j = 0; j <= 4; j++) {
      const cj = Math.max(c[Math.max(0, j - 1)], c[Math.min(3, j)]);
      if (cj < 0.002) continue;
      const mx = clamp(gx0 + j * pw, gx0 + 0.03, gx1 - 0.03);
      solids.put(mx, FL + ((OH - FL) * cj) / 2, zw, 0.055, (OH - FL) * cj, 0.1, cFrame);
    }
    if (c[0] > 0.002) {
      solids.put(gcx, FL + 0.03, zw, gw, 0.06 * c[0], 0.1, cFrame);
      solids.put(gcx, OH - 0.03, zw, gw * c[3], 0.06, 0.1, cFrame);
    }

    // Garage door
    const dP = clamp(s.conv * 1.3);
    door.visible = dP < 0.999;
    door.position.set(gcx, FL + dP * (OH - FL + 0.06), zf - 0.05);
    door.scale.set(gw, 1, 1);

    // Entry door (detached): leaf + frame, on the front wall left of the glass
    if (e > 0.002) {
      const ex = gx0 - 0.5 - 0.48;
      const eh = 2.1 * e;
      const ew = 0.96 * lerp(0.6, 1, e);
      solids.put(ex, FL + eh / 2, zf + 0.012, ew, eh, 0.05, cWood);
      solids.put(ex - ew / 2 - 0.03, FL + eh / 2, zf + 0.012, 0.06, eh + 0.06, 0.08, cFrame);
      solids.put(ex + ew / 2 + 0.03, FL + eh / 2, zf + 0.012, 0.06, eh + 0.06, 0.08, cFrame);
      solids.put(ex, FL + eh + 0.03, zf + 0.012, ew + 0.12, 0.06, 0.08, cFrame);
      solids.put(ex + ew / 2 - 0.1, FL + eh * 0.48, zf + 0.05, 0.03, 0.3 * e, 0.03, cFrame);
      if (k > 0.001) {
        cTmp.copy(cGlowWarm).multiplyScalar(0.5 * e);
        glow.put(ex, 0.1, zf + 1.1, 2.6, 2.6, 1, cTmp, -Math.PI / 2);
      }
    }

    // Bedroom / bath windows
    const regW = gxE - 0.5 - (x0 + 0.5);
    const fwid = Math.min(1.7, regW - 0.3);
    win('z', (x0 + 0.5 + gxE - 0.5) / 2, 1.62, zf, fwid, 1.35, fwid > 0.5 ? s.winF : 0, k);
    win('x', s.bz - s.d * 0.14, 1.62, x0, 1.6, 1.35, s.winS, k);
    win('x', s.bz + s.d * 0.3, 2.14, x0, 1.1, 0.46, s.cler, k);

    // Interior: liners, kitchen, laundry — seen through the glass
    const iw = s.w - 2 * T;
    const id = s.d - 2 * T;
    inside.put(s.bx, FL + 0.01, s.bz, iw, 0.02, id, cFloor);
    inside.put(s.bx, (H + FL) / 2, zb + T + 0.01, iw, H - FL, 0.02, cWall);
    inside.put(x0 + T + 0.01, (H + FL) / 2, s.bz, 0.02, H - FL, id, cLight);
    inside.put(x1 - T - 0.01, (H + FL) / 2, s.bz, 0.02, H - FL, id, cLight);
    inside.put(s.bx, H - 0.02, s.bz, iw, 0.02, id, cCeil);
    const cl = lerp(1.9, Math.min(3.6, gw - 0.6), s.island);
    const kz = zb + T + 0.36;
    inside.put(gcx, FL + 0.45, kz, cl, 0.9, 0.64, cDark);
    inside.put(gcx, FL + 0.92, kz, cl + 0.04, 0.04, 0.68, cWall);
    inside.put(gcx, 2.0, kz - 0.14, cl, 0.62, 0.36, cLight);
    if (s.island > 0.002) {
      const il = 2.1 * s.island;
      const iz = Math.min(zb + T + 2.3, s.bz + 0.4);
      inside.put(gcx, FL + 0.45 * s.island, iz, il, 0.9 * s.island, 0.9, cDark);
      inside.put(gcx, FL + 0.92 * s.island, iz, il + 0.06, 0.04, 0.96, cWall);
      inside.put(gcx - il * 0.25, 1.95, iz, 0.14 * s.island, 0.16, 0.14, cPend);
      inside.put(gcx + il * 0.25, 1.95, iz, 0.14 * s.island, 0.16, 0.14, cPend);
    }
    if (s.laundry > 0.002) {
      const lx = gx1 - 0.2;
      inside.put(lx + 0.35, FL + 0.9 * s.laundry, kz, 0.68, 1.8 * s.laundry, 0.66, cCeil);
    }
    inside.put(gx0 + 1.2, FL + 0.33, zf - T - 1.9, 2.0, 0.66, 0.85, cLight);

    // Skylights on the front slope (or flat deck)
    if (s.sky > 0.002) {
      const alpha = Math.atan2(roofY.rise, roofY.hd);
      const sz = s.d * 0.23;
      const sw = 1.15 * s.sky;
      const sl = 0.8 * s.sky;
      for (const sxn of [-1, 1]) {
        const sxp = s.bx + sxn * s.w * 0.2;
        const y = roofTop(sz) + 0.008 * Math.cos(alpha);
        const zoff = 0.008 * Math.sin(alpha);
        solids.put(sxp, y, s.bz + sz + zoff, sw + 0.1, 0.03, sl + 0.1, cFrame, alpha);
        inside.put(sxp, y + 0.014, s.bz + sz + zoff, sw, 0.02, sl, cWin, alpha);
        glass.put(sxp, y + 0.026, s.bz + sz + zoff, sw, 0.012, sl, undefined, alpha);
        if (k > 0.001) {
          cTmp.copy(cGlowWarm).multiplyScalar(0.3 * s.sky);
          glow.put(sxp, y + 0.08, s.bz + sz, sw * 2.4, sl * 2.6, 1, cTmp, -Math.PI / 2 + alpha);
        }
      }
    }

    // Covered porch: slim canopy and two posts over the terrace
    if (s.porch > 0.002) {
      const pd = 2.35 * s.porch;
      const px0 = gxE - 0.3;
      const px1 = gx1 + 0.3;
      const py = 2.56;
      solids.put((px0 + px1) / 2, py, zf + pd / 2, px1 - px0, 0.09, pd, cFrame);
      solids.put((px0 + px1) / 2, py - 0.075, zf + pd / 2, px1 - px0 - 0.1, 0.06, Math.max(0, pd - 0.1), cWood);
      const ph2 = (py - 0.1) * smooth(0.2, 1, s.porch);
      solids.put(px0 + 0.06, 0.08 + ph2 / 2, zf + pd - 0.08, 0.08, ph2, 0.08, cFrame);
      solids.put(px1 - 0.06, 0.08 + ph2 / 2, zf + pd - 0.08, 0.08, ph2, 0.08, cFrame);
      if (k > 0.001) {
        cTmp.copy(cGlowWarm).multiplyScalar(0.5 * s.porch);
        glow.put((px0 + px1) / 2, 0.11, zf + pd * 0.55, (px1 - px0) * 1.25, pd * 2.2, 1, cTmp, -Math.PI / 2);
      }
    }

    // Sconces washing the front wall
    if (k > 0.001) {
      const sc = (x: number, a: number) => {
        if (a < 0.01) return;
        cTmp.copy(cGlowWarm).multiplyScalar(0.55 * a);
        glow.put(x, 1.75, zf + 0.07, 1.1, 2.6, 1, cTmp);
        cTmp.copy(cGlowWarm).multiplyScalar(0.9 * a);
        glow.put(x, 2.2, zf + 0.09, 0.3, 0.3, 1, cTmp);
      };
      sc(gx1 + (x1 - gx1) * 0.5, s.conv);
      sc(gxE - 0.32, s.conv * Math.min(1, Math.max(0, (gxE - x0 - 0.5) * 4)));
    }

    // Light spilling out of the glass wall
    if (k > 0.001 && s.conv > 0.01) {
      cTmp.copy(cGlowWarm).multiplyScalar(0.75 * s.conv);
      glow.put(gcx, 0.1, zf + 2.1, gw * 1.6, 6.2, 1, cTmp, -Math.PI / 2);
      cTmp.copy(cGlowWarm).multiplyScalar(0.5 * s.conv);
      glow.put(gcx, OH * 0.55, zf + 0.12, gw * 1.5, OH * 2.0, 1, cTmp);
    }

    solids.end();
    glass.end();
    inside.end();
    glow.end();

    contact.position.set(s.bx, 0.012, s.bz);
    contact.scale.set((s.w + 0.1) / 0.6, 1, (s.d + 0.1) / 0.6);
    insideMat.color.lerpColors(insideDay, insideDusk, k);
    glassMat.emissiveIntensity = 0.35 * k;
    glassMat.reflectivity = lerp(0.5, 0.3, k);
    glassMat.opacity = lerp(0.55, 0.3, k);
  }

  // — Finish: wipe the new cladding up the walls, tween trim colors —
  const wipe = { v: -1 };
  let wipeTween: gsap.core.Tween | null = null;
  let colorTween: gsap.core.Tween | null = null;
  let queued: { name: FinishName; duration: number } | null = null;
  const api: Adu = {
    group,
    layout,
    finish: 'original',
    busy: () => !!(wipeTween?.isActive() || colorTween?.isActive()),
    setFinish(name, duration, delay = 0) {
      if (name === api.finish && !queued) return;
      if (wipeTween && wipeTween.isActive() && wipeTween.progress() > 0) {
        // Let the running wipe finish fast, then start the new one: never a pop.
        queued = { name, duration };
        wipeTween.timeScale(5);
        return;
      }
      wipeTween?.kill();
      queued = null;
      api.finish = name;
      const L = LOOKS[name];
      wallClad.u.uWipe.value = roofClad.u.uWipe.value = -1;
      wallClad.setB(L.wall);
      roofClad.setB(L.roof);
      wipe.v = -0.4;
      const done = () => {
        wallClad.commit();
        roofClad.commit();
        wipeTween = null;
        onChange();
        if (queued) {
          const q = queued;
          queued = null;
          api.setFinish(q.name, q.duration);
        }
      };
      wipeTween = gsap.to(wipe, {
        v: 5.4,
        duration,
        delay,
        ease: 'expo.out',
        onUpdate() {
          wallClad.u.uWipe.value = wipe.v;
          roofClad.u.uWipe.value = wipe.v;
          onChange();
        },
        onComplete: done,
      });
      const f = new THREE.Color(L.frame);
      const fa = new THREE.Color(L.fascia);
      colorTween?.kill();
      const o = { p: 0 };
      const f0 = cFrame.clone();
      const fa0 = cFascia.clone();
      colorTween = gsap.to(o, {
        p: 1,
        duration,
        delay,
        ease: 'expo.out',
        onUpdate() {
          cFrame.lerpColors(f0, f, o.p);
          cFascia.lerpColors(fa0, fa, o.p);
          fasciaMat.color.copy(cFascia);
          onChange();
        },
      });
    },
    dispose() {
      wipeTween?.kill();
      colorTween?.kill();
      ub.dispose();
      roofGeo.dispose();
      doorGeo.dispose();
      contactGeo.dispose();
      [wallClad.mat, roofClad.mat, fasciaMat, solidMat, glassMat, insideMat, doorMat, contactMat].forEach((m) => m.dispose());
    },
  };
  return api;
}
