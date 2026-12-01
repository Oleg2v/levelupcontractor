/**
 * Motion system — the single source of truth for movement on the site.
 * One curve (expo.out), one set of durations, one stagger.
 * Sections import EASE / DUR / STAGGER from here and never invent their own.
 *
 * Declarative hooks (add to markup, no JS needed in the section):
 *   data-reveal="lines"   — SplitText line-mask reveal (headings, paragraphs)
 *   data-reveal="fade"    — rise + fade
 *   data-reveal="image"   — clip-path wipe up + inner scale 1.15 → 1
 *   data-reveal="ink"     — clip-path wipe from the left, after its face (a script signature)
 *   data-parallax="8"     — slow parallax, value = yPercent amplitude
 *   data-delay="0.2"      — optional delay for any reveal
 *   data-stagger-children — stagger direct children with [data-reveal="fade"]
 *
 * Nothing is hidden before the scripts run: the start states of reveals live under html.rv,
 * which armReveals() sets once the scripts start (sections already reached stay as they are).
 */
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

gsap.registerPlugin(ScrollTrigger);

export const EASE = 'expo.out';
export const DUR = { micro: 0.45, ui: 0.8, reveal: 1.2, hero: 1.6 } as const;
export const STAGGER = 0.08;
/** Where reveals fire: element top crosses 86% of the viewport height. */
export const START = 'top 86%';

export const reducedMotion = (): boolean =>
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;
export const finePointer = (): boolean =>
  window.matchMedia('(hover: hover) and (pointer: fine)').matches;
export const isDesktop = (): boolean => window.matchMedia('(min-width: 900px)').matches;

gsap.defaults({ ease: EASE, duration: DUR.reveal });
ScrollTrigger.config({ ignoreMobileResize: true });

export { gsap, ScrollTrigger };

/** SplitText loads on first use (line and letter reveals start near the viewport), keeping it
 *  out of the start-up chunk. */
type SplitTextPlugin = typeof import('gsap/SplitText').SplitText;
let splitTextP: Promise<SplitTextPlugin> | null = null;
export function loadSplitText(): Promise<SplitTextPlugin> {
  return (splitTextP ??= import('gsap/SplitText').then(({ SplitText }) => {
    gsap.registerPlugin(SplitText);
    return SplitText;
  }));
}

/**
 * Reveals arm only for what the reader has not reached yet. Until the scripts start, CSS hides
 * nothing (the hidden start states live under html.rv), so early scrolling always finds content.
 * When they start, every section already on screen or above it is marked .reveal-off: it stays
 * exactly as it is (no entrance), and only the sections below the screen get their reveals.
 */
export function armReveals() {
  const vh = window.innerHeight;
  // (every block of the page, whatever its element: a section, an article, a wrapper)
  document.querySelectorAll<HTMLElement>('main > :not(script), body > footer').forEach((s) => {
    if (s.getBoundingClientRect().top < vh - 1) s.classList.add('reveal-off');
  });
  document.documentElement.classList.add('rv');
}
/** True when `el` sits in a section the reader had already reached when the scripts started. */
export const seen = (el: Element): boolean => !!el.closest('.reveal-off');

/**
 * `ready` — sections register their setup with `ready.then(init)` (or `await ready`).
 * After boot, each registered callback runs in ITS OWN task with a yield in between,
 * so section setup never forms one long main-thread task (keeps TBT low on phones).
 */
const readyQueue: Array<() => void> = [];
let isReady = false;
let pumping = false;
const nextTask = (): Promise<void> => {
  const sch = (globalThis as unknown as { scheduler?: { yield?: () => Promise<void> } }).scheduler;
  return sch?.yield ? sch.yield() : new Promise((r) => setTimeout(r, 0));
};
let drainWaiters: Array<() => void> = [];
async function pumpReady() {
  if (pumping) return;
  pumping = true;
  while (readyQueue.length) {
    const fn = readyQueue.shift()!;
    try {
      fn();
    } catch (err) {
      console.error(err);
    }
    await nextTask();
  }
  pumping = false;
  const waiting = drainWaiters;
  drainWaiters = [];
  waiting.forEach((resolve) => resolve());
}
/** Resolves once `ready` has fired and every callback queued so far has run. */
export const drained = (): Promise<void> =>
  isReady && !pumping && !readyQueue.length ? Promise.resolve() : new Promise((resolve) => drainWaiters.push(resolve));
