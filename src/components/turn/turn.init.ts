/**
 * The Page Turn's fallback (design spec 1.9, motion row 30): where the browser has no
 * scroll-driven animations, the topping out plays as 1.2-s transitions once a quarter of the turn
 * is in view (Turn.astro: .is-armed → .is-in). Nothing to do where the CSS timeline runs it, with
 * reduced motion (everything stands drawn), or when the turn is already on screen.
 */
export function init(root: HTMLElement) {
  if (root.dataset.turnReady) return;
  root.dataset.turnReady = '1';
  if (CSS.supports('animation-timeline: view()')) return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  if (!('IntersectionObserver' in window)) return;
  if (root.getBoundingClientRect().top < window.innerHeight * 0.9) return;
  root.classList.add('is-armed');
  const io = new IntersectionObserver(
    ([e]) => {
      if (!e?.isIntersecting) return;
      io.disconnect();
      root.classList.add('is-in');
    },
    { threshold: 0.25 },
  );
  io.observe(root);
}
