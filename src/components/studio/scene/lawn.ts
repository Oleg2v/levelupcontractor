/** Grass Ground covers 2.5 m per scan. The builder's ground UVs cover 11 ft per tile. */
import {
  BufferAttribute, BufferGeometry, Color, DoubleSide, InstancedMesh, MeshLambertMaterial,
  Object3D, Sphere, Vector3, type Material, type Texture,
} from 'three';

import { yieldToMain } from '../../../scripts/lazy';

export const lawnRepeat = 11 * .3048 / 2.5;

/** Irrigation and wear vary across the yard. Sample the second 2 m scan at blade scale
 * and its independent coverage channel over 27.5 m, anchored to the same lot coordinates. */
export function lawnShader(wear: Texture): Material['onBeforeCompile'] {
  return (shader) => {
    shader.uniforms.lawnWear = { value: wear };
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <map_pars_fragment>', '#include <map_pars_fragment>\nuniform sampler2D lawnWear;')
      .replace('#include <map_fragment>', `#include <map_fragment>
        #ifdef USE_MAP
          float field = texture2D(lawnWear, vMapUv / 11.0).a;
          vec2 detailUv = mat2(0.8, 0.6, -0.6, 0.8) * vMapUv * 1.25;
          vec4 sparse = texture2D(lawnWear, detailUv);
          float worn = smoothstep(0.36, 0.69, field) * (0.30 + 0.42 * sparse.a);
          diffuseColor.rgb = mix(diffuseColor.rgb * vec3(0.83, 0.90, 0.91), sparse.rgb * diffuse, worn);
        #endif`);
  };
}

/** Three differently pitched blades per clump. Soft, upward normals approximate the light
 * transmitted through thin grass; the roots and tips have different reflectance. */
export async function lawnBlades(): Promise<InstancedMesh> {
  const positions: number[] = [], normals: number[] = [], colors: number[] = [];
  const root = new Color(0x364221), tip = new Color(0x718044);
  for (let i = 0; i < 3; i++) {
    const angle = i * 2.4, dx = Math.sin(angle), dz = Math.cos(angle);
    const x = dx * .062, z = dz * .062, half = .016 + i * .002;
    positions.push(x - dz * half, .003, z + dx * half, x + dz * half, .003, z - dx * half,
      x + dx * .088, .070 + i * .012, z + dz * .088);
    for (const shade of [root, root, tip]) {
      normals.push(dx * .34, 1, dz * .34); colors.push(shade.r, shade.g, shade.b);
    }
  }
  const geometry = new BufferGeometry();
  for (const [name, data] of Object.entries({ position: positions, normal: normals, color: colors })) {
    geometry.setAttribute(name, new BufferAttribute(new Float32Array(data), 3));
  }
  const material = new MeshLambertMaterial({ side: DoubleSide, vertexColors: true });
  material.onBeforeCompile = (shader) => {
    // Preserve each blade's silhouette but test its depth at the soil along the same view
    // ray. Drives 0.1 ft high and sidewalks 0.06 ft high occlude all the grass beneath them.
    shader.vertexShader = shader.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
      float soilY = modelMatrix[3].y + 0.008;
      float aboveSoil = (instanceMatrix * vec4(transformed, 1.0)).y - 0.008;
      gl_Position.z -= projectionMatrix[3][2] * aboveSoil / max(0.1, cameraPosition.y - soilY);`);
    shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_begin>',
      '#include <normal_fragment_begin>\nnormal *= faceDirection;');
  };
  const mesh = new InstancedMesh(geometry, material, 9500), dummy = new Object3D(), color = new Color();
  let seed = 7631;
  const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  let start = performance.now();
  for (let i = 0; i < mesh.count; i++) {
    if (i % 64 === 0 && performance.now() - start >= 8) {
      await yieldToMain();
      start = performance.now();
    }
    dummy.position.set(-35 + random() * 123, 0, -39 + random() * 122);
    dummy.rotation.y = random() * 2 * Math.PI; dummy.scale.setScalar(.70 + random() * .58); dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix); color.setScalar(.84 + random() * .25); mesh.setColorAt(i, color);
  }
  // An exact scatter rectangle plus blade overhang bounds all 9,500 instances.
  mesh.boundingSphere = new Sphere(new Vector3(26.5, .08, 22), Math.hypot(61.5, 61) + .35);
  mesh.receiveShadow = true;
  return mesh;
}
