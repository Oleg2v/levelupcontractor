// BASE=http://127.0.0.1:4399 node 3d/tools/bake-posters.cjs <staging-directory> [poster-name.avif ...]
const fs = require('node:fs/promises');
const path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const sharp = require('sharp');
const cameras = require('../../src/components/studio/poster-cameras.json');

const routes = { studio: '/design-your-adu/', lite: '/', conversion: '/garage-conversion-los-angeles/' };
const assets = path.resolve(__dirname, '../../src/assets/studio/posters');

async function capture(browser, base, target, family, camera, filename) {
  const [width, height] = camera.viewport;
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1 });
  try {
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(new URL(routes[family] + '?studio-debug', base).href);
    if (family !== 'studio') {
      await page.locator('#design-your-adu [data-cfg-view]').scrollIntoViewIfNeeded();
      await page.getByRole('button', { name: 'View in 3D', exact: true }).click();
    }
    await page.waitForFunction(family => {
      if (family !== 'studio') {
        const canvas = document.querySelector('#design-your-adu canvas');
        if (!window.__lenis || !canvas) return false;
        const top = canvas.getBoundingClientRect().top;
        if (Math.abs(top - 70) > 4) {
          window.__lenis.resize();
          window.__lenis.scrollTo(top + scrollY - 70, { immediate: true, force: true });
        }
      }
      const api = family === 'studio' ? window.__studio : window.__aduLite;
      const stage = api?.stage;
      return stage?.stats().lookState === 'ready' && !api.modelPending && !stage.houseOnly
        && !stage.compiling && !stage.revealPending && !stage.transition && !stage.raf;
    }, family, { timeout: 60000, polling: 180 });
    const frame = await page.evaluate(({ family, width }) => {
      const stage = family === 'studio' ? window.__studio.stage : window.__aduLite.stage;
      const canvas = stage.o.canvas, renderer = stage.renderer;
      renderer.setPixelRatio(renderer.getPixelRatio() * width / canvas.width);
      stage.draw(false);
      if (renderer.getContext().getError()) throw Error('WebGL error while rendering poster');
      return canvas.toDataURL('image/png').split(',')[1];
    }, { family, width: camera.width });
    if (errors.length) throw Error(errors.join('\n'));
    const result = await sharp(Buffer.from(frame, 'base64')).removeAlpha()
      .avif({ quality: 44, effort: 4, chromaSubsampling: '4:2:0' }).toFile(path.join(target, filename));
    console.log(`${filename}  ${result.width} × ${result.height}  ${result.size} B`);
  } finally {
    await context.close();
  }
}

async function bake(base, target, selected = []) {
  const url = new URL(base);
  if (!['127.0.0.1', 'localhost'].includes(url.hostname)) throw Error('Expected a local preview.');
  const out = path.resolve(target);
  if (out === assets || out.startsWith(assets + path.sep)) throw Error('Stage new frames outside the source directory.');
  const shots = Object.keys(routes).flatMap(family =>
    cameras.filter(camera => family === 'studio' || camera.camera === camera.section)
      .map(camera => ({ family, camera, filename: `poster-${family}-${camera.camera}.avif` })));
  const planned = selected.length ? shots.filter(shot => selected.includes(shot.filename)) : shots;
  if (selected.some(name => !planned.some(shot => shot.filename === name))) throw Error('Unknown poster name.');
  await fs.mkdir(out, { recursive: true });
  const args = ['--enable-gpu', '--ignore-gpu-blocklist', '--use-gl=angle'];
  if (process.platform === 'win32') args.push('--use-angle=d3d11');
  const browser = await chromium.launch({ args });
  try {
    for (const { family, camera, filename } of planned) {
      await capture(browser, url, out, family, camera, filename);
    }
    return planned.map(shot => shot.filename);
  } finally {
    await browser.close();
  }
}

module.exports = { bake };
if (require.main === module) {
  if (!process.argv[2]) throw Error('Supply a staging directory.');
  bake(process.env.BASE || 'http://127.0.0.1:4399', process.argv[2], process.argv.slice(3))
    .catch(error => { console.error(error); process.exitCode = 1; });
}
