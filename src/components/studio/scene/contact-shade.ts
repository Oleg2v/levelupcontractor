/** A single high-tier draw grounds walls and tree roots. Distance is measured in feet,
 * so extending a wall never widens or stretches the shade next to its foundation. */
import { DynamicDrawUsage, InstancedBufferAttribute, InstancedMesh, MeshBasicMaterial, PlaneGeometry } from 'three';

export const FOOTPRINT_MARGIN = 1.5;

export function contactShade(capacity: number) {
  const geometry = new PlaneGeometry(1, 1);
  geometry.rotateX(-Math.PI / 2);
  geometry.setAttribute('contact', new InstancedBufferAttribute(new Float32Array(capacity * 2), 2).setUsage(DynamicDrawUsage));
  const material = new MeshBasicMaterial({ color: 0x201c18, transparent: true, depthWrite: false, toneMapped: false });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = 'attribute vec2 contact; varying vec2 vOffset; varying vec2 vHalfSpan; varying vec2 vContact;\n' + shader.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      vHalfSpan = .5 * vec2(length(instanceMatrix[0].xyz), length(instanceMatrix[2].xyz));
      vOffset = position.xz * 2. * vHalfSpan;
      vContact = contact;
    `);
    shader.fragmentShader = 'varying vec2 vOffset; varying vec2 vHalfSpan; varying vec2 vContact;\n' + shader.fragmentShader.replace('#include <alphamap_fragment>', `
      #include <alphamap_fragment>
      vec2 outside = max(abs(vOffset) - vHalfSpan + vec2(${FOOTPRINT_MARGIN.toFixed(1)} - .225), 0.);
      float edge = length(outside);
      float wall = .31 * exp(-3.7 * edge) * (1. - smoothstep(.95, 1.27, edge));
      float radius = length(vOffset / vHalfSpan);
      float root = .37 * (1. - smoothstep(.08, 1., radius));
      diffuseColor.a *= vContact.x * mix(wall, root, vContact.y);
    `);
  };
  const mesh = new InstancedMesh(geometry, material, capacity);
  mesh.count = 0;
  mesh.frustumCulled = false;
  mesh.instanceMatrix.setUsage(DynamicDrawUsage);
  return mesh;
}
