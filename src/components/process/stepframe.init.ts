/**
 * Process with a photo visual (design spec 2.2, motion row 26): the 01 / 05 counter rolls and the
 * bars fill as each step crosses the reading line (60 % down the screen), the homepage process
 * pattern without the drawing (that one is ./process.ts, for the kitchen visual). Reduced motion:
 * the counter and bars still follow, without the roll.
 */
export function init(root: HTMLElement) {
  if (root.dataset.prReady) return;
  root.dataset.prReady = '1';
  const steps = Array.from(root.querySelectorAll<HTMLElement>('[data-pr-step]'));
  const bars = Array.from(root.querySelectorAll<HTMLElement>('[data-pr-bar]'));
  const num = root.querySelector<HTMLElement>('[data-pr-num]');
  if (!steps.length || !('IntersectionObserver' in window)) return;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  let active = -1;
  const set = (i: number) => {
    if (i === active) return;
    const first = active === -1;
    steps[active]?.classList.remove('is-active');
    steps[i].classList.add('is-active');
    active = i;
    bars.forEach((b, j) => {
      b.style.transition = reduced ? 'none' : 'transform var(--dur-ui) var(--ease)';
      b.style.transform = `scaleX(${j <= i ? 1 : 0})`;
    });
    if (!num) return;
    num.textContent = String(i + 1).padStart(2, '0');
    if (first || reduced) return;
    num.classList.remove('is-swap');
    void num.offsetWidth; // (restart the swap animation)
    num.classList.add('is-swap');
  };
  const io = new IntersectionObserver(
    (entries) => {
      for (const e of entries) if (e.isIntersecting) set(steps.indexOf(e.target as HTMLElement));
    },
    { rootMargin: '-60% 0px -39% 0px' },
  );
  steps.forEach((s) => io.observe(s));
  set(0);
}
