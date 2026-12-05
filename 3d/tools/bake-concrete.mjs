/** Prepare the color tile for the patio from Poly Haven's CC0 Brushed Concrete 03 diffuse map.
 * node 3d/tools/bake-concrete.mjs <diffuse.jpg> <ktx executable>
 * Leaves the scan's measured brush marks and grain, with the warm grey of the sample patio. */
import { execFileSync } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const [scan, ktx] = process.argv.slice(2);
if (!scan || !ktx) throw new Error('Expected a source diffuse map and the KTX-Software executable.');
const output = fileURLToPath(new URL('../../src/assets/studio/look/', import.meta.url));
const temp = await mkdtemp(path.join(tmpdir(), 'studio-concrete-'));
try {
  const { data, info } = await sharp(scan).resize(512, 512).toColourspace('srgb').removeAlpha().raw().toBuffer({ resolveWithObject: true });
  let total = 0;
  for (let i = 0; i < data.length; i += 3) total += .2126 * data[i] + .7152 * data[i + 1] + .0722 * data[i + 2];
  const mean = total / (info.width * info.height);
  for (let i = 0; i < data.length; i += 3) {
    const grain = .64 * (.2126 * data[i] + .7152 * data[i + 1] + .0722 * data[i + 2] - mean);
    data[i] = 117 + grain; data[i + 1] = 104 + grain; data[i + 2] = 92 + grain;
  }
  const tile = sharp(data, { raw: info });
  const png = path.join(temp, 'concrete.png');
  await tile.clone().png().toFile(png);
  await tile.webp({ quality: 81 }).toFile(path.join(output, 'concrete.webp'));
  execFileSync(ktx, ['create', '--format', 'R8G8B8_SRGB', '--assign-tf', 'srgb', '--encode', 'basis-lz', '--qlevel', '190',
    '--generate-mipmap', '--mipmap-wrap', 'wrap', '--threads', '2', png, path.join(output, 'concrete.ktx2')]);
} finally {
  await rm(temp, { recursive: true, force: true });
}
