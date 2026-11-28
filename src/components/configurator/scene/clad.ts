/**
 * Cladding material: MeshStandardMaterial with world-space box mapping (textures keep their
 * real-world scale while walls resize) and a vertical wipe between two finishes, A -> B.
 * Also carries a "ghost" mix toward a clay tone, used for the JADU cutaway.
 */
import * as THREE from 'three';

export interface Look {
  map: THREE.Texture;
  color: THREE.ColorRepresentation;
  /** Texture repeats per meter (u, v). */
  scale: [number, number];
  rough: number;
}

export interface Clad {
  mat: THREE.MeshStandardMaterial;
  u: Record<string, { value: any }>;
  setA(look: Look): void;
  setB(look: Look): void;
  /** B becomes A, wipe resets. */
  commit(): void;
}

const VERT_PARS = /* glsl */ `
varying vec3 vCladP;
varying vec3 vCladN;
uniform vec3 uOrigin;
`;
const VERT_MAIN = /* glsl */ `
{
  mat4 cladM = modelMatrix;
  #ifdef USE_INSTANCING
    cladM = modelMatrix * instanceMatrix;
  #endif
  vec4 cladW = cladM * vec4(transformed, 1.0);
  vCladP = cladW.xyz - uOrigin;
  vCladN = normalize(mat3(cladM) * objectNormal);
}
`;
const FRAG_PARS = /* glsl */ `
varying vec3 vCladP;
varying vec3 vCladN;
uniform sampler2D uMapA;
uniform sampler2D uMapB;
uniform vec3 uColA;
uniform vec3 uColB;
uniform vec2 uScaleA;
uniform vec2 uScaleB;
uniform float uRoughA;
uniform float uRoughB;
uniform float uWipe;
uniform float uGhost;
uniform vec3 uGhostCol;
`;
const FRAG_MAP = /* glsl */ `
vec3 cladAbs = abs(vCladN);
vec2 cladUv = cladAbs.y > 0.6 ? vCladP.xz : (cladAbs.x > cladAbs.z ? vCladP.zy : vCladP.xy);
float cladMix = smoothstep(-0.22, 0.22, uWipe - vCladP.y);
vec3 cladA = texture2D(uMapA, cladUv * uScaleA).rgb * uColA;
vec3 cladB = texture2D(uMapB, cladUv * uScaleB).rgb * uColB;
diffuseColor.rgb *= mix(cladA, cladB, cladMix);
diffuseColor.rgb = mix(diffuseColor.rgb, uGhostCol, uGhost);
`;

export function makeClad(look: Look, params: THREE.MeshStandardMaterialParameters = {}): Clad {
  const u: Clad['u'] = {
    uOrigin: { value: new THREE.Vector3() },
    uMapA: { value: look.map },
    uMapB: { value: look.map },
    uColA: { value: new THREE.Color(look.color) },
    uColB: { value: new THREE.Color(look.color) },
    uScaleA: { value: new THREE.Vector2(...look.scale) },
    uScaleB: { value: new THREE.Vector2(...look.scale) },
    uRoughA: { value: look.rough },
    uRoughB: { value: look.rough },
    uWipe: { value: -1 },
    uGhost: { value: 0 },
    uGhostCol: { value: new THREE.Color('#e7e0d3') },
  };
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 0, roughness: look.rough, ...params });
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, u);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${VERT_PARS}`)
      .replace('#include <project_vertex>', `#include <project_vertex>\n${VERT_MAIN}`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${FRAG_PARS}`)
      .replace('#include <map_fragment>', FRAG_MAP)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(uRoughA, uRoughB, cladMix);');
  };
  mat.customProgramCacheKey = () => 'clad-v1';
  const set = (k: 'A' | 'B', l: Look) => {
    u[`uMap${k}`].value = l.map;
    u[`uCol${k}`].value.set(l.color);
    u[`uScale${k}`].value.set(...l.scale);
    u[`uRough${k}`].value = l.rough;
  };
  return {
    mat,
    u,
    setA: (l) => set('A', l),
    setB: (l) => set('B', l),
    commit() {
      u.uMapA.value = u.uMapB.value;
      u.uColA.value.copy(u.uColB.value);
      u.uScaleA.value.copy(u.uScaleB.value);
      u.uRoughA.value = u.uRoughB.value;
      u.uWipe.value = -1;
    },
  };
}

/** Adds the same clay "ghost" mix to a plain standard / phong material. */
export function ghostable<T extends THREE.Material>(mat: T, key: string): { mat: T; ghost: { value: number } } {
  const ghost = { value: 0 };
  const col = { value: new THREE.Color('#e7e0d3') };
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uGhost = ghost;
    shader.uniforms.uGhostCol = col;
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uGhost;\nuniform vec3 uGhostCol;')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, uGhostCol, uGhost);');
  };
  mat.customProgramCacheKey = () => `ghost-${key}`;
  return { mat, ghost };
}
