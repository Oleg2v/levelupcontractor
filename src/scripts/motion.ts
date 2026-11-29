/**
 * Motion system — the single source of truth for movement on the site.
 * One curve (expo.out), one set of durations, one stagger.
 * Sections import EASE / DUR / STAGGER from here and never invent their own.
 *
 * Declarative hooks (add to markup, no JS needed in the section):
 *   data-reveal="lines"   — SplitText line-mask reveal (headings, paragraphs)
 *   data-reveal="fade"    — rise + fade
 *   data-reveal="image"   — clip-path wipe up + inner scale 1.15 → 1
 *   data-parallax="8"     — slow parallax, value = yPercent amplitude
 *   data-delay="0.2"      — optional delay for any reveal
 *   data-stagger-children — stagger direct children with [data-reveal="fade"]
 */
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { SplitText } from 'gsap/SplitText';

gsap.registerPlugin(ScrollTrigger, SplitText);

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

export { gsap, ScrollTrigger, SplitText };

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
}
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

/** Line-mask reveal for a text element. Safe to call once per element. */
export function revealLines(el: HTMLElement, opts: { delay?: number; trigger?: Element | null; start?: string } = {}) {
  if (el.dataset.revealed) return;
  el.dataset.revealed = '1';
  if (reducedMotion()) {
    el.style.visibility = 'visible';
    return;
  }
  SplitText.create(el, {
    type: 'lines',
    mask: 'lines',
    linesClass: 'split-line',
    aria: 'none',
    autoSplit: true,
    onSplit(self) {
      el.style.visibility = 'visible';
      return gsap.from(self.lines, {
        yPercent: 112,
        duration: DUR.reveal,
        stagger: STAGGER,
        delay: opts.delay ?? delayOf(el),
        scrollTrigger:
          opts.trigger === null
            ? undefined
            : { trigger: opts.trigger || el, start: opts.start || START, once: true },
      });
    },
  });
}

export function revealFade(el: HTMLElement, opts: { delay?: number; start?: string } = {}) {
  if (el.dataset.revealed) return;
  el.dataset.revealed = '1';
  if (reducedMotion()) {
    gsap.set(el, { opacity: 1, y: 0 });
    return;
  }
  gsap.to(el, {
    opacity: 1,
    y: 0,
    duration: DUR.reveal,
    delay: opts.delay ?? delayOf(el),
    scrollTrigger: { trigger: el, start: opts.start || START, once: true },
  });
}

/** Clip-path wipe; the first <img> inside scales from 1.15 to 1 at the same time. */
export function revealImage(el: HTMLElement, opts: { delay?: number; start?: string } = {}) {
  if (el.dataset.revealed) return;
  el.dataset.revealed = '1';
  if (reducedMotion()) {
    gsap.set(el, { clipPath: 'inset(0% 0% 0% 0%)' });
    return;
  }
  const img = el.querySelector('img');
  const tl = gsap.timeline({
    delay: opts.delay ?? delayOf(el),
    scrollTrigger: { trigger: el, start: opts.start || START, once: true },
  });
  tl.fromTo(el, { clipPath: 'inset(100% 0% 0% 0%)' }, { clipPath: 'inset(0% 0% 0% 0%)', duration: DUR.hero }, 0);
  if (img) tl.fromTo(img, { scale: 1.15 }, { scale: 1, duration: DUR.hero, clearProps: 'transform' }, 0);
}

/** Slow parallax. amount = yPercent amplitude of the target inside an overflow-hidden frame. */
export function parallax(el: HTMLElement, amount = 8) {
  if (reducedMotion()) return;
  const frame = (el.closest('[data-parallax-frame]') as HTMLElement) || el.parentElement || el;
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
}

/** Scan a root for declarative hooks. Idempotent. */
/** Line splits are set up lazily, only when an element approaches the viewport. */
let linesIO: IntersectionObserver | null = null;
function observeLines(el: HTMLElement) {
  if (reducedMotion() || !('IntersectionObserver' in window)) return revealLines(el);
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

export function initReveals(root: ParentNode = document) {
  root.querySelectorAll<HTMLElement>('[data-reveal="lines"]').forEach((el) => observeLines(el));
  root.querySelectorAll<HTMLElement>('[data-stagger-children]').forEach((group) => {
    const kids = Array.from(group.children).filter((c) => (c as HTMLElement).dataset.reveal === 'fade') as HTMLElement[];
    kids.forEach((k, i) => revealFade(k, { delay: delayOf(group) + i * STAGGER }));
  });
  root.querySelectorAll<HTMLElement>('[data-reveal="fade"]').forEach((el) => revealFade(el));
  root.querySelectorAll<HTMLElement>('[data-reveal="image"]').forEach((el) => revealImage(el));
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
