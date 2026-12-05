/**
 * Mix finish maps in the material shader. Interrupted mixes are sampled into a small local
 * texture, keeping the number of texture samples and draw calls bounded across interruptions.
 * Local finish tiles retain readable RGBA pixels for interrupted transitions.
 */
import {
  CanvasTexture, DataTexture, Material, MeshLambertMaterial, MeshStandardMaterial,
  RepeatWrapping, SRGBColorSpace, Texture,
} from 'three';

type Textured = MeshLambertMaterial | MeshStandardMaterial;
interface Uniform<T> { value: T }
interface Track {
  material: Textured;
  from: Uniform<Texture>;
  mix: Uniform<number>;
  fromProgress: number;
  owned: Texture | null;
  originalCompile: Material['onBeforeCompile'];
  originalKey: Material['customProgramCacheKey'];
}
interface Pixels { data: ArrayLike<number>; width: number; height: number }

const SIZE = 256;
const linear = Array.from({ length: 256 }, (_, i) => {
  const v = i / 255;
  return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
});
const srgb = Array.from({ length: 4097 }, (_, i) => {
  const v = i / 4096;
  return Math.round((v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055) * 255);
});
const plain = (t: Texture) => {
  if (!(t instanceof DataTexture)) return false;
  const i = t.image as { data?: ArrayLike<number>; width?: number; height?: number };
  return i.width === 1 && i.height === 1 && !!i.data && i.data[0] === 255 && i.data[1] === 255 && i.data[2] === 255 && i.data[3] === 255;
};
const sameTransform = (a: Texture, b: Texture) => a.matrixAutoUpdate && b.matrixAutoUpdate && a.mapping === b.mapping && a.channel === b.channel
  && a.offset.equals(b.offset) && a.repeat.equals(b.repeat) && a.center.equals(b.center) && a.rotation === b.rotation
  && (plain(a) || plain(b) || (a.wrapS === b.wrapS && a.wrapT === b.wrapT && a.flipY === b.flipY
    && a.minFilter === b.minFilter && a.magFilter === b.magFilter && a.generateMipmaps === b.generateMipmaps));
const rawTile = (texture: Texture): texture is DataTexture => texture instanceof DataTexture
  && texture.image.width === SIZE && texture.image.height === SIZE && texture.image.data instanceof Uint8Array
  && texture.image.data.length === SIZE * SIZE * 4;
const supported = (t: Texture) => t.colorSpace === SRGBColorSpace && (plain(t) || rawTile(t) || (
  t instanceof CanvasTexture && t.image instanceof HTMLCanvasElement && t.image.width === SIZE && t.image.height === SIZE
));

function pixels(texture: Texture): Pixels | null {
  if (texture.colorSpace !== SRGBColorSpace) return null;
  if (plain(texture)) return { data: [255, 255, 255, 255], width: 1, height: 1 };
  if (rawTile(texture)) return texture.image as Pixels;
  if (!(texture instanceof CanvasTexture) || !(texture.image instanceof HTMLCanvasElement)) return null;
  const c = texture.image;
  if (c.width !== SIZE || c.height !== SIZE) return null;
  try {
    const context = c.getContext('2d');
    return context ? { data: context.getImageData(0, 0, SIZE, SIZE).data, width: SIZE, height: SIZE } : null;
  } catch { return null; }
}

/** A linear-light mix, re-encoded as sRGB so a subsequent shader sample decodes it correctly. */
function bake(a: Texture, b: Texture, amount: number): Texture | null {
  if (!sameTransform(a, b)) return null;
  const x = pixels(a), y = pixels(b);
  if (!x || !y) return null;
  const c = document.createElement('canvas'); c.width = c.height = SIZE;
  const context = c.getContext('2d');
  if (!context) return null;
  const out = context.createImageData(SIZE, SIZE), t = Math.max(0, Math.min(1, amount));
  for (let i = 0; i < SIZE * SIZE; i++) {
    const xi = x.width === 1 ? 0 : i * 4, yi = y.width === 1 ? 0 : i * 4, oi = i * 4;
    for (let channel = 0; channel < 3; channel++) {
      const v = linear[x.data[xi + channel]] * (1 - t) + linear[y.data[yi + channel]] * t;
      out.data[oi + channel] = srgb[Math.max(0, Math.min(4096, Math.round(v * 4096)))];
    }
    out.data[oi + 3] = Math.round(x.data[xi + 3] * (1 - t) + y.data[yi + 3] * t);
  }
  context.putImageData(out, 0, 0);
  const source = plain(a) ? b : a, texture = new CanvasTexture(c);
  texture.colorSpace = SRGBColorSpace;
  texture.wrapS = plain(a) && plain(b) ? RepeatWrapping : source.wrapS;
  texture.wrapT = plain(a) && plain(b) ? RepeatWrapping : source.wrapT;
  texture.mapping = source.mapping; texture.channel = source.channel; texture.flipY = source.flipY;
  texture.offset.copy(source.offset); texture.repeat.copy(source.repeat); texture.center.copy(source.center); texture.rotation = source.rotation;
  texture.anisotropy = source.anisotropy; texture.minFilter = source.minFilter; texture.magFilter = source.magFilter;
  texture.generateMipmaps = source.generateMipmaps; texture.premultiplyAlpha = source.premultiplyAlpha; texture.unpackAlignment = source.unpackAlignment;
  texture.needsUpdate = true;
  return texture;
}

