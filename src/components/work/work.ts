/** 03 Our work — entry. Everything starts after Lenis + chrome are ready (motion.ts `ready`). */
import { ready } from '../../scripts/motion';
import { initCompare } from './compare';
import { initGallery } from './gallery';

export function initWork() {
  ready.then(() => {
    document.querySelectorAll<HTMLElement>('[data-compare]').forEach(initCompare);
    document.querySelectorAll<HTMLElement>('[data-gallery]').forEach(initGallery);
  });
}
