/**
 * Before / after stage.
 *  - Tabs (roving tabindex, arrows / Home / End, automatic activation) switch slides with a
 *    clip-path wipe from below, the outgoing slide drifting up underneath.
 *  - Slider slides: one shared divider. Mouse drags anywhere in the frame; touch drags start
 *    once the finger moves sideways (touch-action: pan-y keeps vertical page scroll), the
 *    handle itself grabs immediately; a tap glides the divider to the finger. Keyboard on
 *    the handle (role="slider"): arrows ±2 (Shift ±10), PageUp/PageDown ±10, Home / End.
 *  - First time the frame is seen: clip-path reveal, then the handle sweeps 50 → 70 → 50 once.
 *  - Then/now slides: tapping the inset swaps it with the main photo (GSAP Flip, loaded on demand).
 */
import { gsap, ScrollTrigger, EASE, DUR, reducedMotion, isDesktop, seen } from '../../scripts/motion';

type Mode = 'slider' | 'pip';
type FlipPlugin = typeof import('gsap/Flip').Flip;

let flipPromise: Promise<FlipPlugin> | null = null;
export function loadFlip(): Promise<FlipPlugin> {
  if (!flipPromise) {
    flipPromise = import('gsap/Flip').then(({ Flip }) => {
      gsap.registerPlugin(Flip);
      return Flip;
    });
  }
  return flipPromise;
}

const pad = (n: number) => String(n).padStart(2, '0');
const clamp = (v: number) => Math.min(100, Math.max(0, v));

