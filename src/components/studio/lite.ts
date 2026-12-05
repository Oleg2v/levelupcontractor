/**
 * "Design your ADU" on the homepage and on the ADU and garage pages: the ADU Studio's short form.
 * It keeps one design (the studio's State) valid with the studio's own rules (./state.ts), draws
 * it with the studio's 3D engine (./scene/core: one building, seen from outside) and sums it up
 * the same way, with only the section's controls: the type, the size, bedrooms, bathrooms, one
 * finish level, the roof, the kitchen, and laundry, porch and skylights. "Open the full ADU
 * studio" takes the design (with the lighting and the camera's angle) to /design-your-adu/,
 * which opens on it.
 *
 * Fetched when the section comes near (data-init="studio-lite"); three.js and the scene follow
 * once the page has loaded and the view is close. Every option works without WebGL (the poster
 * stays). Markup: ../sections/Configurator.astro; styles: ../configurator/configurator.css.
 *
 * No prices: Ray prices the exact design at the free consultation.
 */
import { gsap, ScrollTrigger, EASE, DUR, STAGGER, reducedMotion, seen, tweenNumber } from '../../scripts/motion';
import { whenNear, yieldToMain } from '../../scripts/lazy';
import { initLeadForm } from '../configurator/form';
import { earlyChoices, studioContext, placeIndicators, roll, sizeGesture, touchRange } from '../configurator/widgets';
import { SizeScrub } from './design-motion';
import type { State } from './data';
import { TYPES } from './data';
import { kitchenOf, minArea, solve } from './layout';
import { blocked, change, offLine, offNote, resize, startState } from './state';
import { bathLabel, bedLabel, roomLine, sectionExtras, shortTitle, timeline, typeTitle } from './summary';
import { detailLines, finishLine } from './details';
import { encode } from './codec';
import type { Stage } from './scene/stage';

type Scene = typeof import('./scene/core');
type Rect = { x: number; y: number; w: number; h: number };

/** radio group → the state key it sets */
const KEY: Record<string, string> = { bathsJadu: 'baths' };
const RADIOS = ['type', 'beds', 'baths', 'bathsJadu', 'pkg', 'roof', 'kitchen'] as const;
/** Groups whose options are checked against what fits (each answer lays the rooms out again). */
const CHECKED = ['beds', 'baths', 'bathsJadu', 'kitchen'] as const;
const fmt = (n: number) => n.toLocaleString('en-US');
/** The section's kitchen choice ("Full" is the studio's L-shape, its default). */
const kitchenValue = (s: State) => (kitchenOf(s) === 'kitchenette' ? 'kitchenette' : 'full');
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;
/** The design in a sentence, for the live region. */
const spoken = (s: State) =>
  `${typeTitle(s)}, ${s.sqft} square feet, ${s.beds ? plural(s.beds, 'bedroom') : 'studio'}, ${s.baths ? plural(s.baths, 'bathroom') : 'shared bathroom'}. Typical timeline ${timeline(s).replace('–', ' to ')}.`;

