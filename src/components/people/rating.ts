/**
 * 06 Reviews — the Yelp rating arrives with the block: 0.0 → 4.9 while the stars fill
 * left to right (one curve, DUR.hero). Only when the block starts below the fold, never
 * with reduced motion. The animated digits are aria-hidden; the link's accessible name
 * carries the real rating in a visually hidden span.
 */
import { gsap, ScrollTrigger, EASE, DUR, START, reducedMotion, tweenNumber } from '../../scripts/motion';

export function countRating(section: HTMLElement) {
  const link = section.querySelector<HTMLElement>('[data-rv-yelp]');
  const num = section.querySelector<HTMLElement>('[data-rv-rating]');
  if (!link || !num || reducedMotion()) return;
  if (link.getBoundingClientRect().top < window.innerHeight) return; // already on screen: leave it be

  const target = parseFloat(num.textContent || '');
  if (!Number.isFinite(target)) return;
  const digits = (num.textContent || '').split('.')[1]?.length ?? 0;
  const fill = link.querySelector<HTMLElement>('.stars__row--fill');
  const delay = parseFloat(link.dataset.delay || '0') || 0;

  num.textContent = (0).toFixed(digits);
  if (fill) gsap.set(fill, { clipPath: 'inset(0% 100% 0% 0%)' });

  ScrollTrigger.create({
    trigger: link,
    start: START,
    once: true,
    onEnter: () => {
      gsap.delayedCall(delay, () => {
        tweenNumber(0, target, (v) => (num.textContent = v.toFixed(digits)), { duration: DUR.hero });
      });
      if (fill) gsap.to(fill, { clipPath: 'inset(0% 0% 0% 0%)', duration: DUR.hero, ease: EASE, delay, clearProps: 'clipPath' });
    },
  });
}
