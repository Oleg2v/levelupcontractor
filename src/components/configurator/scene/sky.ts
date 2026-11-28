/** Sky dome, sun, fill light, fog and the cube environment reflected in glass and water. */
import * as THREE from 'three';
import { lerp, smooth } from './dims';

const C = (hex: string) => new THREE.Color(hex);

/** Golden hour and dusk keyframes; everything in between is a straight mix. */
const DAY = {
  zenith: C('#93acc4'),
  mid: C('#e3d6c0'),
  horizon: C('#f3dfc0'),
  glow: C('#ffd9a0'),
  sun: C('#ffe0b8'),
  sunI: 3.3,
  elev: 27,
  azim: -69,
  hemiSky: C('#d5dfee'),
  hemiGround: C('#c2b092'),
  hemiI: 1.5,
  floor: C('#f1ece2'),
  shadow: 1,
  exposure: 1.12,
};
const DUSK = {
  zenith: C('#141a36'),
  mid: C('#4d426c'),
  horizon: C('#de8862'),
  glow: C('#ff9455'),
  sun: C('#ff9c6c'),
  sunI: 1.25,
  elev: 12,
  azim: -74,
  hemiSky: C('#707ba8'),
  hemiGround: C('#322d42'),
  hemiI: 1.15,
  floor: C('#6a6b84'),
  shadow: 0.36,
  exposure: 1.1,
};

const DOME_VERT = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0);
  gl_Position = p.xyww;
}`;
const DOME_FRAG = /* glsl */ `
varying vec3 vDir;
uniform vec3 uZenith;
uniform vec3 uMid;
uniform vec3 uHorizon;
uniform vec3 uGlow;
uniform vec3 uSunDir;
uniform float uStars;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
void main() {
  vec3 d = normalize(vDir);
  float h = max(d.y, 0.0);
  vec3 col = mix(uHorizon, uMid, smoothstep(0.0, 0.2, h));
  col = mix(col, uZenith, smoothstep(0.12, 0.75, h));
  vec3 sd = normalize(vec3(uSunDir.x, 0.0, uSunDir.z));
  float a = max(dot(normalize(vec3(d.x, 0.0, d.z) + 1e-5), sd), 0.0);
  col += uGlow * pow(a, 6.0) * (1.0 - smoothstep(0.0, 0.34, h)) * 0.42;
  vec2 g = floor(d.xz / max(d.y, 0.05) * 90.0);
  float s = step(0.9965, hash(g)) * smoothstep(0.25, 0.7, h) * uStars;
  col += vec3(s) * 0.8;
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export interface Sky {
  sun: THREE.DirectionalLight;
  hemi: THREE.HemisphereLight;
  dome: THREE.Mesh;
  envMap: THREE.Texture;
  floorColor: THREE.Color;
  /** k: 0 = golden hour, 1 = dusk. Returns the glow amount (lights on) for this k. */
  apply(k: number): number;
  setFog(dist: number): void;
  dispose(): void;
}

export function makeSky(renderer: THREE.WebGLRenderer, scene: THREE.Scene, shadowSize: number): Sky {
  const uniforms = {
    uZenith: { value: DAY.zenith.clone() },
    uMid: { value: DAY.mid.clone() },
    uHorizon: { value: DAY.horizon.clone() },
    uGlow: { value: DAY.glow.clone() },
    uSunDir: { value: new THREE.Vector3(0, 1, 0) },
    uStars: { value: 0 },
  };
  const domeMat = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: DOME_VERT,
    fragmentShader: DOME_FRAG,
    side: THREE.BackSide,
    depthWrite: false,
    depthTest: true,
    fog: false,
  });
  const domeGeo = new THREE.SphereGeometry(1, 32, 16);
  const dome = new THREE.Mesh(domeGeo, domeMat);
  dome.frustumCulled = false;
  dome.renderOrder = -10;
  dome.matrixAutoUpdate = false;
  scene.add(dome);

  // Tiny cube environment: only the dome, re-rendered while the light changes.
  const envScene = new THREE.Scene();
  const envDome = new THREE.Mesh(domeGeo, domeMat);
  envDome.frustumCulled = false;
  envScene.add(envDome);
  const envTarget = new THREE.WebGLCubeRenderTarget(64, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  const cubeCam = new THREE.CubeCamera(0.1, 10, envTarget);

  const sun = new THREE.DirectionalLight(0xffffff, DAY.sunI);
  sun.castShadow = true;
  sun.shadow.mapSize.set(shadowSize, shadowSize);
  const sc = sun.shadow.camera;
  sc.left = -27;
  sc.right = 27;
  sc.top = 30;
  sc.bottom = -30;
  sc.near = 5;
  sc.far = 150;
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.045;
  sun.shadow.radius = 1.2;
  sun.target.position.set(0, 0, 0);
  scene.add(sun, sun.target);

  const hemi = new THREE.HemisphereLight(DAY.hemiSky, DAY.hemiGround, DAY.hemiI);
  scene.add(hemi);

  const fog = new THREE.Fog(DAY.horizon.clone(), 60, 240);
  scene.fog = fog;
  scene.background = null;

  const floorColor = DAY.floor.clone();
  let mix = 0;
  const dir = new THREE.Vector3();
  const tmp = new THREE.Color();

  const apply = (k: number) => {
    mix = k;
    uniforms.uZenith.value.lerpColors(DAY.zenith, DUSK.zenith, k);
    uniforms.uMid.value.lerpColors(DAY.mid, DUSK.mid, k);
    uniforms.uHorizon.value.lerpColors(DAY.horizon, DUSK.horizon, k);
    uniforms.uGlow.value.lerpColors(DAY.glow, DUSK.glow, k);
    uniforms.uStars.value = smooth(0.5, 1, k);
    const el = THREE.MathUtils.degToRad(lerp(DAY.elev, DUSK.elev, k));
    const az = THREE.MathUtils.degToRad(lerp(DAY.azim, DUSK.azim, k));
    dir.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
    uniforms.uSunDir.value.copy(dir);
    sun.position.copy(dir).multiplyScalar(80);
    sun.color.lerpColors(DAY.sun, DUSK.sun, k);
    sun.intensity = lerp(DAY.sunI, DUSK.sunI, k);
    sun.shadow.intensity = lerp(DAY.shadow, DUSK.shadow, k);
    hemi.color.lerpColors(DAY.hemiSky, DUSK.hemiSky, k);
    hemi.groundColor.lerpColors(DAY.hemiGround, DUSK.hemiGround, k);
    hemi.intensity = lerp(DAY.hemiI, DUSK.hemiI, k);
    // Fog follows the horizon so the studio floor melts into the sky.
    tmp.lerpColors(DAY.horizon, DUSK.horizon, k);
    fog.color.copy(tmp);
    floorColor.lerpColors(DAY.floor, DUSK.floor, k);
    renderer.toneMappingExposure = lerp(DAY.exposure, DUSK.exposure, k);
    cubeCam.update(renderer, envScene);
    return smooth(0.3, 1, k);
  };

  return {
    sun,
    hemi,
    dome,
    envMap: envTarget.texture,
    floorColor,
    apply,
    setFog(dist: number) {
      fog.near = dist * 1.02;
      // At dusk the haze closes in, so the far floor carries the last light of the horizon.
      fog.far = dist * lerp(3.6, 2.2, mix);
    },
    dispose() {
      domeGeo.dispose();
      domeMat.dispose();
      envTarget.dispose();
      sun.shadow.map?.dispose();
    },
  };
}
