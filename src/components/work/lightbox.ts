/**
 * Lightbox: fullscreen graphite overlay, the photo grows out of its tile (cover → contain
 * morph: the frame starts scaled and clipped exactly over the tile, then opens to the full
 * photo), caption + counter, prev/next (buttons, arrow keys, swipe, click halves on
 * desktop), swipe down to close on touch, Esc. The rest of the page is made inert while it
 * is open (focus stays inside), scrolling is locked, and focus returns to the tile.
 * The large AVIF/WebP is requested only when a photo is shown (plus its two neighbours).
 */
import { gsap, EASE, DUR, reducedMotion, isDesktop } from '../../scripts/motion';
import { lockScroll } from '../../scripts/smooth';

interface Entry {
  tile: HTMLElement;
  btn: HTMLButtonElement;
  avif: string;
  webp: string;
  w: number;
  h: number;
  fx: number;
  fy: number;
  cap: string;
  label: string;
  alt: string;
}
interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

const pad = (n: number) => String(n).padStart(2, '0');
/** Corner radius in CSS px: the tiles' (8px) and the open frame's (8px on desktop, square on phones). */
const radiusOf = (el: Element) => parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0;
const fullClip = (f: Element) => `inset(0px 0px 0px 0px round ${radiusOf(f)}px)`;

/** The lightbox's sources: the large widths (1280w and up) of the tile's own srcset for `type`
 *  (the same files the tile would pick on a big screen; the smallest photo is 1500 px wide). */
function largeSet(tile: HTMLElement, type: string): string {
  const set = tile.querySelector<HTMLSourceElement>(`source[type="${type}"]`)?.srcset || '';
  const items = set.split(',').map((s) => s.trim()).filter(Boolean);
  const big = items.filter((s) => (parseInt(s.split(/\s+/)[1], 10) || 0) >= 1280);
  return (big.length ? big : items.slice(-1)).join(', ');
}

function entryOf(tile: HTMLElement): Entry {
  const btn = tile.querySelector<HTMLButtonElement>('button')!;
  const d = btn.dataset;
  const [fx, fy] = (d.fp || '50% 50%').split(/\s+/).map((v) => (parseFloat(v) || 50) / 100);
  return {
    tile,
    btn,
    avif: largeSet(tile, 'image/avif'),
    webp: largeSet(tile, 'image/webp'),
    w: +(d.w || 1600),
    h: +(d.h || 1066),
    fx,
    fy,
    cap: d.cap || '',
    label: d.label || '',
    alt: tile.querySelector('img')?.alt || '',
  };
}

