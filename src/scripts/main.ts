/**
 * Main — everything the page does with JS. Started by boot.ts after the first contentful paint.
 *
 * Order, one small task per step (yields in between keep every task short on phones):
 *   every section has joined the page with its styles (inline boot script, sections-css.ts) →
 *   reveals armed (only for sections below the screen) → smooth scroll + chrome → cursor →
 *   hero + services → `ready` callbacks → reveal hooks → every other section sets itself up
 *   when it comes near the screen → taps made before the scripts ran are replayed.
 */
import { ScrollTrigger, initReveals, markReady, armReveals, drained, ready, loadSplitText } from './motion';
import { initSmoothScroll, getLenis } from './smooth';
import { initChrome } from './chrome';
import { initCursor } from './cursor';
import { yieldToMain, whenNear, idle } from './lazy';
import { sectionsShown } from './sections-css';
import { initHero } from '../components/hero/hero';
import { initServices } from '../components/services/services';
import { initConfigurator } from '../components/configurator/ui';
import { initWork } from '../components/work/work';
import { initProcess } from '../components/process/process';
import { initReviews } from '../components/people/marquee';
import { countRating } from '../components/people/rating';
import { initFaq } from '../components/closing/faq';
import { initContact } from '../components/closing/contact';
import { initFooter } from '../components/closing/footer';

const each = (sel: string, fn: (el: HTMLElement) => void) => document.querySelectorAll<HTMLElement>(sel).forEach(fn);

const run = (fn: () => void) => {
  try {
    fn();
  } catch (err) {
    console.error(err);
  }
};

/** 07 Service area: MapLibre (and its CSS) load only when the section approaches. */
function initArea() {
  const section = document.getElementById('area');
  if (!section) return;
  whenNear(
    section,
    async () => {
      await ready;
      try {
        const { mountArea } = await import('../components/area/area');
        mountArea(section);
      } catch {
        // offline / blocked chunk: the drawn placeholder and the list stay; drop the runway
        // unless the stage is already pinned (collapsing below it moves nothing on screen)
        section.classList.add('is-fallback');
        const track = section.querySelector('.area__track');
        if (track && track.getBoundingClientRect().top >= 0) {
          section.classList.add('is-still');
          ScrollTrigger.refresh();
        }
      }
    },
    '150% 0px',
  );
}

/**
 * Sections below the first screen set themselves up when they come within ~1.5 screens of
 * the viewport (a fast scroll or an anchor jump still lands on a ready section). Their reveal
 * start states are already in place (html.rv), so nothing shows before it should.
 */
const later: Array<[string, () => void]> = [
  ['#design-your-adu', () => ready.then(() => each('[data-cfg]', initConfigurator))],
  ['#work', initWork],
  ['#process', initProcess],
  [
    '#reviews',
    () =>
      ready.then(() => {
        const section = document.querySelector<HTMLElement>('[data-rv]');
        if (!section) return;
        initReviews(section);
        countRating(section);
      }),
  ],
  ['#faq', () => each('[data-faq]', initFaq)],
  ['#contact', () => each('[data-ct]', initContact)],
  ['body > footer', () => each('[data-ft]', initFooter)],
];
/** Section element → "set it up now" (for a replayed tap). */
const setUpNow = new Map<Element, () => void>();

/** Resolves after the next frame has been rendered (its style and layout done). */
const nextFrame = () => new Promise<void>((r) => requestAnimationFrame(() => setTimeout(r, 0)));

/**
 * A reader who scrolled before the scripts started (or landed on a #fragment, or came back to the
 * page) keeps seeing the same thing while the start-up changes the layout above them: the
 * services pin adds its scroll distance (desktop). Returns a function that puts the section under
 * the nav back where it was, unless the reader has scrolled in the meantime.
 */
function holdView(): () => void {
  if (window.scrollY < 1) return () => {};
  // The section under the nav, i.e. at the scroll-padding line where anchors land (a section
  // whose bottom sits exactly on that line is the one above the target, not the target).
  const line = (parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0) + 1;
  const el = Array.from(document.querySelectorAll<HTMLElement>('main > section, body > footer')).find((s) => s.getBoundingClientRect().bottom > line);
  if (!el) return () => {};
  const top = el.getBoundingClientRect().top;
  let moved = false;
  const input = () => (moved = true);
  const events = ['wheel', 'touchstart', 'keydown', 'pointerdown'];
  events.forEach((e) => window.addEventListener(e, input, { passive: true, once: true }));
  return () => {
    events.forEach((e) => window.removeEventListener(e, input));
    const d = el.getBoundingClientRect().top - top;
    if (moved || Math.abs(d) < 1) return;
    const y = window.scrollY + d;
    const lenis = getLenis();
    if (lenis) {
      lenis.resize(); // (its scroll limit must include what was just added, e.g. the pin)
      lenis.scrollTo(y, { immediate: true, force: true });
    } else window.scrollTo(0, y);
  };
}

export async function start() {
  await sectionsShown();
  armReveals();
  const restoreView = holdView();
  run(initSmoothScroll);
  run(initChrome);
  await yieldToMain();
  run(initCursor); // (its styles come with the below-the-fold CSS, applied by now)
  run(initHero);
  run(initServices);
  markReady();
  await drained();
  await nextFrame(); // (the services pin settles in a frame)
  restoreView();
  run(initReveals);
  await yieldToMain();
  for (const [sel, init] of later) {
    const el = document.querySelector(sel);
    // (through the `ready` queue: sections that arrive together still set up one per task)
    if (el) setUpNow.set(el, whenNear(el, () => ready.then(() => run(init)), '150% 0px'));
  }
  run(initArea);
  await yieldToMain();

  // Taps on controls made before the scripts ran (kept by the inline boot in Base.astro):
  // their section is set up first, then the tap is replayed.
  const taps = (window as unknown as { __luTapsOff?: () => HTMLElement[] }).__luTapsOff?.() ?? [];
  if (taps.length) {
    taps.forEach((el) => setUpNow.get(el.closest('main > section, body > footer') as Element)?.());
    await drained();
    taps.forEach((el) => el.isConnected && el.click());
  }

  // Layout can shift once webfonts and late images settle — re-measure triggers then (only if
  // they had not settled already when the triggers were measured).
  if (document.fonts && document.fonts.status !== 'loaded') document.fonts.ready.then(() => ScrollTrigger.refresh());
  if (document.readyState !== 'complete') window.addEventListener('load', () => ScrollTrigger.refresh(), { once: true });
  // Warm the line-split plugin while idle, so the first heading reveal never waits on it.
  idle(3000).then(() => loadSplitText()).catch(() => {});
}
