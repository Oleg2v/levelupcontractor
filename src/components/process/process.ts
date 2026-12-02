/**
 * Process — scroll story. Each step has its own small scene over one shared state; one ticker
 * callback writes that state to the DOM (only what changed).
 *
 *   01 Consultation       horizon + vanishing point, then the room's structure draws itself
 *   02 Design & Planning  cabinets, fixtures, details → the 3D model fades in under the lines
 *   03 Permits            their plan set slides in over the model
 *   04 Construction       the real photo wipes in from the left (lines stay on the model side)
 *   05 Walkthrough        the finished room; the drawing-sheet marks go away
 * Under it all, a slow dolly toward the vanishing point (it follows the scroll).
 *
 * The scenes play, in order, as the steps are reached: step 01's drawing when the picture comes
 * into view (1.6 s), then each next step's scene when that step becomes the current one (1.2 s; a
 * jump over several steps plays them all, in order, in 1.6 s at most), backward when reading back
 * up. The picture always comes to rest at the end of a step. (They were scrubbed by the scroll:
 * the picture stood blank until its first step reached the screen's middle, and a reader who
 * stopped between two steps was left with a half-faded, half-cut plan set over the model, which
 * reads as a rendering glitch.) The counter, the bars and the dolly still follow the scroll.
 *
 * Mobile: a step is current once its top has travelled a third of the way from low on the screen
 * up to the picture. Desktop: once it has crossed a third of the screen's middle band.
 * Reduced motion: nothing runs; the CSS static presentation stays.
 */
import { ready, gsap, ScrollTrigger, DUR, reducedMotion, seen } from '../../scripts/motion';
import { whenNear } from '../../scripts/lazy';

type GroupName = 'guide' | 'room' | 'cab' | 'fix' | 'det';
const GROUPS: GroupName[] = ['guide', 'room', 'cab', 'fix', 'det'];
/** Share of a group's time each stroke takes to draw (the rest is stagger). */
const STROKE = { guide: 0.5, room: 0.42, cab: 0.3, fix: 0.3, det: 0.25 } as const;
const HIDDEN = 1.05; // dash offset that hides a stroke completely (no round-cap dot at its start)
const ACTIVE_AT = 0.3; // a step counts as current once it is this far into its scroll
/** Steps beside the picture (desktop, phones held sideways). Mirrors the media query in process.css. */
const SPLIT = '(min-width: 900px), (min-width: 600px) and (max-height: 560px) and (orientation: landscape)';

type Drawing = { w: number; h: number; vp: number[]; lines: { g: string; w: number; d: string }[] };

/**
 * The perspective drawing's strokes. They ship as data (kitchen-lines.json, its own chunk, loaded
 * with this section's setup) rather than ~10 KB of inline SVG in every page view; the markup
 * is the one Visual.astro used to render: the guide lines and vanishing point, then the ink
 * groups (room, cabinets, fixtures, details) with their stroke weights. Without JS, a
 * <noscript> image (pages/process-lines.svg.ts) shows the static drawing instead.
 */
function drawLines(svg: SVGSVGElement, drawing: Drawing) {
  if (svg.childElementCount) return;
  const paths = (g: string, weighted: boolean) =>
    drawing.lines
      .filter((l) => l.g === g)
      .map((l) => `<path${weighted ? ` class="w${l.w}"` : ''} d="${l.d}" pathLength="1"/>`)
      .join('');
  const [vx, vy] = drawing.vp;
  svg.innerHTML =
    `<g class="pv-g pv-g--guide" data-pv-group="guide">${paths('guide', false)}<circle class="pv-vp" cx="${vx}" cy="${vy}" r="7" pathLength="1"/></g>` +
    `<g class="pv-ink" data-pv-ink>${GROUPS.slice(1)
      .map((g) => `<g class="pv-g pv-g--${g}" data-pv-group="${g}">${paths(g, true)}</g>`)
      .join('')}</g>`;
}

export function initProcess(root = document.querySelector<HTMLElement>('[data-pr]')) {
  if (!root || root.dataset.prReady) return;
  root.dataset.prReady = '1';
  const svg = root.querySelector<SVGSVGElement>('[data-pv-svg]');
  if (!svg) return;
  import('./kitchen-lines.json')
    .then(({ default: drawing }) => setUp(root, svg, drawing as Drawing))
    .catch(() => {}); // offline / blocked chunk: the finished photo stays, without the drawing
}

