/**
 * Bake a world-fixed, three-view foliage atlas from the actual scanned sprigs of Island Tree 01.
 * The bark and fruit remain three-dimensional. The same GLB serves the near tree on phones.
 *
 * Inputs come from https://polyhaven.com/a/island_tree_01 (CC0). Install authoring packages
 * in a cache outside the site: @gltf-transform/{core,extensions,functions}@4.5.1,
 * meshoptimizer@1.2.0 and sharp@0.35.6. Invoke with that node_modules directory on NODE_PATH:
 * node prepare_citrus.cjs island_tree_01_1k.gltf sprigs.json leaf-alpha.png island-tree.glb
 * extract_citrus.py creates sprigs.json from the original .blend.
 */
const fs = require('node:fs');
const { NodeIO } = require('@gltf-transform/core');
const { ALL_EXTENSIONS } = require('@gltf-transform/extensions');
const { compactPrimitive, dedup, meshopt, prune, textureCompress } = require('@gltf-transform/functions');
const { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } = require('meshoptimizer');
const sharp = require('sharp');

const SIDE = 512,
  CELL = 168,
  INSET = 4;
const axes = [
  [1, 2, 0],
  [0, 2, 1],
  [0, 1, 2]
];

function random(seed) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (v) => v.map((n) => n / Math.hypot(...v));
const minus = (a, b) => a.map((n, i) => n - b[i]);

function attribute(doc, array, type, normalized = false) {
  return doc
    .createAccessor()
    .setBuffer(doc.getRoot().listBuffers()[0])
    .setType(type)
    .setArray(array)
    .setNormalized(normalized);
}

function vertexData() {
  return { position: [], normal: [], color: [], indices: [], uv: [] };
}

function setGeometry(doc, primitive, data) {
  primitive.setAttribute('POSITION', attribute(doc, Float32Array.from(data.position), 'VEC3'));
  primitive.setAttribute('NORMAL', attribute(doc, Float32Array.from(data.normal), 'VEC3'));
  primitive.setAttribute('COLOR_0', attribute(doc, Uint8Array.from(data.color), 'VEC3', true));
  primitive.setIndices(attribute(doc, Uint16Array.from(data.indices), 'SCALAR'));
  if (data.uv.length) primitive.setAttribute('TEXCOORD_0', attribute(doc, Float32Array.from(data.uv), 'VEC2'));
}

/** Orthographic z-buffer for the original scanned, alpha-cut leaves. Atlas colors contain
 * albedo and a little self-occlusion; sunlight and shadows are evaluated in the live scene. */
function rasterTriangle(atlas, source, triangle, projected, cellX, cellY) {
  const [a, b, c] = triangle.map((corner) => projected[corner[0]]);
  const determinant = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1]);
  if (Math.abs(determinant) < 1e-8) return;
  const end = CELL - 2 * INSET;
  const minX = Math.max(cellX, Math.floor(Math.min(a[0], b[0], c[0])));
  const maxX = Math.min(cellX + end, Math.ceil(Math.max(a[0], b[0], c[0])));
  const minY = Math.max(cellY, Math.floor(Math.min(a[1], b[1], c[1])));
  const maxY = Math.min(cellY + end, Math.ceil(Math.max(a[1], b[1], c[1])));
  for (let y = minY; y <= maxY; y++)
    for (let x = minX; x <= maxX; x++) {
      const t = ((b[1] - c[1]) * (x + 0.5 - c[0]) + (c[0] - b[0]) * (y + 0.5 - c[1])) / determinant;
      const k = ((c[1] - a[1]) * (x + 0.5 - c[0]) + (a[0] - c[0]) * (y + 0.5 - c[1])) / determinant;
      const h = 1 - t - k,
        at = y * SIDE + x,
        z = t * a[2] + k * b[2] + h * c[2];
      if (Math.min(t, k, h) < 0 || z < atlas.depth[at]) continue;
      const u = triangle[0][1] * t + triangle[1][1] * k + triangle[2][1] * h;
      const v = 1 - triangle[0][2] * t - triangle[1][2] * k - triangle[2][2] * h;
      const tx = Math.max(0, Math.min(source.width - 1, Math.floor(u * source.width)));
      const ty = Math.max(0, Math.min(source.height - 1, Math.floor(v * source.height)));
      const texel = ty * source.width + tx;
      if (source.alpha[texel] < 70) continue;
      atlas.depth[at] = z;
      for (let channel = 0; channel < 3; channel++) {
        atlas.pixels[4 * at + channel] = Math.min(
          255,
          Math.round(source.rgb[3 * texel + channel] * (0.94 + 0.13 * z))
        );
      }
      atlas.pixels[4 * at + 3] = source.alpha[texel];
    }
}

