/**
 * App entry. Loaded once from the Base layout as a module (deferred, never blocks LCP).
 * Boot order is chunked with yields so no single long task inflates TBT.
 * Sections wait for `ready` (from motion.ts) before creating ScrollTriggers.
 */
import { ScrollTrigger, initReveals, markReady } from './motion';
import { initSmoothScroll } from './smooth';
import { initChrome } from './chrome';
import { initCursor } from './cursor';
import { yieldToMain } from './lazy';

async function boot() {
  initSmoothScroll();
  initChrome();
  await yieldToMain();
  initCursor();
  await yieldToMain();
  initReveals();
  markReady();
  // Layout can shift once webfonts and late images settle — re-measure triggers.
  document.fonts?.ready.then(() => ScrollTrigger.refresh());
  window.addEventListener('load', () => ScrollTrigger.refresh(), { once: true });
}

boot();
