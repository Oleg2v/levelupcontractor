/**
 * Decode the studio's finished, content-hashed assets after the first scene frame.
 * The HDR probe already contains GGX-filtered cube faces for this renderer's roughness levels.
 */
import {
  CanvasTexture, CompressedCubeTexture, HalfFloatType, LinearFilter, LinearMipmapLinearFilter,
  LinearSRGBColorSpace, LoadingManager, Material, Mesh, RepeatWrapping, RGBAFormat, SRGBColorSpace,
  Texture, TextureLoader, type BufferGeometry, type CompressedTextureMipmap, type Group, type WebGLRenderer,
} from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { ownModelBitmaps } from './model-bitmaps';
import { lawnShader, lawnRepeat } from './lawn';

export { PhotoSky } from './photo-sky';

export type LookTier = 'mid' | 'high';
export type Surface = 'lawn' | 'concrete' | 'stucco' | 'cedar' | 'mulch';
export interface LookAssets {
  tier: LookTier;
  environment: Texture;
  clouds?: Texture;
  colors: Partial<Record<Surface, Texture>>;
  normals: Partial<Record<Surface, Texture>>;
  finishes: Partial<Record<Surface, Texture>>;
  lawnShader?: Material['onBeforeCompile'];
  models: Map<string, Group>;
  trees: Map<string, Texture>;
  dispose(): void;
}

const files = import.meta.glob<string>('../../../assets/studio/look/*', { eager: true, import: 'default', query: '?url&no-inline' });
const url = (file: string) => files['../../../assets/studio/look/' + file];
const surfaces: Surface[] = ['lawn', 'concrete', 'stucco', 'cedar', 'mulch'];

async function daylight(signal: AbortSignal): Promise<CompressedCubeTexture> {
  const response = await fetch(url('daylight.ktx2'), { signal });
  if (!response.ok) throw new Error('Unavailable daylight probe');
  const file = await response.arrayBuffer(), header = new DataView(file);
  const u32 = (offset: number) => header.getUint32(offset, true);
  const size = u32(20), count = u32(40);
  // The offline export is KTX2 RGBA16F, six faces, ZLIB supercompression.
  if (u32(12) !== 97 || u32(36) !== 6 || u32(44) !== 3 || size !== 128 || count !== 6) throw new Error('Invalid daylight probe');
  const faces = Array.from({ length: 6 }, () => ({ width: size, height: size, mipmaps: new Array<CompressedTextureMipmap>(count) }));
  await Promise.all(Array.from({ length: count }, async (_, lod) => {
    const entry = 80 + 24 * lod;
    const offset = Number(header.getBigUint64(entry, true)), length = Number(header.getBigUint64(entry + 8, true));
    const stream = new Blob([file.slice(offset, offset + length)]).stream().pipeThrough(new DecompressionStream('deflate'));
    const data = new Uint16Array(await new Response(stream).arrayBuffer());
    const side = size >> lod, elements = side * side * 4;
    if (data.length !== elements * 6) throw new Error('Incomplete daylight mip');
    faces.forEach((face, i) => { face.mipmaps[lod] = { width: side, height: side, data: data.subarray(i * elements, (i + 1) * elements) }; });
  }));
  const texture = new CompressedCubeTexture(faces);
  Object.assign(texture, { format: RGBAFormat, type: HalfFloatType });
  texture.colorSpace = LinearSRGBColorSpace; texture.minFilter = LinearMipmapLinearFilter;
  texture.magFilter = LinearFilter; texture.generateMipmaps = false; texture.isPMREMTexture = true;
  texture.needsUpdate = true;
  return texture;
}

function tiled(texture: Texture, surface?: Surface): Texture {
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.anisotropy = 4;
  if (surface === 'lawn') {
    texture.repeat.setScalar(lawnRepeat);
    texture.flipY = false;
  }
  return texture;
}

/** Selectable finishes retain a readable local image for interrupted material transitions. */
function finish(texture: Texture): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  canvas.getContext('2d')!.drawImage(texture.image as HTMLImageElement, 0, 0, 256, 256);
  const tile = new CanvasTexture(canvas);
  tile.colorSpace = SRGBColorSpace;
  tiled(tile);
  return tile;
}

