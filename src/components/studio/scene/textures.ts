/**
 * ADU Studio: small procedural textures (grayscale, tinted by the material's color).
 * One tile = 4 ft. Each texture is drawn the first time a material asks for it and kept for
 * the life of the page, so a rebuild never draws or uploads one again. The random parts use a
 * seeded generator, which keeps every render (and the poster image) the same.
 */
import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, SRGBColorSpace, type Texture } from 'three';

export type TexName =
  | 'stucco' | 'smooth' | 'planksWide' | 'subway' | 'marble' | 'tileLg' | 'stoneTile' | 'batten' | 'lap' | 'cedar'
  | 'glazing' | 'screen' | 'cmu' | 'planks' | 'tile' | 'concrete' | 'shingle' | 'seam' | 'grass' | 'deck' | 'garage' | 'pavers';

type G = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
const N = 256;

function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Speckle: gray dots between a and b. Written straight into the pixels: thousands of tiny
 * fillRect calls were the slow part of the original studio's start.
 */
function noise(g: G, R: () => number, a: number, b: number, alpha = 1) {
  const img = g.getImageData(0, 0, N, N), d = img.data;
  for (let i = 0; i < N * N * 0.6; i++) {
    const v = a + R() * (b - a);
    const x = (R() * N) | 0, y = (R() * N) | 0;
    for (let k = 0; k < 2; k++) {
      const p = (y * N + ((x + k) % N)) * 4;
      d[p] += (v - d[p]) * alpha; d[p + 1] += (v - d[p + 1]) * alpha; d[p + 2] += (v - d[p + 2]) * alpha;
    }
  }
  g.putImageData(img, 0, 0);
}
function fill(g: G, c: string) { g.fillStyle = c; g.fillRect(0, 0, N, N); }

