/** Embedded GLB bitmaps belong to this look until final teardown. Capture them at decode,
 * since a model can fail partway through and never hand its materials to the scene. */
import type { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export function ownModelBitmaps(loader: GLTFLoader): () => void {
  const open = new Set<ImageBitmap>(), seen = new WeakSet<ImageBitmap>();
  let disposed = false;
  loader.register((parser) => {
    const images = parser.textureLoader;
    if ('isImageBitmapLoader' in images) {
      const load = images.load.bind(images);
      images.load = (url, onLoad, onProgress, onError) => load(url, (bitmap) => {
        if (!seen.has(bitmap)) {
          seen.add(bitmap);
          if (disposed) bitmap.close();
          else open.add(bitmap);
        }
        onLoad?.(bitmap);
      }, onProgress, onError);
    }
    return { name: 'StudioBitmapLifetime' };
  });
  return () => {
    disposed = true;
    for (const bitmap of open) bitmap.close();
    open.clear();
  };
}
