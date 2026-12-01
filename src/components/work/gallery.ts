/**
 * Gallery: tiles wipe in as they enter (batched), chips filter with a GSAP Flip layout
 * animation (leavers fade/scale out, enterers fade/scale in, the grid height eases so the
 * page below never jumps), tiles open the lightbox.
 * On phones the "All" view starts with the first 11 photos (seven flush rows) and a
 * "Show all" button; the lightbox still walks through every photo of the current filter.
 *
 * The sub-galleries' grid (Gallery.astro with items, root data-collapse) is the same behavior
 * without chips and without the entrance (it is in the first screen, painted static): the
 * phone count comes from data-collapse; each tile is a submit button that opens its largest
 * image without JS, which the click handler cancels; the lightbox, which has no markup there,
 * is built here (its styles come with the deferred work.css).
 */
import { gsap, ScrollTrigger, EASE, DUR, STAGGER, reducedMotion, seen } from '../../scripts/motion';
import { loadFlip } from './compare';
import { createLightbox } from './lightbox';

const PHONE_COUNT = 11; // (mirrored in work.css: the collapsed state before this script runs)

/** The lightbox of a grid that ships none (the homepage markup, built from strings). */
function buildLightbox(): HTMLElement {
  const el = document.createElement('div');
  el.className = 'wk-lb';
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-modal', 'true');
  el.setAttribute('aria-label', 'Project photos');
  el.setAttribute('aria-hidden', 'true');
  el.setAttribute('data-lightbox', '');
  el.setAttribute('data-theme', 'dark');
  el.hidden = true;
  const icon = (id: string) => `<svg class="icon" aria-hidden="true"><use href="#${id}"></use></svg>`;
  const zone = (dir: 'prev' | 'next', cursor: string) =>
    `<button class="wk-lb__zone wk-lb__zone--${dir}" type="button" tabindex="-1" aria-hidden="true" data-lb-${dir} data-cursor="${cursor}"></button>`;
  el.innerHTML =
    '<div class="wk-lb__bg" data-lb-bg></div>' +
    '<div class="wk-lb__bar"><p class="wk-lb__count tnum"><span data-lb-index>01</span> <span class="wk-lb__of">/ <span data-lb-total></span></span></p>' +
    `<button class="wk-lb__btn wk-lb__close" type="button" aria-label="Close" data-lb-close>${icon('i-close')}</button></div>` +
    `<div class="wk-lb__stage" data-lb-stage>${zone('prev', 'Prev')}${zone('next', 'Next')}</div>` +
    '<div class="wk-lb__foot"><div class="wk-lb__cap" aria-live="polite"><p class="wk-lb__label" data-lb-label></p><p class="wk-lb__text" data-lb-text></p></div>' +
    `<div class="wk-lb__nav"><button class="wk-lb__btn" type="button" aria-label="Previous photo" data-lb-prev>${icon('i-arrow-left')}</button>` +
    `<button class="wk-lb__btn" type="button" aria-label="Next photo" data-lb-next>${icon('i-arrow')}</button></div></div>`;
  return el;
}

