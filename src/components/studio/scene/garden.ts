/**
 * Place scanned plants and furniture in the builder's feet-based lot. Each source primitive
 * shares one instanced draw across the site. Size drags update transforms, never model buffers.
 */
import {
  BufferAttribute, BufferGeometry, Camera, CanvasTexture, Color, DoubleSide, DynamicDrawUsage, Group,
  InstancedBufferAttribute, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshLambertMaterial, Object3D, PlaneGeometry, Vector3,
  type Material,
} from 'three';
import type { Decoration, DecorationKind, Footprint } from './batch';
import type { LookAssets } from './look-assets';

type Pose = Omit<Decoration, 'key' | 'kind'>;
interface ScaleFade { start: number; from: number; to: number }
interface Motion { kind: DecorationKind; mirror: boolean; a: Pose; b: Pose; current: Pose; directScale?: ScaleFade }
type Contact = Footprint & { alpha: number };
interface ContactMotion { a: Contact; b: Contact; current: Contact }
interface Draw { mesh: InstancedMesh; local: Matrix4; fruit: boolean }
interface Atlas { draws: Draw[]; board: boolean }
const FEET = 3.28084;
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const hash = (name: string) => Array.from(name).reduce((v, c) => Math.imul(v ^ c.charCodeAt(0), 16777619), 2166136261) >>> 0;
const scaleOf = (kind: DecorationKind) => kind === 'shrub' ? .68 : kind === 'round-shrub' ? 2.3 : kind === 'periwinkle' ? 1.72 : 1;

function contactMaterial(): MeshBasicMaterial {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d')!, pixels = ctx.createImageData(128, 128);
  for (let y = 0; y < 128; y++) for (let x = 0; x < 128; x++) {
    const edge = Math.min(x, y, 127 - x, 127 - y);
    pixels.data[4 * (y * 128 + x) + 3] = Math.round(255 * (1 - Math.exp(-edge * edge / 25)));
  }
  ctx.putImageData(pixels, 0, 0);
  const material = new MeshBasicMaterial({ map: new CanvasTexture(canvas), color: 0x281e12, transparent: true, opacity: .28, depthWrite: false });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = 'attribute float contactAlpha; varying float vContactAlpha;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvContactAlpha = contactAlpha;');
    shader.fragmentShader = 'varying float vContactAlpha;\n' + shader.fragmentShader.replace('#include <alphamap_fragment>', '#include <alphamap_fragment>\ndiffuseColor.a *= vContactAlpha;');
  };
  return material;
}

/** Small clumps share one three-blade mesh. At this height the patio and beds cover the lawn. */
function blades(): InstancedMesh {
  const vertices: number[] = [];
  for (let i = 0; i < 3; i++) {
    const a = i * 2.4, x = Math.sin(a) * .10, z = Math.cos(a) * .10;
    vertices.push(x - .023, .003, z, x + .023, .003, z, x * 1.55, .083 + i * .012, z * 1.35);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(vertices), 3)); geometry.computeVertexNormals();
  const material = new MeshLambertMaterial({ color: 0x59713c, side: DoubleSide });
  const mesh = new InstancedMesh(geometry, material, 9500), dummy = new Object3D(), color = new Color();
  let seed = 7631;
  const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  for (let i = 0; i < mesh.count; i++) {
    dummy.position.set(-35 + random() * 123, 0, -39 + random() * 122);
    dummy.rotation.y = random() * 6.28; dummy.scale.setScalar(.65 + random() * .75); dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix); color.setScalar(.60 + random() * .40); mesh.setColorAt(i, color);
  }
  mesh.receiveShadow = true;
  return mesh;
}

export class Garden {
  readonly root = new Group();
  private templates = new Map<string, Atlas>();
  private states = new Map<string, Motion>();
  private contacts = new Map<string, ContactMotion>();
  private cameraPosition = new Vector3();
  private dummy = new Object3D();
  private matrix = new Matrix4();
  private billboardMaterials: MeshBasicMaterial[] = [];
  private ground: InstancedMesh | null = null;
  private lawn: InstancedMesh | null = null;
  private owned: (Material | BufferGeometry | CanvasTexture)[] = [];
  private dirty = true;
  private lastX = Infinity;
  private lastZ = Infinity;
  private previousLight = -1;

