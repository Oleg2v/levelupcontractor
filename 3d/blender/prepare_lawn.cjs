/** Bake Poly Haven's CC0 Sparse Grass (Amal Kumar) for the browser.
 * Run after fetch_assets.py: node 3d/blender/prepare_lawn.cjs 3d/.cache/assets [ktx executable]
 * RGB retains the photographed soil and blades. Alpha stores an independent, seamless coverage
 * field derived from the author's vegetation mask so both scales travel in the same texture.
 */
const path = require('node:path');
const fs = require('node:fs/promises');
const { execFileSync } = require('node:child_process');
const sharp = require('sharp');

async function bake() {
  const assets = path.resolve(process.argv[2] || '3d/.cache/assets');
  const raw = path.join(assets, 'tex/sparse_grass');
  const output = path.resolve(__dirname, '../../src/assets/studio/look');
  const edge = 256;
  const seed = await sharp(path.join(raw, 'mask.jpg')).resize(32, 32).greyscale().raw().toBuffer();
  // Pad cyclically before upsampling so the field and its first derivative cross tile edges.
  const padded = await sharp(seed, { raw: { width: 32, height: 32, channels: 1 } })
    .extend({ top: 4, bottom: 4, left: 4, right: 4, extendWith: 'repeat' }).png().toBuffer();
  const coverage = await sharp(padded).resize(320, 320).extract({ left: 32, top: 32, width: edge, height: edge })
    .greyscale().raw().toBuffer();
  for (let i = 0; i < coverage.length; i++) {
    const value = Math.max(18, Math.min(235, 121 + 3.4 * (29 - coverage[i])));
    coverage[i] = Math.round(value / 4) * 4;
  }
  const color = await sharp(path.join(raw, 'diff.jpg')).resize(edge, edge)
    .linear([1.17, 1.40, 1.08], [0, 0, 0]).removeAlpha().png().toBuffer();
  const packed = await sharp(color).joinChannel(coverage, { raw: { width: edge, height: edge, channels: 1 } }).png().toBuffer();
  await sharp(packed).webp({ quality: 78, alphaQuality: 78, effort: 6 }).toFile(path.join(output, 'lawn-wear.webp'));
  const intermediate = path.join(raw, 'lawn-wear.png');
  await fs.writeFile(intermediate, packed);
  execFileSync(process.argv[3] || 'ktx', ['create', '--format', 'R8G8B8A8_SRGB', '--assign-tf', 'srgb', '--encode', 'basis-lz',
    '--qlevel', '160', '--generate-mipmap', '--mipmap-wrap', 'wrap', intermediate, path.join(output, 'lawn-wear.ktx2')]);
}

bake().catch((err) => { process.stderr.write(err.message + '\n'); process.exitCode = 1; });