export const ready = {
  then(onReady?: () => unknown) {
    if (onReady) readyQueue.push(() => void onReady());
    if (isReady) void pumpReady();
    return ready;
  },
  catch() {
    return ready;
  },
} as unknown as Promise<void>;
export const markReady = () => {
  isReady = true;
  void pumpReady();
};

const delayOf = (el: Element) => parseFloat((el as HTMLElement).dataset.delay || '0') || 0;

/**
 * One-shot reveals fire when an element's top crosses START (86% of the viewport height).
 * One shared IntersectionObserver watches them all: arming costs no layout reads and no
 * ScrollTriggers (those stay for scrubbed effects), so setting up a page of reveals is cheap.
 */
let revealIO: IntersectionObserver | null = null;
const onReveal = new WeakMap<Element, () => void>();
export function whenRevealed(el: Element, run: () => void) {
  if (!('IntersectionObserver' in window)) return run();
  revealIO ??= new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        revealIO!.unobserve(e.target);
        const fn = onReveal.get(e.target);
        onReveal.delete(e.target);
        fn?.();
      }
    },
    { rootMargin: '0px 0px -14% 0px' },
  );
  onReveal.set(el, run);
  revealIO.observe(el);
}

/** Line-mask reveal for a text element. Safe to call once per element. */
export function revealLines(el: HTMLElement) {
  if (el.dataset.revealed) return;
  el.dataset.revealed = '1';
  if (reducedMotion() || seen(el)) {
    el.style.visibility = 'visible';
    return;
  }
  const show = () => (el.style.visibility = 'visible');
  let tween: gsap.core.Tween | null = null;
  let entered = false;
  loadSplitText()
    .then((SplitText) =>
      SplitText.create(el, {
        type: 'lines',
        mask: 'lines',
        linesClass: 'split-line',
        aria: 'none',
        autoSplit: true,
        onSplit(self) {
          show();
          // (a re-split keeps the progress of the returned tween)
          tween = gsap.from(self.lines, { yPercent: 112, duration: DUR.reveal, stagger: STAGGER, delay: delayOf(el), paused: !entered });
          return tween;
        },
      }),
    )
    .then(() =>
      whenRevealed(el, () => {
        entered = true;
        tween?.play();
      }),
    )
    .catch(show); // offline / blocked chunk: the copy simply stays put
}

export function revealFade(el: HTMLElement, opts: { delay?: number } = {}) {
  if (el.dataset.revealed) return;
  el.dataset.revealed = '1';
  if (seen(el)) return; // on screen when the scripts started: CSS keeps it as it is
  if (reducedMotion()) {
    gsap.set(el, { opacity: 1, y: 0 });
    return;
  }
  whenRevealed(el, () => gsap.to(el, { opacity: 1, y: 0, duration: DUR.reveal, delay: opts.delay ?? delayOf(el) }));
}

/** Clip-path wipe; the first <img> inside scales from 1.15 to 1 at the same time. */
export function revealImage(el: HTMLElement, opts: { delay?: number } = {}) {
  if (el.dataset.revealed) return;
  el.dataset.revealed = '1';
  if (seen(el)) return; // on screen when the scripts started: CSS keeps it as it is
  if (reducedMotion()) {
    gsap.set(el, { clipPath: 'inset(0% 0% 0% 0%)' });
    return;
  }
  whenRevealed(el, () => {
    const img = el.querySelector('img');
    const tl = gsap.timeline({ delay: opts.delay ?? delayOf(el) });
    tl.fromTo(el, { clipPath: 'inset(100% 0% 0% 0%)' }, { clipPath: 'inset(0% 0% 0% 0%)', duration: DUR.hero }, 0);
    if (img) tl.fromTo(img, { scale: 1.15 }, { scale: 1, duration: DUR.hero, clearProps: 'transform' }, 0);
  });
}

