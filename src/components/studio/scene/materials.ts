/**
 * ADU Studio: the materials. What each finish level looks like (colors aim to match real
 * products), as one table. Materials are made once, the first time a part uses them, and then
 * only updated in place: a change of finish level sets colors and textures, it never creates a
 * material or compiles a shader.
 *
 * Matte surfaces use the cheap Lambert shader; only surfaces whose gloss shows use the
 * physically based one.
 */
import { Color, MeshLambertMaterial, MeshStandardMaterial, type Material, type Texture } from 'three';
import type { Level, State } from '../data';
import { texture, type TexName } from './textures';
import type { LookAssets, Surface } from './look-assets';

interface Spec { c: string; t?: TexName | null; r?: number; m?: number; e?: string; ei?: number; o?: number }
type Tx = [string, TexName | null];

const EXT: Record<Level, { wall: Tx; accent: Tx | null; trim: string; roof: Tx; door: [string, TexName | null, DoorStyle]; garage: Tx }> = {
  essential: { wall: ['#cbd2db', 'stucco'], accent: null, trim: '#f2f1ec', roof: ['#7d848d', 'shingle'], door: ['#353b41', null, 'panel'], garage: ['#f1f0ec', 'garage'] },
  signature: { wall: ['#f0eee9', 'smooth'], accent: ['#f3f1ec', 'batten'], trim: '#1d1d1d', roof: ['#2d2f32', 'shingle'], door: ['#1f1f1f', null, 'glass'], garage: ['#3a3c3f', 'garage'] },
  luxe: { wall: ['#ebe6dc', 'smooth'], accent: ['#ffffff', 'cedar'], trim: '#4a3a2b', roof: ['#3b3631', 'seam'], door: ['#ffffff', 'cedar', 'wood'], garage: ['#ffffff', 'cedar'] },
};
const KIT: Record<Level, { base: string; up: string; counter: Tx; splash: Tx }> = {
  essential: { base: '#edebe5', up: '#edebe5', counter: ['#e6e4df', null], splash: ['#e6e4df', null] },
  signature: { base: '#3d4a5a', up: '#f1efea', counter: ['#f4f3ef', 'marble'], splash: ['#ffffff', 'subway'] },
  luxe: { base: '#8a6443', up: '#8a6443', counter: ['#f7f6f2', 'marble'], splash: ['#f7f6f2', 'marble'] },
};
const BATH: Record<Level, { vanity: Tx; fixture: [string, number, number]; wall: [string, TexName, number]; floor: [string, TexName, number] }> = {
  essential: { vanity: ['#eeece7', null], fixture: ['#c3c6c9', 0.75, 0.25], wall: ['#f6f6f4', 'subway', 2], floor: ['#e2e0db', 'tile', 2] },
  signature: { vanity: ['#b68b5e', 'planks'], fixture: ['#1c1c1c', 0.3, 0.45], wall: ['#d3d1cc', 'tileLg', 4], floor: ['#bcbab5', 'tileLg', 4] },
  luxe: { vanity: ['#6a4a33', 'planks'], fixture: ['#b8925a', 0.85, 0.3], wall: ['#ddd3c4', 'stoneTile', 4], floor: ['#d6cbbb', 'stoneTile', 4] },
};
const FLOOR: Record<Level, [string, TexName, number]> = {
  essential: ['#d3b690', 'planks', 0.75],
  signature: ['#b9926c', 'planksWide', 0.65],
  luxe: ['#c29d72', 'planksWide', 0.45],
};

export type DoorStyle = 'panel' | 'glass' | 'wood';
export const doorStyle = (s: State): DoorStyle => EXT[s.fx].door[2];
/** Feet per tile of the bathroom floor and shower wall. */
export const bathUnit = (s: State): number => BATH[s.fb].floor[2];

