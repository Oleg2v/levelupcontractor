/**
 * 08 FAQ — accordion behavior.
 *
 * - One answer open at a time. The height itself is CSS (grid rows 0fr → 1fr, var(--ease)),
 *   so this script only flips `data-open` + `aria-expanded`.
 * - When an answer above the tapped question closes, the page would jump under the finger:
 *   for the length of the transition the tapped question is held still in the viewport.
 * - Arrow Up / Down, Home, End move between questions (APG accordion pattern).
 * - Entrance: rows rise in batches as they arrive (ScrollTrigger.batch, so a row that comes
 *   into view alone never waits on a stagger meant for the rows above it); each hairline
 *   draws in from the left with its row.
 * - After the height settles, ScrollTrigger re-measures everything below (contact, footer).
 */
import { gsap, ScrollTrigger, EASE, DUR, STAGGER, START, ready, reducedMotion, seen } from '../../scripts/motion';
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

  // — "Show all {N} questions" (frame doc, max): the rest join the list as they are (no entrance:
  //   the reader asked for them), and focus moves to the first of them —
  const list = root.querySelector<HTMLElement>('[data-faq-list]');
  root.querySelector<HTMLButtonElement>('[data-faq-all]')?.addEventListener('click', () => {
    if (!list) return;
    list.classList.add('is-all');
    const extra = items.filter((item) => item.hasAttribute('data-faq-extra'));
    gsap.set(extra, { opacity: 1, y: 0 });
    gsap.set(
      extra.flatMap((el) => Array.from(el.querySelectorAll('[data-faq-rule]'))),
      { scaleX: 1 },
    );
    if (extra[0]) btns[items.indexOf(extra[0])]?.focus();
    refreshLater();
  });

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

  // — Entrance: rows that arrive together rise together (staggered), each hairline drawing
  //   in from the left; a row that arrives alone doesn't wait for the ones above it. —
  ready.then(() => {
    const ruleOf = (els: Element[]) => els.flatMap((el) => Array.from(el.querySelectorAll<HTMLElement>('[data-faq-rule]')));
    if (seen(root)) return; // already on screen when the scripts started: CSS shows it as it is
    if (reducedMotion()) {
      gsap.set(items, { opacity: 1, y: 0 });
      gsap.set(ruleOf(items), { scaleX: 1 });
      return;
    }
    ScrollTrigger.batch(items, {
      start: START,
      once: true,
      onEnter: (batch) => {
        gsap.to(batch, { opacity: 1, y: 0, duration: DUR.reveal, ease: EASE, stagger: STAGGER });
        gsap.fromTo(ruleOf(batch), { scaleX: 0 }, { scaleX: 1, duration: DUR.hero, ease: EASE, stagger: STAGGER });
      },
    });
  });
}
