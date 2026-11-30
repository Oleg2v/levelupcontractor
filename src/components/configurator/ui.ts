/**
 * Configurator UI: reads the native inputs, keeps the design inside each type's rules,
 * paints the spec chip over the view, the "Your design" summary (with the typical
 * timeline), notes and sliding indicators, and drives the lazy 3D scene through the
 * SceneApi contract. Everything but the 3D view works without WebGL.
 *
 * No prices: this is a lead tool (Ray prices the exact design at the free consultation).
 * The rules below are a price-free copy of pricing.ts, so no cost model ships to the
 * browser — pricing.ts is only read on the server for first paint, and by the lab page.
 * Keep the two in step if the rules change.
 */
import { gsap, ScrollTrigger, EASE, DUR, STAGGER, reducedMotion, tweenNumber, seen } from '../../scripts/motion';
import { whenNear } from '../../scripts/lazy';
import type { AduConfig, AduType, Beds, Baths, Finish, Kitchen, LightMode, Roof, SceneApi } from './types';
import { initLeadForm } from './form';

const $ = <T extends Element = HTMLElement>(root: ParentNode, sel: string) => root.querySelector<T>(sel);
const $$ = <T extends Element = HTMLElement>(root: ParentNode, sel: string) => Array.from(root.querySelectorAll<T>(sel));
const nextFrame = () => new Promise<void>((r) => requestAnimationFrame(() => r()));

/* ---------- Design rules (price-free mirror of pricing.ts) ---------- */

interface TypeSpec {
  label: string;
  sqft: readonly [number, number];
  /** Typical timeline in months, from Level Up's published table. */
  months: readonly [number, number];
  monthsBand: number;
}
const TYPES: Record<AduType, TypeSpec> = {
  garage: { label: 'Garage conversion', sqft: [400, 600], months: [3, 5], monthsBand: 1 },
  detached: { label: 'Detached ADU', sqft: [600, 1000], months: [6, 9], monthsBand: 2 },
  jadu: { label: 'JADU', sqft: [250, 500], months: [2, 4], monthsBand: 1 },
};
const SQFT_STEP = 10;

/** What each type allows. Disabled options are shown with a short reason. */
function rules(type: AduType) {
  return {
    maxBeds: (type === 'jadu' ? 1 : 2) as Beds,
    maxBaths: (type === 'jadu' ? 1 : 2) as Baths,
    roof: type === 'detached',
    fullKitchen: type !== 'jadu', // JADUs use an efficiency kitchen
    porch: type !== 'jadu', // a JADU sits inside the main house
    skylights: type !== 'jadu',
    laundry: true,
  };
}

/** Minimum area that comfortably fits the chosen rooms (keeps designs believable). */
function minSqftFor(type: AduType, beds: Beds, baths: Baths): number {
  const [lo, hi] = TYPES[type].sqft;
  let need = lo;
  if (beds === 2) need = Math.max(need, type === 'garage' ? 520 : 700);
  if (beds === 1 && type === 'jadu') need = Math.max(need, 300);
  if (baths === 2) need = Math.max(need, type === 'garage' ? 560 : 760);
  return Math.min(need, hi);
}

/** Clamp a design to its type's rules. Returns a new object. */
function constrain(c: AduConfig): AduConfig {
  const t = TYPES[c.type];
  const r = rules(c.type);
  const beds = Math.min(c.beds, r.maxBeds) as Beds;
  const baths = Math.min(c.baths, r.maxBaths) as Baths;
  const floor = minSqftFor(c.type, beds, baths);
  const sqft = Math.round(Math.min(t.sqft[1], Math.max(floor, c.sqft)) / SQFT_STEP) * SQFT_STEP;
  return {
    ...c,
    sqft,
    beds,
    baths,
    roof: r.roof ? c.roof : c.type === 'garage' ? 'gable' : 'flat',
    kitchen: r.fullKitchen ? c.kitchen : 'kitchenette',
    porch: r.porch ? c.porch : false,
    skylights: r.skylights ? c.skylights : false,
  };
}

