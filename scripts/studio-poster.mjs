/**
 * Renders the ADU Studio's poster (src/assets/studio/poster.webp): the default design as the 3D
 * scene draws it, without the controls, so that what the page shows before three.js arrives is
 * the same picture the scene then takes over.
 *
 * Run it again whenever the default design or the scene's look changes:
 *
 *   npm run build && npx astro preview --port 4321 &
 *   node scripts/studio-poster.mjs http://127.0.0.1:4321
 *   npm run build            (the page picks the new picture up)
 *
 * Needs Playwright with Chromium (found like tests/sizing.spec.ts finds it: the project's own, or
 * the global one through PLAYWRIGHT=/path/to/node_modules/playwright).
 */
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const base = process.argv[2] || 'http://127.0.0.1:4321';
const out = fileURLToPath(new URL('../src/assets/studio/poster.webp', import.meta.url));
const SIZE = 1200; // CSS px; ×2 device pixels = a 2400 px master

const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
// (the view is 60% of a desktop window and as tall as it: 2000 × 1200 makes it a square)
const page = await browser.newPage({ viewport: { width: SIZE / 0.6, height: SIZE }, deviceScaleFactor: 2, reducedMotion: 'reduce' });
await page.goto(`${base}/design-your-adu/`, { waitUntil: 'load' });
await page.waitForSelector('.st-view.is-live', { timeout: 60000 });
await page.addStyleTag({ content: '.nav, .grain, .cursor, .st-view .cfg-hud, .st-tags, .st-loading, .st-poster { display: none !important; } * { transition: none !important; }' });
await page.waitForTimeout(1500);
const png = await page.locator('.st-view').screenshot({ type: 'png' });
await browser.close();
const info = await sharp(png).resize(SIZE * 2, SIZE * 2, { fit: 'cover' }).webp({ quality: 86 }).toFile(out);
console.log(`poster: ${out} ${info.width}×${info.height}, ${(info.size / 1000).toFixed(0)} KB`);
