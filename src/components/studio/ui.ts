/**
 * ADU Studio: the page's controller. It reads the server-rendered panel (real inputs), keeps one
 * design (State) valid, and shows it three ways: the 3D model from outside, cut open from inside
 * and as a floor plan. three.js and the scene are fetched after the page is up; until then the
 * rendered picture stays, and the floor plan and the summary already work.
 *
 * One change does one pass: the cheap parts (checked inputs, labels, the summary) at once, the
 * model in the next frame (a dragged slider rebuilds once per frame, however many events
 * arrive), and the "which options still fit" check off the rendering thread.
 */
import { idle, whenNear, yieldToMain } from '../../scripts/lazy';
import { reducedMotion } from '../../scripts/motion';
import { initLeadForm } from '../configurator/form';
import { earlyChoices, studioContext, placeIndicators, sizeGesture, touchRange } from '../configurator/widgets';
import { AREAS, LOT_RANGE, PACKAGES, TYPES, defaultState, type Area, type Extra, type State } from './data';
import { CHOICES, SPECS } from './options';
import { OptionChecker, type Choice } from './option-checker';
import { LEGAL_NOTES, RULES } from './rules';
import { kitchenOf, minArea, reuseFitEstimates, solve, type Solution } from './layout';
import { levelsFor, type Level } from './openings';
import { projectFor, type Project } from './site';
import { SizeScrub } from './design-motion';
import { LAYOUT_KEYS, SITE_KEYS, blocked, change, offLine, offNote, resize } from './state';
import { maxHome, sb9Rules } from './sb9';
import { roomLine, timeline, typeTitle } from './summary';
import { detailLines, extraLabel, finishLine, specLine } from './details';
import { decode, encode } from './codec';
import { fieldLabels, fieldShown, fitLine, sectionShown, sectionTitles, type FieldId, type SectionId } from './panel';
import { esc, planSVG, sitePlanSVG, type Fit } from './plan';
import { morphPlan, planTiming } from './plan-motion';
import type { Stage } from './scene/stage';
import { bindCameraInput, type CameraControls } from './camera-input';
import { sendDesignLead } from '../../scripts/lead';

type Scene = typeof import('./scene/full');
type View = 'out' | 'in' | 'plan';

const NUM = new Set(['stories', 'beds', 'baths', 'split', 'sbAdu']);
/** radio group → the state key it sets */
const KEY: Record<string, string> = { bathsJadu: 'baths' };
const RADIOS = ['type', 'stories', 'split', 'lot1', 'lot2', 'sbAdu', 'beds', 'baths', 'bathsJadu', 'bedSize', 'adu2', 'kitchen', 'bathStyle', 'laundry', 'roof'] as const;
const NO_3D = 'This browser can’t show the 3D model, so here is the floor plan.';
const fmt = (n: number) => n.toLocaleString('en-US');

