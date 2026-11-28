/**
 * 06 Reviews — slow review marquee.
 *
 * - Transform-driven drift (one loop ≈ LOOP_S seconds, sub-pixel smooth on phones).
 * - The review set is cloned (aria-hidden + inert) until the track covers the viewport
 *   plus one full set, so the loop is seamless at any width. No-JS / reduced motion never
 *   get here: CSS keeps the four reviews as a static, horizontally scrollable list.
 * - Eases to a stop on hover, keyboard focus and touch; the Pause button holds it.
 * - Drag / swipe horizontally (touch-action: pan-y keeps vertical page scroll native),
 *   horizontal trackpad wheel and arrow keys move it. Vertical scroll is never captured.
 * - Runs only while on screen.
 */
import { gsap, ScrollTrigger, EASE, DUR, START, reducedMotion } from '../../scripts/motion';

const LOOP_S = 96; // seconds per full loop (brief: 80–120 s)
const TOUCH_HOLD = 8000; // ms the drift stays paused after a touch or swipe ends (time to read)
const WHEEL_HOLD = 2200;

export function initReviews(section: HTMLElement) {
  const viewport = section.querySelector<HTMLElement>('[data-rv-viewport]');
  const track = section.querySelector<HTMLElement>('[data-rv-track]');
  const set = section.querySelector<HTMLElement>('[data-rv-set]');
  if (!viewport || !track || !set || section.dataset.rvReady) return;
  section.dataset.rvReady = '1';
  if (reducedMotion()) return;

  const pauseBtn = section.querySelector<HTMLButtonElement>('[data-rv-pause]');
  const pauseLabel = section.querySelector<HTMLElement>('[data-rv-pause-label]');
  const numEl = section.querySelector<HTMLElement>('[data-rv-num]');
  const bars = Array.from(section.querySelectorAll<HTMLElement>('[data-rv-bar]'));
  const cards = Array.from(set.children) as HTMLElement[];

  section.classList.add('is-live');

  // — State —
  let x = 0; // offset of the real set from its resting place, kept in (-W, 0]
  let W = 1; // width of one set (px, fractional)
  let cum: number[] = [0]; // card start offsets inside a set
  let widths: number[] = [];
  const speed = () => W / LOOP_S; // px per second
  const drive = { ts: 1 }; // eased drift multiplier (0 = stopped)
  let wanted = 1;
  let hover = false;
  let focused = false;
  let userPaused = false;
  let holdUntil = 0;
  let dragging = false;
  let vel = 0; // inertia, px/s
  let lastNum = -1;

  const wrap = () => {
    x = ((x % W) - W) % W; // (-W, 0]
    if (x <= -W) x += W;
  };

  // — Geometry. One clone sits before the real set (so the gutter to the left of the first
  //   column is never empty, even on wide screens) and enough clones follow it to cover
  //   the viewport; the track is shifted left by one set so the real set rests in place. —
  const clone = () => {
    const c = set.cloneNode(true) as HTMLElement;
    c.removeAttribute('data-rv-set');
    c.setAttribute('aria-hidden', 'true');
    c.setAttribute('inert', '');
    c.dataset.rvClone = '';
    return c;
  };
  track.insertBefore(clone(), set);
  const after: HTMLElement[] = [];

  const measure = () => {
    widths = cards.map((c) => c.getBoundingClientRect().width);
    cum = [0];
    widths.forEach((w, i) => cum.push(cum[i] + w));
    const prevW = W;
    W = Math.max(1, cum[cum.length - 1]);
    const need = Math.max(1, Math.ceil(viewport.clientWidth / W));
    while (after.length < need) after.push(track.appendChild(clone()));
    while (after.length > need) after.pop()!.remove();
    if (prevW > 1 && prevW !== W) x = (x / prevW) * W;
  };

  const render = () => {
    track.style.transform = `translate3d(${(x - W).toFixed(2)}px,0,0)`;
    // rail: which review sits at the start line, and how far through it we are
    const p = (((-x) % W) + W) % W;
    const ref = (p + (widths[0] || 0) * 0.42) % W;
    let i = 0;
    while (i < cards.length - 1 && ref >= cum[i + 1]) i++;
    const f = widths[i] ? (ref - cum[i]) / widths[i] : 0;
    bars.forEach((b, j) => b.style.setProperty('--f', j < i ? '1' : j > i ? '0' : f.toFixed(3)));
    if (i !== lastNum && numEl) {
      lastNum = i;
      numEl.textContent = String(i + 1).padStart(2, '0');
    }
  };

  const setWanted = (v: number) => {
    if (v === wanted) return;
    wanted = v;
    gsap.to(drive, { ts: v, duration: v ? DUR.reveal : DUR.ui, ease: EASE, overwrite: true });
  };

  const tick = (_t: number, deltaMs: number) => {
    const dt = Math.min(deltaMs, 64) / 1000;
    const now = performance.now();
    setWanted(hover || focused || userPaused || dragging || now < holdUntil ? 0 : 1);
    if (!dragging) {
      if (Math.abs(vel) > 4) {
        x += vel * dt;
        vel *= Math.exp(-dt / 0.26); // glide out like the site curve
      } else {
        vel = 0;
        x -= speed() * drive.ts * dt;
      }
    }
    wrap();
    render();
  };

  // — Run only while visible —
  let running = false;
  const start = () => {
    if (running) return;
    running = true;
    gsap.ticker.add(tick);
  };
  const stop = () => {
    if (!running) return;
    running = false;
    gsap.ticker.remove(tick);
  };
  new IntersectionObserver(([e]) => (e.isIntersecting ? start() : stop()), { rootMargin: '10% 0px' }).observe(viewport);

  // — Hover / focus —
  viewport.addEventListener('pointerenter', (e) => {
    if (e.pointerType === 'mouse') hover = true;
  });
  viewport.addEventListener('pointerleave', (e) => {
    if (e.pointerType === 'mouse') hover = false;
  });
  // keyboard focus only (a mouse click on the region must not leave it paused)
  viewport.addEventListener('focusin', () => (focused = viewport.matches(':focus-visible')));
  viewport.addEventListener('focusout', (e) => {
    if (!viewport.contains(e.relatedTarget as Node | null)) focused = false;
  });

  // — Drag / swipe (horizontal only; vertical pans stay with the browser) —
  let lastX = 0;
  let lastT = 0;
  let pid = -1;
  const onDown = (e: PointerEvent) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    dragging = true;
    pid = e.pointerId;
    vel = 0;
    lastX = e.clientX;
    lastT = e.timeStamp;
    if (e.pointerType === 'mouse') viewport.setPointerCapture(e.pointerId);
    if (e.pointerType !== 'mouse') holdUntil = performance.now() + TOUCH_HOLD;
  };
  const onMove = (e: PointerEvent) => {
    if (!dragging || e.pointerId !== pid) return;
    const dx = e.clientX - lastX;
    const dtMs = Math.max(1, e.timeStamp - lastT);
    if (dx !== 0) section.classList.add('is-dragging');
    x += dx;
    vel = 0.75 * ((dx / dtMs) * 1000) + 0.25 * vel;
    lastX = e.clientX;
    lastT = e.timeStamp;
  };
  const onUp = (e: PointerEvent, cancelled = false) => {
    if (!dragging || e.pointerId !== pid) return;
    dragging = false;
    pid = -1;
    section.classList.remove('is-dragging');
    // stale velocity (finger rested before lifting) or a vertical scroll took over → no glide
    if (cancelled || e.timeStamp - lastT > 90) vel = 0;
    vel = Math.max(-2600, Math.min(2600, vel));
    if (e.pointerType !== 'mouse') holdUntil = cancelled ? 0 : performance.now() + TOUCH_HOLD;
  };
  viewport.addEventListener('pointerdown', onDown);
  viewport.addEventListener('pointermove', onMove);
  viewport.addEventListener('pointerup', (e) => onUp(e));
  viewport.addEventListener('pointercancel', (e) => onUp(e, true));
  viewport.addEventListener('lostpointercapture', (e) => onUp(e));
  viewport.addEventListener('dragstart', (e) => e.preventDefault());

  // — Horizontal trackpad / shift-wheel; vertical wheel passes through to the page —
  viewport.addEventListener(
    'wheel',
    (e) => {
      const dx = e.deltaX || (e.shiftKey ? e.deltaY : 0);
      if (Math.abs(dx) <= Math.abs(e.shiftKey ? 0 : e.deltaY)) return;
      e.preventDefault();
      x -= dx;
      vel = 0;
      holdUntil = performance.now() + WHEEL_HOLD;
    },
    { passive: false },
  );

  // — Keyboard: arrows step card by card —
  const nudge = { v: 0 };
  let nudgePrev = 0;
  const step = (dir: 1 | -1) => {
    const p = (((-x) % W) + W) % W;
    let target: number;
    if (dir > 0) {
      target = cum.find((c) => c > p + 2) ?? W;
    } else {
      const prev = cum.filter((c) => c < p - 2);
      target = prev.length ? prev[prev.length - 1] : cum[cum.length - 2] - W;
    }
    const delta = target - p;
    nudgePrev = 0;
    nudge.v = 0;
    vel = 0;
    gsap.to(nudge, {
      v: delta,
      duration: DUR.ui,
      ease: EASE,
      overwrite: true,
      onUpdate: () => {
        x -= nudge.v - nudgePrev;
        nudgePrev = nudge.v;
      },
    });
  };
  viewport.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight') step(1);
    else if (e.key === 'ArrowLeft') step(-1);
    else return;
    e.preventDefault();
  });

  // — Pause / play —
  pauseBtn?.addEventListener('click', () => {
    userPaused = !userPaused;
    pauseBtn.classList.toggle('is-paused', userPaused);
    if (pauseLabel) pauseLabel.textContent = userPaused ? 'Play' : 'Pause';
  });

  // — Size —
  measure();
  render();

  // — Entrance: the strip glides in from the right and settles into the drift.
  //   Only when it starts below the fold (never hides something already on screen). —
  const intro = section.querySelector<HTMLElement>('[data-rv-intro]');
  if (intro && viewport.getBoundingClientRect().top > window.innerHeight) {
    gsap.set(intro, { x: () => Math.min(window.innerWidth * 0.45, 560), opacity: 0 });
    ScrollTrigger.create({
      trigger: viewport,
      start: START,
      once: true,
      onEnter: () => {
        gsap.to(intro, { x: 0, duration: DUR.hero, ease: EASE, clearProps: 'transform' });
        gsap.to(intro, { opacity: 1, duration: DUR.reveal, ease: EASE, clearProps: 'opacity' });
      },
    });
  }
  let raf = 0;
  new ResizeObserver(() => {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(() => {
      measure();
      wrap();
      render();
    });
  }).observe(viewport);
}
