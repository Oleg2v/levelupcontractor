import { expect, test } from 'playwright/test';
import { Group, MeshStandardMaterial, Texture } from 'three';
import { GeometryMotion } from '../src/components/studio/scene/geometry-motion';

test('retained transition shader variants adopt the detailed surface before recompiling', () => {
  const surface = new MeshStandardMaterial();
  const clones: MeshStandardMaterial[] = [];
  const geometry = new GeometryMotion(new Group(), () => surface, (clone) => {
    if (clone instanceof MeshStandardMaterial) clones.push(clone);
  });
  geometry.attachWarmup(true);
  geometry.detachWarmup();
  expect(clones).toHaveLength(1);
  const versions = clones.map((clone) => clone.version);
  surface.map = new Texture();
  surface.normalMap = new Texture();
  surface.normalScale.set(.4, .65);
  surface.envMapIntensity = 1.35;
  surface.visible = false;

  geometry.attachWarmup(true);
  expect(clones).toHaveLength(1);
  for (const [i, clone] of clones.entries()) {
    expect(clone.map).toBe(surface.map);
    expect(clone.normalMap).toBe(surface.normalMap);
    expect(clone.normalScale.equals(surface.normalScale)).toBe(true);
    expect(clone.envMapIntensity).toBe(surface.envMapIntensity);
    expect(clone.visible).toBe(false);
    expect(clone.version).toBeGreaterThan(versions[i]);
  }
  geometry.dispose();
  surface.map.dispose();
  surface.normalMap.dispose();
  surface.dispose();
});
