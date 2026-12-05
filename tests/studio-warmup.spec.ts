import { expect, test } from 'playwright/test';
import { Group, Mesh, MeshStandardMaterial, Texture } from 'three';
import { Builder } from '../src/components/studio/scene/batch';
import { GeometryMotion } from '../src/components/studio/scene/geometry-motion';

test('the first selected accessory gets its detailed surface and matching shadow wipe', () => {
  const surface = new MeshStandardMaterial();
  const world = new Group(), requested: string[] = [];
  const clones: MeshStandardMaterial[] = [];
  const geometry = new GeometryMotion(world, (name) => { requested.push(name); return surface; }, (clone) => {
    if (clone instanceof MeshStandardMaterial) clones.push(clone);
  });
  function select(panel: boolean) {
    const b = new Builder();
    b.part('home/wall', 'deform', () => b.box(0, 0, 0, 8, 9, .45, 'siding'));
    if (panel) b.part('home/panel', 'rigid', () => b.box(2, 9, 0, 3, .4, 2, 'solar'));
    geometry.set(b.snapshot(), b.finish());
  }
  select(false);
  expect(requested).toEqual(['siding']);
  expect(clones).toHaveLength(0);
  surface.map = new Texture();
  surface.normalMap = new Texture();
  surface.normalScale.set(.4, .65);
  surface.envMapIntensity = 1.35;
  surface.visible = false;

  select(true);
  expect(requested).toContain('solar');
  expect(clones).toHaveLength(1);
  const clone = clones[0];
  expect(clone.map).toBe(surface.map);
  expect(clone.normalMap).toBe(surface.normalMap);
  expect(clone.normalScale.equals(surface.normalScale)).toBe(true);
  expect(clone.envMapIntensity).toBe(surface.envMapIntensity);
  expect(clone.visible).toBe(false);
  const panel = world.children.find((child): child is Mesh => child instanceof Mesh && child.material === clone);
  expect(panel?.geometry.hasAttribute('roofWipeCoord')).toBe(true);
  expect(panel?.customDepthMaterial?.customProgramCacheKey()).toContain('studio-roof-wipe');
  const version = clone.version, normalMap = surface.normalMap;
  surface.visible = true;
  surface.normalMap = null;
  geometry.syncMaterials();
  expect(clone.normalMap).toBe(null);
  expect(clone.visible).toBe(true);
  expect(clone.version).toBeGreaterThan(version);
  geometry.update(1);
  expect(world.children).not.toContain(panel);
  const sizeShaders = geometry.rangeMeshes();
  expect(sizeShaders).toHaveLength(1);
  expect(sizeShaders[0].material).toBe(clone);
  expect(sizeShaders[0].customDepthMaterial).toBe(panel?.customDepthMaterial);
  expect(world.children).not.toContain(sizeShaders[0]);
  let disposals = 0;
  clone.addEventListener('dispose', () => disposals++);
  const revision = geometry.materialRevision;
  select(false);
  geometry.update(1);
  select(true);
  expect(clones).toHaveLength(1);
  expect(geometry.materialRevision).toBe(revision);
  expect(disposals).toBe(0);
  geometry.dispose();
  expect(disposals).toBe(1);
  surface.map.dispose();
  normalMap.dispose();
  surface.dispose();
});