export async function loadLook(tier: LookTier, renderer: WebGLRenderer, signal: AbortSignal): Promise<LookAssets> {
  signal.throwIfAborted();
  const manager = new LoadingManager();
  const abort = () => { manager.abort(); };
  signal.addEventListener('abort', abort, { once: true });
  const loader = new GLTFLoader(manager).setMeshoptDecoder(MeshoptDecoder);
  const closeBitmaps = ownModelBitmaps(loader);
  const images = new TextureLoader(manager), models = new Map<string, Group>(), trees = new Map<string, Texture>();
  const colors: LookAssets['colors'] = {}, normals: LookAssets['normals'] = {}, finishes: LookAssets['finishes'] = {};
  const resources = new Set<Texture | BufferGeometry | Material>();
  const dispose = () => {
    for (const resource of resources) resource.dispose();
    resources.clear();
    closeBitmaps();
  };
  let environment!: Texture;
  let clouds: Texture | undefined;
  let wear: Texture | undefined;
  const setWear = (image: Texture) => {
    image.colorSpace = SRGBColorSpace; image.flipY = false;
    resources.add(image); wear = tiled(image);
  };
  const jobs: Promise<void>[] = [daylight(signal).then((probe) => { environment = probe; resources.add(probe); })];
  if (tier === 'mid') jobs.push(images.loadAsync(url('lawn-wear.webp')).then(setWear).catch(() => { /* Keep the base grass scan. */ }));
  jobs.push(images.loadAsync(url('clouds.webp')).then((image) => {
    image.wrapS = RepeatWrapping; resources.add(image); clouds = image;
  }).catch(() => { /* Keep the base sky if only the photograph is unavailable. */ }));
  const meshNames = ['shrub', 'shrub-round', 'periwinkle', 'entry-pot', 'patio-set', 'island-tree'];
  for (const name of meshNames) jobs.push(loader.loadAsync(url(name + '.glb')).then(({ scene }) => {
    scene.updateMatrixWorld(true);
    scene.traverse((object) => {
      if (!(object instanceof Mesh)) return;
      resources.add(object.geometry);
      for (const mat of Array.isArray(object.material) ? object.material : [object.material]) {
        resources.add(mat);
        for (const value of Object.values(mat)) if (value instanceof Texture) resources.add(value);
      }
    });
    models.set(name, scene);
  }));
  for (const name of tier === 'high' ? ['jacaranda'] : ['jacaranda', 'tree-lod-1']) {
    jobs.push(images.loadAsync(url(name + '.webp')).then((image) => {
      image.colorSpace = SRGBColorSpace; resources.add(image); trees.set(name, image);
    }));
  }
  for (const name of surfaces) {
    const selectable = name === 'stucco' || name === 'cedar';
    if (tier === 'high' && !selectable) continue;
    jobs.push(images.loadAsync(url(name + '.webp')).then((image) => {
      resources.add(image); image.colorSpace = SRGBColorSpace;
      if (tier === 'mid') colors[name] = tiled(image, name);
      if (selectable) { const tile = finish(image); resources.add(tile); finishes[name] = tile; }
    }));
  }
  if (tier === 'high') jobs.push((async () => {
    const [{ KTX2Loader }, { default: js }, { default: wasm }] = await Promise.all([
      import('three/addons/loaders/KTX2Loader.js'),
      import('three/addons/libs/basis/basis_transcoder.js?url'),
      import('three/addons/libs/basis/basis_transcoder.wasm?url'),
    ]);
    // A deadline or navigation may have aborted while the decoder chunks were loading.
    signal.throwIfAborted();
    manager.setURLModifier((location) => location.endsWith('basis_transcoder.js') ? js : location.endsWith('basis_transcoder.wasm') ? wasm : location);
    const ktx = new KTX2Loader(manager).setTranscoderPath('./').setWorkerLimit(2).detectSupport(renderer);
    try {
      const tiles = surfaces.flatMap((name) => [false, true].map(async (normal) => {
        const tile = await ktx.loadAsync(url(name + (normal ? '-normal' : '') + '.ktx2'));
        resources.add(tile); (normal ? normals : colors)[name] = tiled(tile, name);
      }));
      tiles.push(ktx.loadAsync(url('lawn-wear.ktx2')).then(setWear).catch(() => { /* Keep the base grass scan. */ }));
      const settled = await Promise.allSettled(tiles);
      for (const entry of settled) if (entry.status === 'rejected') throw entry.reason;
    } finally { ktx.dispose(); }
  })());
  try {
    await Promise.all(jobs);
    signal.throwIfAborted();
  } catch (error) {
    manager.abort();
    closeBitmaps();
    // Decoders and image elements already running may finish after the failed request.
    void Promise.allSettled(jobs).then(dispose);
    throw error;
  } finally { signal.removeEventListener('abort', abort); }
  return { tier, environment, clouds, colors, normals, finishes, models, trees, lawnShader: wear && lawnShader(wear), dispose };
}
