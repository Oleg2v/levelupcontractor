/**
 * Compare layout "tabs" with `tabs` (the gallery hub, design spec 3.4, 5.2): the homepage tab
 * list (roving tabindex; arrows, Home and End; automatic activation) switches panels of stacked
 * pairs. Each pair's frame is its own [data-compare] root (./compare.ts); a panel shown later
 * skips its frames' first-view wipe (the panel itself rises in) and the scroll triggers below are
 * measured again.
 */
import { ScrollTrigger, isDesktop } from '../../scripts/motion';

export function init(root: HTMLElement) {
  if (root.dataset.tabsReady) return;
  root.dataset.tabsReady = '1';
  const tablist = root.querySelector<HTMLElement>('[data-tabs]');
  const tabs = Array.from(root.querySelectorAll<HTMLButtonElement>('[role="tab"]'));
  const panels = Array.from(root.querySelectorAll<HTMLElement>('[data-panel]'));
  const line = root.querySelector<HTMLElement>('[data-tabs-line]');
  if (!tablist || !tabs.length || tabs.length !== panels.length) return;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let current = Math.max(0, tabs.findIndex((t) => t.getAttribute('aria-selected') === 'true'));

  const moveLine = () => {
    const t = tabs[current];
    if (!line || !t) return;
    line.style.setProperty('--x', `${t.offsetLeft}px`);
    line.style.setProperty('--w', String(t.offsetWidth));
  };
  const orient = () => tablist.setAttribute('aria-orientation', isDesktop() ? 'vertical' : 'horizontal');

  const activate = (i: number, focus = false) => {
    if (i === current || i < 0 || i >= tabs.length) return;
    const prev = panels[current];
    const next = panels[i];
    current = i;
    tabs.forEach((t, j) => {
      t.setAttribute('aria-selected', String(j === i));
      t.tabIndex = j === i ? 0 : -1;
    });
    if (focus) tabs[i].focus({ preventScroll: true });
    prev.classList.remove('is-active', 'is-entering');
    // (its frames show as they are: the panel rises in instead of each frame wiping in)
    next.querySelectorAll<HTMLElement>('[data-stage][data-pre]').forEach((s) => {
      s.removeAttribute('data-pre');
      s.setAttribute('data-armed', '');
    });
    next.classList.add('is-active');
    if (!reduced) next.classList.add('is-entering');
    moveLine();
    if (tablist.scrollWidth > tablist.clientWidth + 1) {
      const t = tabs[i];
      tablist.scrollTo({ left: Math.max(0, t.offsetLeft - (tablist.clientWidth - t.offsetWidth) / 2), behavior: reduced ? 'auto' : 'smooth' });
    }
    requestAnimationFrame(() => ScrollTrigger.refresh());
  };

  tabs.forEach((t, i) => t.addEventListener('click', () => activate(i)));
  tablist.addEventListener('keydown', (e) => {
    const i = tabs.indexOf(document.activeElement as HTMLButtonElement);
    if (i < 0) return;
    let n: number | null = null;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') n = (i + 1) % tabs.length;
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') n = (i - 1 + tabs.length) % tabs.length;
    else if (e.key === 'Home') n = 0;
    else if (e.key === 'End') n = tabs.length - 1;
    if (n === null) return;
    e.preventDefault();
    activate(n, true);
  });

  orient();
  requestAnimationFrame(moveLine);
  document.fonts?.ready.then(moveLine);
  window.matchMedia('(min-width: 900px)').addEventListener('change', () => {
    orient();
    moveLine();
  });
  window.addEventListener('resize', moveLine, { passive: true });
}