export function initGallery(root: HTMLElement) {
  if (root.dataset.ready) return;
  root.dataset.ready = '1';

  const grid = root.querySelector<HTMLElement>('[data-grid]')!;
  const tiles = Array.from(root.querySelectorAll<HTMLElement>('[data-tile]'));
  const chips = Array.from(root.querySelectorAll<HTMLButtonElement>('[data-filter]'));
  const status = root.querySelector<HTMLElement>('[data-gstatus]');
  const more = root.querySelector<HTMLElement>('[data-more]');
  const moreBtn = root.querySelector<HTMLButtonElement>('[data-more-btn]');
  const phone = window.matchMedia('(max-width: 699px)');
  const rm = reducedMotion();
  const imgOf = (t: HTMLElement) => t.querySelector('img');
  // (a sub-gallery grid: its phone count in the markup, no entrance)
  const inner = root.dataset.collapse !== undefined;
  const count = Number(root.dataset.collapse) || PHONE_COUNT;

  // ——— State ———
  let active = 'all';
  let expanded = false;
  const inFilter = (t: HTMLElement) => active === 'all' || t.dataset.cat === active;
  const collapsed = () => active === 'all' && !expanded && phone.matches;
  const visible = (t: HTMLElement) => inFilter(t) && (!collapsed() || tiles.indexOf(t) < count);
  const syncMore = () => {
    if (more) more.hidden = !collapsed();
  };
  const apply = () => {
    tiles.forEach((t) => (t.hidden = !visible(t)));
    syncMore();
  };
  apply();

  // ——— Reveal ———
  const pending = new Set(tiles);
  const settle = (t: HTMLElement) => {
    pending.delete(t);
    t.removeAttribute('data-pending');
    gsap.set(t, { clearProps: 'clipPath' });
    const img = imgOf(t);
    if (img) gsap.set(img, { clearProps: 'transform' });
  };
  if (rm || inner || seen(root)) tiles.forEach(settle);
  else {
    ScrollTrigger.batch(tiles, {
      start: 'top 92%',
      end: 'max',
      once: true,
      onEnter: (batch) => {
        const els = (batch as HTMLElement[]).filter((t) => pending.has(t) && !t.hidden);
        if (!els.length) return;
        els.forEach((t) => pending.delete(t));
        const imgs = els.map(imgOf).filter(Boolean) as HTMLImageElement[];
        gsap.fromTo(
          els,
          { clipPath: 'inset(100% 0% 0% 0%)' },
          { clipPath: 'inset(0% 0% 0% 0%)', duration: DUR.hero, ease: EASE, stagger: STAGGER, clearProps: 'clipPath' },
        );
        els.forEach((t) => t.removeAttribute('data-pending'));
        gsap.fromTo(imgs, { scale: 1.12 }, { scale: 1, duration: DUR.hero, ease: EASE, stagger: STAGGER, clearProps: 'transform' });
      },
    });
  }

  // ——— Layout changes (filter / show all) ———
  let flipTl: gsap.core.Timeline | null = null;
  let heightTween: gsap.core.Tween | null = null;
  let token = 0;

  async function relayout() {
    const my = ++token;
    const n = tiles.filter(visible).length;
    const total = tiles.filter(inFilter).length;
    if (status) status.textContent = n < total ? `Showing ${n} of ${total} photos` : `Showing ${n} ${n === 1 ? 'photo' : 'photos'}`;
    // Anything still waiting for its scroll reveal is shown now, so the layout animation starts from real positions.
    pending.forEach(settle);

    if (rm) {
      apply();
      ScrollTrigger.refresh();
      return;
    }
    const Flip = await loadFlip();
    if (my !== token) return; // a newer choice arrived while Flip loaded
    flipTl?.progress(1).kill();
    heightTween?.progress(1).kill();

    const h0 = grid.offsetHeight;
    const state = Flip.getState(tiles);
    apply();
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

  chips.forEach((c) =>
    c.addEventListener('click', () => {
      const f = c.dataset.filter || 'all';
      if (f === active) return;
      active = f;
      chips.forEach((x) => x.setAttribute('aria-pressed', String(x === c)));
      // A category is a handful of photos the visitor asked for: start loading them before they move into view.
      if (f !== 'all') tiles.filter(inFilter).forEach((t) => imgOf(t)?.setAttribute('loading', 'eager'));
      void relayout();
    }),
  );

  moreBtn?.addEventListener('click', () => {
    expanded = true;
    const first = tiles.filter(inFilter)[count];
    void relayout().then(() => first?.querySelector<HTMLElement>('button')?.focus({ preventScroll: true }));
  });

  phone.addEventListener('change', () => {
    flipTl?.progress(1).kill();
    heightTween?.progress(1).kill();
    pending.forEach(settle);
    apply();
    ScrollTrigger.refresh();
  });

  // Load Flip before the first tap needs it (a grid with no chips and no "Show all" never re-flows).
  if (chips.length || moreBtn) ScrollTrigger.create({ trigger: root, start: 'top bottom', once: true, onEnter: () => void loadFlip() });

  // ——— Lightbox ———
  const lbEl = root.querySelector<HTMLElement>('[data-lightbox]') ?? (inner ? buildLightbox() : null);
  if (!lbEl) return;
  document.body.appendChild(lbEl);
  const lb = createLightbox(lbEl);
  tiles.forEach((t) => {
    const btn = t.querySelector<HTMLButtonElement>('button');
    btn?.addEventListener('click', (e) => {
      e.preventDefault(); // (a sub-gallery tile would open its image file: the no-JS path)
      const list = tiles.filter(inFilter);
      lb.open(list, Math.max(0, list.indexOf(t)));
    });
  });
}
