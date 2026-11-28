/**
 * Desktop-only custom cursor + magnetic buttons.
 * Never runs on touch / coarse pointers or with reduced motion.
 *   data-magnetic            — element follows the pointer a little (inner .btn__label follows more)
 *   data-cursor="Drag"       — cursor grows and shows a label over this element
 */
import { gsap, EASE, DUR, finePointer, reducedMotion } from './motion';

export function initCursor() {
  if (!finePointer() || reducedMotion()) return;
  const root = document.documentElement;
  root.classList.add('has-cursor');

  const dot = document.createElement('div');
  dot.className = 'cursor';
  dot.setAttribute('aria-hidden', 'true');
  const label = document.createElement('span');
  label.className = 'cursor__label';
  dot.appendChild(label);
  document.body.appendChild(dot);

  const xTo = gsap.quickTo(dot, 'x', { duration: 0.5, ease: 'power3.out' });
  const yTo = gsap.quickTo(dot, 'y', { duration: 0.5, ease: 'power3.out' });
  let shown = false;

  window.addEventListener(
    'pointermove',
    (e) => {
      if (e.pointerType !== 'mouse') return;
      if (!shown) {
        shown = true;
        gsap.set(dot, { x: e.clientX, y: e.clientY });
        dot.classList.add('is-visible');
      }
      xTo(e.clientX);
      yTo(e.clientY);
    },
    { passive: true },
  );
  document.addEventListener('pointerleave', () => dot.classList.remove('is-visible'));
  document.addEventListener('pointerenter', () => shown && dot.classList.add('is-visible'));

  const setState = (target: Element | null) => {
    const labelled = target?.closest<HTMLElement>('[data-cursor]');
    const interactive = target?.closest('a, button, [role="button"], label, summary, input[type="range"], [data-magnetic]');
    const text = labelled?.dataset.cursor || '';
    label.textContent = text;
    dot.classList.toggle('is-label', !!text);
    dot.classList.toggle('is-hover', !text && !!interactive);
    const onDark = !!target?.closest('[data-theme="dark"]');
    dot.classList.toggle('is-on-dark', onDark);
  };
  document.addEventListener('pointerover', (e) => setState(e.target as Element), { passive: true });
  document.addEventListener('pointerdown', () => dot.classList.add('is-down'));
  document.addEventListener('pointerup', () => dot.classList.remove('is-down'));

  initMagnetic();
}

export function initMagnetic(root: ParentNode = document) {
  if (!finePointer() || reducedMotion()) return;
  root.querySelectorAll<HTMLElement>('[data-magnetic]').forEach((el) => {
    if (el.dataset.magneticReady) return;
    el.dataset.magneticReady = '1';
    const strength = parseFloat(el.dataset.magnetic || '') || 0.32;
    const inner = el.querySelector<HTMLElement>('.btn__label, [data-magnetic-inner]');
    const xTo = gsap.quickTo(el, 'x', { duration: DUR.ui, ease: EASE });
    const yTo = gsap.quickTo(el, 'y', { duration: DUR.ui, ease: EASE });
    const ixTo = inner ? gsap.quickTo(inner, 'x', { duration: DUR.ui, ease: EASE }) : null;
    const iyTo = inner ? gsap.quickTo(inner, 'y', { duration: DUR.ui, ease: EASE }) : null;
    el.addEventListener('pointermove', (e) => {
      const r = el.getBoundingClientRect();
      const dx = e.clientX - (r.left + r.width / 2);
      const dy = e.clientY - (r.top + r.height / 2);
      xTo(dx * strength);
      yTo(dy * strength);
      ixTo?.(dx * strength * 0.45);
      iyTo?.(dy * strength * 0.45);
    });
    el.addEventListener('pointerleave', () => {
      xTo(0);
      yTo(0);
      ixTo?.(0);
      iyTo?.(0);
    });
  });
}
