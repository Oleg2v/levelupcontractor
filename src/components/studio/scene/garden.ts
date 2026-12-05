/**
 * Place scanned plants and furniture in the builder's feet-based lot. Each source primitive
 * shares one instanced draw across the site. Size drags update transforms, never model buffers.
 */
import {
  type BufferGeometry, Camera, DoubleSide, DynamicDrawUsage, Group,
  InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, Object3D, PlaneGeometry, Vector3,
  type Material,
} from 'three';
import type { Decoration, DecorationKind, Footprint } from './batch';
import type { LookAssets } from './look-assets';
import { lawnBlades } from './lawn';
import { contactShade, FOOTPRINT_MARGIN } from './contact-shade';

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
  private owned: (Material | BufferGeometry)[] = [];
  private dirty = true;
  private lastX = Infinity;
  private lastZ = Infinity;
  private previousLight = -1;

  private constructor(private assets: LookAssets) {
    for (const [name, group] of assets.models) {
      const draws: Draw[] = [];
      group.traverse((source) => {
        if (!(source instanceof Mesh)) return;
        const mat = source.material;
        const fruit = !Array.isArray(mat) && mat.name.toLowerCase().includes('citrus fruit');
        if (!Array.isArray(mat) && mat.name === 'canopy') mat.alphaToCoverage = true;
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
      const shade = contactShade(64);
      this.ground = shade;
      this.owned.push(shade.geometry, shade.material);
      this.root.add(this.ground);
    }
  }

  static async create(assets: LookAssets): Promise<Garden> {
    const garden = new Garden(assets);
    if (assets.tier === 'high') {
      const lawn = garden.lawn = await lawnBlades();
      garden.owned.push(lawn.geometry, lawn.material as Material);
      garden.root.add(lawn);
    }
    return garden;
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
      for (const [key, { a, b, current: c }] of this.contacts) {
        c.x = mix(a.x, b.x, t); c.z = mix(a.z, b.z, t);
        c.w = mix(a.w, b.w, t); c.d = mix(a.d, b.d, t); c.alpha = mix(a.alpha, b.alpha, t);
        if (t === 1 && !b.alpha) this.contacts.delete(key);
      }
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
    if (kind === 'citrus') return 'island-tree';
    if (kind === 'tree') return this.assets.tier === 'high' ? 'island-tree' : 'tree-lod-1';
    if (kind === 'round-shrub') return 'shrub-round';
    if (kind === 'pot') return 'entry-pot';
    return kind;
  }

  private placeContactShade(): void {
    const ground = this.ground;
    if (!ground) return;
    const contact = ground.geometry.getAttribute('contact');
    let i = 0;
    for (const { current: c } of this.contacts.values()) {
      if (c.alpha <= 0 || i >= ground.instanceMatrix.count) continue;
      this.matrix.makeScale(c.w + 2 * FOOTPRINT_MARGIN, 1, c.d + 2 * FOOTPRINT_MARGIN)
        .setPosition(c.x + c.w / 2, .136, c.z + c.d / 2);
      ground.setMatrixAt(i, this.matrix); contact.setXY(i++, c.alpha, 0);
    }
    for (const { kind, current: c } of this.states.values()) {
      if (kind !== 'tree' && kind !== 'citrus' && kind !== 'jacaranda') continue;
      if (c.scale < .001 || i >= ground.instanceMatrix.count) continue;
      const diameter = 4.8 * c.scale;
      this.matrix.makeScale(diameter, 1, diameter).setPosition(c.x, c.y + .012, c.z);
      ground.setMatrixAt(i, this.matrix); contact.setXY(i++, Math.min(1, c.scale), 1);
    }
    ground.count = i; ground.instanceMatrix.needsUpdate = true; contact.needsUpdate = true;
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
    if (this.dirty) this.placeContactShade();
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
