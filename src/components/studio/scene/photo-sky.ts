/** Project the CC0 Rural Asphalt Road panorama behind the raised architectural model.
 * Source: https://polyhaven.com/a/rural_asphalt_road (4k HDR, cropped and tone-mapped to WebP).
 * The photographed tree line meets the edge of the lawn at each orbit elevation.
 * Sample in display space to keep the photographic grade independent of house exposure.
 */
import { BufferGeometry, Float32BufferAttribute, Mesh, ShaderMaterial, type PerspectiveCamera, type Texture } from 'three';

export class PhotoSky extends Mesh<BufferGeometry, ShaderMaterial> {
  constructor(clouds: Texture, camera: PerspectiveCamera) {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    super(geometry, new ShaderMaterial({
      depthWrite: false, toneMapped: false,
      uniforms: {
        clouds: { value: clouds }, night: { value: 0 },
        projectionInverse: { value: camera.projectionMatrixInverse }, cameraWorld: { value: camera.matrixWorld },
      },
      vertexShader: `
        uniform mat4 projectionInverse;
        uniform mat4 cameraWorld;
        varying vec3 ray;
        varying float horizonDip;
        void main() {
          vec3 eye = cameraWorld[3].xyz;
          horizonDip = atan(max(eye.y, 0.), 220. + length(eye.xz));
          ray = mat3(cameraWorld) * (projectionInverse * vec4(position.xy, 1., 1.)).xyz;
          gl_Position = vec4(position.xy, 1., 1.);
        }`,
      fragmentShader: `
        uniform sampler2D clouds;
        uniform float night;
        varying vec3 ray;
        varying float horizonDip;
        void main() {
          vec3 dir = normalize(ray);
          float angle = atan(dir.z, dir.x);
          float elevation = asin(clamp(dir.y, -1., 1.)) + horizonDip - .032;
          // The crop extends 6.7 degrees below the photographic horizon.
          float latitude = elevation * 2.05;
          vec3 photo = texture2D(clouds, vec2(angle / 6.2831853 + .81, clamp((38. + latitude * 325.95) / 550., .001, .999))).rgb;
          float air = smoothstep(-.025, .14, elevation);
          vec3 day = mix(photo, vec3(.73,.80,.83), mix(.11,.19,air));
          day = mix(vec3(.31,.34,.18), day, smoothstep(-.035,.025,elevation));
          float light = dot(photo, vec3(.2126,.7152,.0722));
          float glow = (.46 + .38 * cos(angle + 1.2)) * exp(-6. * abs(elevation));
          vec3 dusk = mix(vec3(.15,.16,.26), vec3(.57,.36,.33), glow);
          dusk += (light - .68) * vec3(.43,.37,.41);
          float vegetation = smoothstep(.012,.066, photo.g - photo.b);
          dusk = mix(dusk, vec3(.055,.066,.072) + .08 * photo, vegetation);
          dusk = mix(vec3(.084,.079,.046), dusk, smoothstep(-.035,.025,elevation));
          gl_FragColor = vec4(mix(day, dusk, night), 1.);
        }`,
    }));
    this.frustumCulled = false;
    this.renderOrder = 10000;
  }

  dusk(amount: number): void { this.material.uniforms.night.value = amount; }
  dispose(): void { this.geometry.dispose(); this.material.dispose(); }
}
