/**
 * Small widgets the "Design your ADU" section and the full studio (/design-your-adu/) share:
 * the rolling word, the sliding indicator of a segmented control or a card group, the range
 * slider under a finger, and the WebGL check. Markup and styles: Configurator.astro, Studio.astro,
 * configurator.css.
 */
import { gsap, EASE, DUR } from '../../scripts/motion';

/* ---------- Roll: a changed word leaves up through a mask while the new one rises in ---------- */

export function roll(el: HTMLElement, text: string, instant: boolean) {
  const kids = Array.from(el.children) as HTMLElement[];
  const cur = kids[kids.length - 1];
  if (cur && cur.textContent === text) return;
  const next = document.createElement('span');
  next.textContent = text;
  gsap.killTweensOf([el, ...kids]);
  if (instant || !cur || !el.getClientRects().length) {
    el.style.width = '';
    el.replaceChildren(next);
    return;
  }
  kids.slice(0, -1).forEach((k) => k.remove()); // words still leaving from a previous change
  const from = el.getBoundingClientRect().width;
  el.style.width = '';
  cur.setAttribute('aria-hidden', 'true');
  el.appendChild(next);
  const to = next.getBoundingClientRect().width;
  gsap.fromTo(el, { width: from }, { width: to, duration: DUR.ui, ease: EASE, clearProps: 'width' });
  gsap.fromTo(next, { yPercent: 110 }, { yPercent: 0, duration: DUR.ui, ease: EASE, clearProps: 'transform' });
  gsap.to(cur, { yPercent: -110, duration: DUR.ui, ease: EASE, onComplete: () => cur.remove() });
}

/* ---------- Shared sliding indicator ---------- */

/**
 * Moves the sliding indicator of each group under its checked option. Every size is read first,
 * then every indicator is moved, so the browser lays the panel out once however many groups
 * there are. A hidden group is skipped (placed again on resize).
 */
export function placeIndicators(groups: Iterable<HTMLElement>, instant = false) {
  const jobs: { group: HTMLElement; ind: HTMLElement; box: [number, number, number, number]; snap: boolean }[] = [];
  for (const group of groups) {
    const ind = group.querySelector<HTMLElement>(':scope > .cfg-ind');
    const face = group.querySelector<HTMLInputElement>('input:checked')?.closest('label');
    if (!ind) continue;
    if (!face || !face.offsetWidth) { if (!face) group.classList.remove('is-ready'); continue; }
    jobs.push({ group, ind, box: [face.offsetLeft, face.offsetTop, face.offsetWidth, face.offsetHeight], snap: instant || !group.classList.contains('is-ready') });
  }
  for (const { group, ind, box, snap } of jobs) {
    if (snap) group.classList.add('is-instant');
    ind.style.setProperty('--x', `${box[0]}px`);
    ind.style.setProperty('--y', `${box[1]}px`);
    ind.style.setProperty('--w', `${box[2]}px`);
    ind.style.setProperty('--h', `${box[3]}px`);
  }
  const snapped = jobs.filter((j) => j.snap);
  if (!snapped.length) return;
  void snapped[0].ind.offsetWidth;
  for (const { group } of snapped) { group.classList.add('is-ready'); group.classList.remove('is-instant'); }
}

/**
 * What draws WebGL here: 'gpu', 'soft' (a software renderer: no GPU, or one the browser does
 * not trust; every pixel is computed on the CPU, so the 3D view draws fewer of them) or 'none'.
 * The lot planner's stage reads it on a throwaway canvas; the studio probes its own canvas (studioContext).
 */
export function glTier(): 'gpu' | 'soft' | 'none' {
  try {
    const c = document.createElement('canvas');
    const opts = { failIfMajorPerformanceCaveat: true };
    let gl = (c.getContext('webgl2', opts) || c.getContext('webgl', opts)) as WebGLRenderingContext | null;
    let soft = !gl;
    if (!gl) gl = (c.getContext('webgl2') || c.getContext('webgl')) as WebGLRenderingContext | null;
    if (!gl) return 'none';
    // (Chrome and Safari name the renderer only through the debug extension; Firefox names it in
    // RENDERER and warns when the extension is asked for)
    let name = String(gl.getParameter(gl.RENDERER));
    if (/^webkit webgl$/i.test(name)) {
      const info = gl.getExtension('WEBGL_debug_renderer_info');
      if (info) name = String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL));
    }
    if (/swiftshader|llvmpipe|softpipe|software|basic render/i.test(name)) soft = true;
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return soft ? 'soft' : 'gpu';
  } catch {
    return 'none';
  }
}

/** Probe the actual stage canvas once. The renderer adopts this context and its GPU resources. */
export function studioContext(canvas: HTMLCanvasElement): { context: WebGL2RenderingContext; soft: boolean } | null {
  try {
    const attributes: WebGLContextAttributes = { alpha: true, powerPreference: 'high-performance' };
    let context = canvas.getContext('webgl2', { ...attributes, antialias: true, failIfMajorPerformanceCaveat: true });
    let soft = !context;
    if (!context) context = canvas.getContext('webgl2', { ...attributes, antialias: false });
    if (!context) return null;
    let name = String(context.getParameter(context.RENDERER));
    if (/^webkit webgl$/i.test(name)) {
      const info = context.getExtension('WEBGL_debug_renderer_info');
      if (info) name = String(context.getParameter(info.UNMASKED_RENDERER_WEBGL));
    }
    if (/swiftshader|llvmpipe|softpipe|software|basic render/i.test(name)) soft = true;
    return { context, soft };
  } catch {
    return null;
  }
}

