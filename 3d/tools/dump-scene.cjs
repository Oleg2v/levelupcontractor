// Dumps the live studio scene (default design) to JSON: every visible mesh in world space (studio
// units are feet), its material name, the camera and the state. 3d/blender/render_look.py was
// built from this dump. Usage: node 3d/tools/dump-scene.cjs [OUTDIR]
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const OUT = process.argv[2] || path.join(__dirname, '..', '.cache', 'scene');
const BASE = process.env.BASE || 'http://127.0.0.1:4399';
fs.mkdirSync(OUT, { recursive: true });
(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await page.addInitScript({ path: path.join(__dirname, 'fakegpu.js') });
  await page.goto(BASE + '/design-your-adu/?studio-debug', { waitUntil: 'load' });
  await page.waitForFunction(() => window.__studio && window.__studio.stage && window.__studio.stage.built, null, { timeout: 60000 });
  await page.waitForTimeout(2500);
  await page.screenshot({ path: path.join(OUT, 'current.png') });
  const data = await page.evaluate(() => {
    const st = window.__studio.stage;
    const names = new Map();
    for (const [n, m] of st.mats.made) names.set(m, n);
    const out = [];
    st.scene.updateMatrixWorld(true);
    st.scene.traverse((o) => {
      if (!o.isMesh || !o.visible) return;
      let p = o.parent, vis = true; while (p) { if (!p.visible) vis = false; p = p.parent; }
      if (!vis) return;
      const g = o.geometry, pa = g.attributes.position, e = o.matrixWorld.elements;
      const pos = new Array(pa.count * 3);
      for (let i = 0; i < pa.count; i++) {
        const x = pa.getX(i), y = pa.getY(i), z = pa.getZ(i);
        pos[i * 3] = +(e[0] * x + e[4] * y + e[8] * z + e[12]).toFixed(4);
        pos[i * 3 + 1] = +(e[1] * x + e[5] * y + e[9] * z + e[13]).toFixed(4);
        pos[i * 3 + 2] = +(e[2] * x + e[6] * y + e[10] * z + e[14]).toFixed(4);
      }
      const idx = g.index ? Array.from(g.index.array) : null;
      const uv = g.attributes.uv ? Array.from(g.attributes.uv.array, (v) => +v.toFixed(4)) : null;
      const mat = Array.isArray(o.material) ? o.material.map((m) => names.get(m) || m.name || '?') : (names.get(o.material) || o.material.name || o.material.type);
      out.push({ name: o.name, mat, cast: o.castShadow, pos, idx, uv, inst: o.isInstancedMesh ? Array.from(o.instanceMatrix.array) : null });
    });
    const cam = st.camera || st.o.camera;
    const ctl = st.controls || st.ctl;
    return { state: window.__studio.state, meshes: out, cam: cam ? { p: cam.position.toArray(), fov: cam.fov, q: cam.quaternion.toArray() } : null, target: ctl && ctl.target ? ctl.target.toArray() : null, keys: Object.keys(st) };
  });
  fs.writeFileSync(path.join(OUT, 'scene.json'), JSON.stringify(data));
  console.log('meshes', data.meshes.length, 'keys', data.keys.join(','), 'cam', JSON.stringify(data.cam), 'target', JSON.stringify(data.target));
  const mats = {}; for (const m of data.meshes) { const k = JSON.stringify(m.mat); mats[k] = (mats[k] || 0) + m.pos.length / 3; }
  console.log(JSON.stringify(mats));
  await browser.close();
})();