function specs(s: State): Record<string, Spec> {
  const x = EXT[s.fx], k = KIT[s.fk], b = BATH[s.fb], f = FLOOR[s.ff];
  return {
    siding: { c: x.wall[0], t: x.wall[1] },
    // (Essential has no accent: the front wall then looks like the others)
    accent: x.accent ? { c: x.accent[0], t: x.accent[1] } : { c: x.wall[0], t: x.wall[1] },
    wallIn: { c: '#f3f0ea', r: 0.95 },
    cap: { c: '#34312d', r: 1 },
    ridge: { c: x.roof[0], t: x.roof[1], r: .87 },
    soffit: { c: '#d3d4cf', r: .87 },
    cmu: { c: '#cdcac3', t: 'cmu', r: .96 },
    frost: { c: '#4c575c', r: .42, m: .12 },
    windowScreen: { c: '#6c7579', t: 'screen', r: .25, m: .08 },
    patioWood: { c: '#af7a48', t: 'planks', r: .8 },
    patioMetal: { c: '#424546', r: .62, m: .26 },
    patioPot: { c: '#9f5438', r: .89 },
    patioLeaf: { c: '#587842', r: .92 },
    roof: { c: x.roof[0], t: x.roof[1], r: s.fx === 'luxe' ? 0.45 : 0.85, m: s.fx === 'luxe' ? 0.35 : 0 },
    membrane: { c: '#a3a19d', r: 0.95 },
    trim: { c: x.trim, r: 0.55 },
    door: { c: x.door[0], t: x.door[1], r: 0.5 },
    garageDoor: { c: x.garage[0], t: x.garage[1], r: 0.6 },
    glass: { c: '#697782', t: 'glazing', r: .14, m: .12 },
    cutGlass: { c: '#a9cbe0', r: 0.1, m: 0.1 },
    slab: { c: '#c9c4bb', t: 'concrete', r: 0.95 },
    floor: { c: f[0], t: f[1], r: f[2] },
    bathFloor: { c: b.floor[0], t: b.floor[1], r: 0.5 },
    showerFloor: { c: b.floor[0], t: b.floor[1], r: 0.5 },
    showerWall: { c: b.wall[0], t: b.wall[1], r: 0.35 },
    vanity: { c: b.vanity[0], t: b.vanity[1], r: 0.6 },
    fixture: { c: b.fixture[0], m: b.fixture[1], r: b.fixture[2] },
    cabinet: { c: k.base, r: 0.55 },
    cabinetUp: { c: k.up, r: 0.55 },
    counter: { c: k.counter[0], t: k.counter[1], r: 0.25 },
    backsplash: { c: k.splash[0], t: k.splash[1], r: 0.3 },
    steel: { c: '#b9bdc0', r: 0.3, m: 0.75 },
    black: { c: '#1f1f1f', r: 0.4 },
    appliance: { c: '#f1f1ef', r: 0.4 },
    porcelain: { c: '#fbfbf9', r: 0.2 },
    mirror: { c: '#cfdbe0', r: 0.05, m: 0.9 },
    showerGlass: { c: '#cfe3ea', r: 0.05, o: 0.25 },
    wood: { c: '#b88a5a', t: 'planks', r: 0.7 },
    woodDark: { c: '#6b4a33', r: 0.6 },
    linen: { c: '#f5f2ec', r: 1 },
    throw: { c: '#b9a38a', r: 1 },
    fabric: { c: '#8f9296', r: 1 },
    fabric2: { c: '#b9a68b', r: 1 },
    rug: { c: '#e2d9cc', r: 1 },
    shelf: { c: '#ece6db', r: 0.8 },
    stair: { c: f[0], t: f[1], r: 0.7 },
    void: { c: '#2b2724', r: 1 },
    rail: { c: '#1f1f1f', r: 0.4, m: 0.4 },
    pot: { c: '#d8d3ca', r: 0.8 },
    leaf: { c: '#5f7d43', r: 0.9 },
    car1: { c: '#7d8d99', r: 0.3, m: 0.5 },
    car2: { c: '#efefed', r: 0.3, m: 0.3 },
    glassDark: { c: '#1b2228', r: 0.1, m: 0.5 },
    tire: { c: '#1a1a1a', r: 0.9 },
    house: { c: '#b4b3a9', t: 'stucco' },
    neighborSand: { c: '#bcb5a9', t: 'stucco', r: .96 },
    neighborRoof: { c: '#80766c', t: 'shingle', r: .94 },
    neighborGlass: { c: '#77817e', t: 'screen', r: .34, m: .15 },
    houseRoof: { c: '#5b5e62', t: 'shingle' },
    houseTrim: { c: '#f2f1ec', r: 0.6 },
    houseDoor: { c: '#3a3d40', r: 0.5 },
    grass: { c: '#81965c', t: 'grass', r: 1 },
    patio: { c: '#c6b8a2', t: 'pavers', r: 0.95 },
    drive: { c: '#cfcac2', t: 'concrete', r: 0.95 },
    asphalt: { c: '#4a4b4d', t: 'concrete', r: 0.95 },
    split: { c: '#ff6e00', r: 0.6, e: '#ff6e00', ei: 0.25 },
    deck: { c: '#a87a52', t: 'deck', r: 0.8 },
    fence: { c: '#9c7a55', t: 'deck', r: 0.9 },
    trunk: { c: '#6e5640', r: 1 },
    canopy: { c: '#6f8f4e', r: 1 },
    canopy2: { c: '#87a35c', r: 1 },
    shrub: { c: '#5c7d45', r: 1 },
    mulch: { c: '#5a4434', r: 1 },
    flower: { c: '#d7a9b4', r: 1 },
    solar: { c: '#1d2b45', r: 0.25, m: 0.5 },
    bulb: { c: '#fff3d6', e: '#ffcf8a', ei: 0 },
    stone: { c: '#9c8165', t: 'concrete', r: 0.95 },
  };
}

