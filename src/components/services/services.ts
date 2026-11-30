/**
 * 01 Services — behavior.
 *
 *  Phones: the swipe row is native (scroll-snap + momentum); this only keeps the counter and
 *    the progress line in step with the row and plays the card reveals once the row arrives.
 *  Desktop (H_QUERY): the stage stays on screen (CSS sticky; the section's extra length, the
 *    track's run, is set in services.css so the page's layout is final before this runs) and the
 *    track (head, six cards, closing panel) slides left on a tween scrubbed over that run; each
 *    photo drifts against the movement (containerAnimation); cards reveal as they come in from
 *    the right; a keyboard-focused card is scrolled into view.
 *  Desktop grid (short windows): cards reveal as they scroll in.
 *  Every mode: the closing panel's roof mark draws its three chevrons once, when the panel arrives.
 *  Reduced motion: no sticky stage, no tweens; CSS shows everything (the counter still follows the row).
 */
import { ready, gsap, ScrollTrigger, EASE, DUR, STAGGER, reducedMotion, seen } from '../../scripts/motion';
import { whenNear, idle } from '../../scripts/lazy';
import { getLenis } from '../../scripts/smooth';

/** Keep in sync with the horizontal-mode media query in services.css. */
const H_QUERY = '(min-width: 900px) and (min-height: 740px) and (prefers-reduced-motion: no-preference)';
const ROW_QUERY = '(max-width: 899px) and (prefers-reduced-motion: no-preference)';
const GRID_QUERY = '(min-width: 900px) and (max-height: 739px) and (prefers-reduced-motion: no-preference)';
/** Photo drift inside its frame, in % of the (116%-wide) photo layer: ±8% of the frame. */
const DRIFT = 6.9;
/** Cards follow each other a little more slowly than lines of text. */
const CARD_STAGGER = STAGGER * 1.5;

interface Part {
  card: HTMLElement;
  plx: HTMLElement;
  /** Builds the card's reveal timeline (created when the card reveals, not up front). */
  make: (() => gsap.core.Timeline) | null;
  played: boolean;
}

export function initServices() {
  const root = document.querySelector<HTMLElement>('[data-sv]');
  if (!root || root.dataset.svReady) return;
  root.dataset.svReady = '1';

  const rail = root.querySelector<HTMLElement>('[data-sv-rail]');
  const cards = Array.from(root.querySelectorAll<HTMLElement>('[data-sv-card]'));
  const num = root.querySelector<HTMLElement>('[data-sv-num]');
  const fill = root.querySelector<HTMLElement>('[data-sv-fill]');
  if (!rail || !cards.length || !num || !fill) return;
  const n = cards.length;

  // The photos wait behind clip-paths inside a clipped row/track, which keeps native lazy-loading
  // from starting them in time. After the page has loaded, start them once the section is near.
  const warm = () =>
    idle().then(() =>
      whenNear(root, () => root.querySelectorAll<HTMLImageElement>('img[loading="lazy"]').forEach((img) => (img.loading = 'eager')), '100% 0px'),
    );
  if (document.readyState === 'complete') warm();
  else window.addEventListener('load', warm, { once: true });

  // — Counter + progress line (shared by the row and the pinned track) —
  let active = 0;
  const setActive = (i: number) => {
    if (i === active) return;
    const dir = i > active ? 1 : -1;
    active = i;
    num.textContent = String(i + 1).padStart(2, '0');
    if (!reducedMotion()) gsap.fromTo(num, { yPercent: 100 * dir }, { yPercent: 0, duration: DUR.micro, ease: EASE, overwrite: true });
  };
  /** p = 0..1 along the row; the line starts at one card's share so it is never empty. */
  const setFill = (p: number) => fill.style.setProperty('--sv-p', ((1 + p * (n - 1)) / n).toFixed(4));

  // — Phones: follow the native row —
  let raf = 0;
  const syncRow = () => {
    raf = 0;
    const max = rail.scrollWidth - rail.clientWidth;
    if (max <= 0) return;
    const x = rail.scrollLeft;
    const step = n > 1 ? cards[1].offsetLeft - cards[0].offsetLeft : 1;
    setFill(Math.min(1, Math.max(0, x / max)));
    // (at the very end the last card counts, even when the screen is wide enough to show two)
    setActive(x >= max - 2 ? n - 1 : Math.min(n - 1, Math.max(0, Math.round(x / Math.max(1, step)))));
  };
  rail.addEventListener('scroll', () => (raf ||= requestAnimationFrame(syncRow)), { passive: true });

  ready.then(() => build(root, rail, cards, { setActive, setFill, syncRow }));
}