export function initLite(root: HTMLElement) {
  if (root.dataset.cfgReady) return;
  root.dataset.cfgReady = '1';
  const $ = <T extends HTMLElement = HTMLElement>(sel: string) => root.querySelector<T>(sel)!;
  const $$ = <T extends HTMLElement = HTMLElement>(sel: string) => Array.from(root.querySelectorAll<T>(sel));
  const form = $<HTMLFormElement>('[data-cfg-form]');
  const view = $('[data-cfg-view]');
  const canvas = $<HTMLCanvasElement>('[data-cfg-canvas]');
  const showPoster = whenNear(canvas, () => {
    // The same responsive picture renders natively without JavaScript. With JS,
    // keep it outside the preload scanner until this particular viewer is near.
    const source = $('[data-cfg-poster-source]');
    const template = document.createElement('template');
    template.innerHTML = source.textContent || '';
    source.replaceWith(template.content);
  }, '200px 0px');
  const tagsEl = $('[data-cfg-tags]');
  const rangeEl = $('[data-cfg-range]');
  const slider = $<HTMLInputElement>('input[name="sqft"]');
  const live = $('[data-cfg-live]');
  const full = root.querySelector<HTMLAnchorElement>('[data-cfg-full]'); // (absent while the studio page is not built)
  const groups = $$('[data-cfg-group]');
  const rolls = $$('[data-cfg-roll]');
  const inputs = (name: string) => Array.from(root.querySelectorAll<HTMLInputElement>(`input[name="${name}"]`));
  const box = (name: string) => inputs(name)[0];
  const rm = reducedMotion();

  // ---- the design ----
  const s: State = startState(root.dataset.cfgType === 'conversion' ? 'conversion' : 'detached');
  const posterDesign = JSON.stringify(s);
  let dusk = false, turned = false;
  let scene: Scene | null = null, stage: Stage | null = null;
  let shownSqft = s.sqft;
  const scrub = new SizeScrub();
  let sqftTween: gsap.core.Tween | null = null;

  // ---- small helpers ----
  const text = (sel: string, t: string) => { for (const el of $$(sel)) if (el.textContent !== t) el.textContent = t; };
  function note(key: string, msg: string) {
    const el = root.querySelector<HTMLElement>(`[data-cfg-note="${key}"]`);
    if (!el) return;
    if (msg && el.textContent !== msg) el.textContent = msg;
    el.classList.toggle('is-on', !!msg);
  }
  let liveT = 0;
  function announce(msg: string) {
    window.clearTimeout(liveT);
    liveT = window.setTimeout(() => { live.textContent = msg; }, 700);
  }
  const paintSqft = (v: number) => text('[data-cfg-sqft]', fmt(v));

  // ---- the controls, the chip and "Your design" follow the design ----
  function paint({ instant = false, from = 'other' }: { instant?: boolean; from?: 'slider' | 'other' } = {}) {
    const t = TYPES[s.type], jadu = s.type === 'jadu', detached = s.type === 'detached';
    for (const name of RADIOS) {
      const cur = name === 'kitchen' ? kitchenValue(s)
        : name === 'pkg' ? s.fx
        // (a conversion and a JADU keep the roof they are under: it shows, it cannot be changed)
        : name === 'roof' ? (detached ? s.roof : 'gable')
        : String((s as unknown as Record<string, unknown>)[KEY[name] || name]);
      for (const inp of inputs(name)) inp.checked = inp.value === cur;
    }
    for (const inp of inputs('roof')) inp.disabled = !detached;
    note('roof', s.type === 'conversion' ? 'Keeps your garage’s roof' : jadu ? 'Under your house’s roof' : '');
    $('[data-cfg-baths="adu"]').hidden = jadu;
    $('[data-cfg-baths="jadu"]').hidden = !jadu;
    box('laundry').checked = s.laundry !== 'none';
    box('porch').checked = s.opts.porch;
    box('skylights').checked = s.opts.skylights;

    // the size: the slider, its floor (the smallest size that fits the rooms) and the numbers
    const lo = t.min, hi = t.max, floor = minArea(s) || lo;
    slider.min = String(lo);
    slider.max = String(hi);
    slider.value = String(scrub.target ?? s.sqft);
    slider.setAttribute('aria-valuetext', `${s.sqft} square feet`);
    text('[data-cfg-min]', fmt(lo));
    text('[data-cfg-max]', fmt(hi));
    rangeEl.classList.toggle('is-instant', instant);
    rangeEl.classList.toggle('is-settling', from !== 'slider' && !instant);
    rangeEl.style.setProperty('--cfg-p', (((scrub.target ?? s.sqft) - lo) / (hi - lo)).toFixed(4));
    rangeEl.style.setProperty('--cfg-f', ((floor - lo) / (hi - lo)).toFixed(4));
    rangeEl.toggleAttribute('data-floor', floor > lo);
    note('area', floor > lo ? `These rooms need ${fmt(floor)}+ sq ft` : '');
    if (instant) {
      void rangeEl.offsetWidth;
      rangeEl.classList.remove('is-instant');
    }
    // (the numbers follow a finger at once, and count when a rule moved the size)
    sqftTween?.kill();
    if (from === 'slider' || instant || rm || shownSqft === s.sqft) {
      shownSqft = s.sqft;
      paintSqft(s.sqft);
    } else {
      sqftTween = tweenNumber(shownSqft, s.sqft, (v) => { shownSqft = v; paintSqft(v); }, { snap: 10 });
    }

    // changed words roll, the rest stays put
    const words: Record<string, string> = { chip: shortTitle(s), type: typeTitle(s), beds: bedLabel(s.beds), baths: bathLabel(s.baths, s.type), months: timeline(s) };
    for (const el of rolls) roll(el, words[el.dataset.cfgRoll!] ?? '', instant || rm);
    // (a JADU sharing the house's bath has the longest spec: on phones it takes two lines)
    root.querySelector('.cfg-chip')?.toggleAttribute('data-long', words.baths.length > 8);
    text('[data-cfg-extras]', sectionExtras(s));
    root.dataset.cfgType = s.type;
    avoidCache = null;
    syncLink();
  }

  /**
   * Which options still fit, after the model is on screen. An option that does not fit is
   * switched off with the reason. An activation during the check validates that choice below.
   */
  let checkRun = 0;
  let validatedRun = -1;
  async function checkOptions() {
    const run = ++checkRun;
    await yieldToMain();
    if (run !== checkRun) return;
    for (const name of CHECKED) {
      const list = inputs(name);
      if (list[0].closest<HTMLElement>('[hidden]')) continue;
      const offs: [unknown, string][] = [];
      for (const inp of list) {
        const v = name === 'kitchen' ? (inp.value === 'full' ? 'l' : 'kitchenette') : Number(inp.value);
        const why = inp.checked ? '' : blocked(KEY[name] || name, v, s);
        const as = name === 'kitchen' ? inp.value : v; // (the section's kitchens are "Kitchenette" and "Full")
        inp.disabled = !!why;
        inp.closest('label')!.title = why && offLine(name, [as], why);
        if (why) offs.push([as, why]);
      }
      note(KEY[name] || name, offNote(name, offs));
    }
    const laundry = box('laundry');
    const why = laundry.checked ? '' : blocked('laundry', 'closet', s);
    laundry.disabled = !!why;
    laundry.closest('label')!.title = why;
    validatedRun = run;
  }

  // ---- one change: the words at once, the model in the next frame ----
  let raf = 0, check = false;
  function update(from: 'slider' | 'other' = 'other') {
    if (from !== 'slider') scrub.clear();
    paint({ from });
    if (from !== 'slider') { checkRun++; check = true; }
    if (!raf) raf = requestAnimationFrame(flush);
  }
  function flush(now: number) {
    raf = 0;
    const area = scrub.sample(now, rm);
    build(area, now);
    if (area !== null) {
      if (area !== scrub.target) { raf = requestAnimationFrame(flush); return; }
      if (sizing()) return;
      scrub.clear();
    }
    placeIndicators(groups);
    if (check) { check = false; void checkOptions(); }
  }
  function build(area: number | null = null, frameTime?: number) {
    if (!stage || !scene) return;
    const design = area === null ? s : { ...s, sqft: area };
    const sol = solve(design), sc = scene;
    stage.build(design, (b) => sc.buildSingle(b, design, sol, 'outside', 0, null), { direct: area !== null, frameTime });
  }
  function set(key: string, v: unknown) {
    const msg = change(s, key, v);
    update();
    announce(msg || spoken(s));
  }

  form.addEventListener('submit', (e) => e.preventDefault());
  form.addEventListener('change', (e) => {
    const t = e.target as HTMLInputElement;
    const name = t.name;
    if (!name || name === 'sqft') return;
    if (validatedRun !== checkRun && (CHECKED.some(group => group === name) || (name === 'laundry' && t.checked))) {
      const key = KEY[name] || name;
      const value = name === 'laundry' ? 'closet' : name === 'kitchen' ? (t.value === 'full' ? 'l' : 'kitchenette') : Number(t.value);
      const why = blocked(key, value, s);
      if (why) {
        const current = name === 'kitchen' ? kitchenValue(s) : String((s as unknown as Record<string, unknown>)[key]);
        for (const input of inputs(name)) input.checked = name === 'laundry' ? s.laundry !== 'none' : input.value === current;
        const message = offLine(name, [name === 'kitchen' ? t.value : value], why);
        t.disabled = true;
        t.closest('label')!.title = message;
        note(key, message);
        announce(message);
        return;
      }
    }
    if (name === 'porch' || name === 'skylights') {
      s.opts[name] = t.checked;
      update();
      announce(`${t.checked ? 'Added' : 'Removed'} ${name === 'porch' ? 'the covered porch' : 'skylights'}`);
    } else if (name === 'laundry') set('laundry', t.checked ? 'closet' : 'none');
    else if (name === 'kitchen') set('kitchen', t.value === 'full' ? 'l' : 'kitchenette');
    else if (name === 'beds' || name === 'baths' || name === 'bathsJadu') set(KEY[name] || name, Number(t.value));
    else if (name === 'type' || name === 'pkg' || name === 'roof') set(name, t.value);
  });
  // Enter toggles a chip (natively only Space does) and never submits anything.
  form.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    const t = e.target as HTMLInputElement;
    if (t.tagName !== 'INPUT') return;
    e.preventDefault();
    if (t.type === 'checkbox' && !t.disabled) t.click();
  });

  // Size: the numbers follow every move; the model follows once per frame.
  let sizeT = 0;
  const sizing = sizeGesture(rangeEl, slider, () => {
    if (scrub.target === null) return;
    scrub.aim(s.sqft, s.sqft);
    check = true;
    update('slider');
  });
  const onSize = (raw: number, settle = false) => {
    const previousSqft = s.sqft;
    resize(s, raw);
    if (sizing()) scrub.aim(Math.max(minArea(s) || TYPES[s.type].min, Math.min(TYPES[s.type].max, raw)), previousSqft);
    else scrub.clear();
    update(settle ? 'other' : 'slider');
    window.clearTimeout(sizeT);
    sizeT = window.setTimeout(() => announce(`${s.sqft} square feet`), 500);
  };
  slider.addEventListener('input', () => onSize(Number(slider.value)));
  touchRange(rangeEl, slider, (v, settle) => onSize(v, settle));

  // ---- day / dusk ----
  function setMode(d: boolean) {
    dusk = d;
    view.dataset.mode = d ? 'dusk' : 'day';
    for (const inp of inputs('cfg-mode')) inp.checked = (inp.value === 'dusk') === d;
    stage?.setMode(d ? 'dusk' : 'day');
    placeIndicators(groups);
    syncLink();
  }
  view.addEventListener('change', (e) => {
    const t = e.target as HTMLInputElement;
    if (t.name === 'cfg-mode' && t.checked) setMode(t.value === 'dusk');
  });

  // ---- "Open the full ADU studio": the design, the lighting and (once turned) the angle ----
  const studioPath = (full?.getAttribute('href') || '/design-your-adu/').split('?')[0];
  const studioQuery = () => encode(s, { dusk, angle: turned && stage ? stage.angle : undefined });
  function syncLink() {
    if (!full) return;
    const q = studioQuery();
    full.href = `${studioPath}${q ? `?${q}` : ''}`;
  }
  // (the camera turns without a repaint: the angle is read when the link is about to be used)
  for (const ev of ['pointerdown', 'focus', 'mouseenter']) full?.addEventListener(ev, syncLink);

  // ---- the rotate hint, the labels' no-go areas ----
  const touched = () => { view.classList.add('is-touched'); avoidCache = null; };
  canvas.addEventListener('pointerdown', touched, { passive: true });
  let wellInView = false, hintT = 0;
  // (it bows out by itself after a few seconds on screen)
  const armHint = () => {
    window.clearTimeout(hintT);
    if (wellInView && view.classList.contains('is-live') && !view.classList.contains('is-touched')) hintT = window.setTimeout(touched, 7000);
  };
  new IntersectionObserver(
    ([e]) => {
      if (e.isIntersecting) view.classList.add('is-inview');
      const well = e.intersectionRatio >= 0.6;
      if (well !== wellInView) { wellInView = well; armHint(); }
    },
    { threshold: [0.01, 0.6] },
  ).observe(view);

  // Labels over the model keep clear of what is drawn over the view.
  let avoidCache: Rect[] | null = null;
  function avoid(): Rect[] {
    if (avoidCache) return avoidCache;
    const o = tagsEl.getBoundingClientRect();
    avoidCache = $$(`.cfg-chip, .cfg-mode${view.classList.contains('is-touched') ? '' : ', .cfg-hint'}`)
      .map((el) => el.getBoundingClientRect())
      .filter((r) => r.width > 0)
      .map((r) => ({ x: r.left - o.left - 4, y: r.top - o.top - 4, w: r.width + 8, h: r.height + 8 }));
    return avoidCache;
  }
  new ResizeObserver(() => { avoidCache = null; placeIndicators(groups, true); }).observe(view);

  // ---- the controls fade in once, staggered (only when they are still below the screen) ----
  const items = $$('[data-cfg-in]');
  if (!rm && !seen(root) && form.getBoundingClientRect().top > window.innerHeight) {
    gsap.set(items, { opacity: 0, y: 18 });
    ScrollTrigger.create({
      trigger: form,
      start: 'top 92%',
      once: true,
      onEnter: () => gsap.to(items, { opacity: 1, y: 0, duration: DUR.reveal, ease: EASE, stagger: STAGGER, clearProps: 'opacity,transform' }),
    });
  }

  // ---- the lead form: "Get a price for this design" ----
  // DEMO: nothing is sent (see ../configurator/form.ts): `deliver` is where the lead will go, and
  // until it is connected it answers true without sending anything. A delivered lead is handed
  // to the page as an `adu:lead` event, as the full studio does.
  let deliver = (_lead: Record<string, unknown>): Promise<boolean> => Promise.resolve(true);
  const leadEl = root.querySelector<HTMLElement>('[data-cfg-lead]');
  const send = $<HTMLAnchorElement>('[data-cfg-send]');
  if (leadEl) {
    const lead = initLeadForm(leadEl, {
      onSubmit: async (f) => {
        const q = studioQuery();
        const detail = {
          ...f,
          lead_source: 'Website - ADU configurator',
          project_type: typeTitle(s),
          sqft: s.sqft, bedrooms: s.beds, bathrooms: s.baths,
          finish_level: finishLine(s),
          timeline: timeline(s),
          lot_size: '',
          units: 1,
          design_summary: [`${typeTitle(s)}: ${roomLine(s)}`, ...detailLines(s, solve(s), null).map(([k, v]) => `${k}: ${v}`), `Typical timeline: ${timeline(s)}`].join('\n'),
          design_link: `${location.origin}${studioPath}${q ? `?${q}` : ''}`,
          page: location.pathname,
        };
        const sent = await deliver(detail);
        if (sent) window.dispatchEvent(new CustomEvent('adu:lead', { detail }));
        return sent;
      },
    });
    send.addEventListener('click', (e) => {
      e.preventDefault();
      lead.open(send, { title: typeTitle(s), spec: roomLine(s), extras: sectionExtras(s), months: timeline(s), image: (stage && view.classList.contains('is-live') && stage.snapshot()) || null });
    });
  }

  // ---- the 3D model: fetched once the page has loaded and the view is close ----
  const statusText = $('[data-cfg-status-text]');
  const no3d = () => {
    view.classList.add('is-static');
    statusText.textContent = '3D preview is not available on this device. Every option still works.';
  };
  whenNear(
    canvas,
    async () => {
      showPoster();
      // never compete with the page's own loading
      if (document.readyState !== 'complete') await new Promise((r) => window.addEventListener('load', r, { once: true }));
      const gl = studioContext(canvas);
      if (!gl) return no3d();
      try {
        scene = await import('./scene/core');
        await yieldToMain();
        stage = new scene.Stage({
          canvas, poster: $('.cfg-poster__image'), labels: tagsEl, state: s, mode: dusk ? 'dusk' : 'day', reducedMotion: rm, ...gl, avoid,
          posterMatchesDesign: () => !dusk && JSON.stringify(s) === posterDesign,
          onContextLost: () => { view.classList.add('is-context-lost'); view.classList.remove('is-live'); },
          onReady: () => { view.classList.add('is-live'); view.classList.remove('is-context-lost'); armHint(); },
          onInteract: () => { turned = true; touched(); },
        });
        await yieldToMain();
        build();
      } catch (err) {
        console.warn('[studio-lite] 3D unavailable', err);
        stage = null;
        no3d();
      }
    },
    '0px',
  );

  // ---- start ----
  const replayEarly = earlyChoices(root);
  form.setAttribute('autocomplete', 'off');
  paint({ instant: true });
  setMode(false);
  placeIndicators(groups, true);
  const ro = new ResizeObserver(() => placeIndicators(groups, true));
  groups.forEach((g) => ro.observe(g));
  document.fonts?.ready.then(() => placeIndicators(groups, true));
  void checkOptions();
  replayEarly();

  if (/[?&]studio-debug\b/.test(location.search)) {
    (window as unknown as Record<string, unknown>).__aduLite = {
      state: s, set, setMode, get stage() { return stage; }, get link() { syncLink(); return full?.href; },
      set deliver(fn: typeof deliver) { deliver = fn; },
    };
  }
}