/** Procedural tiles required by the chosen geometry and finishes. */
export function modelTiles(s: State, parts: { mat: string }[]): Set<TexName> {
  const table = specs(s), names = new Set<TexName>();
  for (const { mat } of parts) {
    const name = table[mat]?.t;
    if (name) names.add(name);
  }
  return names;
}

/** Materials whose gloss or metal shows; `roof` is here because the Luxe roof is metal. */
const GLOSSY = new Set(['roof', 'trim', 'door', 'garageDoor', 'glass', 'cutGlass', 'floor', 'bathFloor', 'showerFloor', 'showerWall', 'vanity', 'fixture', 'cabinet', 'cabinetUp', 'counter', 'backsplash', 'steel', 'black', 'appliance', 'porcelain', 'mirror', 'showerGlass', 'woodDark', 'stair', 'rail', 'car1', 'car2', 'glassDark', 'houseTrim', 'houseDoor', 'solar']);

const EXTERIOR = new Set(['neighborSand', 'neighborRoof', 'neighborGlass', 'siding', 'accent', 'house', 'houseRoof', 'grass', 'fence', 'mulch', 'patio', 'slab', 'drive', 'stone', 'ridge', 'soffit', 'cmu', 'frost', 'windowScreen']);
const PROXIES = new Set(['trunk', 'canopy', 'canopy2', 'shrub', 'flower', 'patioWood', 'patioMetal', 'patioPot', 'patioLeaf']);
const surfaces: Record<string, Surface> = { house: 'stucco', neighborSand: 'stucco', grass: 'lawn', patio: 'concrete', drive: 'concrete', slab: 'concrete', stone: 'concrete', mulch: 'mulch', fence: 'cedar' };
const scannedColors: Record<string, string> = { grass: '#a0bb86', patio: '#fffdf9', slab: '#ddd8ca', drive: '#e8e8e0', stone: '#c5a594', fence: '#b3d9ef', mulch: '#a4a29b' };
const finishMaps = new Set(['siding', 'accent', 'door', 'garageDoor', 'roof', 'ridge', 'floor', 'stair', 'bathFloor', 'showerFloor', 'showerWall', 'counter', 'backsplash', 'vanity']);
type Mat = MeshLambertMaterial | MeshStandardMaterial;

