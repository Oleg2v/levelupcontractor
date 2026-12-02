/**
 * Curated real project photos from levelupcontractor.com (wp-content/uploads).
 * Every image here is the client's own published project photo.
 */
import { getImage } from 'astro:assets';
import heroMobile from '../assets/photos/hero-mobile.jpg';
import heroDesktop from '../assets/photos/hero-desktop.jpg';

export const hero = {
  mobile: heroMobile,
  desktop: heroDesktop,
  alt: 'Remodeled kitchen with warm wood lower cabinets, white uppers, black hardware and glass pendant lights',
  caption: 'Kitchen remodel by Level Up',
  mobilePosition: '50% 50%',
  desktopPosition: '50% 55%',
};

type Src = typeof heroMobile;

async function srcset(src: Src, widths: number[], format: 'avif' | 'webp', quality: number) {
  const ws = widths.filter((w) => w <= src.width);
  if (!ws.length) ws.push(src.width);
  const imgs = await Promise.all(ws.map((width) => getImage({ src, width, format, quality })));
  return imgs.map((im, i) => `${im.src} ${ws[i]}w`).join(', ');
}

/** Art-directed hero sources (portrait crop on phones, landscape on desktop). Shared by Hero.astro and the head preload. */
export async function heroSources() {
  // (1440w: the common 1366–1440 px laptop screens get a close fit instead of the 1600w file;
  // phones: the 533-px source is the largest there is, so every phone gets the whole of it, not a
  // 480w cut that every phone draws at 2–3.5×: the sharp hero waits for the originals, Q15)
  const [mAvif, mWebp, dAvif, dWebp, fallback] = await Promise.all([
    srcset(hero.mobile, [533, 720, 960, 1170], 'avif', 58),
    srcset(hero.mobile, [533, 720, 960, 1170], 'webp', 72),
    srcset(hero.desktop, [1280, 1440, 1600, 2000, 2560], 'avif', 58),
    srcset(hero.desktop, [1280, 1440, 1600, 2000, 2560], 'webp', 72),
    getImage({ src: hero.desktop, width: Math.min(1600, hero.desktop.width), format: 'webp', quality: 72 }),
  ]);
  return { mAvif, mWebp, dAvif, dWebp, fallback: fallback.src };
}
