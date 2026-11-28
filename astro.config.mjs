// @ts-check
import { defineConfig } from 'astro/config';

// Concept demo for Level Up Contractor Inc. — deployed as a static site to Cloudflare Pages.
export default defineConfig({
  site: 'https://levelup.kikkey.com',
  output: 'static',
  trailingSlash: 'ignore',
  prefetch: false,
  devToolbar: { enabled: false },
  build: {
    // All CSS inlined into the HTML: no render-blocking stylesheet requests.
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