function sprigViews(atlas, source, sprig, row) {
  const { vertices, tris } = sprig;
  const bounds = [0, 1, 2].map((axis) => [
    Math.min(...vertices.map((v) => v[axis])),
    Math.max(...vertices.map((v) => v[axis]))
  ]);
  return axes.map(([u, v, w], column) => {
    const [u0, u1] = bounds[u],
      [v0, v1] = bounds[v],
      [w0, w1] = bounds[w];
    const x = INSET + column * CELL,
      y = INSET + row * CELL,
      size = CELL - 2 * INSET;
    const projected = vertices.map((p) => [
      x + ((p[u] - u0) / (u1 - u0)) * size,
      y + ((v1 - p[v]) / (v1 - v0)) * size,
      (p[w] - w0) / (w1 - w0)
    ]);
    for (const triangle of tris) rasterTriangle(atlas, source, triangle, projected, x, y);
    const uv = [
      [x, y],
      [x + size, y],
      [x + size, y + size],
      [x, y + size]
    ];
    return [
      [u0, v1],
      [u1, v1],
      [u1, v0],
      [u0, v0]
    ].map(([su, sv], i) => {
      const point = [0, 0, 0];
      point[u] = su;
      point[v] = sv;
      point[w] = (w0 + w1) / 2;
      return { point, uv: uv[i].map((n) => n / SIDE) };
    });
  });
}

function inTree(matrix, point) {
  const result = matrix.slice(0, 3).map((row) => row[0] * point[0] + row[1] * point[1] + row[2] * point[2] + row[3]);
  return [result[0], result[2], -result[1]]; // Blender Z-up to glTF Y-up.
}

function addCard(data, corners, matrix, mount, light, hue) {
  const world = corners.map((corner) => inTree(matrix, corner.point));
  const center = world[0].map((_, axis) => world.reduce((sum, p) => sum + p[axis] / 4, 0));
  const face = cross(minus(world[1], world[0]), minus(world[3], world[0]));
  const sign = face[1] < 0 ? -1 : 1;
  const twig = unit(face).map((n) => n * sign),
    start = data.position.length / 3;
  for (const [i, p] of world.entries()) {
    const outward = unit([
      0.43 * mount[0] + 3 * (p[0] - center[0]),
      0.8 + 0.42 * (mount[1] - 2.4) + 3 * (p[1] - center[1]),
      0.43 * mount[2] + 3 * (p[2] - center[2])
    ]);
    data.normal.push(...unit(outward.map((n, j) => 0.52 * n + 0.64 * twig[j])));
    data.position.push(...p);
    data.uv.push(...corners[i].uv);
    data.color.push(Math.round(255 * light * hue), Math.round(255 * light), Math.round(255 * light * 0.85));
  }
  // Both sides share the sprig normal, approximating light passing through a thin leaf.
  data.indices.push(
    start,
    start + 1,
    start + 2,
    start,
    start + 2,
    start + 3,
    start + 2,
    start + 1,
    start,
    start + 3,
    start + 2,
    start
  );
}

async function bakeCanopy(doc, leaf, extracted, alphaPath) {
  const { sprigs, placements } = extracted;
  const mat = leaf.getMaterial(),
    texture = mat.getBaseColorTexture();
  const diffuse = await sharp(texture.getImage()).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const alpha = await sharp(alphaPath).removeAlpha().greyscale().raw().toBuffer();
  const source = { rgb: diffuse.data, width: diffuse.info.width, height: diffuse.info.height, alpha };
  if (alpha.length !== source.width * source.height) throw new Error('Leaf alpha and color dimensions differ');
  const atlas = { pixels: Buffer.alloc(SIDE * SIDE * 4), depth: new Float32Array(SIDE * SIDE).fill(-Infinity) };
  const views = new Map(
    Object.keys(sprigs)
      .sort()
      .map((name, i) => [name, sprigViews(atlas, source, sprigs[name], i)])
  );
  const data = vertexData(),
    sites = [],
    roll = random(82329);
  for (const [name, matrix] of placements) {
    const mount = inTree(matrix, [0, 0, 0]),
      radius = Math.hypot(mount[0], mount[2]);
    const hue = 0.79 + 0.21 * roll(),
      light = Math.min(1, 0.4 + 0.07 * mount[1] + 0.07 * radius + 0.23 * roll());
    if (mount[1] > 2.15 && radius > 0.83) sites.push(mount);
    for (const corners of views.get(name)) addCard(data, corners, matrix, mount, light, hue);
  }
  setGeometry(doc, leaf, data);
  const image = await sharp(atlas.pixels, { raw: { width: SIDE, height: SIDE, channels: 4 } })
    .png()
    .toBuffer();
  texture.setImage(image).setMimeType('image/png');
  mat.setName('canopy').setDoubleSided(false).setAlphaMode('MASK').setAlphaCutoff(0.29);
  return sites;
}