export function initStudio(root: HTMLElement) {
  const $ = <T extends HTMLElement = HTMLElement>(sel: string) => root.querySelector<T>(sel)!;
  const $$ = <T extends HTMLElement = HTMLElement>(sel: string) => Array.from(root.querySelectorAll<T>(sel));
  const form = $<HTMLFormElement>('[data-st-form]');
  const stageEl = $('[data-st-stage]');
  const canvas = $<HTMLCanvasElement>('[data-st-canvas]');
  const tagsEl = $('[data-st-tags]');
  const planEl = $('[data-st-plan]');
  const levelsEl = $('[data-st-levels]');
  const live = $('[data-st-live]');
  const range = $<HTMLInputElement>('#st-sqft');
  const rangeEl = $('[data-st-range="sqft"]');
  const lotRange = $<HTMLInputElement>('#st-lot');
  const lotEl = $('[data-st-range="lot"]');
  const prepareRange = () => { if (view !== 'plan') stage?.prepareRange(); };
  for (const el of [rangeEl, lotEl]) {
    for (const event of ['pointerenter', 'focusin', 'pointerdown']) el.addEventListener(event, prepareRange, { passive: true });
  }
  const groups = $$('[data-st-group]');
  const fields = new Map($$('[data-st-field]').map((el) => [el.dataset.stField!, el]));
  const inputs = (name: string) => Array.from(form.querySelectorAll<HTMLInputElement>(`input[name="${name}"]`));
  const replayEarly = earlyChoices(root);

  // ---- the design ----
  // Astro already solved the initial design. Shared designs use the same exact cache keys.
  if (root.dataset.stFit) reuseFitEstimates(JSON.parse(root.dataset.stFit));
  const link = decode(location.search);
  const s: State = link.found ? link.state : defaultState();
  const posterDesign = JSON.stringify(defaultState());
  let view: View = link.found && link.view.view ? link.view.view : 'out';
  let dusk = !!(link.found && link.view.dusk);
  let level: number | null = null, mlevel = 0;
  let planChoice: { unit: string; floor: number } | null = null;
  let sol: Solution | null = null, levels: Level[] = [], P: Project | null = null;
  let scene: Scene | null = null, stage: Stage | null = null;
  let models: InstanceType<Scene['ModelClient']> | null = null;
  let requested = 0, pendingPlanExit = false, reachedStage = false, sceneStarted = false;
  // Keep shareable values on each input's legal step and draw the in-between sizes on RAF.
  const scrub = new SizeScrub();
  let scrubKey: 'sqft' | 'lot' = 'sqft';
  let lotOrigin: State | null = null;
  let is3d = true, turned = false;
  // A visitor can grab the poster before the worker returns the first house. Keep only the
  // requested pose through that interval, including a reset or a drag that crosses handoff.
  let pendingCamera: { theta: number; phi: number; zoom: number; reset: boolean } | null = null;
  const pendingPose = () => pendingCamera ??= { theta: 0, phi: 0, zoom: 1, reset: false };
  const cameraInput: CameraControls = {
    rotateBy(theta, phi = 0) {
      if (view === 'plan') return;
      if (stage) { stage.rotateBy(theta, phi); return; }
      const pose = pendingPose();
      pose.theta += theta;
      pose.phi = Math.max(-1.27, Math.min(1.27, pose.phi + phi));
    },
    zoomBy(factor) {
      if (view === 'plan') return;
      if (stage) { stage.zoomBy(factor); return; }
      const pose = pendingPose();
      pose.zoom = Math.max(.45, Math.min(1.8, pose.zoom * factor));
    },
    resetView() {
      if (view === 'plan') return;
      if (stage) stage.resetView();
      else pendingCamera = { theta: 0, phi: 0, zoom: 1, reset: true };
    },
  };
  const orbitStart = document.createElement('div');
  orbitStart.className = 'st-orbit-start';
  orbitStart.tabIndex = 0;
  orbitStart.setAttribute('role', 'img');
  orbitStart.setAttribute('aria-label', canvas.getAttribute('aria-label') || 'Rotate or zoom the model');
  canvas.after(orbitStart);
  const unbindStartupCamera = bindCameraInput(orbitStart, cameraInput);
  // (a link may carry rooms that no longer fit: settle it the way a change would)
  let firstNote = link.found ? change(s, 'sqft', s.sqft, sb9Rules) : '';

  function compute(design = s) {
    P = projectFor(design);
    if (P) {
      sol = null;
      levels = [];
      if (planChoice) {
        const unit = P.units.find(u => u.key === planChoice!.unit);
        planChoice = unit ? { unit: unit.key, floor: Math.min(planChoice.floor, unit.levels.length - 1) } : null;
      }
      mlevel = Math.min(mlevel, Math.max(0, ...P.units.map(u => u.levels.length - 1)));
      return;
    }
    sol = solve(design);
    levels = levelsFor(design, sol);
    if (level === null || !levels[level]) level = levels.findIndex((l) => l.kind === 'adu');
  }

  // ---- small helpers ----
  function note(key: string, msg: string) {
    const el = root.querySelector<HTMLElement>(`[data-st-note="${key}"]`);
    if (el && el.textContent !== msg) { el.textContent = msg; holdRow(); }
  }
  // The row just tapped stays under the finger while notes above it come and go (for a moment
  // after the change: the option checks run in idle slices).
  let anchor: { el: Element; y: number; until: number } | null = null;
  for (const ev of ['wheel', 'touchmove', 'keydown']) window.addEventListener(ev, () => { anchor = null; }, { passive: true });
  function holdRow() {
    if (!anchor) return;
    if (performance.now() > anchor.until) { anchor = null; return; }
    const r = anchor.el.getBoundingClientRect(), dy = r.top - anchor.y;
    if (!r.height || Math.abs(dy) <= 1) return;
    const lenis = (window as unknown as { __lenis?: { scroll: number; scrollTo: (y: number, o: object) => void } }).__lenis;
    if (lenis) lenis.scrollTo(lenis.scroll + dy, { immediate: true, force: true });
    else window.scrollBy(0, dy);
  }
  let liveT = 0;
  function announce(msg: string) {
    if (!msg) return;
    window.clearTimeout(liveT);
    liveT = window.setTimeout(() => { live.textContent = msg; }, 120);
  }
  const text = (sel: string, t: string) => { for (const el of $$(sel)) if (el.textContent !== t) el.textContent = t; };

  // ---- one change ----
  function set(key: string, v: unknown) {
    const type = s.type;
    const msg = change(s, key, v, sb9Rules);
    if (s.type !== type) { level = null; mlevel = 0; planChoice = null; }
    note('sqft', msg);
    update(key === 'ff' ? 'finish' : 'all');
    announce(msg || (key === 'type' || key === 'beds' || key === 'baths' ? `${typeTitle(s)}, ${specLine(s, P)}` : key === 'pkg' ? `${PACKAGES[s.fx].label} finishes` : ''));
  }

  let raf = 0, need: 'none' | 'finish' | 'all' = 'none', checkRun = 0, urlT = 0;
  function update(what: 'finish' | 'all' = 'all', lightPanel = false) {
    if (scrub.target !== null) what = 'all';
    if (what === 'all') models?.invalidate();
    scrub.clear();
    lotOrigin = null;
    checkRun++;
    compute();
    refreshPanel(lightPanel);
    refreshSummary();
    if (what === 'all' || need === 'none') need = what;
    if (!raf) raf = requestAnimationFrame(flush);
    window.clearTimeout(urlT);
    urlT = window.setTimeout(syncUrl, 400);
  }
  function flush(now: number) {
    raf = 0;
    const what = need;
    need = 'none';
    const area = scrub.sample(now, reducedMotion());
    let design = area === null || area === s[scrubKey] ? s : { ...s, [scrubKey]: area };
    if (area !== null) {
      compute(design);
      if (design !== s && s.type === 'sb9' && P && !P.ok) { design = s; compute(s); }
      if (scrubKey === 'lot') refreshLot();
      else refreshRange();
      refreshSummary();
    }
    if (view === 'plan') renderPlan(area === null);
    else if (models) {
      if (what === 'finish' && stage) stage.setFinish(s);
      else build(design, area === null ? undefined : now);
    }
    if (area !== null) {
      if (area !== scrub.target) { raf = requestAnimationFrame(flush); return; }
      if (scrubKey === 'lot' ? lotSizing() : sizing()) return;
      scrub.clear();
      if (scrubKey === 'lot') refreshPanel(false);
    }
    refreshViewer();
    placeIndicators(groups);
    if (!sizing() && !lotSizing()) checkOptions();
  }
  function build(design = s, frameTime?: number) {
    if (!models) return;
    const v = view === 'in' ? 'inside' : 'outside';
    const requestedAt = performance.now();
    const houseOnly = !stage && !P && v === 'outside';
    requested++;
    const selected = { ...design, opts: { ...design.opts } };
    const covered = shownPlan && !planFade && !planEl.hidden;
    if (covered) pendingPlanExit = true;
    models.request({ design: selected, project: P, solution: sol, view: v, level: P ? mlevel : level || 0,
      hidePropFallbacks: stage?.hasGarden ?? false, houseOnly }, (model) => {
      if (view === 'plan') return;
      // Acquire the drawing surface only when there is a selected house to put on it.
      if (!stage) stage = createStage();
      if (!stage) { no3d(); return; }
      selected.ff = s.ff;
      const posterCoversModel = !stageEl.classList.contains('is-live');
      stage.build(selected, model, { direct: frameTime !== undefined, requestedAt, covered: covered || posterCoversModel, houseOnly });
      if (pendingCamera) {
        const { theta, phi, zoom, reset } = pendingCamera;
        pendingCamera = null;
        if (reset) stage.resetView();
        if (theta || phi) stage.rotateBy(theta, phi);
        if (zoom !== 1) stage.zoomBy(zoom);
      }
      if (pendingPlanExit) { pendingPlanExit = false; refreshViewer(); }
    }, (error) => {
      console.warn('[studio] Model unavailable', error);
      no3d();
    }, frameTime !== undefined);
  }

  // ---- panel ----
  function refreshPanel(light: boolean) {
    refreshRange();
    if (light) return;
    const titles = sectionTitles(s), labels = fieldLabels(s), shown = fieldShown(s);
    for (const el of $$('[data-st-sec]')) {
      const id = el.dataset.stSec as SectionId;
      el.hidden = !sectionShown(id, s);
      text(`[data-st-sec-title="${id}"]`, titles[id]);
    }
    for (const [id, el] of fields) {
      if (id in shown) el.hidden = !shown[id as FieldId];
      if (id in labels) text(`[data-st-label="${id}"]`, labels[id as FieldId]);
    }
    for (const name of RADIOS) {
      const cur = String(name === 'kitchen' ? kitchenOf(s) : (s as unknown as Record<string, unknown>)[KEY[name] || name]);
      for (const inp of inputs(name)) inp.checked = inp.value === cur;
    }
    const primary = inputs('primary')[0];
    primary.checked = s.primary;
    const same = s.pkg !== 'custom';
    for (const inp of inputs('pkg')) inp.checked = same && inp.value === s.fx;
    note('pkg', same ? '' : 'Custom mix: you picked different levels by area below.');
    for (const a of AREAS) {
      for (const inp of inputs(a)) inp.checked = inp.value === s[a];
      const list = $(`[data-st-incl="${a}"]`), html = SPECS[a][s[a]].map((x) => `<li>${esc(x)}</li>`).join('');
      if (list.dataset.level !== s[a]) { list.innerHTML = html; list.dataset.level = s[a]; }
    }
    for (const o of CHOICES.extras) {
      inputs(`opt-${o.v}`)[0].checked = s.opts[o.v as Extra];
      text(`[data-st-chip="${o.v}"]`, extraLabel(o.v as Extra, s));
    }
    text('[data-st-rules-title]', `What the rules allow: ${TYPES[s.type].short}`);
    const rules = $('[data-st-rules-list]');
    if (rules.dataset.type !== s.type) { rules.innerHTML = RULES[s.type].map((r) => `<li>${esc(r)}</li>`).join(''); rules.dataset.type = s.type; }
    refreshLot();
  }
  function refreshLot() {
    const thumb = scrubKey === 'lot' ? scrub.target ?? s.lot : s.lot;
    lotRange.value = String(thumb);
    lotRange.setAttribute('aria-valuetext', `${fmt(s.lot)} square feet`);
    lotEl.style.setProperty('--cfg-p', String((thumb - LOT_RANGE.min) / (LOT_RANGE.max - LOT_RANGE.min)));
    text('[data-st-lot-out]', fmt(s.lot));
    text('[data-st-lot-line]', P && P.lots ? `A sample lot, about ${Math.round(P.lot.W)}′ × ${Math.round(P.lot.D)}′. Lot 1: ${fmt(P.lots[0].area)} sq ft · Lot 2: ${fmt(P.lots[1].area)} sq ft. ${P.count} homes in total.` : '');
  }

  function refreshRange() {
    const t = TYPES[s.type];
    const thumb = scrubKey === 'sqft' ? scrub.target ?? s.sqft : s.sqft;
    range.min = String(t.min); range.max = String(t.max); range.value = String(thumb);
    const m = minArea(s) || t.min;
    const mx = s.type === 'sb9' ? maxHome(s) || t.max : t.max;
    const span = t.max - t.min;
    rangeEl.style.setProperty('--cfg-p', ((thumb - t.min) / span).toFixed(4));
    rangeEl.style.setProperty('--cfg-f', ((m - t.min) / span).toFixed(4));
    rangeEl.style.setProperty('--st-c', ((mx - t.min) / span).toFixed(4));
    rangeEl.toggleAttribute('data-floor', m > t.min);
    rangeEl.toggleAttribute('data-ceil', mx < t.max);
    text('[data-st-sqft-out]', fmt(s.sqft));
    range.setAttribute('aria-valuetext', `${s.sqft} square feet`);
    text('[data-st-min]', fmt(t.min));
    text('[data-st-max]', fmt(t.max));
    const home = P && P.units.find((u) => u.home);
    const box = s.type === 'sb9' ? home : sol;
    text('[data-st-fit]', box || s.type === 'two' ? fitLine(s, {
      W: box ? box.W : 0, D: box ? box.D : 0, min: m, max: mx, twoCap: LEGAL_NOTES.twoCap,
      perFloor: home ? home.levels.length > 1 : levels.length > 1 && levels[0].kind === 'adu',
    }) : '');
  }

  const optionChecker = new OptionChecker();
  let validatedRun = -1;
  window.addEventListener('pagehide', (event) => {
    checkRun++; optionChecker.dispose();
    if (!event.persisted) { unbindStartupCamera(); models?.dispose(); stage?.dispose(); }
  });
  window.addEventListener('pageshow', (event) => { if (event.persisted) checkOptions(); });
  /** The selected design is validated synchronously by change(). Predict all other choices off-thread. */
  function checkOptions(initial?: Record<string, string>) {
    const run = ++checkRun;
    const shown = fieldShown(s);
    const groups: { name: string; controls: HTMLInputElement[]; start: number }[] = [];
    const choices: Choice[] = [];
    for (const name of [...RADIOS, 'primary']) {
      const key = KEY[name] || name;
      if (!LAYOUT_KEYS.has(key) && !SITE_KEYS.has(key)) continue;
      if (name !== 'primary' && !shown[name as FieldId]) { note(name, ''); continue; }
      const controls = inputs(name);
      groups.push({ name, controls, start: choices.length });
      for (const inp of controls) {
        const value = name === 'primary' ? true : NUM.has(key) ? Number(inp.value) : inp.value;
        choices.push({ key, value, checked: inp.checked });
      }
    }
    const apply = (reasons: string[]) => {
      if (run !== checkRun) return;
      validatedRun = run;
      for (const { name, controls, start } of groups) {
        const offs: [unknown, string][] = [];
        controls.forEach((inp, i) => {
          const why = reasons[start + i], value = choices[start + i].value;
          inp.disabled = !!why;
          inp.closest('label')!.title = why && offLine(name, [value], why);
          if (why) offs.push([value, why]);
        });
        note(name, name === 'kitchen' && s.type === 'jadu' ? `${LEGAL_NOTES.jaduKitchen}.` : offNote(name, offs));
      }
    };
    if (initial) apply(choices.map(choice => initial[choice.key + '=' + choice.value] || ''));
    else optionChecker.check(s, choices, apply);
  }

  // ---- summary ----
  function refreshSummary() {
    text('[data-st-title]', typeTitle(s));
    text('[data-st-spec]', specLine(s, P));
    text('[data-st-months]', timeline(s));
    const html = detailLines(s, sol, P).map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('');
    const list = $('[data-st-list]');
    if (list.dataset.html !== html) { list.innerHTML = html; list.dataset.html = html; }
  }
  const extrasLine = () => [finishLine(s), ...CHOICES.extras.filter((o) => s.opts[o.v as Extra]).map((o) => extraLabel(o.v as Extra, s))].join(' · ');

  // ---- the view: outside, inside, floor plan ----
  const planUnits = () => (P ? P.units.flatMap((u) => u.levels.map((lv) => ({ unit: u.key, name: lv.name, lv, st: u.st }))) : []);
  function tabs(): string[] {
    if (!P) return levels.length > 1 && view !== 'out' ? levels.map((l) => l.name) : [];
    if (view === 'plan') return ['Site plan', ...planUnits().map((x) => x.name)];
    if (view === 'in' && P.units.some((u) => u.levels.length > 1)) return ['Ground floor', 'Upper floor'];
    return [];
  }
  const tabIndex = () => (!P ? level || 0 : view === 'plan'
    ? 1 + planUnits().findIndex(p => p.unit === planChoice?.unit && p.lv.i === planChoice.floor) : mlevel);

  // The drawing's box (px), from the last time it was on screen: the plan sets its font sizes
  // for it. The box does not depend on the drawing, so a plan drawn for a new box is drawn once
  // more, at the right sizes.
  let planFit: Fit = { w: 0, h: 0 };
  let planDrawingFade: Animation | null = null;
  let stopPlanMorph: (() => void) | undefined;
  let lastPlanContent = '';
  function renderPlan(animate = false) {
    const previous = planEl.lastElementChild as HTMLElement | null;
    const previousBox = previous?.querySelector('.st-plan__svg')?.getBoundingClientRect();
    if (previousBox && previousBox.width && previousBox.height && (Math.abs(previousBox.width - planFit.w) > 1 || Math.abs(previousBox.height - planFit.h) > 1)) {
      planFit = { w: previousBox.width, h: previousBox.height };
    }
    const draw = () => {
      let svg = '', foot = '';
      if (P) {
        const pu = planUnits().find(p => p.unit === planChoice?.unit && p.lv.i === planChoice.floor);
        if (!pu) { svg = sitePlanSVG(P, planFit); foot = `${typeTitle(s)} · ${specLine(s, P)}`; }
        else { svg = planSVG(pu.lv, pu.st, planFit); foot = `${pu.name} · ${roomLine(pu.st)}`; }
      } else {
        const lv = levels[level || 0] || levels[0];
        svg = planSVG(lv, s, planFit);
        // (the floor's name where there are floors; "ADU" over a garage or a house says nothing new)
        const floor = levels.length > 1 && !(lv.kind === 'adu' && lv.name === 'ADU');
        foot = `${lv.kind === 'adu' ? `${typeTitle(s)} · ${specLine(s, null)}` : ''}${floor ? `${lv.kind === 'adu' ? ' · ' : ''}${lv.name}` : ''}`;
      }
      return `${is3d ? '' : `<p class="st-plan__note">${NO_3D}</p>`}${svg}<p class="st-plan__foot">${esc(foot)}</p>`;
    };
    const content = draw();
    if (previous && lastPlanContent === content) return;
    lastPlanContent = content;
    stopPlanMorph?.();
    stopPlanMorph = undefined;
    // Freeze an interrupted blend where it is. Stacking the next sheet above it
    // preserves the visible composite, even when selections change in quick succession.
    if (planDrawingFade && previous) {
      previous.style.opacity = getComputedStyle(previous).opacity;
      previous.style.clipPath = getComputedStyle(previous).clipPath;
      planDrawingFade.cancel(); planDrawingFade = null;
    }
    const paper = document.createElement('div');
    paper.className = 'st-plan__paper';
    paper.dataset.drawing = [s.type, planChoice?.unit || 'site', planChoice?.floor ?? level ?? 0].join('-');
    paper.innerHTML = content;
    const blend = animate && !!previous && !planEl.hidden;
    if (blend) paper.style.opacity = '0';
    else planEl.replaceChildren();
    planEl.append(paper);
    const box = paper.querySelector('.st-plan__svg')?.getBoundingClientRect();
    if (box && box.width && box.height && (Math.abs(box.width - planFit.w) > 1 || Math.abs(box.height - planFit.h) > 1)) {
      planFit = { w: box.width, h: box.height };
      lastPlanContent = draw();
      paper.innerHTML = lastPlanContent;
    }
    if (blend) {
      const oldFloor = previous.querySelector<SVGSVGElement>('svg[data-plan-floor]');
      const newFloor = paper.querySelector<SVGSVGElement>('svg[data-plan-floor]');
      const reduced = reducedMotion();
      if (!reduced && oldFloor && newFloor && previous.dataset.drawing === paper.dataset.drawing && planEl.childElementCount === 2) {
        stopPlanMorph = morphPlan(oldFloor, newFloor);
        paper.style.removeProperty('opacity');
        previous.remove();
        return;
      }
      if (!reduced) paper.style.removeProperty('opacity');
      const frames = reduced ? [{ opacity: 0 }, { opacity: 1 }] : [{ clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0 0% 0 0)' }];
      const a = planDrawingFade = paper.animate(frames, planTiming(reduced));
      a.onfinish = () => {
        if (planDrawingFade !== a) return;
        paper.style.opacity = '1'; a.cancel(); planDrawingFade = null;
        for (const child of Array.from(planEl.children)) if (child !== paper) child.remove();
      };
    }
  }
  // (a turned phone, a resized window: the text keeps its size on screen)
  new ResizeObserver(() => { if (view === 'plan' && !planEl.hidden) renderPlan(); }).observe(planEl);

  // The floor pills scroll sideways when they do not fit (an SB 9 project on a phone): the edge
  // that hides more fades out, and the chosen pill is scrolled into the row.
  let levelsSig = '', levelsCur = -1;
  let planFade: Animation | null = null, viewerReady = false, shownPlan = false;
  const tabLabel = (n: string) => n.replace(/^New home · /, 'Home · ');
  function levelEdges() {
    const max = levelsEl.scrollWidth - levelsEl.clientWidth;
    levelsEl.classList.toggle('is-l', max > 1 && levelsEl.scrollLeft > 1);
    levelsEl.classList.toggle('is-r', max > 1 && levelsEl.scrollLeft < max - 1);
  }
  levelsEl.addEventListener('scroll', levelEdges, { passive: true });
  function refreshViewer() {
    root.dataset.stView = view;
    const wantsPlan = view === 'plan' || (shownPlan && (pendingPlanExit || !stageEl.classList.contains('is-live')));
    if (!viewerReady || !is3d) {
      planFade?.cancel(); planFade = null;
      viewerReady = true; shownPlan = wantsPlan;
      planEl.hidden = !wantsPlan;
      planEl.style.opacity = wantsPlan ? '1' : '0';
      planEl.style.clipPath = wantsPlan ? 'inset(0 0 0 0)' : 'inset(100% 0 0 0)';
    } else if (wantsPlan !== shownPlan) {
      shownPlan = wantsPlan;
      const computed = getComputedStyle(planEl);
      const from = planEl.hidden ? 0 : Number.parseFloat(computed.opacity);
      const clip = planEl.hidden ? 'inset(100% 0 0 0)' : computed.clipPath;
      planFade?.cancel();
      planEl.hidden = false;
      const reduce = reducedMotion();
      planEl.style.opacity = reduce ? String(from) : '1';
      planEl.style.clipPath = reduce ? 'inset(0 0 0 0)' : clip;
      const frames = reduce
        ? [{ opacity: from }, { opacity: wantsPlan ? 1 : 0 }]
        : [{ clipPath: clip }, { clipPath: wantsPlan ? 'inset(0 0 0 0)' : 'inset(100% 0 0 0)' }];
      const a = planFade = planEl.animate(frames, planTiming(reduce));
      a.onfinish = () => {
        if (planFade !== a) return;
        planEl.style.opacity = wantsPlan ? '1' : '0';
        planEl.style.clipPath = wantsPlan ? 'inset(0 0 0 0)' : 'inset(100% 0 0 0)';
        planEl.hidden = !wantsPlan;
        a.cancel(); planFade = null;
      };
    }
    const list = tabs(), cur = tabIndex();
    const sig = list.join('|');
    if (sig !== levelsSig) {
      levelsSig = sig;
      levelsCur = -1;
      levelsEl.hidden = list.length < 2;
      stageEl.classList.toggle('has-levels', list.length > 1);
      levelsEl.innerHTML = list.length > 1 ? list.map((n, i) => `<button type="button" class="st-pill" data-st-tab="${i}" aria-pressed="false">${esc(tabLabel(n))}</button>`).join('') : '';
      levelsEl.scrollLeft = 0;
    }
    if (cur !== levelsCur && list.length > 1) {
      levelsCur = cur;
      for (const b of levelsEl.children) b.setAttribute('aria-pressed', String(Number((b as HTMLElement).dataset.stTab) === cur));
      const on = levelsEl.children[cur] as HTMLElement | undefined;
      const max = levelsEl.scrollWidth - levelsEl.clientWidth;
      if (on && max > 1) {
        // (clear of the faded edge)
        const fade = 40, x = on.offsetLeft;
        const left = Math.min(Math.max(levelsEl.scrollLeft, x + on.offsetWidth + fade - levelsEl.clientWidth), Math.max(0, x - fade));
        if (Math.abs(left - levelsEl.scrollLeft) > 1) levelsEl.scrollTo({ left, behavior: reducedMotion() ? 'auto' : 'smooth' });
      }
      levelEdges();
    }
    avoidCache = null;
  }
  function setView(v: View) {
    if (scrub.target !== null) {
      scrub.clear(); lotOrigin = null; compute(); refreshPanel(false);
    }
    if (v !== 'plan' && !is3d) v = 'plan';
    if (v !== view) models?.invalidate();
    if (v === 'plan') pendingPlanExit = false;
    view = v;
    activateScene();
    root.dataset.stView = v;
    for (const inp of $$<HTMLInputElement>('input[name="st-view"]')) inp.checked = inp.value === v;
    need = 'all';
    if (!raf) raf = requestAnimationFrame(flush);
    window.clearTimeout(urlT);
    urlT = window.setTimeout(syncUrl, 400);
    announce(v === 'plan' ? 'Floor plan' : v === 'in' ? 'Inside view' : 'Outside view');
  }
  function setMode(d: boolean, sync = true) {
    dusk = d;
    if (sync) { window.clearTimeout(urlT); urlT = window.setTimeout(syncUrl, 400); }
    stageEl.dataset.mode = d ? 'dusk' : 'day';
    for (const inp of $$<HTMLInputElement>('input[name="st-mode"]')) inp.checked = (inp.value === 'dusk') === d;
    stage?.setMode(d ? 'dusk' : 'day');
    placeIndicators(groups);
  }

  // Labels over the model keep clear of the controls drawn over the view.
  let avoidCache: { x: number; y: number; w: number; h: number }[] | null = null;
  function avoid() {
    if (avoidCache) return avoidCache;
    const o = tagsEl.getBoundingClientRect();
    avoidCache = $$(`.st-tabs, .st-mode, .st-levels, .st-chip, .st-cam${turned ? '' : ', .st-hint'}`)
      .map((el) => el.getBoundingClientRect())
      .filter((r) => r.width > 0)
      .map((r) => ({ x: r.left - o.left - 4, y: r.top - o.top - 4, w: r.width + 8, h: r.height + 8 }));
    // (and the site's bar, which slides over the top of the view while it is stuck to the screen's)
    avoidCache.push({ x: 0, y: -1, w: o.width, h: navH() + 1 });
    return avoidCache;
  }
  const navH = () => document.querySelector<HTMLElement>('.nav')?.offsetHeight || 0;
  // What is drawn over the view's edges: the site's bar on top, the rows of controls. The camera
  // frames the model in the rest of the view. (The level buttons and the hint cover only a little
  // of it: the model may pass under them.)
  function insets() {
    const o = tagsEl.getBoundingClientRect(), mid = o.top + o.height / 2;
    const ins = { top: navH(), right: 0, bottom: 0, left: 0 };
    for (const el of $$('.st-tabs, .st-mode, .st-chip, .st-cam, .cfg-cap')) {
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) continue;
      if (r.top + r.bottom < 2 * mid) ins.top = Math.max(ins.top, r.bottom - o.top);
      else ins.bottom = Math.max(ins.bottom, o.bottom - r.top);
    }
    return ins;
  }
  new ResizeObserver(() => { avoidCache = null; placeIndicators(groups, true); levelEdges(); }).observe(stageEl);

  // ---- events: the panel ----
  form.addEventListener('submit', (e) => e.preventDefault());
  form.addEventListener('change', (e) => {
    const t = e.target as HTMLInputElement;
    const name = t.name;
    if (name === 'sqft' || name === 'lot' || !name) return;
    const key = KEY[name] || name;
    const value = name === 'primary' ? t.checked : NUM.has(key) ? Number(t.value) : t.value;
    // Rapid input can reach an enabled control while availability still describes the previous design.
    if (validatedRun !== checkRun && (LAYOUT_KEYS.has(key) || SITE_KEYS.has(key)) && value !== false) {
      const reason = blocked(key, value, s, sb9Rules);
      if (reason) {
        const current = key === 'kitchen' ? kitchenOf(s) : (s as unknown as Record<string, unknown>)[key];
        for (const input of inputs(name)) input.checked = input.type === 'checkbox' ? Boolean(current) : input.value === String(current);
        const message = offLine(name, [value], reason);
        t.disabled = true;
        t.closest('label')!.title = message;
        note(name, message);
        announce(message);
        return;
      }
    }
    const row = t.closest('label') || t;
    anchor = name === 'type' ? null : { el: row, y: row.getBoundingClientRect().top, until: performance.now() + 1500 };
    if (name.startsWith('opt-')) {
      s.opts[t.value as Extra] = t.checked;
      announce(`${t.checked ? 'Added' : 'Removed'} ${extraLabel(t.value as Extra, s)}`);
      update();
    } else if (name === 'primary') set('primary', t.checked);
    else if (name === 'pkg' || AREAS.includes(name as Area)) set(name, t.value);
    else if ((RADIOS as readonly string[]).includes(name)) set(KEY[name] || name, NUM.has(KEY[name] || name) ? Number(t.value) : t.value);
    holdRow();
  });

  // Size: every move updates the numbers at once; the model follows once per frame.
  let rangeT = 0;
  const onSize = (raw: number) => {
    if (scrubKey !== 'sqft') { scrub.clear(); lotOrigin = null; scrubKey = 'sqft'; }
    const previousSqft = s.sqft;
    note('sqft', resize(s, raw, s.type === 'sb9' ? maxHome(s) : null, sb9Rules));
    if (sizing()) {
      const t = TYPES[s.type], lo = minArea(s) || t.min, hi = s.type === 'sb9' ? maxHome(s) || t.max : t.max;
      const candidate = Math.max(lo, Math.min(hi, raw));
      // SB 9 can have disallowed bands inside the range; retain the legal state there.
      const target = s.type === 'sb9' && !sb9Rules.ok({ ...s, sqft: candidate }) ? s.sqft : candidate;
      scrub.aim(target, previousSqft);
      range.value = String(target);
      rangeEl.style.setProperty('--cfg-p', String((target - t.min) / (t.max - t.min)));
      checkRun++;
      need = 'all';
      if (!raf) raf = requestAnimationFrame(flush);
    } else update('all', true);
    window.clearTimeout(rangeT);
    rangeT = window.setTimeout(() => { announce(`${s.sqft} square feet`); checkOptions(); }, 500);
  };
  const sizing = sizeGesture(rangeEl, range, () => {
    if (scrubKey !== 'sqft' || scrub.target === null) return;
    scrub.aim(s.sqft, s.sqft);
    if (!raf) raf = requestAnimationFrame(flush);
    window.clearTimeout(urlT);
    urlT = window.setTimeout(syncUrl, 400);
  });
  range.addEventListener('input', () => onSize(Number(range.value)));
  touchRange(rangeEl, range, (v) => onSize(v));
  // Fit each legal increment against the design the user grabbed. Dragging into a
  // tight lot and back out restores its homes without making the order of events matter.
  const lotSizing = sizeGesture(lotEl, lotRange, () => {
    lotOrigin = null;
    if (scrubKey !== 'lot' || scrub.target === null) return;
    scrub.aim(s.lot, s.lot);
    if (!raf) raf = requestAnimationFrame(flush);
    window.clearTimeout(urlT);
    urlT = window.setTimeout(syncUrl, 400);
    announce(`${fmt(s.lot)} square foot lot`);
  });
  const onLot = (raw: number) => {
    if (s.type !== 'sb9') return;
    if (!lotSizing()) { set('lot', raw); return; }
    if (scrubKey !== 'lot') { scrub.clear(); scrubKey = 'lot'; }
    const previous = s.lot;
    lotOrigin ??= { ...s };
    const stepped = Math.round(raw / LOT_RANGE.step) * LOT_RANGE.step;
    if (stepped !== previous) {
      const fitted = { ...lotOrigin, lot: stepped };
      const msg = sb9Rules.ok(fitted) ? '' : change(fitted, 'lot', stepped, sb9Rules);
      Object.assign(s, fitted);
      note('sqft', msg);
    }
    scrub.aim(raw, previous);
    lotRange.value = String(raw);
    lotEl.style.setProperty('--cfg-p', String((raw - LOT_RANGE.min) / (LOT_RANGE.max - LOT_RANGE.min)));
    checkRun++;
    need = 'all';
    if (!raf) raf = requestAnimationFrame(flush);
  };
  lotRange.addEventListener('input', () => onLot(Number(lotRange.value)));
  touchRange(lotEl, lotRange, (v) => onLot(v));
  // an opened <details> moves the fields under it
  for (const d of $$<HTMLDetailsElement>('details')) d.addEventListener('toggle', () => placeIndicators(groups, true));

  // ---- events: the view ----
  stageEl.addEventListener('change', (e) => {
    const t = e.target as HTMLInputElement;
    if (t.name === 'st-view') setView(t.value as View);
    if (t.name === 'st-mode') setMode(t.value === 'dusk');
  });
  stageEl.addEventListener('click', (e) => {
    const b = (e.target as Element).closest<HTMLButtonElement>('button');
    if (!b) return;
    if (b.dataset.stTab) {
      const i = Number(b.dataset.stTab);
      if (!P) level = i;
      else if (view === 'plan') {
        const selected = planUnits()[i - 1];
        planChoice = selected ? { unit: selected.unit, floor: selected.lv.i } : null;
        if (selected) mlevel = selected.lv.i;
      } else {
        mlevel = i;
        const unit = P.units.find(u => u.key === planChoice?.unit && u.levels[i])
          || P.units.find(u => (u.home || u.key === 'adu1') && u.levels[i]);
        if (unit) planChoice = { unit: unit.key, floor: i };
      }
      need = 'all';
      if (!raf) raf = requestAnimationFrame(flush);
    }
    const cam = b.dataset.stCamBtn;
    if (cam) {
      if (cam === 'left') cameraInput.rotateBy(0.5);
      if (cam === 'right') cameraInput.rotateBy(-0.5);
      if (cam === 'in') cameraInput.zoomBy(0.82);
      if (cam === 'out') cameraInput.zoomBy(1.22);
      if (cam === 'reset') cameraInput.resetView();
    }
  });

  // ---- share link ----
  const query = (withAngle: boolean) => encode(s, { view, dusk, angle: withAngle && turned && stage ? stage.angle : undefined });
  function syncUrl() {
    const q = query(false);
    try { history.replaceState(history.state, '', `${location.pathname}${q ? `?${q}` : ''}`); } catch { /* a sandboxed frame */ }
  }
  const toastEl = document.querySelector<HTMLElement>('[data-st-toast]')!;
  document.body.appendChild(toastEl); // out of its (never painted) block, above the page
  let toastT = 0;
  function toast(msg: string) {
    toastEl.textContent = msg;
    toastEl.classList.add('is-on');
    window.clearTimeout(toastT);
    toastT = window.setTimeout(() => toastEl.classList.remove('is-on'), 2600);
  }
  const shareUrl = () => { const q = query(true); return `${location.origin}${location.pathname}${q ? `?${q}` : ''}`; };
  $('[data-st-share]').addEventListener('click', async () => {
    const url = shareUrl();
    try {
      if (navigator.share && matchMedia('(pointer: coarse)').matches) await navigator.share({ title: 'My ADU design', url });
      else { await navigator.clipboard.writeText(url); toast('Link copied. Anyone with it sees this exact design.'); }
    } catch (err) {
      if ((err as DOMException)?.name !== 'AbortError') window.prompt('Copy this link:', url);
    }
  });

  // ---- lead form ----
// The lead goes to /api/lead (../../scripts/lead.ts: Zoho CRM). `deliver` stays swappable for
  // the checks; a delivered lead is handed to the page as an `adu:lead` event.
  let deliver = (lead: Record<string, unknown>): Promise<boolean> => sendDesignLead('ADU studio', lead);
  const bar = $('[data-st-bar]');
  let leadOpen = false;
  const lead = initLeadForm(document.querySelector<HTMLElement>('[data-cfg-lead]')!, {
    onOpenChange: (open) => { leadOpen = open; showBar(); },
    onSubmit: async (f) => {
      const detail = {
        ...f,
        lead_source: 'Website - ADU configurator',
        project_type: typeTitle(s),
        sqft: s.sqft, bedrooms: s.beds, bathrooms: s.baths,
        finish_level: finishLine(s),
        timeline: timeline(s),
        lot_size: s.type === 'sb9' ? s.lot : '',
        units: P ? P.count : 1,
        design_summary: [`${typeTitle(s)}: ${specLine(s, P)}`, ...detailLines(s, sol, P).map(([k, v]) => `${k}: ${v}`), `Typical timeline: ${timeline(s)}`].join('\n'),
        design_link: shareUrl(),
        page: location.pathname,
      };
      const sent = await deliver(detail);
      if (sent) window.dispatchEvent(new CustomEvent('adu:lead', { detail }));
      return sent;
    },
  });
  for (const b of $$('[data-st-send]')) {
    b.addEventListener('click', (e) => {
      e.preventDefault();
      lead.open(b, { title: typeTitle(s), spec: specLine(s, P), extras: extrasLine(), months: timeline(s), image: stage && view !== 'plan' ? stage.snapshot() || null : null });
    });
  }

  // Phones: the bar shows while the studio is on screen and the summary's own button is not,
  // and only once the view's own buttons (Outside/Inside/Plan, Day/Dusk) are above it.
  let inStudio = false, atCta = false, clear = false;
  function showBar() { bar.classList.toggle('is-on', inStudio && clear && !atCta && !leadOpen); }
  let tabsSeen: IntersectionObserver | null = null;
  const watchTabs = () => {
    tabsSeen?.disconnect();
    tabsSeen = new IntersectionObserver((es) => {
      const e = es[es.length - 1];
      clear = e.boundingClientRect.bottom <= (e.rootBounds ? e.rootBounds.bottom : innerHeight - bar.offsetHeight) + 1;
      showBar();
    }, { rootMargin: `0px 0px -${Math.ceil(bar.offsetHeight)}px 0px`, threshold: [0, 1] });
    tabsSeen.observe($('.st-tabs'));
  };
  watchTabs();
  let barH = bar.offsetHeight;
  window.addEventListener('resize', () => { if (bar.offsetHeight !== barH) { barH = bar.offsetHeight; watchTabs(); } }, { passive: true });
  new IntersectionObserver((es) => { inStudio = es[es.length - 1].isIntersecting; showBar(); }).observe(root);
  new IntersectionObserver((es) => { atCta = es[es.length - 1].isIntersecting; showBar(); }, { rootMargin: '0px 0px -72px 0px' }).observe($('[data-st-total] [data-st-send]'));

  // ---- the 3D scene: fetched once the page is up ----
  function no3d() {
    is3d = false;
    stageEl.classList.add('is-static');
    for (const inp of $$<HTMLInputElement>('input[name="st-view"]')) inp.disabled = inp.value !== 'plan';
    setView('plan');
  }
  function activateScene() {
    if (!reachedStage || sceneStarted || view === 'plan') return;
    sceneStarted = true;
    void idle(600).then(load3d);
  }
  function createStage(): Stage | null {
    if (!scene) return null;
    const gl = studioContext(canvas);
    if (!gl) return null;
    const result = new scene.Stage({
      canvas, poster: $('[data-st-poster]'), labels: tagsEl, state: s, mode: dusk ? 'dusk' : 'day', reducedMotion: reducedMotion(), ...gl, avoid, insets,
      posterMatchesDesign: () => view === 'out' && !dusk && JSON.stringify(s) === posterDesign,
      onSiteReady: () => {
        const at = requested;
        if (!P && view === 'out') void idle(180).then(() => {
          if (requested === at && view === 'out') build();
        });
      },
      onContextLost: () => { stageEl.classList.add('is-context-lost'); stageEl.classList.remove('is-live'); },
      onReady: () => {
        const cameraFocused = document.activeElement === orbitStart;
        stageEl.classList.add('is-live');
        if (cameraFocused) canvas.focus({ preventScroll: true });
        stageEl.classList.remove('is-context-lost');
        if (shownPlan && view !== 'plan') refreshViewer();
      },
      onInteract: () => {
        turned = true; avoidCache = null; stageEl.classList.add('is-touched');
        if (!stageEl.classList.contains('is-live')) build();
      },
    });
    if (link.found && link.view.angle !== undefined) { result.angle = link.view.angle; turned = true; }
    return result;
  }
  async function load3d() {
    try {
      if (typeof WebGL2RenderingContext === 'undefined') { no3d(); return; }
      scene = await import('./scene/full');
      models = new scene.ModelClient();
      await yieldToMain();
      if (view !== 'plan') build();
    } catch (err) {
      console.warn('[studio] 3D unavailable', err);
      stage = null;
      no3d();
    }
  }

  // ---- start ----
  form.setAttribute('autocomplete', 'off');
  compute();
  refreshPanel(false);
  refreshSummary();
  if (firstNote) { note('sqft', firstNote); firstNote = ''; }
  if (dusk) setMode(true, false);
  for (const inp of $$<HTMLInputElement>('input[name="st-view"]')) inp.checked = inp.value === view;
  if (view === 'plan') renderPlan();
  refreshViewer();
  placeIndicators(groups, true);
  checkOptions(!link.found && root.dataset.stUnavailable ? JSON.parse(root.dataset.stUnavailable) : undefined);
  whenNear(stageEl, () => { reachedStage = true; activateScene(); }, '0px');
  replayEarly();

  if (/[?&]studio-debug\b/.test(location.search)) {
    (window as unknown as Record<string, unknown>).__studio = { state: s, set, setView, setMode, get modelPending() { return !!raf || !!models?.busy; }, get stage() { return stage; }, shareUrl, set deliver(fn: typeof deliver) { deliver = fn; } };
  }
}