const DRAW: Record<TexName, (g: G, R: () => number) => void> = {
  stucco: (g, R) => { fill(g, '#f2f2f2'); noise(g, R, 215, 255); },
  smooth: (g, R) => { fill(g, '#f6f6f6'); noise(g, R, 236, 255, 0.35); },
  planksWide: (g, R) => {
    const n = N, h = n / 5;
    for (let i = 0; i < 5; i++) {
      let x = -R() * 160;
      while (x < n) {
        const w = 150 + R() * 110, v = 222 + R() * 30;
        g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(x, i * h, w, h);
        for (let k = 0; k < 8; k++) { g.fillStyle = 'rgba(0,0,0,.05)'; g.fillRect(x, i * h + R() * h, w, 1); }
        g.fillStyle = 'rgba(0,0,0,.22)'; g.fillRect(x, i * h, 1.5, h);
        x += w;
      }
      g.fillStyle = 'rgba(0,0,0,.26)'; g.fillRect(0, (i + 1) * h - 1.5, n, 1.5);
    }
  },
  subway: (g) => {
    fill(g, '#d9d9d9');
    const h = N / 16, w = N / 8;
    g.fillStyle = '#fbfbfb';
    for (let r = 0; r < 16; r++) for (let c = -1; c < 9; c++) g.fillRect(c * w + (r % 2 ? w / 2 : 0) + 1, r * h + 1, w - 2, h - 2);
  },
  marble: (g, R) => {
    const n = N;
    fill(g, '#fafafa');
    for (let i = 0; i < 7; i++) {
      g.strokeStyle = `rgba(120,120,125,${0.08 + R() * 0.12})`; g.lineWidth = 0.6 + R() * 1.6;
      g.beginPath(); g.moveTo(R() * n, 0);
      g.bezierCurveTo(R() * n, n * 0.3, R() * n, n * 0.7, R() * n, n); g.stroke();
    }
  },
  tileLg: (g, R) => { const n = N; fill(g, '#f0f0f0'); noise(g, R, 225, 250, 0.4); g.fillStyle = 'rgba(0,0,0,.16)'; g.fillRect(0, 0, n, 1.5); g.fillRect(0, n / 2, n, 1.5); g.fillRect(0, 0, 1.5, n); },
  stoneTile: (g, R) => {
    const n = N;
    fill(g, '#efefef');
    for (let i = 0; i < 40; i++) { const v = 215 + R() * 40; g.fillStyle = `rgba(${v},${v - 4},${v - 10},.35)`; g.beginPath(); g.ellipse(R() * n, R() * n, 10 + R() * 30, 6 + R() * 14, R() * 3, 0, 6.3); g.fill(); }
    noise(g, R, 210, 250, 0.25);
    g.fillStyle = 'rgba(0,0,0,.14)'; g.fillRect(0, 0, n, 1.5); g.fillRect(0, n / 2, n, 1.5); g.fillRect(0, 0, 1.5, n); g.fillRect(n / 2, 0, 1.5, n);
  },
  batten: (g, R) => {
    const n = N;
    fill(g, '#efefef'); noise(g, R, 225, 250, 0.5);
    for (let i = 0; i < 3; i++) { const x = i * n / 3; g.fillStyle = '#ffffff'; g.fillRect(x, 0, 9, n); g.fillStyle = 'rgba(0,0,0,.22)'; g.fillRect(x + 9, 0, 3, n); }
  },
  lap: (g) => {
    const n = N, h = n / 7;
    for (let i = 0; i < 7; i++) {
      const grd = g.createLinearGradient(0, i * h, 0, (i + 1) * h);
      grd.addColorStop(0, '#dcdcdc'); grd.addColorStop(1, '#fafafa');
      g.fillStyle = grd; g.fillRect(0, i * h, n, h);
      g.fillStyle = 'rgba(0,0,0,.28)'; g.fillRect(0, (i + 1) * h - 2, n, 2);
    }
  },
  cedar: (g, R) => {
    const n = N, h = n / 8, tones = ['#a9774f', '#9a6b45', '#b48558', '#8f6340', '#a57650'];
    for (let i = 0; i < 8; i++) {
      let x = 0;
      while (x < n) {
        const w = 60 + R() * 120;
        g.fillStyle = tones[(R() * tones.length) | 0]; g.fillRect(x, i * h, w, h);
        g.fillStyle = 'rgba(60,30,10,.25)'; g.fillRect(x, i * h, 1.5, h);
        x += w;
      }
      for (let k = 0; k < 6; k++) { g.fillStyle = 'rgba(80,40,15,.12)'; g.fillRect(0, i * h + R() * h, n, 1); }
      g.fillStyle = 'rgba(40,20,5,.45)'; g.fillRect(0, (i + 1) * h - 2, n, 2);
    }
  },
  planks: (g, R) => {
    const n = N, h = n / 8;
    for (let i = 0; i < 8; i++) {
      let x = -R() * 120;
      while (x < n) {
        const w = 110 + R() * 120, v = 225 + R() * 30;
        g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(x, i * h, w, h);
        for (let k = 0; k < 5; k++) { g.fillStyle = 'rgba(0,0,0,.05)'; g.fillRect(x, i * h + R() * h, w, 1); }
        g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(x, i * h, 1.5, h);
        x += w;
      }
      g.fillStyle = 'rgba(0,0,0,.3)'; g.fillRect(0, (i + 1) * h - 1.5, n, 1.5);
    }
  },
  tile: (g, R) => { const n = N; fill(g, '#f4f4f4'); noise(g, R, 230, 255, 0.5); g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(0, 0, n, 2); g.fillRect(0, n / 2, n, 2); g.fillRect(0, 0, 2, n); g.fillRect(n / 2, 0, 2, n); },
  concrete: (g, R) => { fill(g, '#eeeeee'); noise(g, R, 205, 250, 0.7); },
  // Four staggered tabs and nine exposed courses per four-foot, world-anchored tile.
  shingle: (g, R) => {
    const h = N / 9, w = N / 4;
    fill(g, '#999999');
    for (let row = 0; row < 9; row++) {
      const shift = (row % 3) * w / 3;
      for (let col = 0; col < 4; col++) {
        const x = col * w + shift, y = row * h, shade = Math.round(207 + R() * 24);
        for (const left of [x, x - N]) {
          const light = g.createLinearGradient(0, y, 0, y + h);
          light.addColorStop(0, 'rgb(' + (shade - 15) + ',' + (shade - 15) + ',' + (shade - 15) + ')');
          light.addColorStop(.24, 'rgb(' + shade + ',' + shade + ',' + shade + ')');
          light.addColorStop(1, 'rgb(' + (shade - 5) + ',' + (shade - 5) + ',' + (shade - 5) + ')');
          g.fillStyle = light; g.fillRect(left, y + .6, w - .8, h - .7);
        }
      }
    }
    noise(g, R, 160, 252, .13);
  },
  glazing: (g) => {
    const sky = g.createLinearGradient(0, 0, N * .23, N);
    sky.addColorStop(0, '#737d82'); sky.addColorStop(.49, '#56646b');
    sky.addColorStop(.52, '#3e4443'); sky.addColorStop(.68, '#5e584a'); sky.addColorStop(1, '#514b43');
    g.fillStyle = sky; g.fillRect(0, 0, N, N);
  },
  screen: (g) => {
    const shade = g.createLinearGradient(0, 0, N * .18, N);
    shade.addColorStop(0, '#59676b'); shade.addColorStop(.6, '#525c5e'); shade.addColorStop(1, '#71675a');
    g.fillStyle = shade; g.fillRect(0, 0, N, N);
  },
  cmu: (g, R) => {
    const w = N / 4, h = N / 8;
    fill(g, '#a6a6a3');
    for (let row = 0; row < 8; row++) for (let col = 0; col < 4; col++) {
      const x = col * w + (row % 2) * w / 2, y = row * h, v = Math.round(219 + R() * 9);
      for (const left of [x, x - N]) {
        g.fillStyle = 'rgb(' + v + ',' + v + ',' + v + ')'; g.fillRect(left + 1.1, y + 1.1, w - 1.5, h - 1.6);
        g.fillStyle = 'rgba(30,27,23,.27)'; g.fillRect(left + 1.1, y + 1.1, w - 1.5, 1.0);
      }
    }
    noise(g, R, 165, 245, .20);
  },
  seam: (g) => { const n = N; fill(g, '#ededed'); for (let i = 0; i < 4; i++) { g.fillStyle = '#ffffff'; g.fillRect(i * n / 4, 0, 4, n); g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(i * n / 4 + 4, 0, 2, n); } },
  grass: (g, R) => {
    fill(g, '#7a9c56');
    const img = g.getImageData(0, 0, N, N), d = img.data;
    for (let i = 0; i < 9000; i++) {
      const light = R() > 0.5, x = (R() * N) | 0, y = (R() * N) | 0;
      const [r, gg, b, a] = light ? [150, 185, 100, 0.5] : [80, 110, 50, 0.45];
      for (let k = 0; k < 3; k++) {
        const p = (((y + k) % N) * N + x) * 4;
        d[p] += (r - d[p]) * a; d[p + 1] += (gg - d[p + 1]) * a; d[p + 2] += (b - d[p + 2]) * a;
      }
    }
    g.putImageData(img, 0, 0);
  },
  deck: (g, R) => { const n = N, h = n / 9; for (let i = 0; i < 9; i++) { const v = 215 + R() * 35; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(0, i * h, n, h); g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(0, (i + 1) * h - 3, n, 3); } },
  garage: (g) => { const n = N; fill(g, '#f1f1f1'); for (let i = 1; i < 4; i++) { g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(0, i * n / 4, n, 3); g.fillStyle = 'rgba(255,255,255,.9)'; g.fillRect(0, i * n / 4 + 3, n, 2); } },
  pavers: (g, R) => { const n = N; fill(g, '#e9e5df'); noise(g, R, 205, 245, 0.6); g.fillStyle = 'rgba(0,0,0,.16)'; for (let i = 0; i < 4; i++) { g.fillRect(0, i * n / 4, n, 2); g.fillRect(i * n / 4 + ((i % 2) ? n / 8 : 0), 0, 2, n); } },
};