export class Materials {
  private made = new Map<string, Mat>();
  private table: Record<string, Spec>;
  private dusk = false;
  private look: LookAssets | null = null;

  constructor(s: State, private physical = false) { this.table = specs(s); }
  /** Only finishes whose maps change need the interruption shader. */
  blends(name: string): boolean { return finishMaps.has(name); }
  enhance(assets: LookAssets): void {
    this.look = assets;
    for (const [name, mat] of this.made) this.set(name, mat);
  }

  /** Base materials participate in finish changes even while a temporary fade mesh draws them. */
  values(): IterableIterator<Mat> { return this.made.values(); }

  get(name: string): Material {
    let m = this.made.get(name);
    if (!m) {
      const sp = this.table[name] || this.table.wood;
      m = (GLOSSY.has(name) || (this.physical && EXTERIOR.has(name))) ? new MeshStandardMaterial() : new MeshLambertMaterial();
      if (sp.o !== undefined) { m.transparent = true; m.opacity = sp.o; }
      m.name = name;
      this.made.set(name, m);
      this.set(name, m);
    }
    return m;
  }

  private set(name: string, m: Mat): void {
    const sp = this.table[name] || this.table.wood;
    const surface = surfaces[name], fixed = surface && this.look?.colors[surface];
    const finish = sp.t === 'stucco' || sp.t === 'smooth' ? 'stucco' : sp.t === 'cedar' ? 'cedar' : undefined;
    let colorMap: Texture | undefined = fixed || undefined;
    if (!colorMap && finish) colorMap = this.look?.finishes[finish];
    m.color.set(fixed && scannedColors[name] || sp.c);
    if (fixed && name === 'patio') m.color.multiplyScalar(1.48);
    m.map = colorMap || texture(sp.t);
    if (name === 'grass' && this.look?.lawnShader && m.onBeforeCompile !== this.look.lawnShader) {
      m.onBeforeCompile = this.look.lawnShader;
      m.needsUpdate = true;
    }
    m.visible = !this.look || !PROXIES.has(name);
    if (m instanceof MeshStandardMaterial) {
      // Stable site normals do not alter the finish-transition shader or its UV transform.
      const normal = surface && this.look?.normals[surface] || null;
      if (!!m.normalMap !== !!normal) m.needsUpdate = true;
      m.normalMap = normal;
      m.normalScale.setScalar(name === 'grass' ? .46 : name === 'fence' ? .62 : surface === 'concrete' ? .16 : .28);
      if (name === 'glass' || name === 'windowScreen') m.envMapIntensity = 1.35;
    }
    if (m instanceof MeshStandardMaterial) { m.roughness = sp.r ?? 0.85; m.metalness = sp.m ?? 0; }
    let e = sp.e || '#000000', ei = sp.ei ?? 0;
    if (name === 'glass' || name === 'windowScreen' || name === 'frost') { e = this.dusk ? '#ffac64' : '#000000'; ei = this.dusk ? (name === 'windowScreen' ? .38 : .85) : 0; }
    if (name === 'bulb') ei = this.dusk ? 2.2 : 0;
    (m.emissive as Color).set(e);
    m.emissiveIntensity = ei;
  }

  /** The finish levels changed: update what exists. */
  apply(s: State): void {
    this.table = specs(s);
    for (const [name, m] of this.made) this.set(name, m);
  }
  setDusk(dusk: boolean): void {
    this.dusk = dusk;
    for (const name of ['glass', 'windowScreen', 'frost', 'bulb']) { const m = this.made.get(name); if (m) this.set(name, m); }
  }
  dispose(): void {
    for (const m of this.made.values()) m.dispose();
    this.made.clear();
  }
}