export function initCompare(root: HTMLElement) {
  if (root.dataset.ready) return;
  root.dataset.ready = '1';

  // (a frame of Compare layout "stack" has one pair and no tab list)
  const tablist = root.querySelector<HTMLElement>('[data-tabs]');
  const tabs = Array.from(root.querySelectorAll<HTMLButtonElement>('[role="tab"]'));
  const line = root.querySelector<HTMLElement>('[data-tabs-line]');
  // The core nodes may be absent when a Stop aborts parsing mid-frame: bail, don't throw (the boot
  // runs the scripts on a truncated document, so start() must survive a half-built Compare).
  const stage = root.querySelector<HTMLElement>('[data-stage]');
  if (!stage) return;
  const slides = Array.from(stage.querySelectorAll<HTMLElement>('[data-slide]'));
  const caps = Array.from(root.querySelectorAll<HTMLElement>('[data-cap]'));
  const divider = stage.querySelector<HTMLElement>('[data-divider]');
  const handle = stage.querySelector<HTMLElement>('[data-handle]');
  const swapBtn = stage.querySelector<HTMLButtonElement>('[data-swap]');
  if (!divider || !handle || !swapBtn) return;
  const countEl = root.querySelector<HTMLElement>('[data-count]');
  const hint = root.querySelector<HTMLElement>('[data-hint]');
  const rm = reducedMotion();

  let current = 0;
  const pos = { p: 50 };
  let target = 50;
  let interacted = false;
  let posTween: gsap.core.Tween | null = null;
  let hintTl: gsap.core.Timeline | null = null;
  let switchTl: gsap.core.Timeline | null = null;
  let flipAnim: gsap.core.Timeline | null = null;

  const modeOf = (i: number) => slides[i].dataset.mode as Mode;
  const mode = () => modeOf(current);

  // ——— Position ———
  let lastV = -1;
  const render = () => {
    stage.style.setProperty('--p', pos.p.toFixed(2));
    const v = Math.round(pos.p);
    if (v === lastV) return;
    lastV = v;
    handle.setAttribute('aria-valuenow', String(v));
    handle.setAttribute('aria-valuetext', `${v}% before, ${100 - v}% after`);
  };
  // Drags follow through quickTo on the site curve: direct, but never a hard snap.
  const follow = rm ? null : gsap.quickTo(pos, 'p', { duration: DUR.micro, ease: EASE, onUpdate: render });
  const halt = () => {
    posTween?.kill();
    posTween = null;
    follow?.tween.pause();
  };
  const glideTo = (p: number, duration: number = DUR.ui) => {
    target = clamp(p);
    halt();
    if (rm) {
      pos.p = target;
      render();
      return;
    }
    posTween = gsap.to(pos, { p: target, duration, ease: EASE, onUpdate: render });
  };
  const jumpTo = (p: number) => {
    halt();
    target = pos.p = clamp(p);
    render();
  };
  const followTo = (p: number) => {
    target = clamp(p);
    posTween?.kill();
    posTween = null;
    if (!follow) {
      pos.p = target;
      render();
      return;
    }
    follow(target);
  };
  const stopHint = () => {
    interacted = true;
    if (hintTl) {
      hintTl.kill();
      hintTl = null;
    }
  };

  // ——— Pointer (mouse + touch + pen) ———
  let drag: { id: number; x0: number; y0: number; active: boolean; type: string; offset: number } | null = null;
  const pFromX = (x: number) => {
    const r = stage.getBoundingClientRect();
    return ((x - r.left) / r.width) * 100;
  };
  const startDrag = (e: PointerEvent) => {
    if (!drag) return;
    drag.active = true;
    stopHint();
    stage.classList.add('is-dragging');
    try {
      stage.setPointerCapture(e.pointerId);
    } catch {
      /* pointer already gone */
    }
  };

  stage.addEventListener('pointerdown', (e) => {
    if (mode() !== 'slider' || drag) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const onHandle = !!(e.target as Element).closest('[data-handle]');
    // Grabbing the handle off-centre keeps that offset, so the line never jumps under the finger.
    const offset = onHandle ? pFromX(e.clientX) - pos.p : 0;
    drag = { id: e.pointerId, x0: e.clientX, y0: e.clientY, active: false, type: e.pointerType, offset };
    if (e.pointerType === 'mouse' || onHandle) {
      startDrag(e);
      if (!onHandle) followTo(pFromX(e.clientX));
      if (e.pointerType === 'mouse') e.preventDefault();
    }
  });
  stage.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    if (!drag.active) {
      const dx = e.clientX - drag.x0;
      const dy = e.clientY - drag.y0;
      if (Math.abs(dx) > 6 && Math.abs(dx) > Math.abs(dy)) startDrag(e);
      else if (Math.abs(dy) > 10) {
        drag = null; // the page is scrolling — let it
        return;
      } else return;
    }
    followTo(pFromX(e.clientX) - drag.offset);
  });
  const endDrag = (e: PointerEvent, cancelled: boolean) => {
    if (!drag || e.pointerId !== drag.id) return;
    if (!drag.active && !cancelled && drag.type !== 'mouse') {
      // A tap (no travel) glides the line to the finger.
      if (Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) < 10) {
        stopHint();
        glideTo(pFromX(e.clientX));
      }
    }
    stage.classList.remove('is-dragging');
    if (stage.hasPointerCapture?.(e.pointerId)) stage.releasePointerCapture(e.pointerId);
    drag = null;
  };
  stage.addEventListener('pointerup', (e) => endDrag(e, false));
  stage.addEventListener('pointercancel', (e) => endDrag(e, true));
  // Touch pointers start with implicit capture on the photo under the finger; moving the capture
  // to the stage fires a (bubbling) lostpointercapture on that photo — ignore everything but our own.
  stage.addEventListener('lostpointercapture', (e) => {
    if (e.target !== stage || !drag || e.pointerId !== drag.id) return;
    stage.classList.remove('is-dragging');
    drag = null;
  });
  // Never let the browser start a native image drag / selection inside the frame.
  stage.addEventListener('dragstart', (e) => e.preventDefault());

  // ——— Keyboard on the handle ———
  handle.addEventListener('keydown', (e) => {
    let p: number | null = null;
    const step = e.shiftKey ? 10 : 2;
    switch (e.key) {
      case 'ArrowLeft':
      case 'ArrowDown':
        p = target - step;
        break;
      case 'ArrowRight':
      case 'ArrowUp':
        p = target + step;
        break;
      case 'PageDown':
        p = target - 10;
        break;
      case 'PageUp':
        p = target + 10;
        break;
      case 'Home':
        p = 0;
        break;
      case 'End':
        p = 100;
        break;
    }
    if (p === null) return;
    e.preventDefault();
    stopHint();
    glideTo(p, DUR.micro);
  });

  // ——— Tabs ———
  const moveLine = () => {
    const t = tabs[current];
    if (!line || !t) return;
    line.style.setProperty('--x', `${t.offsetLeft}px`);
    line.style.setProperty('--w', String(t.offsetWidth));
  };
  const revealTab = (t: HTMLElement) => {
    if (!tablist || tablist.scrollWidth <= tablist.clientWidth + 1) return;
    const left = t.offsetLeft - (tablist.clientWidth - t.offsetWidth) / 2;
    tablist.scrollTo({ left: Math.max(0, left), behavior: rm ? 'auto' : 'smooth' });
  };
  const syncOrientation = () => tablist?.setAttribute('aria-orientation', isDesktop() ? 'vertical' : 'horizontal');

  const setChrome = (i: number) => {
    const m = modeOf(i);
    const title = slides[i].dataset.title || '';
    stage.dataset.mode = m;
    if (m === 'slider') stage.dataset.cursor = 'Drag';
    else delete stage.dataset.cursor;
    divider.inert = m !== 'slider';
    swapBtn.hidden = m !== 'pip';
    if (hint) hint.dataset.mode = m;
    handle.setAttribute('aria-label', `Compare before and after: ${title}`);
    if (tabs[i]) stage.setAttribute('aria-labelledby', tabs[i].id);
    if (countEl) countEl.textContent = pad(i + 1);
    updateSwapLabel();
  };

  function updateSwapLabel() {
    const slide = slides[current];
    if (modeOf(current) !== 'pip') return;
    const inset = slide.querySelector<HTMLElement>('.is-inset');
    const which = inset?.dataset.pip === 'after' ? 'after' : 'before';
    swapBtn?.setAttribute('aria-label', `Show the ${which} photo large`);
  }

  function activate(i: number, focus = false) {
    if (i === current || i < 0 || i >= slides.length) return;
    arm();
    switchTl?.progress(1).kill();
    flipAnim?.progress(1).kill();
    const prev = slides[current];
    const next = slides[i];
    const prevCap = caps[current];
    const nextCap = caps[i];
    const prevMode = modeOf(current);
    current = i;

    tabs.forEach((t, j) => {
      const on = j === i;
      t.setAttribute('aria-selected', String(on));
      t.tabIndex = on ? 0 : -1;
    });
    if (focus) tabs[i].focus({ preventScroll: true });
    moveLine();
    revealTab(tabs[i]);

    prev.setAttribute('aria-hidden', 'true');
    next.removeAttribute('aria-hidden');
    prevCap.setAttribute('aria-hidden', 'true');
    nextCap.removeAttribute('aria-hidden');
    setChrome(i);
    hintTl?.kill();
    hintTl = null;

    // Slider position for the incoming pair: back to the middle (glides if the divider stays on screen).
    if (modeOf(i) === 'slider' && prevMode === 'slider') glideTo(50, DUR.reveal);
    else jumpTo(50);

    // Reduced motion, or a tab chosen before the frame's own reveal ran: switch in place
    // (the reveal then brings in whichever pair is current).
    if (rm || stage?.hasAttribute('data-pre')) {
      prev.classList.remove('is-active');
      next.classList.add('is-active');
      prevCap.classList.remove('is-active');
      nextCap.classList.add('is-active');
      return;
    }

    const nextInner = next.querySelector<HTMLElement>('[data-slide-inner]');
    const prevInner = prev.querySelector<HTMLElement>('[data-slide-inner]');
    next.classList.add('is-entering');
    switchTl = gsap.timeline({
      onComplete: () => {
        prev.classList.remove('is-active');
        next.classList.add('is-active');
        next.classList.remove('is-entering');
        gsap.set(next, { clearProps: 'clipPath' });
        gsap.set([nextInner, prevInner], { clearProps: 'transform' });
        switchTl = null;
      },
    });
    switchTl
      .fromTo(next, { clipPath: 'inset(100% 0% 0% 0%)' }, { clipPath: 'inset(0% 0% 0% 0%)', duration: DUR.reveal, ease: EASE }, 0)
      .fromTo(nextInner, { scale: 1.1, yPercent: 6 }, { scale: 1, yPercent: 0, duration: DUR.reveal, ease: EASE }, 0)
      .to(prevInner, { yPercent: -8, duration: DUR.reveal, ease: EASE }, 0);

    // Captions: the old line lifts away, the new one rises in.
    gsap.killTweensOf([prevCap, nextCap]);
    gsap.to(prevCap, {
      autoAlpha: 0,
      y: -10,
      duration: DUR.micro,
      ease: EASE,
      onComplete: () => {
        prevCap.classList.remove('is-active');
        gsap.set(prevCap, { clearProps: 'all' });
      },
    });
    nextCap.classList.add('is-active');
    gsap.fromTo(nextCap, { autoAlpha: 0, y: 14 }, { autoAlpha: 1, y: 0, duration: DUR.ui, ease: EASE, delay: 0.12, clearProps: 'transform' });
  }

  tabs.forEach((t, i) => t.addEventListener('click', () => activate(i)));
  tablist?.addEventListener('keydown', (e) => {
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

  // ——— Then / now swap ———
  swapBtn.addEventListener('click', async () => {
    if (mode() !== 'pip') return;
    const slide = slides[current];
    const main = slide.querySelector<HTMLElement>('.wk-pip.is-main');
    const inset = slide.querySelector<HTMLElement>('.wk-pip.is-inset');
    if (!main || !inset) return;
    flipAnim?.progress(1).kill();
    const swap = () => {
      main.classList.replace('is-main', 'is-inset');
      inset.classList.replace('is-inset', 'is-main');
      updateSwapLabel();
    };
    if (rm) {
      swap();
      return;
    }
    const Flip = await loadFlip();
    const state = Flip.getState([main, inset]);
    swap();
    flipAnim = Flip.from(state, { duration: DUR.ui, ease: EASE, absolute: true, onComplete: () => (flipAnim = null) });
  });

  // ——— First view: reveal the frame, then sweep the handle once ———
  const wiggle = () => {
    if (rm || interacted || mode() !== 'slider') return;
    hintTl = gsap
      .timeline({ onComplete: () => (hintTl = null) })
      .to(pos, { p: 70, duration: DUR.reveal, ease: EASE, onUpdate: render })
      .to(pos, { p: 50, duration: DUR.reveal, ease: EASE, onUpdate: render }, '>-0.25');
  };

  // The other pairs' photos stay display:none (so their lazy images wait) until the first pair is on screen.
  const arm = () => stage.setAttribute('data-armed', '');
  const decoded = (el: Element, cap: number) => {
    const imgs = Array.from(el.querySelectorAll('img'));
    const all = Promise.all(imgs.map((im) => (im.complete && im.naturalWidth ? Promise.resolve() : im.decode().catch(() => {}))));
    return Promise.race([all, new Promise((r) => setTimeout(r, cap))]);
  };

  // The sweep waits for both: the reveal has played, and the handle sits well inside the viewport.
  let revealed: () => void = () => {};
  const revealDone = new Promise<void>((r) => (revealed = r));

  let revealing = false;
  const reveal = async () => {
    if (!stage.hasAttribute('data-pre') || revealing) return;
    revealing = true;
    if (rm || seen(stage)) {
      stage.removeAttribute('data-pre');
      arm();
      revealed();
      return;
    }
    // Both photos of the first pair should be ready, so the wipe never uncovers half a pair.
    await decoded(slides[current], 1400);
    const inner = slides[current].querySelector<HTMLElement>('[data-slide-inner]');
    gsap
      .timeline({
        onComplete: () => {
          gsap.set(stage, { clearProps: 'clipPath' });
          gsap.set(inner, { clearProps: 'transform' });
          gsap.set(divider, { clearProps: 'opacity' });
          arm();
        },
      })
      .fromTo(stage, { clipPath: 'inset(100% 0% 0% 0%)' }, { clipPath: 'inset(0% 0% 0% 0%)', duration: DUR.hero, ease: EASE }, 0)
      .fromTo(inner, { scale: 1.15 }, { scale: 1, duration: DUR.hero, ease: EASE }, 0)
      .add(() => stage.removeAttribute('data-pre'), 0)
      .fromTo(divider, { opacity: 0 }, { opacity: 1, duration: DUR.ui, ease: EASE }, 0.75)
      .add(revealed, 0.95);
  };

  setChrome(0);
  render();
  syncOrientation();
  requestAnimationFrame(moveLine);
  document.fonts?.ready.then(moveLine);
  window.matchMedia('(min-width: 900px)').addEventListener('change', () => {
    syncOrientation();
    moveLine();
  });
  window.addEventListener('resize', moveLine, { passive: true });

  // end: 'max' — a page restored below the section still gets its reveal.
  ScrollTrigger.create({ trigger: stage, start: 'top 82%', end: 'max', once: true, onEnter: () => void reveal() });
  ScrollTrigger.create({
    trigger: stage,
    start: 'center 72%',
    end: 'max',
    once: true,
    onEnter: () => void revealDone.then(() => gsap.delayedCall(0.15, wiggle)),
  });
  // Anyone heading for the tabs before the reveal finished gets the other pairs loading right away.
  tablist?.addEventListener('pointerenter', arm, { once: true });
  tablist?.addEventListener('focusin', arm, { once: true });
  // Load Flip before anyone can reach a then/now tab.
  ScrollTrigger.create({ trigger: root, start: 'top bottom', once: true, onEnter: () => void loadFlip() });
}