const cache = new Map<TexName, Texture>();
const tiles = new Map<TexName, ImageData>();
let white: Texture | null = null;

function drawTile(g: G, name: TexName): void {
  DRAW[name](g, rng(name.length * 7919 + name.charCodeAt(0) * 131 + name.charCodeAt(name.length - 1)));
}

/** Run the same seeded paint functions in the model worker. Transfer raw pixels so finish
 * interruptions can still sample the tile in linear light. */
export function paintTile(name: TexName): ImageData | undefined {
  if (typeof OffscreenCanvas === 'undefined') return;
  const g = new OffscreenCanvas(N, N).getContext('2d', { willReadFrequently: true });
  if (!g) return;
  drawTile(g, name);
  return g.getImageData(0, 0, N, N);
}

export function receiveTile(name: TexName, image: ImageData): void {
  if (!cache.has(name)) tiles.set(name, image);
}

/** A 1 × 1 white texture: materials without a pattern use it, so every material has a map and
 *  a change of finish never recompiles a shader. */
export function plain(): Texture {
  if (!white) {
    white = new DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
    white.colorSpace = SRGBColorSpace;
    white.needsUpdate = true;
  }
  return white;
}

export function texture(name: TexName | null | undefined): Texture {
  if (!name) return plain();
  let t = cache.get(name);
  if (!t) {
    let image = tiles.get(name);
    if (image) tiles.delete(name);
    else {
      const c = document.createElement('canvas');
      c.width = c.height = N;
      const g = c.getContext('2d', { willReadFrequently: true })!;
      drawTile(g, name);
      image = g.getImageData(0, 0, N, N);
    }
    const bytes = new Uint8Array(image.data.buffer, image.data.byteOffset, image.data.byteLength);
    t = new DataTexture(bytes, N, N);
    t.flipY = true;
    t.magFilter = LinearFilter;
    t.minFilter = LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.needsUpdate = true;
    t.wrapS = t.wrapT = RepeatWrapping;
    t.colorSpace = SRGBColorSpace;
    t.anisotropy = 4;
    cache.set(name, t);
  }
  return t;
}
