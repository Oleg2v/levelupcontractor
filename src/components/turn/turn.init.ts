/**
 * The Page Turn's topping out (design spec 1.9, motion row 30; Turn.astro): each piece, the head
 * (its hairline and roof mark), the plate and the word, plays its 1.2-s transition once, from its
 * start state to the end, as it reaches the screen (.is-armed on the turn, .is-in on the piece).
 * Never scrubbed by the scroll, so a reader who stops with the turn half in view never finds a
 * hairline drawn part way or a roof with one chevron: what has reached the screen finishes drawing.
 * A piece that is already on screen when this runs stands drawn (no entrance on what the reader is
 * looking at). Reduced motion, or no IntersectionObserver: everything stands drawn.
 */
export function init(root: HTMLElement) {
  if (root.dataset.turnReady) return;
  root.dataset.turnReady = '1';
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  if (!('IntersectionObserver' in window)) return;
  // what each watched piece sets going (the hairline goes with the head under it)
  const plays = new Map<Element, Element[]>();
  const head = root.querySelector('.turn__head');
  if (head) plays.set(head, [head, ...root.querySelectorAll('.turn__rule')]);
  for (const el of root.querySelectorAll('.turn__plate, .turn__word')) plays.set(el, [el]);
  const vh = window.innerHeight;
  const waiting: Element[] = [];
  for (const [el, set] of plays) {
    // (on screen, or above it, already: it stays as it is)
    if (el.getBoundingClientRect().top < vh) set.forEach((x) => x.classList.add('is-in'));
    else waiting.push(el);
  }
  if (!waiting.length) return;
  root.classList.add('is-armed');
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      plays.get(e.target)?.forEach((x) => x.classList.add('is-in'));
      io.unobserve(e.target);
    }
  });
  waiting.forEach((el) => io.observe(el));
}
