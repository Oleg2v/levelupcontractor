/**
 * PLACEHOLDER scene that satisfies the SceneApi contract so the UI can be built in
 * parallel. The 3D build replaces the internals of this folder entirely, keeping the
 * exported `createScene` signature from ../types.
 */
import type { CreateScene, SceneApi } from '../types';

export const createScene: CreateScene = async (canvas, initial, mode, options) => {
  const THREE = await import('three');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, options.maxDpr));
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 200);
  camera.position.set(14, 10, 18);
  camera.lookAt(0, 1, 0);
  const box = new THREE.Mesh(new THREE.BoxGeometry(4, 3, 6), new THREE.MeshStandardMaterial({ color: 0xe8e0d2 }));
  scene.add(box, new THREE.HemisphereLight(0xfff3e0, 0x4a4030, 2));
  let active = true;
  let config = initial;
  let raf = 0;
  const size = () => {
    const { clientWidth: w, clientHeight: h } = canvas;
    renderer.setSize(w, h, false);
    camera.aspect = w / Math.max(1, h);
    camera.updateProjectionMatrix();
  };
  const loop = () => {
    raf = requestAnimationFrame(loop);
    if (!active) return;
    box.rotation.y += 0.003;
    box.scale.set(Math.sqrt(config.sqft / 600), 1, Math.sqrt(config.sqft / 600));
    renderer.render(scene, camera);
  };
  size();
  loop();
  void mode;
  const api: SceneApi = {
    setConfig: (c) => (config = c),
    setMode: () => {},
    resize: size,
    setActive: (a) => (active = a),
    focus: () => {},
    dispose: () => {
      cancelAnimationFrame(raf);
      renderer.dispose();
    },
  };
  return api;
};
