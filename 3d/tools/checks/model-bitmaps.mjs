/** Exercise Three's real GLB parser without WebGL. Stub only the browser image decoder
 * so sharing, decode completion and bitmap.close() can be observed deterministically. */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { ownModelBitmaps } from '../../../src/components/studio/scene/model-bitmaps.ts';

globalThis.self = globalThis;
const file = await readFile(new URL('../../../src/assets/studio/look/island-tree.glb', import.meta.url));
const glb = file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength);
const bitmap = () => ({ closes: 0, close() { this.closes++; } });

// Multiple textures may refer to the same decoded source. A context restore still needs it.
const shared = bitmap();
globalThis.createImageBitmap = async () => shared;
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const dispose = ownModelBitmaps(loader);
const model = await loader.parseAsync(glb, '');
model.scene.traverse((mesh) => { if (mesh.material?.map) mesh.material.map.needsUpdate = true; });
assert.equal(shared.closes, 0);
dispose(); dispose();
assert.equal(shared.closes, 1);

// A GLB can fail or be abandoned while a second decode is in flight. Its eventual
// callback must also release its bitmap, even when its source is shared.
const early = bitmap(), late = bitmap();
const gate = Promise.withResolvers(), started = Promise.withResolvers();
let count = 0;
globalThis.createImageBitmap = async () => {
  if (++count === 1) return early;
  started.resolve();
  await gate.promise;
  return late;
};
const failing = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const release = ownModelBitmaps(failing);
failing.register(() => ({ name: 'FailAfterDecode', afterRoot: async () => { throw Error('Abandoned model'); } }));
const rejected = assert.rejects(failing.parseAsync(glb, ''), /Abandoned model/);
await started.promise;
await new Promise(resolve => setImmediate(resolve));
release();
assert.equal(early.closes, 1);
gate.resolve();
await rejected;
release();
assert.equal(late.closes, 1);
console.log('GLB bitmaps retained for restoration, shared images and late decodes closed once.');
