// @ts-check
import { defineConfig } from 'astro/config';
import lotPrefetch from './src/components/lot/prefetch.mjs';
import hosting from './integrations/hosting.mjs';
import firstPaint from './integrations/first-paint.mjs';

// Concept site for Level Up Contractor Inc. — deployed as a static site to Cloudflare Pages.
export default defineConfig({
  site: 'https://levelup.kikkey.com',
  output: 'static',
  // Every page lives at /<slug>/ as on their WordPress site (about-us/index.html → /about-us/).
  // Links without the slash 404 in dev (catches mistakes); Pages redirects them in production.
  trailingSlash: 'always',
  prefetch: false,
  devToolbar: { enabled: false },
  // After the build: hosting files and checks (_redirects from src/data/routes.ts, the URL map
  // against the pages, asset fixes), then the first-paint step on every page (inline first-screen
  // CSS, deferred app and stylesheet, budget table, lints). See integrations/*.mjs.
  // /admin/ (the panel, src/admin/) is an app, not a site page: the first-paint step leaves it alone.
  integrations: [hosting(), firstPaint({ ignore: ['admin/index.html'] })],
  build: {
    format: 'directory',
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
    plugins: [lotPrefetch()],
    // Dev only: bundle these up front, so the first page load after a fresh install does not fail
    // with "Outdated Optimize Dep" (they are reached through dynamic imports Vite finds late).
    optimizeDeps: { include: ['gsap', 'gsap/ScrollTrigger', 'lenis', 'three', 'maplibre-gl'] },
    build: {
      assetsInlineLimit: 2048,
      cssCodeSplit: true,
    },
  },
});