  constructor(private assets: LookAssets) {
    for (const [name, group] of assets.models) {
      const draws: Draw[] = [];
      group.traverse((source) => {
        if (!(source instanceof Mesh)) return;
        const mat = source.material;
        const fruit = !Array.isArray(mat) && mat.name.toLowerCase().includes('citrus fruit');
        const mesh = new InstancedMesh(source.geometry, mat, 192);
        mesh.count = 0; mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false;
        mesh.instanceMatrix.setUsage(DynamicDrawUsage);
        this.root.add(mesh); draws.push({ mesh, local: source.matrixWorld.clone(), fruit });
      });
      this.templates.set(name, { draws, board: false });
    }
    const plane = new PlaneGeometry(1, 1);
    this.owned.push(plane);
    for (const [name, map] of assets.trees) {
      const material = new MeshBasicMaterial({ map, alphaTest: .35, side: DoubleSide });
      this.billboardMaterials.push(material); this.owned.push(material);
      const mesh = new InstancedMesh(plane, material, 48); mesh.count = 0; mesh.castShadow = true;
      mesh.frustumCulled = false; mesh.instanceMatrix.setUsage(DynamicDrawUsage);
      this.root.add(mesh);
      const span = name === 'jacaranda' ? 29 : 5.9 * FEET;
      const local = new Matrix4().makeScale(span, span, 1).setPosition(0, span * .393, 0);
      this.templates.set(name, { draws: [{ mesh, local, fruit: false }], board: true });
    }
    if (assets.tier === 'high') {
      const geometry = new PlaneGeometry(1, 1); geometry.rotateX(-Math.PI / 2);
      geometry.setAttribute('contactAlpha', new InstancedBufferAttribute(new Float32Array(16), 1).setUsage(DynamicDrawUsage));
      const material = contactMaterial();
      this.owned.push(geometry, material, material.map as CanvasTexture);
      this.ground = new InstancedMesh(geometry, material, 16); this.ground.count = 0; this.ground.frustumCulled = false;
      this.lawn = blades(); this.owned.push(this.lawn.geometry, this.lawn.material as Material);
      this.root.add(this.ground, this.lawn);
    }
  }

  set(anchors: Decoration[], footprints: Footprint[], direct: boolean, drag = false): void {
    const next = new Map<string, Motion>();
    const now = performance.now();
    const scaleFade = (previous: Motion | undefined, from: number, to: number): ScaleFade | undefined =>
      !drag || Math.abs(from - to) < .001 ? undefined : previous?.directScale?.to === to ? previous.directScale : { start: now, from, to };
    for (const anchor of anchors) {
      if (this.assets.tier === 'mid' && ['periwinkle', 'shrub', 'round-shrub'].includes(anchor.kind) && hash(anchor.key) % 3 === 0) continue;
      const old = this.states.get(anchor.key);
      const a = direct ? { ...anchor, scale: drag ? old?.current.scale ?? 0 : anchor.scale } : old?.current || { ...anchor, scale: 0 };
      next.set(anchor.key, { kind: anchor.kind, mirror: !!(hash(anchor.key) & 2), a, b: anchor, current: { ...a }, directScale: scaleFade(old, a.scale, anchor.scale) });
    }
    if (!direct || drag) for (const [key, old] of this.states) {
      if (!next.has(key) && old.current.scale > .001) {
        const a = { ...old.current };
        next.set(key, { kind: old.kind, mirror: old.mirror, a, b: { ...a, scale: 0 }, current: { ...a }, directScale: scaleFade(old, a.scale, 0) });
      }
    }
    this.states = next;
    this.dirty = true;
    if (this.ground) {
      const contacts = new Map<string, ContactMotion>();
      for (const footprint of footprints) {
        const b = { ...footprint, alpha: 1 }, old = this.contacts.get(b.key);
        const a = direct ? b : old?.current || { ...b, alpha: 0 };
        contacts.set(b.key, { a, b, current: { ...a } });
      }
      if (!direct) for (const [key, old] of this.contacts) if (!contacts.has(key) && old.current.alpha > 0) {
        const a = old.current;
        contacts.set(key, { a, b: { ...a, alpha: 0 }, current: { ...a } });
      }
      this.contacts = contacts;
    }
  }