function setUp(root: HTMLElement, svg: SVGSVGElement, drawing: Drawing) {
  drawLines(svg, drawing);

  // Stroke widths are authored in CSS px: --u converts them to the drawing's user units.
  const setUnit = () => {
    const w = svg.getBoundingClientRect().width;
    if (w > 0) svg.style.setProperty('--u', (svg.viewBox.baseVal.width / w).toFixed(3));
  };
  setUnit();
  new ResizeObserver(setUnit).observe(svg);

  // Reduced motion, or the reader was already here when the scripts started: the static
  // presentation stays (process.css arms the story layers only outside .reveal-off).
  if (reducedMotion() || seen(root)) return;
  // The photo and the plan set wait behind clip-paths, which keeps native lazy-loading from
  // ever firing for them: start all of the section's images once it is about a screen away.
  whenNear(root, () => {
    root.querySelectorAll<HTMLImageElement>('img[loading="lazy"]').forEach((img) => (img.loading = 'eager'));
  }, '150% 0px');
  ready.then(() => build(root, svg));
}

function build(root: HTMLElement, svg: SVGSVGElement) {
  const pv = root.querySelector<HTMLElement>('[data-pv]')!;
  const plate = root.querySelector<HTMLElement>('[data-pv-plate]')!;
  const model = root.querySelector<HTMLElement>('[data-pv-model]')!;
  const photo = root.querySelector<HTMLElement>('[data-pv-photo]')!;
  const marks = Array.from(root.querySelectorAll<HTMLElement>('.pv-mark'));
  const scan = root.querySelector<HTMLElement>('[data-pv-scan]')!;
  const inset = root.querySelector<HTMLElement>('[data-pv-inset]')!;
  const ink = svg.querySelector<SVGGElement>('[data-pv-ink]')!;
  const stage = root.querySelector<HTMLElement>('[data-pr-stage]')!;
  const steps = Array.from(root.querySelectorAll<HTMLElement>('[data-pr-step]'));
  const bars = Array.from(root.querySelectorAll<HTMLElement>('[data-pr-bar]'));
  const num = root.querySelector<HTMLElement>('[data-pr-num]')!;

  // — strokes: per group, ordered outward from the vanishing point (export order) —
  type Stroke = { el: SVGGeometryElement; s: number; last: number };
  const groups = {} as Record<GroupName, { el: SVGGElement; strokes: Stroke[] }>;
  for (const g of GROUPS) {
    const el = svg.querySelector<SVGGElement>(`[data-pv-group="${g}"]`)!;
    const list = Array.from(el.querySelectorAll<SVGGeometryElement>('path, circle'));
    const span = 1 - STROKE[g];
    groups[g] = {
      el,
      strokes: list.map((s, i) => ({ el: s, s: list.length > 1 ? (i / (list.length - 1)) * span : 0, last: -1 })),
    };
  }

  // — one shared state, written by the step timelines —
  const S = {
    guide: 0, room: 0, cab: 0, fix: 0, det: 0,
    guideOut: 1, ink: 1, model: 0,
    insetIn: 0, insetOut: 0,
    wipe: 0, settle: 0,
  };
  const progress = steps.map(() => 0);
  let plateW = plate.getBoundingClientRect().width;
  new ResizeObserver(() => {
    plateW = plate.getBoundingClientRect().width;
    dirty = true;
  }).observe(plate);

  const cache: Record<string, string> = {};
  const set = (el: HTMLElement | SVGElement, prop: string, value: string, key: string) => {
    if (cache[key] === value) return;
    cache[key] = value;
    el.style.setProperty(prop, value);
  };

  let active = -1;
  let stageName = '';
  let dirty = true;
  // the step the picture plays to (-1: not yet in view, blank), and whether it has come into view
  let goal = -1;
  let inView = false;

  const apply = () => {
    if (!dirty) return;
    dirty = false;

    for (const g of GROUPS) {
      const p = S[g];
      const D = STROKE[g];
      for (const st of groups[g].strokes) {
        const t = Math.min(1, Math.max(0, (p - st.s) / D));
        const off = Math.round(HIDDEN * (1 - t) * 1000) / 1000;
        if (off !== st.last) {
          st.last = off;
          st.el.style.strokeDashoffset = String(off);
        }
      }
    }
    set(groups.guide.el, 'opacity', S.guideOut.toFixed(3), 'go');
    set(ink, 'opacity', S.ink.toFixed(3), 'ink');
    set(model, 'opacity', S.model.toFixed(3), 'model');

    const w = S.wipe;
    set(photo, 'clip-path', `inset(0 ${((1 - w) * 100).toFixed(2)}% 0 0)`, 'photo');
    set(svg, 'clip-path', w > 0 ? `inset(0 0 0 ${(w * 100).toFixed(2)}%)` : 'none', 'svgclip');
    set(scan, 'transform', `translate3d(${(w * plateW).toFixed(1)}px,0,0)`, 'scan');
    set(scan, 'opacity', Math.min(1, w * 14, (1 - w) * 14).toFixed(3), 'scanO');
    // a slow dolly toward the vanishing point across the whole story
    const total = progress.reduce((a, b) => a + b, 0) / progress.length;
    set(plate, 'transform', `scale(${(1 + 0.04 * total).toFixed(4)})`, 'dolly');
    marks.forEach((m, i) => set(m, 'opacity', (1 - S.settle).toFixed(3), `mark${i}`));

    const inY = (1 - S.insetIn) * 100;
    set(inset, 'clip-path', `inset(${inY.toFixed(2)}% 0 0 0)`, 'inset');
    set(inset, 'transform', `translate3d(0,${(-S.insetOut * 0.75).toFixed(3)}rem,0)`, 'insetY');
    set(inset, 'opacity', (1 - S.insetOut).toFixed(3), 'insetO');

    const name = w >= 0.5 ? 'built' : S.model >= 0.5 ? 'model' : 'sketch';
    if (name !== stageName) {
      stageName = name;
      pv.dataset.stage = name;
    }

    progress.forEach((p, i) => set(bars[i], 'transform', `scaleX(${p.toFixed(3)})`, `bar${i}`));
    let now = 0;
    progress.forEach((p, i) => {
      if (p >= ACTIVE_AT) now = i;
    });
    // the picture plays to the end of the current step (once it has come into view)
    if (inView && now !== goal) play(now);
    if (now !== active) {
      steps[active]?.classList.remove('is-active');
      steps[now].classList.add('is-active');
      const first = active === -1;
      active = now;
      num.textContent = String(now + 1).padStart(2, '0');
      if (!first) {
        num.classList.remove('is-swap');
        void num.offsetWidth; // restart the swap animation
        num.classList.add('is-swap');
      }
    }
  };
  gsap.ticker.add(apply);
  const touch = () => {
    dirty = true;
  };

  // — what each step does, in its own 0→1 time —
  const scenes: ((tl: gsap.core.Timeline) => void)[] = [
    (tl) => tl.to(S, { guide: 1, duration: 0.42 }, 0).to(S, { room: 1, duration: 0.62 }, 0.3),
    (tl) =>
      tl
        .to(S, { cab: 1, duration: 0.34 }, 0)
        .to(S, { fix: 1, duration: 0.34 }, 0.12)
        .to(S, { det: 1, duration: 0.3 }, 0.26)
        .to(S, { guideOut: 0, duration: 0.25 }, 0.5)
        .to(S, { model: 1, duration: 0.3 }, 0.56)
        .to(S, { ink: 0.55, duration: 0.3 }, 0.56)
        .to({}, { duration: 0.14 }, 0.86),
    (tl) => tl.to(S, { insetIn: 1, duration: 0.45 }, 0.15).to({}, { duration: 0.4 }, 0.6),
    (tl) => tl.to(S, { insetOut: 1, duration: 0.2 }, 0).to(S, { wipe: 1, duration: 0.7 }, 0.14).to({}, { duration: 0.16 }, 0.84),
    (tl) => tl.to(S, { settle: 1, duration: 0.6 }, 0.2).to({}, { duration: 0.2 }, 0.8),
  ];

  // — the story: the scenes in order on one paused timeline (step i's scene from i on); it is
  //   only ever played to the end of a step, never left between two —
  const story = gsap.timeline({ paused: true, defaults: { ease: 'none' }, onUpdate: touch });
  const ends = scenes.map((scene, i) => {
    const tl = gsap.timeline({ defaults: { ease: 'none' } });
    scene(tl);
    story.add(tl, i);
    return i + tl.duration();
  });
  function play(i: number) {
    const from = goal;
    goal = i;
    const dur = from < 0 ? DUR.hero : Math.min(DUR.hero, DUR.reveal + 0.2 * (Math.abs(i - from) - 1));
    // (an even pace: a drawing, not a reveal)
    gsap.to(story, { time: ends[i], duration: dur, ease: 'power1.inOut', overwrite: true });
  }
  // step 01 draws once the picture comes into view (never blank at rest on screen)
  const io = new IntersectionObserver(([e]) => {
    if (!e?.isIntersecting) return;
    io.disconnect();
    inView = true;
    touch();
  });
  io.observe(pv);

  // — where the reader is: each step's progress through its scroll range (the counter, the bars,
  //   the dolly, and which step is current). Re-run on layout change (same query as the CSS split
  //   layout); `any` keeps one always on. —
  gsap.matchMedia().add({ split: SPLIT, any: 'all' }, (ctx) => {
    const desk = !!ctx.conditions?.split;
    steps.forEach((step, i) => {
      const track = (self: ScrollTrigger) => {
        progress[i] = self.progress;
        touch();
      };
      ScrollTrigger.create({
        trigger: step,
        start: desk ? 'top center' : 'top 85%',
        // phone: done when the step's top reaches the bottom edge of the sticky picture (its
        // sticky top: 0 on the homepage, under the nav on the inner pages' StepFrame)
        end: desk ? 'bottom center' : () => `top ${Math.round((parseFloat(getComputedStyle(stage).top) || 0) + stage.getBoundingClientRect().height)}px`,
        invalidateOnRefresh: true,
        onUpdate: track,
        onRefresh: track,
      });
    });
  });

  pv.dataset.stage = 'sketch';
}