/** Ink: a signature writes itself in, a clip-path wipe from the left, once, as it comes into view
 *  (inner-pages spec 6, row 29). It waits for its own face (the brand script), so the wipe never
 *  writes the fallback face. The start state is the component's CSS (html.rv [data-reveal="ink"]). */
export function revealInk(el: HTMLElement) {
  if (el.dataset.revealed) return;
  el.dataset.revealed = '1';
  if (seen(el)) return; // on screen when the scripts started: CSS keeps it as it is
  const done = () => void (el.style.clipPath = 'none'); // (at rest nothing clips a swash)
  if (reducedMotion()) return done();
  const cs = getComputedStyle(el);
  const face = document.fonts?.load(`${cs.fontWeight} 1em ${cs.fontFamily}`).catch(() => []) ?? Promise.resolve([]);
  whenRevealed(el, () => void face.then(() => gsap.fromTo(el, { clipPath: 'inset(0% 100% 0% 0%)' }, { clipPath: 'inset(0% 0% 0% 0%)', duration: DUR.hero, delay: delayOf(el), onComplete: done })));
}

/** Slow parallax. amount = yPercent amplitude of the target inside an overflow-hidden frame.
 *  The scrubbed trigger is created when the frame comes within half a screen of the viewport. */
export function parallax(el: HTMLElement, amount = 8) {
  if (reducedMotion()) return;
  const frame = (el.closest('[data-parallax-frame]') as HTMLElement) || el.parentElement || el;
  const build = () =>
    gsap.fromTo(
      el,
      { yPercent: -amount, scale: 1 + amount / 50 },
      {
        yPercent: amount,
        scale: 1 + amount / 50,
        ease: 'none',
        scrollTrigger: { trigger: frame, start: 'top bottom', end: 'bottom top', scrub: true },
      },
    );
  if (!('IntersectionObserver' in window)) return void build();
  const io = new IntersectionObserver(
    (entries) => {
      if (!entries.some((e) => e.isIntersecting)) return;
      io.disconnect();
      build();
    },
    { rootMargin: '50% 0px' },
  );
  io.observe(frame);
}

/** Line splits are set up lazily, only when an element approaches the viewport. */
let linesIO: IntersectionObserver | null = null;
function observeLines(el: HTMLElement) {
  if (reducedMotion() || seen(el) || !('IntersectionObserver' in window)) return revealLines(el);
  linesIO ??= new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        linesIO!.unobserve(e.target);
        revealLines(e.target as HTMLElement);
      }
    },
    { rootMargin: '0px 0px 35% 0px' },
  );
  linesIO.observe(el);
}

/** Scan a root for declarative hooks. Idempotent. */
export function initReveals(root: ParentNode = document) {
  root.querySelectorAll<HTMLElement>('[data-reveal="lines"]').forEach((el) => observeLines(el));
  root.querySelectorAll<HTMLElement>('[data-stagger-children]').forEach((group) => {
    const kids = Array.from(group.children).filter((c) => (c as HTMLElement).dataset.reveal === 'fade') as HTMLElement[];
    kids.forEach((k, i) => revealFade(k, { delay: delayOf(group) + i * STAGGER }));
  });
  root.querySelectorAll<HTMLElement>('[data-reveal="fade"]').forEach((el) => revealFade(el));
  root.querySelectorAll<HTMLElement>('[data-reveal="image"]').forEach((el) => revealImage(el));
  root.querySelectorAll<HTMLElement>('[data-reveal="ink"]').forEach((el) => revealInk(el));
  root.querySelectorAll<HTMLElement>('[data-parallax]').forEach((el) => parallax(el, parseFloat(el.dataset.parallax || '8') || 8));
}

/** Animated number tween used by counters and prices (snaps to integers). */
export function tweenNumber(
  from: number,
  to: number,
  onUpdate: (v: number) => void,
  opts: { duration?: number; snap?: number } = {},
) {
  const o = { v: from };
  return gsap.to(o, {
    v: to,
    duration: reducedMotion() ? 0 : opts.duration ?? DUR.ui,
    ease: EASE,
    onUpdate: () => onUpdate(opts.snap ? Math.round(o.v / opts.snap) * opts.snap : o.v),
  });
}