const FINISH = { essential: 0, signature: 0.5, luxe: 1 } as const;
const W = { area: 0.44, finish: 0.26, beds: 0.08, baths: 0.07, extras: 0.15 };

/** How much house this is, 0..1: a fuller design sits later in the type's timeline. */
function score(c: AduConfig): number {
  const t = TYPES[c.type];
  const r = rules(c.type);
  const parts: [number, number][] = [];
  parts.push([W.area, (c.sqft - t.sqft[0]) / (t.sqft[1] - t.sqft[0])]);
  parts.push([W.finish, FINISH[c.finish]]);
  if (r.maxBeds > 0) parts.push([W.beds, c.beds / r.maxBeds]);
  if (r.maxBaths > 1) parts.push([W.baths, (c.baths - 1) / (r.maxBaths - 1)]);
  const extras: boolean[] = [];
  if (r.fullKitchen) extras.push(c.kitchen === 'full');
  if (r.laundry) extras.push(c.laundry);
  if (r.porch) extras.push(c.porch);
  if (r.skylights) extras.push(c.skylights);
  if (r.roof) extras.push(c.roof === 'gable');
  if (extras.length) parts.push([W.extras, extras.filter(Boolean).length / extras.length]);
  const wsum = parts.reduce((a, [w]) => a + w, 0);
  const s = parts.reduce((a, [w, v]) => a + w * v, 0) / wsum;
  return Math.min(1, Math.max(0, s));
}

/** Typical timeline for this design, inside its type's published range. */
function timeline(c: AduConfig): string {
  const t = TYPES[c.type];
  const [mMin, mMax] = t.months;
  const lo = Math.round(mMin + score(c) * (mMax - mMin - t.monthsBand));
  const hi = Math.min(mMax, lo + t.monthsBand);
  return lo === hi ? `${lo} months` : `${lo}–${hi} months`;
}

/** Starting design per type (mid-range, looks good in 3D). */
function defaults(type: AduType): AduConfig {
  return constrain({
    type,
    sqft: type === 'garage' ? 480 : type === 'detached' ? 760 : 380,
    beds: 1,
    baths: 1,
    finish: 'signature',
    roof: 'gable',
    kitchen: type === 'jadu' ? 'kitchenette' : 'full',
    laundry: true,
    porch: type === 'detached',
    skylights: false,
  });
}

/* ---------- Words ---------- */

const num = (n: number) => n.toLocaleString('en-US');
const capFirst = (s: string) => s[0].toUpperCase() + s.slice(1);
const bedShort = (b: Beds) => (b === 0 ? 'Studio' : `${b} bed`);
const bathShort = (b: Baths) => `${b} bath`;
const bedLong = (b: Beds) => (b === 0 ? 'Studio' : `${b} bedroom${b > 1 ? 's' : ''}`);
const bathLong = (b: Baths) => `${b} bathroom${b > 1 ? 's' : ''}`;
const specText = (c: AduConfig) => `${num(c.sqft)} sq ft · ${bedShort(c.beds)} · ${bathShort(c.baths)}`;
/** Finish, roof, kitchen, options — each item stays on one line; lines break after a dot. */
const extrasText = (c: AduConfig) =>
  [
    `${capFirst(c.finish)} finish`,
    c.type === 'detached' ? `${capFirst(c.roof)} roof` : '',
    c.kitchen === 'full' ? 'Full kitchen' : 'Kitchenette',
    c.laundry ? 'Washer / dryer' : '',
    c.porch ? 'Covered porch' : '',
    c.skylights ? 'Skylights' : '',
  ]
    .filter(Boolean)
    .map((w) => w.replace(/ /g, '\u00a0'))
    .join('\u00a0· ');
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;