export class TextureMotion {
  private tracks = new Map<Material, Track>();
  readonly issues: string[] = [];

  /** Install before the first renderer compile so the first finish change has no new shader. */
  track(material: Material): void {
    if (this.tracks.has(material)) return;
    if (!(material instanceof MeshLambertMaterial || material instanceof MeshStandardMaterial) || !material.map) return;
    if (!supported(material.map)) {
      const issue = `Cannot blend finish texture for ${material.name || material.uuid}: nonlocal or unsupported texture.`;
      if (!this.issues.includes(issue)) this.issues.push(issue);
      return;
    }
    const originalCompile = material.onBeforeCompile, originalKey = material.customProgramCacheKey;
    const key = originalKey.call(material);
    const item: Track = { material, from: { value: material.map }, mix: { value: 1 }, fromProgress: 0, owned: null, originalCompile, originalKey };
    this.tracks.set(material, item);
    material.onBeforeCompile = (shader, renderer) => {
      originalCompile.call(material, shader, renderer);
      shader.uniforms.studioPreviousMap = item.from;
      shader.uniforms.studioMapMix = item.mix;
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <map_pars_fragment>', '#include <map_pars_fragment>\n#ifdef USE_MAP\nuniform sampler2D studioPreviousMap;\nuniform float studioMapMix;\n#endif')
        .replace('#include <map_fragment>', '#ifdef USE_MAP\nvec4 studioMap = texture2D(map, vMapUv);\nif (studioMapMix < 0.99999) studioMap = mix(texture2D(studioPreviousMap, vMapUv), studioMap, studioMapMix);\ndiffuseColor *= studioMap;\n#endif');
    };
    material.customProgramCacheKey = () => `${key}|studio-texture-mix-v1`;
    material.needsUpdate = true;
  }

  /** Fade clones share the same uniforms and shader hook as their opaque base material. */
  attachClone(clone: Material, base: Material): void {
    if (!this.tracks.has(base)) this.track(base);
    if (!this.tracks.has(base)) return;
    clone.onBeforeCompile = base.onBeforeCompile;
    clone.customProgramCacheKey = base.customProgramCacheKey;
    clone.needsUpdate = true;
  }

  capture(): Map<Material, Texture | null> {
    return new Map([...this.tracks].map(([material, item]) => [material, item.material.map]));
  }

  /** Call after applying finishes. Returns whether a texture transition needs frames. */
  retarget(before: Map<Material, Texture | null>, restartActive = false, fromProgress = 0): boolean {
    for (const [material, item] of this.tracks) {
      const previousTarget = before.get(material), next = item.material.map;
      if (!previousTarget || !next) continue;
      const changed = previousTarget !== next;
      if (!changed && !(restartActive && item.mix.value < 1)) continue;
      let displayed: Texture | null = previousTarget;
      if (item.mix.value < 1 && item.from.value !== previousTarget) {
        if (item.mix.value <= 0) displayed = item.from.value;
        else {
          displayed = bake(item.from.value, previousTarget, item.mix.value);
          if (!displayed) {
            const issue = `Cannot preserve interrupted texture blend for ${material.name || material.uuid}: nonlocal, unreadable or incompatible texture.`;
            if (!this.issues.includes(issue)) this.issues.push(issue);
            displayed = item.mix.value < 0.5 ? item.from.value : previousTarget;
          }
        }
      }
      if (!sameTransform(displayed, next) || !supported(displayed) || !supported(next)) {
        const issue = `Cannot blend finish textures for ${material.name || material.uuid}: nonlocal, unreadable or incompatible texture.`;
        if (!this.issues.includes(issue)) this.issues.push(issue);
        if (item.owned) item.owned.dispose();
        if (displayed !== item.owned && displayed !== previousTarget && displayed !== item.from.value) displayed.dispose();
        item.owned = null; item.from.value = next; item.mix.value = 1;
        continue;
      }
      if (item.owned && item.owned !== displayed) item.owned.dispose();
      const freshlyBaked = displayed !== previousTarget && displayed !== item.from.value;
      item.owned = freshlyBaked ? displayed : (item.owned === displayed ? item.owned : null);
      item.from.value = displayed;
      item.fromProgress = fromProgress;
      item.mix.value = displayed === next ? 1 : 0;
    }
    return this.active;
  }

  get active(): boolean { return [...this.tracks.values()].some((item) => item.mix.value < 1); }

  update(progress: number): void {
    const t = Math.max(0, Math.min(1, progress));
    for (const item of this.tracks.values()) if (item.mix.value < 1) {
      // A changed map may have joined an existing light transition mid-flight.
      item.mix.value = Math.max(0, (t - item.fromProgress) / (1 - item.fromProgress));
      if (t >= 1 && item.material.map) {
        item.from.value = item.material.map;
        item.owned?.dispose(); item.owned = null;
      }
    }
  }

  dispose(): void {
    for (const item of this.tracks.values()) {
      item.owned?.dispose();
      item.material.onBeforeCompile = item.originalCompile;
      item.material.customProgramCacheKey = item.originalKey;
    }
    this.tracks.clear();
  }
}