/**
 * Choices made while the scripts were still loading (radios and checkboxes work without them):
 * read before the first paint resets the form to the design, replayed once the listeners are in.
 * (The forms carry autocomplete="off", so a restored page brings no stale choices here.)
 */
export function earlyChoices(root: HTMLElement): () => void {
  const changed = Array.from(root.querySelectorAll<HTMLInputElement>('input[type="radio"], input[type="checkbox"]'))
    .filter((i) => i.name && i.checked !== i.defaultChecked && (i.type === 'checkbox' || i.checked))
    .sort((a, b) => Number(b.name === 'type') - Number(a.name === 'type')); // (the type first: it resets the rest)
  return () => {
    for (const i of changed) {
      if (i.disabled) continue;
      i.checked = i.type === 'checkbox' ? !i.defaultChecked : true;
      i.dispatchEvent(new Event('change', { bubbles: true }));
    }
  };
}

/* ---------- Range slider under a finger ---------- */

/**
 * On touch screens only a horizontal drag (or a tap) changes a .cfg-range, so a vertical swipe
 * that happens to start on the track scrolls the page and nothing else. The CSS takes the native
 * input out of hit-testing on coarse pointers; keyboard and assistive tech still use it.
 * `onSet(value, settle)` is called with a stepped value; `settle` is true for a tap.
 */
export function touchRange(range: HTMLElement, slider: HTMLInputElement, onSet: (v: number, settle: boolean) => void): void {
  let drag: { id: number; x: number; y: number; on: boolean; thumb: boolean; grab: number } | null = null;
  const THUMB = 14; // thumb radius, px (0.875rem)
  const lim = () => ({ lo: Number(slider.min), hi: Number(slider.max), step: Number(slider.step) || 1 });
  const thumbX = () => {
    const r = range.getBoundingClientRect(), { lo, hi } = lim();
    return r.left + THUMB + ((Number(slider.value) - lo) / (hi - lo)) * (r.width - THUMB * 2);
  };
  const valueAt = (clientX: number) => {
    const r = range.getBoundingClientRect(), { lo, hi, step } = lim();
    const p = Math.min(1, Math.max(0, (clientX - r.left - THUMB) / (r.width - THUMB * 2)));
    return Math.round((lo + p * (hi - lo)) / step) * step;
  };
  const set = (v: number, settle: boolean) => { if (String(v) !== slider.value) onSet(v, settle); };
  const end = () => { drag = null; range.classList.remove('is-dragging'); };
  range.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' || getComputedStyle(slider).pointerEvents !== 'none') return;
    const off = e.clientX - thumbX();
    // Grabbing the thumb keeps it under the finger; anywhere else it comes to the finger.
    const thumb = Math.abs(off) <= THUMB;
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, on: false, thumb, grab: thumb ? off : 0 };
  });
  range.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!drag.on) {
      if (Math.abs(dx) < (drag.thumb ? .5 : 6) || Math.abs(dx) <= Math.abs(dy)) return;
      drag.on = true;
      range.classList.add('is-dragging');
      try { range.setPointerCapture(e.pointerId); } catch { /* pointer already gone */ }
    }
    set(valueAt(e.clientX - drag.grab), false);
  });
  range.addEventListener('pointerup', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const tap = !drag.thumb && !drag.on && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 8;
    end();
    if (tap) set(valueAt(e.clientX), true);
  });
  range.addEventListener('pointercancel', end); // the browser took the gesture: it is a scroll
  range.addEventListener('lostpointercapture', end);
  window.addEventListener('blur', end);
}

/** A track click chooses a destination; only moving the thumb drives the footprint directly. */
export function sizeGesture(range: HTMLElement, slider: HTMLInputElement, settle: () => void): () => boolean {
  let pointer: { id: number; startX: number; dragging: boolean } | null = null;
  const step = slider.step;
  const thumb = range.querySelector<HTMLElement>('.cfg-range__thumb');
  range.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || pointer !== null) return;
    const rect = thumb?.getBoundingClientRect();
    const grabbed = !!rect && e.clientX >= rect.left && e.clientX <= rect.right;
    pointer = { id: e.pointerId, startX: e.clientX, dragging: grabbed };
    slider.step = '1';
  });
  window.addEventListener('pointermove', (e) => {
    if (pointer?.id !== e.pointerId) return;
    if (Math.abs(e.clientX - pointer.startX) >= 3) pointer.dragging = true;
    if (pointer.dragging) range.classList.add('is-dragging');
  }, { capture: true, passive: true });
  const release = () => {
    if (!pointer) return;
    pointer = null;
    range.classList.remove('is-dragging');
    slider.step = step;
    settle();
  };
  const end = (e: PointerEvent) => { if (e.pointerId === pointer?.id) release(); };
  window.addEventListener('pointerup', end);
  window.addEventListener('pointercancel', end);
  range.addEventListener('lostpointercapture', end);
  window.addEventListener('blur', release);
  return () => pointer?.dragging ?? false;
}