function build(
  root: HTMLElement,
  rail: HTMLElement,
  cards: HTMLElement[],
  ui: { setActive: (i: number) => void; setFill: (p: number) => void; syncRow: () => void },
) {
  const stage = root.querySelector<HTMLElement>('[data-sv-stage]')!;
  const track = root.querySelector<HTMLElement>('[data-sv-track]')!;
  const motion = !reducedMotion();
  // Reveals only when the section was still below the screen when the scripts started.
  const reveal = motion && !seen(root);

  // One reveal timeline per card. Each is built when its card reveals (until then the CSS start
  // states hold the card back: html.rv in services.css, the same values as the `from`s below),
  // so setting the section up costs a few listeners instead of ~30 tweens; and it is always
  // built from a plain timer, outside the media contexts, so a breakpoint change never hides a
  // card that has already been shown.
  const parts: Part[] = cards.map((card) => {
    const plx = card.querySelector<HTMLElement>('[data-sv-plx]')!;
    if (!reveal) return { card, plx, make: null, played: true };
    const make = () => {
      const media = card.querySelector<HTMLElement>('[data-sv-media]');
      const img = card.querySelector<HTMLElement>('img');
      const title = card.querySelector<HTMLElement>('[data-sv-title]');
      const rule = card.querySelector<HTMLElement>('[data-sv-rule]');
      const idx = card.querySelector<HTMLElement>('[data-sv-idx]');
      const fades = Array.from(card.querySelectorAll<HTMLElement>('[data-sv-fade]'));
      const tl = gsap.timeline({ paused: true, defaults: { ease: EASE } });
      if (media) tl.fromTo(media, { clipPath: 'inset(100% 0% 0% 0%)' }, { clipPath: 'inset(0% 0% 0% 0%)', duration: DUR.hero }, 0);
      if (img) tl.fromTo(img, { scale: 1.15 }, { scale: 1, duration: DUR.hero, clearProps: 'transform' }, 0);
      if (idx) tl.fromTo(idx, { opacity: 0 }, { opacity: 1, duration: DUR.ui }, 0.2);
      if (rule) tl.fromTo(rule, { scaleX: 0 }, { scaleX: 1, duration: DUR.reveal }, 0.2);
      // (y: 0 too: GSAP reads the CSS translateY(112%) start state as px)
      if (title) tl.fromTo(title, { yPercent: 112, y: 0 }, { yPercent: 0, y: 0, duration: DUR.reveal }, 0.16);
      if (fades.length) tl.fromTo(fades, { opacity: 0, y: 16 }, { opacity: 1, y: 0, duration: DUR.reveal, stagger: STAGGER }, 0.3);
      return tl;
    };
    return { card, plx, make, played: false };
  });
  // (a plain timer, not a tween delay: a media-context revert must never strand a card hidden)
  const play = (p: Part, delay = 0) => {
    if (p.played || !p.make) return;
    p.played = true;
    const make = p.make;
    window.setTimeout(() => make().play(), delay * 1000);
  };

  // The closing panel's roof mark: the brand's three chevrons drawn in one after another.
  // Built here, outside the media contexts, for the same reason as the card reveals.
  const end = root.querySelector<HTMLElement>('[data-sv-end]');
  const markPaths = Array.from(root.querySelectorAll<SVGPathElement>('[data-sv-mark] path'));
  const markTl =
    reveal && markPaths.length
      ? gsap
          .timeline({ paused: true })
          .fromTo(markPaths, { strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: DUR.reveal, ease: EASE, stagger: CARD_STAGGER })
      : null;
  let markPlayed = !markTl;
  const drawMark = () => {
    if (markPlayed || !markTl) return;
    markPlayed = true;
    markTl.play();
  };
  /** A once-trigger that also fires when the page loads already past it. */
  const onceAt = (vars: ScrollTrigger.Vars, run: () => void) => {
    const st = ScrollTrigger.create({ ...vars, once: true, onEnter: run, onLeave: run });
    if (st.progress > 0) run();
    return st;
  };

  const mm = gsap.matchMedia();

  // — Phones: reveal the row when it arrives. The first cards also glide in from the right, a quiet
  //   hint that the row moves sideways (cards beyond the screen finish before a swipe reaches them). —
  mm.add(ROW_QUERY, () => {
    ui.syncRow();
    let done = false;
    onceAt({ trigger: rail, start: 'top 85%' }, () => {
      if (done) return;
      done = true;
      if (reveal && rail.scrollLeft < 4) {
        gsap.fromTo(cards.slice(0, 3), { x: 64 }, { x: 0, duration: DUR.hero, ease: EASE, stagger: CARD_STAGGER, clearProps: 'transform' });
      }
      parts.forEach((p, i) => play(p, Math.min(i, 3) * CARD_STAGGER));
    });
    if (end) onceAt({ trigger: end, start: 'top 88%' }, drawMark);
  });

  // — Short desktop windows: plain grid, cards reveal as they scroll in —
  mm.add(GRID_QUERY, () => {
    parts.forEach((p, i) => onceAt({ trigger: p.card, start: 'top 88%' }, () => play(p, (i % 3) * STAGGER)));
    if (end) onceAt({ trigger: end, start: 'top 88%' }, drawMark);
  });

  // — Desktop: sticky stage + horizontal track —
  mm.add(H_QUERY, () => {
    /** How far the track slides: its width past the stage's. */
    const distance = () => Math.max(0, track.offsetWidth - stage.clientWidth);
    /** The scroll distance the stage stays on screen (the run reserved after it, services.css). */
    const run = () => Math.max(0, root.offsetHeight - stage.offsetHeight) || distance();
    // Layout is read once per refresh, never per frame.
    let lefts: number[] = [];
    let endLeft = Infinity;
    let stageW = 0;
    let dist = 0;
    const measure = () => {
      stageW = stage.clientWidth;
      dist = distance();
      lefts = cards.map((c) => c.offsetLeft); // layout position inside the stage (ignores the track's transform)
      endLeft = end ? end.offsetLeft : Infinity;
    };
    let slide: ScrollTrigger | undefined;
    const sync = () => {
      const d = dist;
      const x = Number(gsap.getProperty(track, 'x')) || 0;
      ui.setFill(d > 0 ? Math.min(1, Math.max(0, -x / d)) : 0);
      let i = 0;
      for (let k = 0; k < lefts.length; k++) if (lefts[k] + x < stageW * 0.6) i = k;
      ui.setActive(i);
      // Cards beyond the first screen reveal as they come in from the right. Checked here, on the
      // track's own updates, so a reload deep inside the run still reveals everything on screen.
      if (slide && slide.progress > 0) {
        for (let k = 0; k < parts.length; k++) if (!parts[k].played && lefts[k] + x < stageW * 0.97) play(parts[k]);
        if (!markPlayed && endLeft + x < stageW * 0.8) drawMark();
      }
    };
    measure();

    // (No pin: the stage is sticky and the page already has the run, so nothing moves on the
    // page when this starts. The section, not the sticky stage, is measured.)
    const tween = gsap.to(track, {
      x: () => -distance(),
      ease: 'none',
      onUpdate: sync,
      scrollTrigger: {
        trigger: root,
        start: 'top top',
        end: () => `+=${run()}`,
        scrub: 0.8,
        invalidateOnRefresh: true,
        onRefresh: () => {
          measure();
          sync();
        },
      },
    });
    slide = tween.scrollTrigger;
    sync();

    // Photos drift against the movement while their card crosses the screen.
    parts.forEach((p) => {
      gsap.fromTo(
        p.plx,
        { xPercent: -DRIFT },
        {
          xPercent: DRIFT,
          ease: 'none',
          scrollTrigger: { trigger: p.card, containerAnimation: tween, start: 'left right', end: 'right left', scrub: true },
        },
      );
    });

    // Reveals: what is on screen when the section arrives plays in a stagger (the rest: see sync).
    let k = 0;
    parts.forEach((p) => {
      if (p.played || p.card.offsetLeft >= stageW) return;
      const delay = k++ * CARD_STAGGER;
      onceAt({ trigger: root, start: 'top 72%' }, () => play(p, delay));
    });

    // Keyboard: bring the focused card (or the closing panel) to the middle of the screen.
    const onFocus = (e: FocusEvent) => {
      const el = (e.target as HTMLElement).closest<HTMLElement>('[data-sv-card], [data-sv-end]');
      const st = slide;
      const d = dist;
      if (!el || !st || !d) return;
      const target = gsap.utils.clamp(0, d, el.offsetLeft + el.offsetWidth / 2 - stageW / 2);
      // (a pixel inside the stage's range, so the browser's own focus scrolling cannot leave it)
      const y = gsap.utils.clamp(st.start + 1, st.end - 1, st.start + (target / d) * (st.end - st.start));
      const lenis = getLenis();
      if (lenis) lenis.scrollTo(y, { immediate: true, force: true });
      else window.scrollTo(0, y);
      stage.scrollLeft = 0; // the clipped stage itself must never scroll to reveal focus
    };
    root.addEventListener('focusin', onFocus);

    return () => {
      root.removeEventListener('focusin', onFocus);
      ui.setFill(0);
      ui.setActive(0);
    };
  });
}
