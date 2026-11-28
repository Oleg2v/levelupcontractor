/**
 * 08 FAQ — accordion behavior.
 *
 * - One answer open at a time. The height itself is CSS (grid rows 0fr → 1fr, var(--ease)),
 *   so this script only flips `data-open` + `aria-expanded`.
 * - When an answer above the tapped question closes, the page would jump under the finger:
 *   for the length of the transition the tapped question is held still in the viewport.
 * - Arrow Up / Down, Home, End move between questions (APG accordion pattern).
 * - Hairlines draw in from the left with their row (the rows themselves fade up through the
 *   shared `data-reveal="fade"` hooks in motion.ts).
 * - After the height settles, ScrollTrigger re-measures everything below (contact, footer).
 */
import { gsap, ScrollTrigger, EASE, DUR, STAGGER, START, ready, reducedMotion } from '../../scripts/motion';
import { getLenis } from '../../scripts/smooth';

export function initFaq(root: HTMLElement) {
  if (root.dataset.faqReady) return;
  root.dataset.faqReady = '1';

  const items = Array.from(root.querySelectorAll<HTMLElement>('[data-faq-item]'));
  const buttons = items.map((item) => item.querySelector<HTMLButtonElement>('[data-faq-btn]'));
  if (!items.length || buttons.some((b) => !b)) return;
  const btns = buttons as HTMLButtonElement[];

  const setOpen = (i: number, open: boolean) => {
    items[i].toggleAttribute('data-open', open);
    btns[i].setAttribute('aria-expanded', String(open));
  };

  // — Keep the tapped question where it is while the content above it collapses —
  let raf = 0;
  let stopHold: (() => void) | null = null;
  const hold = (el: HTMLElement) => {
    stopHold?.();
    const y0 = el.getBoundingClientRect().top;
    const until = performance.now() + DUR.ui * 1000 + 160;
    const cancel = () => stopHold?.();
    const step = (now: number) => {
      const dy = el.getBoundingClientRect().top - y0;
      if (Math.abs(dy) >= 0.5) {
        const lenis = getLenis();
        const y = Math.max(0, window.scrollY + dy);
        if (lenis) lenis.scrollTo(y, { immediate: true, force: true });
        else window.scrollTo(0, y);
      }
      if (now < until) raf = requestAnimationFrame(step);
      else stopHold?.();
    };
    stopHold = () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('wheel', cancel);
      window.removeEventListener('touchstart', cancel);
      stopHold = null;
    };
    // the reader takes over the scroll → stop correcting
    window.addEventListener('wheel', cancel, { passive: true });
    window.addEventListener('touchstart', cancel, { passive: true });
    raf = requestAnimationFrame(step);
  };

  // — Re-measure scroll-driven things below once the height has settled —
  let refreshTimer = 0;
  const refreshLater = () => {
    window.clearTimeout(refreshTimer);
    refreshTimer = window.setTimeout(() => ScrollTrigger.refresh(), DUR.ui * 1000 + 220);
  };

  const toggle = (i: number) => {
    const willOpen = !items[i].hasAttribute('data-open');
    const closingAbove = items.some((item, j) => j < i && item.hasAttribute('data-open'));
    if (closingAbove && !reducedMotion()) hold(btns[i]);
    items.forEach((item, j) => {
      if (j !== i && item.hasAttribute('data-open')) setOpen(j, false);
    });
    setOpen(i, willOpen);
    refreshLater();
  };

  btns.forEach((btn, i) => {
    btn.addEventListener('click', () => toggle(i));
    btn.addEventListener('keydown', (e) => {
      const n = btns.length;
      let j = -1;
      if (e.key === 'ArrowDown') j = (i + 1) % n;
      else if (e.key === 'ArrowUp') j = (i - 1 + n) % n;
      else if (e.key === 'Home') j = 0;
      else if (e.key === 'End') j = n - 1;
      if (j < 0) return;
      e.preventDefault();
      btns[j].focus();
    });
  });

  // — Hairlines draw in with their rows (same trigger and stagger as the row fade) —
  ready.then(() => {
    const rules = items.map((item) => Array.from(item.querySelectorAll<HTMLElement>('[data-faq-rule]')));
    if (reducedMotion()) {
      rules.flat().forEach((r) => gsap.set(r, { scaleX: 1 }));
      return;
    }
    items.forEach((item, i) => {
      gsap.fromTo(
        rules[i],
        { scaleX: 0 },
        {
          scaleX: 1,
          duration: DUR.hero,
          ease: EASE,
          delay: i * STAGGER,
          scrollTrigger: { trigger: item, start: START, once: true },
        },
      );
    });
  });
}