/* ---------- Roll: a changed word leaves up through a mask while the new one rises in ---------- */

function roll(el: HTMLElement, text: string, instant: boolean) {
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

function placeIndicator(group: HTMLElement, instant = false) {
  const ind = $(group, ':scope > .cfg-ind');
  const face = $<HTMLInputElement>(group, 'input:checked')?.closest('label');
  if (!ind || !face) return;
  if (!face.offsetWidth) return; // hidden (display:none) — try again on resize
  const first = !group.classList.contains('is-ready');
  if (instant || first) group.classList.add('is-instant');
  ind.style.setProperty('--x', `${face.offsetLeft}px`);
  ind.style.setProperty('--y', `${face.offsetTop}px`);
  ind.style.setProperty('--w', `${face.offsetWidth}px`);
  ind.style.setProperty('--h', `${face.offsetHeight}px`);
  if (instant || first) {
    void ind.offsetWidth;
    group.classList.add('is-ready');
    group.classList.remove('is-instant');
  }
}

/* ---------- Helpers ---------- */

function webglAvailable(): boolean {
  try {
    const c = document.createElement('canvas');
    const gl = (c.getContext('webgl2') || c.getContext('webgl')) as WebGLRenderingContext | null;
    if (!gl) return false;
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return true;
  } catch {
    return false;
  }
}

/* ---------- Init ---------- */

export function initConfigurator(root: HTMLElement) {
  if (root.dataset.cfgReady) return;
  root.dataset.cfgReady = '1';

  const form = $<HTMLFormElement>(root, '[data-cfg-form]')!;
  const view = $(root, '[data-cfg-view]')!;
  const canvas = $<HTMLCanvasElement>(root, '[data-cfg-canvas]')!;
  const range = $(root, '[data-cfg-range]')!;
  const slider = $<HTMLInputElement>(range, 'input')!;
  const sqftOuts = $$(root, '[data-cfg-sqft]');
  const extrasOuts = $$(root, '[data-cfg-extras]');
  const live = $(root, '[data-cfg-live]')!;
  const groups = $$(root, '[data-cfg-group]');
  const notes = Object.fromEntries($$(root, '[data-cfg-note]').map((n) => [n.dataset.cfgNote!, n])) as Record<string, HTMLElement>;
  const rolls = $$(root, '[data-cfg-roll]');
  const rm = reducedMotion();

  const inputs = (name: string) => $$<HTMLInputElement>(form, `input[name="${name}"]`);
  const checkedValue = (name: string) => inputs(name).find((i) => i.checked)?.value ?? '';
  const box = (name: string) => inputs(name)[0];

  /* — State: `wish` is what the user asked for, `config` is what the type allows — */
  const startType = (root.dataset.cfgType as AduType) || 'detached';
  let wish: AduConfig = defaults(startType);
  const sqftByType: Record<AduType, number> = {
    garage: defaults('garage').sqft,
    detached: defaults('detached').sqft,
    jadu: defaults('jadu').sqft,
  };
  let config: AduConfig = constrain(wish);
  let mode: LightMode = 'day';
  let scene: SceneApi | null = null;
  let shownSqft = config.sqft;
  let sqftTween: gsap.core.Tween | null = null;

  /* — Rendering — */
  function setRadio(name: string, value: string | number, disabledIf?: (v: string) => boolean) {
    for (const i of inputs(name)) {
      i.checked = i.value === String(value);
      if (disabledIf) i.disabled = disabledIf(i.value);
    }
  }
  function note(key: string, text: string) {
    const el = notes[key];
    if (!el) return;
    if (text) el.textContent = text;
    el.classList.toggle('is-on', !!text);
  }
  const paintSqft = (v: number) => {
    const t = num(v);
    sqftOuts.forEach((el) => (el.textContent = t));
  };

  function render(opts: { instant?: boolean; from?: 'slider' | 'other' } = {}) {
    const { instant = false, from = 'other' } = opts;
    const t = TYPES[config.type];
    const r = rules(config.type);
    const isJadu = config.type === 'jadu';

    // Inputs mirror the constrained config
    setRadio('type', config.type);
    setRadio('beds', config.beds, (v) => Number(v) > r.maxBeds);
    setRadio('baths', config.baths, (v) => Number(v) > r.maxBaths);
    setRadio('finish', config.finish);
    setRadio('roof', config.roof, () => !r.roof);
    setRadio('kitchen', config.kitchen, (v) => v === 'full' && !r.fullKitchen);
    box('laundry').checked = config.laundry;
    box('porch').checked = config.porch;
    box('porch').disabled = !r.porch;
    box('skylights').checked = config.skylights;
    box('skylights').disabled = !r.skylights;

    // Short reasons for anything the type does not allow
    note('beds', r.maxBeds < 2 ? 'JADU: studio or 1 bedroom' : '');
    note('baths', r.maxBaths < 2 ? 'JADU: 1 bathroom' : '');
    note('roof', r.roof ? '' : 'Detached ADU only');
    note('kitchen', r.fullKitchen ? '' : 'JADUs use an efficiency kitchen');
    note('options', isJadu ? 'A JADU sits inside the main house: no porch or skylights.' : '');

    // Area slider
    const [lo, hi] = t.sqft;
    const floor = minSqftFor(config.type, config.beds, config.baths);
    slider.min = String(lo);
    slider.max = String(hi);
    slider.step = String(SQFT_STEP);
    slider.value = String(config.sqft);
    slider.setAttribute('aria-valuetext', `${config.sqft} square feet`);
    $(root, '[data-cfg-min]')!.textContent = num(lo);
    $(root, '[data-cfg-max]')!.textContent = num(hi);
    const p = (config.sqft - lo) / (hi - lo);
    const f = (floor - lo) / (hi - lo);
    range.classList.toggle('is-instant', instant);
    range.classList.toggle('is-settling', from !== 'slider' && !instant);
    range.style.setProperty('--cfg-p', p.toFixed(4));
    range.style.setProperty('--cfg-f', f.toFixed(4));
    range.toggleAttribute('data-floor', floor > lo);
    if (floor > lo) {
      const byBeds = minSqftFor(config.type, config.beds, 1) === floor;
      const what = byBeds ? plural(config.beds, 'bedroom') : plural(config.baths, 'bathroom');
      note('area', `${what} ${(byBeds ? config.beds : config.baths) === 1 ? 'needs' : 'need'} ${floor}+ sq ft`);
    } else note('area', '');
    if (instant) {
      void range.offsetWidth;
      range.classList.remove('is-instant');
    }

    // Area (readout, chip, summary): follows the finger, counts when a rule moved the value
    sqftTween?.kill();
    if (from === 'slider' || instant || rm || shownSqft === config.sqft) {
      shownSqft = config.sqft;
      paintSqft(config.sqft);
    } else {
      sqftTween = tweenNumber(shownSqft, config.sqft, (v) => {
        shownSqft = v;
        paintSqft(v);
      }, { snap: SQFT_STEP });
    }

    // Spec chip + "Your design": changed words roll, the rest stays put
    const months = timeline(config);
    const words: Record<string, string> = {
      type: t.label,
      beds: bedShort(config.beds),
      baths: bathShort(config.baths),
      months,
    };
    rolls.forEach((el) => roll(el, words[el.dataset.cfgRoll!] ?? '', instant || rm));
    const extras = extrasText(config);
    extrasOuts.forEach((el) => (el.textContent = extras));
    root.dataset.cfgType = config.type;
    announce(`${t.label}, ${config.sqft} square feet, ${bedLong(config.beds)}, ${bathLong(config.baths)}. Typical timeline ${months.replace('–', ' to ')}.`);

    // Indicators (after the checked states changed)
    groups.forEach((g) => placeIndicator(g, instant));
  }

  let liveTimer = 0;
  let firstAnnounce = true;
  function announce(text: string) {
    if (firstAnnounce) {
      firstAnnounce = false; // nothing to announce on load
      return;
    }
    window.clearTimeout(liveTimer);
    liveTimer = window.setTimeout(() => (live.textContent = text), 700);
  }

  /* — Scene: push config at most once per frame — */
  let sceneQueued = false;
  function pushScene() {
    if (!scene || sceneQueued) return;
    sceneQueued = true;
    requestAnimationFrame(() => {
      sceneQueued = false;
      scene?.setConfig(config);
    });
  }

  function update(changed: HTMLInputElement, settle = false) {
    const prevType = config.type;
    let from: 'slider' | 'other' = 'other';
    // Only the field the user touched changes the wish, so a choice a type cannot
    // offer (2 bedrooms in a JADU…) comes back when they return to a type that can.
    switch (changed.name) {
      case 'sqft':
        if (!settle) from = 'slider';
        sqftByType[prevType] = Number(slider.value);
        break;
      case 'beds':
        wish.beds = Number(changed.value) as Beds;
        break;
      case 'baths':
        wish.baths = Number(changed.value) as Baths;
        break;
      case 'finish':
        wish.finish = changed.value as Finish;
        break;
      case 'roof':
        wish.roof = changed.value as Roof;
        break;
      case 'kitchen':
        wish.kitchen = changed.value as Kitchen;
        break;
      case 'laundry':
      case 'porch':
      case 'skylights':
        wish[changed.name] = changed.checked;
        break;
    }
    const type = (checkedValue('type') as AduType) || prevType;
    config = constrain({ ...wish, type, sqft: sqftByType[type] });
    sqftByType[type] = config.sqft;
    render({ from });
    pushScene();
  }

  slider.addEventListener('input', () => update(slider));

  /* — Area slider under a finger: only a horizontal drag (or a tap) changes the value, so
       a vertical swipe that happens to start on the track scrolls the page and nothing else.
       On coarse pointers the CSS takes the native input out of hit-testing; keyboard and
       assistive tech still use it. — */
  let drag: { id: number; x: number; y: number; on: boolean; grab: number } | null = null;
  const THUMB = 14; // thumb radius, px (0.875rem)
  const thumbX = () => {
    const r = range.getBoundingClientRect();
    const lo = Number(slider.min);
    const hi = Number(slider.max);
    return r.left + THUMB + ((config.sqft - lo) / (hi - lo)) * (r.width - THUMB * 2);
  };
  const valueAt = (clientX: number) => {
    const r = range.getBoundingClientRect();
    const lo = Number(slider.min);
    const hi = Number(slider.max);
    const p = Math.min(1, Math.max(0, (clientX - r.left - THUMB) / (r.width - THUMB * 2)));
    return Math.round((lo + p * (hi - lo)) / SQFT_STEP) * SQFT_STEP;
  };
  const setSlider = (v: number, settle: boolean) => {
    if (String(v) === slider.value) return;
    slider.value = String(v);
    update(slider, settle);
  };
  const endDrag = () => {
    drag = null;
    range.classList.remove('is-dragging');
  };
  range.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' || getComputedStyle(slider).pointerEvents !== 'none') return;
    const off = e.clientX - thumbX();
    // Grabbing the thumb keeps it under the finger; anywhere else it comes to the finger.
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, on: false, grab: Math.abs(off) < 30 ? off : 0 };
  });
  range.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x;
    const dy = e.clientY - drag.y;
    if (!drag.on) {
      if (Math.abs(dx) < 6 || Math.abs(dx) < Math.abs(dy)) return;
      drag.on = true;
      range.classList.add('is-dragging');
      try {
        range.setPointerCapture(e.pointerId);
      } catch {
        /* pointer already gone */
      }
    }
    setSlider(valueAt(e.clientX - drag.grab), false);
  });
  range.addEventListener('pointerup', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const tap = !drag.on && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 8;
    endDrag();
    if (tap) setSlider(valueAt(e.clientX), true);
  });
  range.addEventListener('pointercancel', endDrag); // the browser took the gesture: it is a scroll
  form.addEventListener('change', (e) => {
    const t = e.target as HTMLInputElement;
    if (t !== slider && t.tagName === 'INPUT') update(t);
  });
  form.addEventListener('submit', (e) => e.preventDefault());
  // Enter toggles a chip (natively only Space does) and never submits anything.
  form.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    const t = e.target as HTMLInputElement;
    if (t.tagName !== 'INPUT') return;
    e.preventDefault();
    if (t.type === 'checkbox' && !t.disabled) t.click();
  });

  /* — Day / Dusk — */
  // Browsers may restore radio state on reload / back-forward: the DOM follows our state.
  $$<HTMLInputElement>(view, 'input[name="cfg-mode"]').forEach((i) => (i.checked = i.value === mode));
  $$<HTMLInputElement>(view, 'input[name="cfg-mode"]').forEach((i) =>
    i.addEventListener('change', () => {
      if (!i.checked) return;
      mode = i.value as LightMode;
      view.dataset.mode = mode;
      scene?.setMode(mode);
      groups.forEach((g) => placeIndicator(g));
    }),
  );

  /* — First paint — */
  render({ instant: true });
  const ro = new ResizeObserver(() => groups.forEach((g) => placeIndicator(g, true)));
  groups.forEach((g) => ro.observe(g));
  document.fonts?.ready.then(() => groups.forEach((g) => placeIndicator(g, true)));

  /* — Controls fade in once, staggered — */
  const items = $$(root, '[data-cfg-in]');
  if (rm || seen(root)) gsap.set(items, { opacity: 1 });
  else {
    gsap.set(items, { y: 18 });
    ScrollTrigger.create({
      trigger: form,
      start: 'top 92%',
      once: true,
      onEnter: () =>
        gsap.to(items, { opacity: 1, y: 0, duration: DUR.reveal, ease: EASE, stagger: STAGGER, clearProps: 'transform' }),
    });
  }

  /* — 3D scene (lazy) — */
  const hint = () => view.classList.add('is-touched');
  canvas.addEventListener('pointerdown', hint, { passive: true });
  const statusText = $(root, '[data-cfg-status-text]')!;
  const staticFallback = () => {
    view.classList.add('is-static');
    statusText.textContent = '3D preview is not available on this device. Every option still works.';
  };

  // Composition: on phones the spec chip and sheet cap sit over the bottom of the view, so
  // the model rides a little higher; on desktop it sits lower, clear of the nav.
  const hud = $(root, '.cfg-hud')!;
  const chip = $(root, '.cfg-chip')!;
  const sheetCap = $(root, '.cfg-cap')!;
  const split = () => getComputedStyle(sheetCap).display === 'none'; // side-by-side layout (desktop, phone landscape)
  const viewInset = () => {
    if (split()) return { top: parseFloat(getComputedStyle(hud).paddingTop) || 0, bottom: 0 };
    const covered = view.getBoundingClientRect().bottom - chip.getBoundingClientRect().top;
    return { top: 0, bottom: Math.max(0, covered * 0.5) };
  };

  let inView = false;
  let wellInView = false;
  let hintTimer = 0;
  // The rotate hint bows out by itself after a few seconds on screen.
  const armHint = () => {
    window.clearTimeout(hintTimer);
    if (wellInView && view.classList.contains('is-live') && !view.classList.contains('is-touched')) hintTimer = window.setTimeout(hint, 7000);
  };
  new IntersectionObserver(
    ([e]) => {
      inView = e.isIntersecting;
      if (inView) view.classList.add('is-inview');
      scene?.setActive(inView);
      const well = e.intersectionRatio >= 0.6;
      if (well !== wellInView) {
        wellInView = well;
        armHint();
      }
    },
    { threshold: [0.01, 0.6] },
  ).observe(view);

  whenNear(
    root,
    async () => {
      // Never compete with the first paint of the page: wait for load, then start.
      if (document.readyState !== 'complete') await new Promise((r) => window.addEventListener('load', r, { once: true }));
      if (!webglAvailable()) return staticFallback();
      try {
        const { createScene } = await import('./scene');
        // Size the drawing buffer before the scene reads it.
        await nextFrame();
        const api = await createScene(canvas, config, mode, {
          reducedMotion: rm,
          maxDpr: 2,
          onInteract: (active) => active && hint(),
          viewInset,
        });
        scene = api;
        if (import.meta.env.DEV) Object.assign(window, { __cfgScene: api, __gsap: gsap }); // QA hooks (dev only)
        api.resize();
        api.setConfig(config);
        api.setMode(mode);
        api.setActive(inView);
        new ResizeObserver(() => api.resize()).observe(view);
        await nextFrame();
        view.classList.add('is-live');
        armHint();
      } catch (err) {
        console.info('[configurator] 3D scene unavailable, showing the poster.', err);
        staticFallback();
      }
    },
    '75% 0px',
  );

  /* — Snapshot for the lead form (best effort: needs a frame rendered this tick) — */
  function snapshot(): Promise<string | null> {
    if (!scene || !view.classList.contains('is-live')) return Promise.resolve(null);
    return new Promise((resolve) => {
      requestAnimationFrame(() => {
        try {
          const w = 480;
          const h = Math.round((w * canvas.height) / Math.max(1, canvas.width));
          const out = document.createElement('canvas');
          out.width = w;
          out.height = h;
          const ctx = out.getContext('2d', { willReadFrequently: true });
          if (!ctx || !canvas.width) return resolve(null);
          ctx.drawImage(canvas, 0, 0, w, h);
          // A cleared buffer is one flat colour — skip it rather than show an empty frame.
          const probe = ctx.getImageData(0, 0, w, h).data;
          let varied = false;
          for (let i = 4 * 97; i < probe.length; i += 4 * 97) {
            if (probe[i] !== probe[0] || probe[i + 1] !== probe[1] || probe[i + 2] !== probe[2] || probe[i + 3] !== probe[3]) {
              varied = true;
              break;
            }
          }
          if (!varied) return resolve(null);
          // The canvas may be transparent: paint the matching sky underneath.
          const g = ctx.createLinearGradient(0, 0, 0, h);
          if (mode === 'day') [[0, '#b9c6cb'], [0.46, '#dcd9cd'], [0.72, '#efdcbd'], [1, '#d8c7a8']].forEach(([s, c]) => g.addColorStop(s as number, c as string));
          else [[0, '#171b29'], [0.38, '#2b2a41'], [0.64, '#6b4553'], [0.84, '#c9764a'], [1, '#3a2a25']].forEach(([s, c]) => g.addColorStop(s as number, c as string));
          ctx.globalCompositeOperation = 'destination-over';
          ctx.fillStyle = g;
          ctx.fillRect(0, 0, w, h);
          resolve(out.toDataURL('image/jpeg', 0.86));
        } catch {
          resolve(null);
        }
      });
    });
  }

  /* — Lead form: "Get a price for this design" — */
  const lead = $(root, '[data-cfg-lead]');
  const send = $<HTMLButtonElement>(root, '[data-cfg-send]');
  if (lead && send) {
    const dialog = initLeadForm(lead, {
      onOpenChange: (open) => scene?.setActive(!open && inView),
    });
    send.addEventListener('click', async () => {
      const shot = await snapshot();
      dialog.open(send, {
        title: TYPES[config.type].label,
        spec: specText(config),
        extras: extrasText(config),
        months: timeline(config),
        image: shot,
      });
    });
  }
}
