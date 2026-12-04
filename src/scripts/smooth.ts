/**
 * Lenis smooth scroll wired to GSAP's ticker and ScrollTrigger.
 * Touch devices keep native momentum scrolling (syncTouch: false) — that is what
 * feels right on iPhone; wheel/trackpad get the expo.out glide.
 */
import Lenis from 'lenis';
import { gsap, ScrollTrigger, reducedMotion } from './motion';

let lenis: Lenis | null = null;

export function initSmoothScroll(): Lenis | null {
  if (lenis || reducedMotion()) return lenis;
  lenis = new Lenis({
    duration: 1.15,
    easing: (t: number) => (t === 1 ? 1 : 1 - Math.pow(2, -10 * t)), // expo.out
    smoothWheel: true,
    syncTouch: false,
    wheelMultiplier: 1,
    touchMultiplier: 1,
    anchors: false,
  });
  lenis.on('scroll', ScrollTrigger.update);
  gsap.ticker.add((time) => lenis?.raf(time * 1000));
  gsap.ticker.lagSmoothing(0);
  (window as unknown as { __lenis?: Lenis }).__lenis = lenis;
  return lenis;
}

export function getLenis(): Lenis | null {
  return lenis;
}

let jumpAt = -1e9;
/** When the last in-page jump (scrollToTarget) started (performance.now()). */
export const jumpStartedAt = (): number => jumpAt;

/** Scroll to an element or y position with the site curve. Falls back to native. */
export function scrollToTarget(target: string | HTMLElement | number, offset = 0) {
  const el = typeof target === 'string' ? (document.querySelector(target) as HTMLElement | null) : target;
  if (el === null) return;
  jumpAt = performance.now();
  if (lenis) {
    lenis.resize(); // (aim with the page's current length, not the one Lenis last measured)
    lenis.scrollTo(el as HTMLElement | number, { offset, duration: 1.4 });
    return;
  }
  const y = typeof el === 'number' ? el : el.getBoundingClientRect().top + window.scrollY + offset;
  window.scrollTo({ top: y, behavior: reducedMotion() ? 'auto' : 'smooth' });
}

/** Temporarily stop/start page scrolling (menus, modals, lightbox). */
export function lockScroll(lock: boolean) {
  if (lenis) lock ? lenis.stop() : lenis.start();
  document.documentElement.classList.toggle('scroll-locked', lock);
}
