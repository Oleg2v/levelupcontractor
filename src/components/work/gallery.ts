/**
 * Gallery: tiles wipe in as they enter (batched), chips filter with a GSAP Flip layout
 * animation (leavers fade/scale out, enterers fade/scale in, the grid height eases so the
 * page below never jumps), tiles open the lightbox.
 */
import { gsap, ScrollTrigger, EASE, DUR, STAGGER, reducedMotion } from '../../scripts/motion';
import { loadFlip } from './compare';
import { createLightbox } from './lightbox';

export function initGallery(root: HTMLElement) {
  if (root.dataset.ready) return;
  root.dataset.ready = '1';

  const grid = root.querySelector<HTMLElement>('[data-grid]')!;
  const tiles = Array.from(root.querySelectorAll<HTMLElement>('[data-tile]'));
  const chips = Array.from(root.querySelectorAll<HTMLButtonElement>('[data-filter]'));
  const status = root.querySelector<HTMLElement>('[data-gstatus]');
  const rm = reducedMotion();
  const imgOf = (t: HTMLElement) => t.querySelector('img');

  // ——— Reveal ———
  const pending = new Set(tiles);
  const settle = (t: HTMLElement) => {
    pending.delete(t);
    t.removeAttribute('data-pending');
    gsap.set(t, { clearProps: 'clipPath' });
    const img = imgOf(t);
    if (img) gsap.set(img, { clearProps: 'transform' });
  };
  if (rm) tiles.forEach(settle);
  else {
    ScrollTrigger.batch(tiles, {
      start: 'top 92%',
      end: 'max',
      once: true,
      onEnter: (batch) => {
        const els = (batch as HTMLElement[]).filter((t) => pending.has(t));
        if (!els.length) return;
        els.forEach((t) => pending.delete(t));
        const imgs = els.map(imgOf).filter(Boolean) as HTMLImageElement[];
        gsap.fromTo(
          els,
          { clipPath: 'inset(100% 0% 0% 0%)' },
          {
            clipPath: 'inset(0% 0% 0% 0%)',
            duration: DUR.hero,
            ease: EASE,
            stagger: STAGGER,
            clearProps: 'clipPath',
          },
        );
        els.forEach((t) => t.removeAttribute('data-pending'));
        gsap.fromTo(imgs, { scale: 1.12 }, { scale: 1, duration: DUR.hero, ease: EASE, stagger: STAGGER, clearProps: 'transform' });
      },
    });
  }

  // ——— Filter ———
  let active = 'all';
  let flipTl: gsap.core.Timeline | null = null;
  let heightTween: gsap.core.Tween | null = null;

  async function applyFilter(f: string) {
    if (f === active) return;
    active = f;
    chips.forEach((c) => c.setAttribute('aria-pressed', String(c.dataset.filter === f)));
    const show = (t: HTMLElement) => f === 'all' || t.dataset.cat === f;
    const n = tiles.filter(show).length;
    // A category is a handful of photos the visitor asked for: start loading them before they move into view.
    if (f !== 'all') tiles.filter(show).forEach((t) => imgOf(t)?.setAttribute('loading', 'eager'));
    if (status) status.textContent = `Showing ${n} ${n === 1 ? 'photo' : 'photos'}`;
    // Anything still waiting for its scroll reveal is shown now, so the layout animation starts from real positions.
    pending.forEach(settle);

    if (rm) {
      tiles.forEach((t) => (t.hidden = !show(t)));
      ScrollTrigger.refresh();
      return;
    }
    const Flip = await loadFlip();
    if (active !== f) return; // a newer choice arrived while Flip loaded
    flipTl?.progress(1).kill();
    heightTween?.progress(1).kill();

    const h0 = grid.offsetHeight;
    const state = Flip.getState(tiles);
    tiles.forEach((t) => (t.hidden = !show(t)));
    const h1 = grid.offsetHeight;
    heightTween = gsap.fromTo(
      grid,
      { height: h0 },
      { height: h1, duration: DUR.ui, ease: EASE, clearProps: 'height', onComplete: () => (heightTween = null) },
    );
    flipTl = Flip.from(state, {
      duration: DUR.ui,
      ease: EASE,
      absolute: true,
      onEnter: (els) => gsap.fromTo(els, { opacity: 0, scale: 0.94 }, { opacity: 1, scale: 1, duration: DUR.ui, ease: EASE, delay: 0.08 }),
      onLeave: (els) => gsap.to(els, { opacity: 0, scale: 0.94, duration: DUR.micro, ease: EASE }),
      onComplete: () => {
        flipTl = null;
        ScrollTrigger.refresh();
      },
    });
  }
  chips.forEach((c) => c.addEventListener('click', () => applyFilter(c.dataset.filter || 'all')));
  // Load Flip before the first tap needs it.
  ScrollTrigger.create({ trigger: root, start: 'top bottom', once: true, onEnter: () => void loadFlip() });

  // ——— Lightbox ———
  const lbEl = root.querySelector<HTMLElement>('[data-lightbox]');
  if (!lbEl) return;
  document.body.appendChild(lbEl);
  const lb = createLightbox(lbEl);
  tiles.forEach((t) => {
    const btn = t.querySelector<HTMLButtonElement>('button');
    btn?.addEventListener('click', () => {
      const list = tiles.filter((x) => !x.hidden);
      lb.open(list, Math.max(0, list.indexOf(t)));
    });
  });
}