export function createLightbox(el: HTMLElement) {
  const bg = el.querySelector<HTMLElement>('[data-lb-bg]')!;
  const stage = el.querySelector<HTMLElement>('[data-lb-stage]')!;
  const bar = el.querySelector<HTMLElement>('.wk-lb__bar')!;
  const foot = el.querySelector<HTMLElement>('.wk-lb__foot')!;
  const idxEl = el.querySelector<HTMLElement>('[data-lb-index]')!;
  const totalEl = el.querySelector<HTMLElement>('[data-lb-total]')!;
  const labelEl = el.querySelector<HTMLElement>('[data-lb-label]')!;
  const textEl = el.querySelector<HTMLElement>('[data-lb-text]')!;
  const closeBtn = el.querySelector<HTMLButtonElement>('[data-lb-close]')!;
  const prevs = Array.from(el.querySelectorAll<HTMLButtonElement>('[data-lb-prev]'));
  const nexts = Array.from(el.querySelectorAll<HTMLButtonElement>('[data-lb-next]'));
  const rm = reducedMotion();

  let list: HTMLElement[] = [];
  let i = 0;
  let isOpen = false;
  let frame: HTMLElement | null = null;
  let rect: Rect = { x: 0, y: 0, w: 0, h: 0 };
  let lastFocus: HTMLElement | null = null;
  let inerted: Element[] = [];
  let closing: gsap.core.Timeline | null = null;
  const preloads = new Map<string, HTMLImageElement>();

  // ——— Geometry ———
  function containRect(e: Entry): Rect {
    const sw = stage.clientWidth;
    const sh = stage.clientHeight;
    const padX = isDesktop() ? 96 : 0;
    const padY = isDesktop() ? 8 : 0;
    const s = Math.min((sw - padX * 2) / e.w, (sh - padY * 2) / e.h);
    const w = Math.round(e.w * s);
    const h = Math.round(e.h * s);
    return { x: Math.round((sw - w) / 2), y: Math.round((sh - h) / 2), w, h };
  }
  /** Transform + clip that makes the full-size frame sit exactly over the tile's cropped photo
   *  (rounded corners included: the clip's radius is the tile's, in the scaled frame's units). */
  function overTile(e: Entry, r: Rect): gsap.TweenVars {
    const sr = stage.getBoundingClientRect();
    const tr = e.btn.getBoundingClientRect();
    const T = { x: tr.left - sr.left, y: tr.top - sr.top, w: tr.width, h: tr.height };
    const k = Math.max(T.w / r.w, T.h / r.h);
    const left = T.x + (T.w - r.w * k) * e.fx;
    const top = T.y + (T.h - r.h * k) * e.fy;
    const ct = (T.y - top) / k;
    const cl = (T.x - left) / k;
    const cr = r.w - (T.x + T.w - left) / k;
    const cb = r.h - (T.y + T.h - top) / k;
    const round = radiusOf(e.btn) / k;
    return { x: left, y: top, scale: k, clipPath: `inset(${ct}px ${cr}px ${cb}px ${cl}px round ${round}px)` };
  }
  const tileOnScreen = (e: Entry) => {
    if (e.tile.hidden) return false;
    const r = e.btn.getBoundingClientRect();
    return r.width > 0 && r.bottom > 0 && r.top < window.innerHeight;
  };

  // ——— Frames ———
  function makeFrame(e: Entry, r: Rect): HTMLElement {
    const f = document.createElement('div');
    f.className = 'wk-lb__frame';
    f.style.width = `${r.w}px`;
    f.style.height = `${r.h}px`;
    const thumb = e.tile.querySelector('img');
    if (thumb?.currentSrc) {
      const ph = document.createElement('img');
      ph.className = 'wk-lb__ph';
      ph.alt = '';
      ph.setAttribute('aria-hidden', 'true');
      ph.src = thumb.currentSrc;
      f.appendChild(ph);
    }
    const pic = document.createElement('picture');
    pic.className = 'wk-lb__hi';
    const src = document.createElement('source');
    src.type = 'image/avif';
    src.sizes = `${r.w}px`;
    src.srcset = e.avif;
    const img = document.createElement('img');
    img.alt = e.alt;
    img.decoding = 'async';
    img.draggable = false;
    img.sizes = `${r.w}px`;
    img.srcset = e.webp;
    const done = () => pic.classList.add('is-loaded');
    img.addEventListener('load', done, { once: true });
    pic.append(src, img);
    f.appendChild(pic);
    if (img.complete && img.naturalWidth) done();
    gsap.set(f, { x: r.x, y: r.y });
    stage.insertBefore(f, stage.firstChild);
    return f;
  }
  function preload(idx: number) {
    if (list.length < 2) return;
    const e = entryOf(list[(idx + list.length) % list.length]);
    if (preloads.has(e.webp)) return;
    const w = containRect(e).w;
    const pic = document.createElement('picture');
    const src = document.createElement('source');
    src.type = 'image/avif';
    src.sizes = `${w}px`;
    src.srcset = e.avif;
    const img = document.createElement('img');
    img.sizes = `${w}px`;
    img.srcset = e.webp;
    pic.append(src, img);
    preloads.set(e.webp, img);
  }

  function updateMeta() {
    const e = entryOf(list[i]);
    idxEl.textContent = pad(i + 1);
    totalEl.textContent = pad(list.length);
    labelEl.textContent = e.label;
    textEl.textContent = e.cap;
    const single = list.length < 2;
    [...prevs, ...nexts].forEach((b) => (b.disabled = single));
  }

  // ——— Inert page while open ———
  function setInert(on: boolean) {
    if (on) {
      inerted = Array.from(document.body.children).filter(
        (c) => c !== el && !(c as HTMLElement).inert && c.tagName !== 'SCRIPT',
      );
      inerted.forEach((c) => ((c as HTMLElement).inert = true));
    } else {
      inerted.forEach((c) => ((c as HTMLElement).inert = false));
      inerted = [];
    }
  }

  // ——— Open / close ———
  function open(l: HTMLElement[], index: number) {
    if (isOpen || !l.length) return;
    closing?.progress(1).kill();
    list = l;
    i = index;
    isOpen = true;
    lastFocus = document.activeElement as HTMLElement | null;
    el.hidden = false;
    el.removeAttribute('aria-hidden');
    setInert(true);
    lockScroll(true);

    const e = entryOf(list[i]);
    rect = containRect(e);
    frame = makeFrame(e, rect);
    updateMeta();
    closeBtn.focus({ preventScroll: true });

    if (rm) {
      gsap.set(bg, { opacity: 1 });
    } else {
      gsap.fromTo(bg, { opacity: 0 }, { opacity: 1, duration: DUR.ui, ease: EASE });
      // opacity only: the close button must stay focusable while the chrome fades in
      gsap.fromTo([bar, foot], { opacity: 0 }, { opacity: 1, duration: DUR.ui, ease: EASE, delay: 0.35 });
      gsap.fromTo(
        frame,
        overTile(e, rect),
        { x: rect.x, y: rect.y, scale: 1, clipPath: fullClip(frame), duration: DUR.reveal, ease: EASE, clearProps: 'clipPath' },
      );
    }
    preload(i + 1);
    preload(i - 1);
  }

  function close() {
    if (!isOpen) return;
    isOpen = false;
    const e = entryOf(list[i]);
    const back = tileOnScreen(e);
    setInert(false);
    lockScroll(false);
    const focusTo = !e.tile.hidden ? e.btn : lastFocus;
    focusTo?.focus({ preventScroll: true });

    const finish = () => {
      el.hidden = true;
      el.setAttribute('aria-hidden', 'true');
      stage.querySelectorAll('.wk-lb__frame').forEach((f) => f.remove());
      frame = null;
      gsap.set([bg, bar, foot], { clearProps: 'opacity,visibility' });
      closing = null;
    };
    if (rm || !frame) {
      finish();
      return;
    }
    gsap.killTweensOf(frame);
    closing = gsap.timeline({ onComplete: finish });
    closing.to([bar, foot], { autoAlpha: 0, duration: DUR.micro, ease: EASE }, 0);
    if (back) {
      // clip-path needs an explicit inset() start: the open animation cleared it to none.
      closing
        .fromTo(frame, { clipPath: fullClip(frame) }, { ...overTile(e, rect), duration: DUR.ui, ease: EASE }, 0)
        .to(bg, { opacity: 0, duration: DUR.ui, ease: EASE }, 0.05);
    } else {
      closing
        .to(frame, { autoAlpha: 0, scale: 0.96, duration: DUR.micro, ease: EASE }, 0)
        .to(bg, { opacity: 0, duration: DUR.ui, ease: EASE }, 0.05);
    }
  }

  // ——— Navigation ———
  function go(dir: 1 | -1) {
    if (!isOpen || list.length < 2) return;
    const old = frame;
    i = (i + dir + list.length) % list.length;
    const e = entryOf(list[i]);
    rect = containRect(e);
    frame = makeFrame(e, rect);
    updateMeta();
    preload(i + dir);
    if (rm) {
      old?.remove();
      return;
    }
    const shift = Math.min(stage.clientWidth * 0.18, 140) * dir;
    gsap.fromTo(frame, { x: rect.x + shift, autoAlpha: 0 }, { x: rect.x, autoAlpha: 1, duration: DUR.ui, ease: EASE });
    if (old) {
      gsap.killTweensOf(old);
      gsap.to(old, { x: `-=${shift}`, autoAlpha: 0, duration: DUR.micro, ease: EASE, onComplete: () => old.remove() });
    }
  }

  // ——— Swipe (sideways = navigate, down = close) ———
  let sw: { id: number; x0: number; y0: number; t0: number; axis: '' | 'x' | 'y'; dx: number; dy: number } | null = null;
  let suppressClick = false;
  stage.addEventListener('pointerdown', (e) => {
    if (!isOpen || (e.pointerType === 'mouse' && e.button !== 0)) return;
    sw = { id: e.pointerId, x0: e.clientX, y0: e.clientY, t0: performance.now(), axis: '', dx: 0, dy: 0 };
  });
  stage.addEventListener('pointermove', (e) => {
    if (!sw || e.pointerId !== sw.id || !frame) return;
    sw.dx = e.clientX - sw.x0;
    sw.dy = e.clientY - sw.y0;
    if (!sw.axis) {
      if (Math.abs(sw.dx) > 8 && Math.abs(sw.dx) > Math.abs(sw.dy)) sw.axis = 'x';
      else if (sw.dy > 8 && e.pointerType !== 'mouse') sw.axis = 'y';
      else return;
      try {
        stage.setPointerCapture(e.pointerId);
      } catch {
        /* ignore */
      }
      // A swipe can interrupt the open / next animation: settle what those tweens leave behind.
      gsap.killTweensOf(frame);
      gsap.set(frame, { autoAlpha: 1, clearProps: 'clipPath' });
    }
    if (sw.axis === 'x') gsap.set(frame, { x: rect.x + sw.dx, y: rect.y, scale: 1 });
    else {
      const d = Math.max(0, sw.dy);
      gsap.set(frame, { x: rect.x + sw.dx * 0.4, y: rect.y + d, scale: 1 - Math.min(d / 1600, 0.12) });
      gsap.set(bg, { opacity: 1 - Math.min(d / 450, 0.7) });
      gsap.set([bar, foot], { opacity: 1 - Math.min(d / 160, 1) });
    }
  });
  const endSwipe = (e: PointerEvent) => {
    if (!sw || e.pointerId !== sw.id) return;
    const s = sw;
    sw = null;
    if (!s.axis || !frame) return;
    suppressClick = true;
    setTimeout(() => (suppressClick = false), 0);
    const v = (s.axis === 'x' ? s.dx : s.dy) / Math.max(1, performance.now() - s.t0);
    if (s.axis === 'x' && (Math.abs(s.dx) > 60 || Math.abs(v) > 0.45)) go(s.dx < 0 ? 1 : -1);
    else if (s.axis === 'y' && (s.dy > 110 || v > 0.6)) close();
    else {
      gsap.to(frame, { x: rect.x, y: rect.y, scale: 1, duration: DUR.ui, ease: EASE });
      gsap.to([bg, bar, foot], { opacity: 1, duration: DUR.ui, ease: EASE });
    }
  };
  stage.addEventListener('pointerup', endSwipe);
  stage.addEventListener('pointercancel', endSwipe);

  // ——— Controls ———
  prevs.forEach((b) =>
    b.addEventListener('click', () => {
      if (!suppressClick) go(-1);
    }),
  );
  nexts.forEach((b) =>
    b.addEventListener('click', () => {
      if (!suppressClick) go(1);
    }),
  );
  closeBtn.addEventListener('click', close);
  const focusables = () =>
    Array.from(el.querySelectorAll<HTMLElement>('button:not([disabled]):not([tabindex="-1"])')).filter(
      (b) => b.offsetParent !== null,
    );
  document.addEventListener('keydown', (e) => {
    if (!isOpen) return;
    if (e.key === 'Tab') {
      const f = focusables();
      if (!f.length) return;
      const first = f[0];
      const last = f[f.length - 1];
      const at = document.activeElement as HTMLElement | null;
      if (e.shiftKey && (at === first || !el.contains(at))) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (at === last || !el.contains(at))) {
        e.preventDefault();
        first.focus();
      }
      return;
    }
    if (e.key === 'Escape') {
      e.preventDefault();
      close();
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      go(1);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      go(-1);
    }
  });
  window.addEventListener(
    'resize',
    () => {
      if (!isOpen || !frame) return;
      const e = entryOf(list[i]);
      rect = containRect(e);
      gsap.killTweensOf(frame);
      gsap.set(frame, { x: rect.x, y: rect.y, scale: 1, clearProps: 'clipPath' });
      frame.style.width = `${rect.w}px`;
      frame.style.height = `${rect.h}px`;
    },
    { passive: true },
  );

  return { open, close };
}
