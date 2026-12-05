/** Re-bake the Studio posters from a local production preview, then run npm run build. */
import { copyFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import posterTools from '../3d/tools/bake-posters.cjs';

const source = fileURLToPath(new URL('../src/assets/studio/posters/', import.meta.url));
const staging = fileURLToPath(new URL('../3d/.cache/posters/', import.meta.url));
const files = await posterTools.bake(process.argv[2] || 'http://127.0.0.1:4321', staging);
await mkdir(source, { recursive: true });
for (const file of files) await copyFile(join(staging, file), join(source, file));
