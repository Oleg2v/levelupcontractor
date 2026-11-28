/**
 * Configurator UI: reads the native inputs, keeps the config inside the type's rules
 * (pricing.constrain), renders price / notes / indicators, and drives the lazy 3D
 * scene through the SceneApi contract. The estimate works with or without WebGL.
 */
import { gsap, ScrollTrigger, EASE, DUR, STAGGER, reducedMotion, tweenNumber } from '../../scripts/motion';
import { whenNear } from '../../scripts/lazy';
import { TYPES, SQFT_STEP, rules, constrain, estimate, defaults, describe, formatK, minSqftFor } from './pricing';
import type { AduConfig, AduType, Beds, Baths, Finish, Kitchen, LightMode, Roof, SceneApi } from './types';
import { initLeadForm } from './form';

const $ = <T extends Element = HTMLElement>(root: ParentNode, sel: string) => root.querySelector<T>(sel);
const $$ = <T extends Element = HTMLElement>(root: ParentNode, sel: string) => Array.from(root.querySelectorAll<T>(sel));
const nextFrame = () => new Promise<void>((r) => requestAnimationFrame(() => r()));

/* ---------- Odometer: one rolling column per digit ---------- */

let digitWidths: number[] | null = null;
function measureDigits(ref: HTMLElement): number[] | null {
  const probe = document.createElement('span');
  probe.style.cssText = 'position:absolute;visibility:hidden;white-space:nowrap;font-size:100px;line-height:1;letter-spacing:0';
  ref.appendChild(probe);
  const widths: number[] = [];
  for (let d = 0; d < 10; d++) {
    probe.textContent = String(d);
    widths.push(probe.getBoundingClientRect().width / 100);
  }
  probe.remove();
  return widths.every((w) => w > 0) ? widths : null;
}

interface Odo {
  set(thousands: number, instant?: boolean): void;
  refresh(): void;
}
function createOdo(el: HTMLElement, digits = 3): Odo {
  el.textContent = '';
  el.classList.add('cfg-odo');
  el.append('$');
  const cols: HTMLElement[] = [];
  for (let i = 0; i < digits; i++) {
    const col = document.createElement('span');
    col.className = 'cfg-odo__col';
    const strip = document.createElement('span');
    strip.className = 'cfg-odo__strip';
    for (let d = 0; d < 10; d++) {
      const s = document.createElement('span');
      s.textContent = String(d);
      strip.appendChild(s);
    }
    col.appendChild(strip);
    el.appendChild(col);
    cols.push(col);
  }
  el.append('k');
  let current = 0;
  const apply = () => {
    const str = String(current).padStart(digits, '0');
    cols.forEach((col, i) => {
      const d = Number(str[i]);
      col.style.setProperty('--d', String(d));
      if (digitWidths) col.style.setProperty('--w', `${digitWidths[d].toFixed(4)}em`);
    });
  };
  return {
    set(thousands, instant = false) {
      current = thousands;
      if (instant) {
        el.classList.add('is-instant');
        apply();
        void el.offsetWidth;
        el.classList.remove('is-instant');
      } else apply();
    },
    refresh: apply,
  };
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

const monthsText = (lo: number, hi: number) => (lo === hi ? `${lo} months` : `${lo}–${hi} months`);
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;

/* ---------- Init ---------- */

export function initConfigurator(root: HTMLElement) {
  if (root.dataset.cfgReady) return;
  root.dataset.cfgReady = '1';

  const form = $<HTMLFormElement>(root, '[data-cfg-form]')!;
  const view = $(root, '[data-cfg-view]')!;
  const canvas = $<HTMLCanvasElement>(root, '[data-cfg-canvas]')!;
  const range = $(root, '[data-cfg-range]')!;
  const slider = $<HTMLInputElement>(range, 'input')!;
  const sqftOut = $(root, '[data-cfg-sqft]')!;
  const live = $(root, '[data-cfg-live]')!;
  const groups = $$(root, '[data-cfg-group]');
  const notes = Object.fromEntries($$(root, '[data-cfg-note]').map((n) => [n.dataset.cfgNote!, n])) as Record<string, HTMLElement>;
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

  /* — Odometers — */
  const odos = {
    low: $$(root, '[data-cfg-odo="low"]').map((el) => createOdo(el)),
    high: $$(root, '[data-cfg-odo="high"]').map((el) => createOdo(el)),
  };
  const allOdos = [...odos.low, ...odos.high];
  const priceRef = $(root, '.cfg-total__price')!;
  const applyDigitWidths = () => {
    digitWidths = measureDigits(priceRef);
    allOdos.forEach((o) => o.refresh());
  };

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
    $(root, '[data-cfg-min]')!.textContent = String(lo);
    $(root, '[data-cfg-max]')!.textContent = hi.toLocaleString('en-US');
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

    // Readout: follows the finger directly, counts when a rule moved the value
    sqftTween?.kill();
    if (from === 'slider' || instant || rm || shownSqft === config.sqft) {
      shownSqft = config.sqft;
      sqftOut.textContent = String(config.sqft);
    } else {
      sqftTween = tweenNumber(shownSqft, config.sqft, (v) => {
        shownSqft = v;
        sqftOut.textContent = String(v);
      }, { snap: SQFT_STEP });
    }

    // Estimate
    const est = estimate(config);
    odos.low.forEach((o) => o.set(est.low / 1000, instant));
    odos.high.forEach((o) => o.set(est.high / 1000, instant));
    const months = monthsText(est.monthsLow, est.monthsHigh);
    $$(root, '[data-cfg-months]').forEach((el) => (el.textContent = months));
    $(root, '[data-cfg-price-text]')!.textContent = `${formatK(est.low)} to ${formatK(est.high)}`;
    const summary = describe(config);
    $(root, '[data-cfg-summary]')!.textContent = summary;
    $(root, '[data-cfg-spec]')!.textContent = summary.split(', ').join('  ·  ');
    root.dataset.cfgType = config.type;
    announce(`Estimate ${formatK(est.low)} to ${formatK(est.high)}, ${months.replace('–', ' to ')}.`);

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
  document.fonts?.ready.then(() => {
    applyDigitWidths();
    groups.forEach((g) => placeIndicator(g, true));
  });

  /* — Controls fade in once, staggered — */
  const items = $$(root, '[data-cfg-in]');
  if (rm) gsap.set(items, { opacity: 1 });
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
    statusText.textContent = '3D preview is not available on this device. Your estimate still works.';
  };

  // Composition: on phones the price chip and sheet cap sit over the bottom of the view, so
  // the model rides a little higher; on desktop it sits lower, clear of the nav and spec line.
  const hud = $(root, '.cfg-hud')!;
  const chip = $(root, '.cfg-chip')!;
  const cap = $(root, '.cfg-cap')!;
  const split = () => getComputedStyle(cap).display === 'none'; // side-by-side layout (desktop, phone landscape)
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

  /* — Lead form — */
  const lead = $(root, '[data-cfg-lead]');
  const send = $<HTMLButtonElement>(root, '[data-cfg-send]');
  if (lead && send) {
    const dialog = initLeadForm(lead, {
      onOpenChange: (open) => scene?.setActive(!open && inView),
    });
    send.addEventListener('click', async () => {
      const est = estimate(config);
      const shot = await snapshot();
      dialog.open(send, {
        description: describe(config),
        price: `${formatK(est.low)} – ${formatK(est.high)}`,
        months: monthsText(est.monthsLow, est.monthsHigh),
        image: shot,
      });
    });
  }
}