function addFruit(doc, sites) {
  const roll = random(1311),
    planted = [],
    data = vertexData(),
    phi = (1 + Math.sqrt(5)) / 2;
  const points = [
    [-1, phi, 0],
    [1, phi, 0],
    [-1, -phi, 0],
    [1, -phi, 0],
    [0, -1, phi],
    [0, 1, phi],
    [0, -1, -phi],
    [0, 1, -phi],
    [phi, 0, -1],
    [phi, 0, 1],
    [-phi, 0, -1],
    [-phi, 0, 1]
  ].map(unit);
  const faces = [
    0, 11, 5, 0, 5, 1, 0, 1, 7, 0, 7, 10, 0, 10, 11, 1, 5, 9, 5, 11, 4, 11, 10, 2, 10, 7, 6, 7, 1, 8, 3, 9, 4, 3, 4,
    2, 3, 2, 6, 3, 6, 8, 3, 8, 9, 4, 9, 5, 2, 4, 11, 6, 2, 10, 8, 6, 7, 9, 8, 1
  ];
  for (let i = sites.length - 1; i > 0; i--) {
    const j = Math.floor(roll() * (i + 1));
    [sites[i], sites[j]] = [sites[j], sites[i]];
  }
  for (const site of sites) {
    if (planted.length >= 155) break;
    if (planted.some((p) => Math.hypot(...minus(p, site)) < 0.145)) continue;
    planted.push(site);
    const start = data.position.length / 3,
      radius = 0.039 + 0.011 * roll(),
      ripe = roll();
    for (const [x, y, z] of points) {
      data.position.push(site[0] + x * radius, site[1] + (y - 1) * 0.95 * radius, site[2] + z * radius);
      data.normal.push(x, y, z);
      data.color.push(190 + Math.round(55 * ripe), Math.round(38 + 33 * (1 - ripe) + 8 * y), 4);
    }
    data.indices.push(...faces.map((id) => id + start));
  }
  const mat = doc.createMaterial('Citrus fruit').setDoubleSided(false).setMetallicFactor(0).setRoughnessFactor(0.66);
  const fruit = doc.createPrimitive().setMaterial(mat);
  setGeometry(doc, fruit, data);
  doc.getRoot().listMeshes()[0].addPrimitive(fruit);
}

function finishWood(doc, primitive) {
  const mat = primitive.getMaterial(),
    trunk = !mat.getName().endsWith('_branches');
  const positions = primitive.getAttribute('POSITION').getArray(),
    target = trunk ? 4200 : 3550;
  const [indices] = MeshoptSimplifier.simplify(primitive.getIndices().getArray(), positions, 3, target * 3, 0.12, [
    'Prune',
    'Permissive'
  ]);
  primitive.setIndices(attribute(doc, indices, 'SCALAR'));
  compactPrimitive(primitive);
  if (trunk) {
    const compact = primitive.getAttribute('POSITION').getArray(),
      colors = new Uint8Array(compact.length);
    for (let i = 0; i < compact.length; i += 3) {
      const edge = Math.min(1, Math.max(0, (compact[i + 1] - 0.015) / 0.3)),
        light = edge * edge * (3 - 2 * edge);
      colors.set([89 + 166 * light, 79 + 176 * light, 64 + 191 * light], i);
    }
    primitive.setAttribute('COLOR_0', attribute(doc, colors, 'VEC3', true));
  }
  mat.setName(trunk ? 'trunk' : 'branches');
}

async function main(source, sprigs, alpha, output) {
  if (!output) throw new Error('Expected source glTF, extracted sprigs JSON, leaf alpha and output GLB');
  await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready, MeshoptSimplifier.ready]);
  const io = new NodeIO()
    .registerExtensions(ALL_EXTENSIONS)
    .registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
  const doc = await io.read(source),
    primitives = doc.getRoot().listMeshes()[0].listPrimitives();
  const leaf = primitives.find((p) => p.getMaterial().getName().endsWith('_leaves'));
  const sites = await bakeCanopy(doc, leaf, JSON.parse(fs.readFileSync(sprigs, 'utf8')), alpha);
  for (const primitive of primitives) {
    const mat = primitive.getMaterial();
    mat
      .setNormalTexture(null)
      .setOcclusionTexture(null)
      .setMetallicRoughnessTexture(null)
      .setMetallicFactor(0)
      .setRoughnessFactor(primitive === leaf ? 0.86 : 0.91);
    for (const e of mat.listExtensions()) mat.setExtension(e.extensionName, null);
    if (primitive !== leaf) finishWood(doc, primitive);
  }
  addFruit(doc, sites);
  await doc.transform(
    prune(),
    dedup(),
    textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [512, 512], quality: 79 }),
    meshopt({ encoder: MeshoptEncoder, level: 'medium' }),
    prune()
  );
  await io.write(output, doc);
}

main(...process.argv.slice(2)).catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
