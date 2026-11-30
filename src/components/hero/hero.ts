/**
 * Hero — scroll parallax only (the entrance is CSS, painted with the first frame).
 * The photo drifts at ~30% of scroll speed; the copy lifts and fades as the hero leaves.
 */
import { ready, gsap, reducedMotion } from '../../scripts/motion';

export function initHero() {
  ready.then(() => {
    if (reducedMotion()) return;
    const hero = document.querySelector<HTMLElement>('.hero');
    const media = hero?.querySelector<HTMLElement>('.hero__media');
    const content = hero?.querySelector<HTMLElement>('.hero__content');
    if (!hero || !media || !content) return;
    gsap.to(media, { yPercent: 18, ease: 'none', scrollTrigger: { trigger: hero, start: 'top top', end: 'bottom top', scrub: true } });
    gsap.to(content, { yPercent: -10, opacity: 0.0, ease: 'none', scrollTrigger: { trigger: hero, start: '35% top', end: 'bottom top', scrub: true } });
  });
}
