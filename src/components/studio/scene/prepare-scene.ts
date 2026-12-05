import { DirectionalLight, InstancedMesh, Mesh, MeshDepthMaterial, ShaderMaterial, Texture, WebGLRenderTarget, type Material, type Camera, type Scene, type WebGLRenderer } from 'three';
import { yieldToMain } from '../../../scripts/lazy';

/** Querying formats or linked uniforms while uploads are outstanding can synchronously
 * stall ANGLE's command buffer. Poll a GPU fence without holding the browser thread. */
async function finishUploads(renderer: WebGLRenderer, current: () => boolean) {
  const gl = renderer.getContext();
  if (!('fenceSync' in gl)) return;
  const fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
  if (!fence) return;
  try {
    gl.flush();
    while (current() && gl.clientWaitSync(fence, 0, 0) === gl.TIMEOUT_EXPIRED) {
      await new Promise<void>(resolve => setTimeout(resolve, 4));
    }
  } finally { gl.deleteSync(fence); }
}

/** Upload only maps used by this view. Compile the same material/object combinations
 * the next draw will use, giving inputs and paints a turn between batches. */
export async function prepareScene(renderer: WebGLRenderer, scene: Scene, camera: Camera, current: () => boolean, selectedMeshes?: Mesh[]): Promise<void> {
  const textures = new Set<Texture>(), meshes: Mesh[] = [];
  if (scene.environment) textures.add(scene.environment);
  if (scene.background instanceof Texture) textures.add(scene.background);
  const collect = (object: Mesh) => {
    if (object instanceof InstancedMesh && !object.count) return;
    const materials = Array.isArray(object.material) ? object.material : [object.material];
    if (!materials.some(material => material.visible)) return;
    meshes.push(object);
    for (const material of materials) {
      for (const value of Object.values(material)) if (value instanceof Texture) textures.add(value);
      if (material instanceof ShaderMaterial) for (const uniform of Object.values(material.uniforms)) {
        if (uniform.value instanceof Texture) textures.add(uniform.value);
      }
    }
  };
  if (selectedMeshes) selectedMeshes.forEach(collect);
  else scene.traverseVisible(object => { if (object instanceof Mesh) collect(object); });

  // A new drawing buffer can still be allocating when its first texture arrives.
  // Query driver capabilities after that work completes, before queuing any uploads.
  await finishUploads(renderer, current);
  if (!current()) return;
  const parallel = renderer.extensions.has('KHR_parallel_shader_compile');
  if (textures.size) renderer.capabilities.getMaxAnisotropy();
  let start = performance.now();
  for (const texture of textures) {
    if (!current()) return;
    renderer.initTexture(texture);
    if (performance.now() - start >= 8) {
      await yieldToMain();
      start = performance.now();
    }
  }
  await finishUploads(renderer, current);
  const pending: Promise<unknown>[] = [];
  const compile = (mesh: Mesh) => {
    if (parallel) pending.push(renderer.compileAsync(mesh, camera, scene));
    else renderer.compile(mesh, camera, scene);
  };
  const sun = scene.children.find((light): light is DirectionalLight => light instanceof DirectionalLight && light.castShadow);
  const shadow = sun?.shadow.map;
  const depths = new Set<MeshDepthMaterial>();
  for (const mesh of meshes) {
    if (!current()) break;
    compile(mesh);
    const depth = mesh.customDepthMaterial;
    if (mesh.castShadow && shadow instanceof WebGLRenderTarget && depth instanceof MeshDepthMaterial && !depths.has(depth) && !Array.isArray(mesh.material)) {
      // The roof and wall reveals use a matching VSM depth shader. The shadow target has
      // different color output settings from the visible framebuffer. Compile for that target.
      depths.add(depth);
      const surface = mesh.material as Material & { map?: Texture | null; alphaMap?: Texture | null };
      depth.side = surface.shadowSide ?? surface.side;
      depth.map = surface.map ?? null;
      depth.alphaMap = surface.alphaMap ?? null;
      depth.alphaTest = surface.alphaToCoverage ? .5 : surface.alphaTest;
      const target = renderer.getRenderTarget(), face = renderer.getActiveCubeFace(), mip = renderer.getActiveMipmapLevel();
      try {
        renderer.setRenderTarget(shadow);
        mesh.material = depth;
        compile(mesh);
      } finally {
        mesh.material = surface;
        renderer.setRenderTarget(target, face, mip);
      }
    }
    if (performance.now() - start >= 8) {
      await yieldToMain();
      start = performance.now();
    }
  }
  await Promise.all(pending);
  // A linked program still needs its active uniforms and vertex attributes on first use.
  // Three caches both on getUniforms(). Resolve them between paints instead of asking the
  // driver about every new shader in the first full-size draw.
  start = performance.now();
  for (const program of renderer.info.programs || []) {
    if (!current()) return;
    program.getUniforms();
    if (performance.now() - start >= 8) {
      await yieldToMain();
      start = performance.now();
    }
  }
}