  update(t: number): void {
    for (const [key, item] of this.states) {
      const { a, b, current: c } = item;
      c.x = mix(a.x, b.x, t); c.y = mix(a.y, b.y, t); c.z = mix(a.z, b.z, t);
      if (!item.directScale) c.scale = mix(a.scale, b.scale, t);
      c.yaw = mix(a.yaw, b.yaw, t);
      if (t === 1 && !b.scale && !item.directScale) this.states.delete(key);
    }
    if (this.ground) {
      const alpha = this.ground.geometry.getAttribute('contactAlpha');
      let i = 0;
      for (const [key, { a, b, current: c }] of this.contacts) {
        c.x = mix(a.x, b.x, t); c.z = mix(a.z, b.z, t);
        c.w = mix(a.w, b.w, t); c.d = mix(a.d, b.d, t); c.alpha = mix(a.alpha, b.alpha, t);
        if (t === 1 && !b.alpha) this.contacts.delete(key);
        if (c.alpha <= 0 || i >= this.ground.instanceMatrix.count) continue;
        this.matrix.makeScale(c.w + 3.2, 1, c.d + 3.2).setPosition(c.x + c.w / 2, .136, c.z + c.d / 2);
        this.ground.setMatrixAt(i, this.matrix); alpha.setX(i++, c.alpha);
      }
      this.ground.count = i; this.ground.instanceMatrix.needsUpdate = true; alpha.needsUpdate = true;
    }
    this.dirty = true;
  }

  /** Existing anchors track the pointer immediately. Plants entering or leaving a size
   * threshold keep their own clock across subsequent input events. */
  advanceDirect(now: number): boolean {
    let active = false;
    for (const [key, item] of this.states) {
      const fade = item.directScale;
      if (!fade) continue;
      const t = Math.min(1, Math.max(0, (now - fade.start) / 350));
      item.current.scale = mix(fade.from, fade.to, 1 - (1 - t) ** 3);
      this.dirty = true;
      if (t < 1) active = true;
      else if (fade.to === 0) this.states.delete(key);
      else item.directScale = undefined;
    }
    return active;
  }

  private assetName(kind: DecorationKind): string {
    if (kind === 'citrus' || kind === 'tree') return this.assets.tier === 'high' ? 'island-tree' : kind === 'citrus' ? 'tree-lod-0' : 'tree-lod-1';
    if (kind === 'round-shrub') return 'shrub-round';
    if (kind === 'pot') return 'entry-pot';
    return kind;
  }

  /** Billboards turn with the orbit, while the mesh instances retain their planting rotations. */
  orient(camera: Camera, dusk: number): void {
    if (dusk !== this.previousLight) {
      for (const mat of this.billboardMaterials) mat.color.setRGB(mix(.96, .18, dusk), mix(.92, .18, dusk), mix(.88, .27, dusk));
      this.previousLight = dusk;
    }
    this.cameraPosition.copy(camera.position);
    this.root.worldToLocal(this.cameraPosition);
    const { x, z } = this.cameraPosition;
    const moved = Math.abs(x - this.lastX) + Math.abs(z - this.lastZ) > .01;
    if (!this.dirty && !moved) return;
    this.lastX = x; this.lastZ = z;
    for (const template of this.templates.values()) if (this.dirty || template.board) for (const draw of template.draws) draw.mesh.count = 0;
    for (const item of this.states.values()) {
      const template = this.templates.get(this.assetName(item.kind));
      if (!template || (!this.dirty && !template.board)) continue;
      const p = item.current;
      if (p.scale < .001) continue;
      const copies = item.kind === 'round-shrub' ? (this.assets.tier === 'high' ? 3 : 1) : 1;
      for (let i = 0; i < copies; i++) {
        this.dummy.position.set(p.x, p.y, p.z);
        this.dummy.rotation.y = template.board ? Math.atan2(x - p.x, z - p.z) + (item.mirror ? Math.PI : 0) : p.yaw + i * 2.4;
        this.dummy.scale.setScalar(p.scale * (template.board ? 1 : FEET * scaleOf(item.kind)));
        this.dummy.updateMatrix();
        for (const part of template.draws) {
          if ((part.fruit && item.kind !== 'citrus') || part.mesh.count >= part.mesh.instanceMatrix.count) continue;
          part.mesh.setMatrixAt(part.mesh.count++, this.matrix.multiplyMatrices(this.dummy.matrix, part.local));
        }
      }
    }
    for (const template of this.templates.values()) if (this.dirty || template.board) for (const draw of template.draws) draw.mesh.instanceMatrix.needsUpdate = true;
    this.dirty = false;
  }

  dispose(): void {
    this.root.traverse((object) => { if (object instanceof InstancedMesh) object.dispose(); });
    this.root.removeFromParent();
    for (const resource of this.owned) resource.dispose();
    this.assets.dispose();
  }
}
