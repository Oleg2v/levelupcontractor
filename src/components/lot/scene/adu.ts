/** A scale model in feet. Windows keep their opening sizes as the walls and roof move. */
import * as T from 'three';
import { roofOverhang as over, roofSlope as slope, roofThickness } from '../roof';
import { defaultState } from '../../studio/data';
import { solve } from '../../studio/layout';
import { openingsFor, type Opening } from '../../studio/openings';

const cedar = ['#bf9472', '#c29977', '#bd9171', '#c09876', '#c39a79'];
const graphite = '#515550';
const scl = new T.Vector3();
const anchor = new T.Vector3();
const mat = new T.Matrix4();
const euler = new T.Euler();
const rotation = new T.Quaternion();
const color = new T.Color();

export function createAdu() {
  const group = new T.Group(), body = new T.Group();
  group.add(body);
  const box = new T.BoxGeometry();
  const finish = new T.MeshStandardMaterial({ roughness: 0.83 });
  const pieces = new T.InstancedMesh(box, finish, 768);
  pieces.instanceMatrix.setUsage(T.DynamicDrawUsage);
  pieces.castShadow = pieces.receiveShadow = true;
  pieces.frustumCulled = false;
  body.add(pieces);

  const ends = new T.BufferGeometry();
  ends.setAttribute('position', new T.Float32BufferAttribute(new Float32Array(18), 3));
  const gableMat = new T.MeshStandardMaterial({ color: '#c59370', side: T.DoubleSide });
  const gables = new T.Mesh(ends, gableMat);
  gables.castShadow = true;
  body.add(gables);

  const outline = new T.BufferGeometry();
  outline.setAttribute('position', new T.Float32BufferAttribute(new Float32Array(12), 3));
  const selection = new T.LineBasicMaterial({ color: '#ef771f', toneMapped: false });
  const rim = new T.LineLoop(outline, selection);
  group.add(rim);

  // A small ambient contact shadow fades as the detached model descends onto the board.
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d')!;
  const shade = ctx.createRadialGradient(32, 32, 14, 32, 32, 32);
  shade.addColorStop(0, 'rgba(45,33,21,.64)');
  shade.addColorStop(1, 'rgba(45,33,21,0)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, 64, 64);
  const texture = new T.CanvasTexture(c);
  const ambient = new T.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false });
  const shadowGeo = new T.PlaneGeometry();
  const contact = new T.Mesh(shadowGeo, ambient);
  contact.rotation.x = -Math.PI / 2;
  contact.position.y = 0.035;
  group.add(contact);

  let design = { width: 1, depth: 1, apertures: [] as (Opening & { floor: number })[] };
  let index = 0;
  function block(w: number, h: number, d: number, x: number, y: number, z: number, paint: string, tilt = 0) {
    if (w <= 0 || h <= 0 || d <= 0) return;
    anchor.set(x, y, z);
    scl.set(w, h, d);
    rotation.setFromEuler(euler.set(tilt, 0, 0));
    pieces.setMatrixAt(index, mat.compose(anchor, rotation, scl));
    pieces.setColorAt(index++, color.set(paint));
  }
  function setDesign(size: number, stories: 1 | 2, beds: number) {
    const state = { ...defaultState(), sqft: size, beds, stories, baths: stories === 2 ? 1.5 : 1 };
    const solution = solve(state);
    design = {
      width: solution.W, depth: solution.D,
      apertures: solution.floors.flatMap((floor, i) =>
        openingsFor(floor, state, i === 0 ? 'front' : 'none').map(o => ({ ...o, floor: i }))),
    };
  }
  function shape(w: number, d: number, h: number) {
    index = 0;
    const slab = 0.42;
    block(w, slab, d, 0, slab / 2, 0, '#aa9f8e');
    block(w - .04, h, d - .04, 0, slab + h / 2, 0, cedar[1]);
    // Timber courses keep the same spacing and use a fixed palette across all sizes.
    for (let i = 0; i < Math.ceil(h / 0.85); i++) {
      const height = Math.min(0.81, h - i * 0.85);
      block(w, height, d, 0, slab + i * 0.85 + height / 2, 0, cedar[i % cedar.length]);
    }
    const eave = slab + h, pitch = Math.atan(slope);
    const ridge = eave + d * slope / 2;
    const endPos = ends.getAttribute('position') as T.BufferAttribute;
    for (let i = 0; i < 2; i++) {
      const x = (i - 0.5) * w;
      endPos.setXYZ(i * 3, x, eave, -d / 2);
      endPos.setXYZ(i * 3 + 1, x, ridge, 0);
      endPos.setXYZ(i * 3 + 2, x, eave, d / 2);
    }
    endPos.needsUpdate = true;
    ends.computeVertexNormals();
    ends.computeBoundingSphere();
    const half = d / 2 + over, length = half / Math.cos(pitch);
    for (const sign of [-1, 1]) {
      const y = ridge - half * slope / 2 + 0.08;
      block(w + over * 2, roofThickness, length, 0, y, sign * half / 2, graphite, sign * pitch);
      for (let x = -w / 2 + 1; x < w / 2; x += 2) {
        block(.08, .08, length, x, y + .175, sign * half / 2, '#62675f', sign * pitch);
      }
    }
    for (const o of design.apertures) {
      const isEnd = o.side === 'w' || o.side === 'e';
      const sign = o.side === 'w' || o.side === 'n' ? -1 : 1;
      const span = isEnd ? d : w;
      const at = (o.at / (isEnd ? design.depth : design.width) - .5) * span;
      const bottom = slab + o.sill + o.floor * 9.25;
      const height = Math.min(o.h, eave - bottom - 0.35);
      if (height <= .35) continue;
      const y = bottom + height / 2;
      const plane = sign * (isEnd ? w : d) / 2;
      const frame = (width: number, ht: number, offset: number, along: number, paint: string) => {
        const outward = plane + sign * offset;
        if (isEnd) block(.12, ht, width, outward, y, at + along, paint);
        else block(width, ht, .12, at + along, y, outward, paint);
      };
      frame(o.w, height, .052, 0, '#4c483e');
      frame(o.w - .38, height - .38, .125, 0, o.kind === 'door' ? '#634a36' : '#46595c');
      if (o.w >= 4) frame(.15, height - .2, .195, 0, '#393c36');
    }
    pieces.count = index;
    pieces.instanceMatrix.needsUpdate = true;
    if (pieces.instanceColor) pieces.instanceColor.needsUpdate = true;
    pieces.computeBoundingSphere();
    const points = outline.getAttribute('position') as T.BufferAttribute;
    const corners = [[-1,-1],[1,-1],[1,1],[-1,1]];
    corners.forEach(([x,z], i) => points.setXYZ(i, x*(w/2+.15), .12, z*(d/2+.15)));
    points.needsUpdate = true;
    outline.computeBoundingSphere();
    contact.scale.set(w * 1.7, d * 1.7, 1);
  }
  function elevation(feet: number) {
    body.position.y = feet;
    ambient.opacity = Math.max(0.05, .5 - feet / 65);
  }
  return {
    group, body, setDesign, shape, elevation,
    opacity(value: number) {
      group.visible = value > 0;
      for (const m of [finish, gableMat, selection]) {
        m.opacity = value;
        m.transparent = value < 1;
        m.depthWrite = value >= 1;
      }
      contact.visible = value >= .6;
      pieces.castShadow = gables.castShadow = value >= .5;
    },
    invalid(value: boolean) {
      selection.color.set(value ? '#cc3e18' : '#ef771f');
      // A recorded wall may cover an invalid proposal; keep its outline legible through the wall.
      selection.depthTest = !value;
      rim.renderOrder = value ? 4 : 0;
    },
    dispose() {
      group.removeFromParent();
      pieces.dispose();
      for (const item of [box, ends, outline, shadowGeo, finish, gableMat, selection, ambient, texture]) item.dispose();
    },
  };
}
