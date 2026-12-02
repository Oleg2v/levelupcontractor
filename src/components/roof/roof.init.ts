/**
 * The roof mark's draw="once" (RoofMark.astro, roof.css): the three chevrons draw in, bottom first
 * (1.2 s, 0.12-s stagger), once, when the mark reaches the screen, and always to the end. (It was
 * scrubbed by the scroll up to the middle of the screen: a reader who stopped with the mark lower
 * down saw one chevron of three, which reads as an icon that stopped loading.) A mark already on
 * screen when this runs stands drawn; so does every mark with reduced motion or without JS.
 */
export function init(root: HTMLElement) {
  if (root.dataset.roofReady) return;
  root.dataset.roofReady = '1';
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  if (!('IntersectionObserver' in window)) return;
  if (root.getBoundingClientRect().top < window.innerHeight) return;
  root.classList.add('is-armed');
  const io = new IntersectionObserver(([e]) => {
    if (!e?.isIntersecting) return;
    io.disconnect();
    root.classList.add('is-in');
  });
  io.observe(root);
}
