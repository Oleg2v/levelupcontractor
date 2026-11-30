// @ts-check
import { defineConfig } from 'astro/config';
import firstPaint from './integrations/first-paint.mjs';

// Concept demo for Level Up Contractor Inc. — deployed as a static site to Cloudflare Pages.
export default defineConfig({
  site: 'https://levelup.kikkey.com',
  output: 'static',
  trailingSlash: 'ignore',
  prefetch: false,
  devToolbar: { enabled: false },
  // First-screen CSS stays inline (the sections further down load right after the first paint);
  // the entry script is fetched at low priority. See integrations/first-paint.mjs.
  integrations: [firstPaint()],
  build: {
    // All CSS inlined into the HTML: no render-blocking stylesheet requests. (The first-paint
    // integration then moves the below-the-fold part to a file loaded after the first paint.)
    inlineStylesheets: 'always',
    assets: '_a',
  },
  image: {
    // Sharp is installed; AVIF + WebP are produced per <Picture>.
    breakpoints: [480, 720, 960, 1280, 1600, 2000, 2560],
  },
  vite: {
    build: {
      assetsInlineLimit: 2048,
      cssCodeSplit: true,
    },
  },
});
