/** Procedural canvas textures (<= 512 px). Detail maps: near-white, tinted by material colors. */
import * as THREE from 'three';

function mulberry(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function make(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!];
}

function grain(ctx: CanvasRenderingContext2D, w: number, h: number, amount: number, seed: number) {
  const r = mulberry(seed);
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (r() - 0.5) * amount;
    d[i] = Math.max(0, Math.min(255, d[i] + n));
    d[i + 1] = Math.max(0, Math.min(255, d[i + 1] + n));
    d[i + 2] = Math.max(0, Math.min(255, d[i + 2] + n));
  }
  ctx.putImageData(img, 0, 0);
}

function blotches(ctx: CanvasRenderingContext2D, w: number, h: number, n: number, alpha: number, seed: number) {
  const r = mulberry(seed);
  for (let i = 0; i < n; i++) {
    const x = r() * w;
    const y = r() * h;
    const rad = (0.08 + r() * 0.22) * w;
    const dark = r() > 0.5;
    for (const [ox, oy] of [[0, 0], [w, 0], [-w, 0], [0, h], [0, -h]]) {
      const g = ctx.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, rad);
      g.addColorStop(0, dark ? `rgba(60,50,40,${alpha})` : `rgba(255,255,255,${alpha})`);
      g.addColorStop(1, 'rgba(128,128,128,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    }
  }
}

function tex(c: HTMLCanvasElement, aniso: number, srgb = true) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = aniso;
  return t;
}

export interface Textures {
  stucco: THREE.Texture;
  bnb: THREE.Texture;
  cedar: THREE.Texture;
  seam: THREE.Texture;
  speckle: THREE.Texture;
  glow: THREE.Texture;
  softbox: THREE.Texture;
  dispose(): void;
}

export function makeTextures(aniso: number): Textures {
  // Stucco: fine sand-finish grain with faint trowel blotches.
  const [sc, sx] = make(256, 256);
  sx.fillStyle = '#f1f1f1';
  sx.fillRect(0, 0, 256, 256);
  blotches(sx, 256, 256, 14, 0.018, 11);
  grain(sx, 256, 256, 20, 12);

  // Board and batten: one 16 in bay per tile, batten in the middle with a lit and a shaded edge.
  const [bc, bx] = make(256, 256);
  bx.fillStyle = '#ececec';
  bx.fillRect(0, 0, 256, 256);
  const sh = bx.createLinearGradient(144, 0, 172, 0);
  sh.addColorStop(0, 'rgba(0,0,0,0.30)');
  sh.addColorStop(1, 'rgba(0,0,0,0)');
  bx.fillStyle = sh;
  bx.fillRect(144, 0, 28, 256);
  bx.fillStyle = '#fbfbfb';
  bx.fillRect(112, 0, 32, 256);
  bx.fillStyle = '#ffffff';
  bx.fillRect(112, 0, 3, 256);
  bx.fillStyle = 'rgba(0,0,0,0.42)';
  bx.fillRect(143, 0, 3, 256);
  grain(bx, 256, 256, 9, 21);

  // Cedar: eight horizontal boards per tile, tone shifts board to board, long grain streaks.
  const [cc, cx] = make(512, 512);
  const r = mulberry(31);
  for (let b = 0; b < 8; b++) {
    const y = b * 64;
    const l = 196 + Math.round((r() - 0.5) * 46);
    const warm = Math.round((r() - 0.5) * 14);
    cx.fillStyle = `rgb(${l + 14 + warm},${l},${l - 16 - warm})`;
    cx.fillRect(0, y, 512, 64);
    for (let s = 0; s < 46; s++) {
      const sy = y + 3 + r() * 56;
      const x0 = r() * 512;
      const len = 60 + r() * 300;
      cx.fillStyle = r() > 0.45 ? `rgba(70,40,20,${0.03 + r() * 0.07})` : `rgba(255,240,220,${0.03 + r() * 0.06})`;
      cx.fillRect(x0, sy, len, 1 + (r() > 0.8 ? 1 : 0));
      if (x0 + len > 512) cx.fillRect(0, sy, x0 + len - 512, 1);
    }
    cx.fillStyle = 'rgba(255,245,230,0.5)';
    cx.fillRect(0, y, 512, 2);
    cx.fillStyle = 'rgba(20,10,5,0.62)';
    cx.fillRect(0, y + 60, 512, 4);
  }
  grain(cx, 512, 512, 8, 32);

  // Standing seam: one pan per tile with a raised rib.
  const [mc, mx] = make(128, 128);
  mx.fillStyle = '#e4e4e4';
  mx.fillRect(0, 0, 128, 128);
  mx.fillStyle = '#ffffff';
  mx.fillRect(58, 0, 5, 128);
  mx.fillStyle = 'rgba(0,0,0,0.5)';
  mx.fillRect(63, 0, 4, 128);
  grain(mx, 128, 128, 6, 41);

  // Speckle: lawn, shingle, gravel.
  const [kc, kx] = make(256, 256);
  kx.fillStyle = '#dcdcdc';
  kx.fillRect(0, 0, 256, 256);
  blotches(kx, 256, 256, 26, 0.045, 51);
  grain(kx, 256, 256, 44, 52);

  // Soft round glow (additive light pools, halos) — also the round contact shadow.
  const [gc, gx] = make(128, 128);
  const img = gx.createImageData(128, 128);
  for (let y = 0; y < 128; y++)
    for (let x = 0; x < 128; x++) {
      const d = Math.min(1, Math.hypot(x - 63.5, y - 63.5) / 63.5);
      const a = Math.pow(1 - d, 2.4) * (1 - d * d * 0.2);
      const i = (y * 128 + x) * 4;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = 255;
      img.data[i + 3] = Math.round(255 * a);
    }
  gx.putImageData(img, 0, 0);

  // Soft box: contact shadow under rectangular volumes (the middle 60% is the footprint).
  const [oc, ox] = make(128, 128);
  const im2 = ox.createImageData(128, 128);
  for (let y = 0; y < 128; y++)
    for (let x = 0; x < 128; x++) {
      const u = Math.abs((x - 63.5) / 63.5);
      const v = Math.abs((y - 63.5) / 63.5);
      const du = Math.max(0, (u - 0.6) / 0.4);
      const dv = Math.max(0, (v - 0.6) / 0.4);
      const d = Math.min(1, Math.hypot(du, dv));
      const a = Math.pow(1 - d, 2.2);
      const i = (y * 128 + x) * 4;
      im2.data[i] = im2.data[i + 1] = im2.data[i + 2] = 0;
      im2.data[i + 3] = Math.round(255 * a);
    }
  ox.putImageData(im2, 0, 0);

  const out = {
    stucco: tex(sc, aniso),
    bnb: tex(bc, aniso),
    cedar: tex(cc, aniso),
    seam: tex(mc, aniso),
    speckle: tex(kc, aniso),
    glow: tex(gc, 1),
    softbox: tex(oc, 1),
  };
  out.glow.wrapS = out.glow.wrapT = out.softbox.wrapS = out.softbox.wrapT = THREE.ClampToEdgeWrapping;
  return { ...out, dispose: () => Object.values(out).forEach((t) => t.dispose()) };
}
