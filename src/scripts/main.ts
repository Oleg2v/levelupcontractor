/**
 * Main — everything the page does with JS. Started by boot.ts after the first contentful paint.
 *
 * Order, one small task per step (yields in between keep every task short on phones):
 *   every section has joined the page with its styles (inline boot script, sections-css.ts) →
 *   reveals armed (only for blocks below the screen) → smooth scroll + chrome → cursor →
 *   hero + services → `ready` callbacks → reveal hooks → every other block sets itself up when
 *   it comes near the screen → taps made before the scripts ran are replayed.
 *
 * Behaviors attach to component roots, never to a page's ids or layout, so a component works on
 * any page, inside any block, under any id:
 * - the existing sections' behaviors are listed in `behaviors` (static imports: they are part of
 *   the start-up chunk, as on the homepage);
 * - anything new is a data-init module: `src/components/<name>/<name>.init.ts` exporting
 *   `init(root: HTMLElement)`, declared in markup with `data-init="<name>"` on its root (several
 *   names: space-separated). Each module is its own lazy chunk, fetched only by pages that
 *   declare it, when its block comes near; nobody edits this file per page.
 * A block (a direct child of <main>, or the page footer) sets up all of its roots together.
 */
import { ScrollTrigger, initReveals, markReady, armReveals, drained, ready, loadSplitText } from './motion';
import { initSmoothScroll } from './smooth';
import { initChrome } from './chrome';
import { initCursor } from './cursor';
import { yieldToMain, whenNear, idle } from './lazy';
import { sectionsShown } from './sections-css';
import { initHero } from '../components/hero/hero';
import { initServices } from '../components/services/services';
import { initCompare } from '../components/work/compare';
import { initGallery } from '../components/work/gallery';
import { initProcess } from '../components/process/process';
import { initReviews } from '../components/people/marquee';
import { countRating } from '../components/people/rating';
import { initFaq } from '../components/closing/faq';
import { initContact } from '../components/closing/contact';
import { initFooter } from '../components/closing/footer';

type Init = (root: HTMLElement) => unknown;

const run = (fn: () => unknown): unknown => {
  try {
    return fn();
  } catch (err) {
    console.error(err);
  }
};

/** The block an element belongs to: a direct child of <main>, or the page footer. */
const BLOCK = 'main > :not(script), body > footer';
const blockOf = (el: Element): Element => el.closest(BLOCK) ?? el;

/**
 * The existing sections' behaviors, by component root. Each runs in the `ready` queue (its own
 * task); the ones that wait on `ready` again inside start one more task later, as they always did.
 */
const behaviors: Array<[string, Init]> = [
  ['[data-compare]', (el) => ready.then(() => initCompare(el))],
  ['[data-gallery]', (el) => ready.then(() => initGallery(el))],
  ['[data-pr]', (el) => initProcess(el)],
  [
    '[data-rv]',
    (el) =>
      ready.then(() => {
        initReviews(el);
        countRating(el);
      }),
  ],
  ['[data-faq]', initFaq],
  ['[data-ct]', initContact],
  ['[data-ft]', initFooter],
];

/** data-init modules, by name (src/components/**\/<name>.init.ts). */
const modules = new Map<string, () => Promise<{ init: Init }>>();
for (const [file, load] of Object.entries(import.meta.glob<{ init: Init }>('../components/**/*.init.ts'))) {
  const name = file.slice(file.lastIndexOf('/') + 1, -'.init.ts'.length);
  if (modules.has(name)) console.error(`[init] two modules are named ${name}.init.ts`);
  modules.set(name, load);
}

/** Keep the static contour map until the visitor opens the interactive view. */
function initArea(section: HTMLElement) {
  const button = section.querySelector<HTMLButtonElement>('[data-area-activate]');
  if (!button) return;
  button.hidden = false;
  button.addEventListener('click', async () => {
    if (button.getAttribute('aria-busy') === 'true') return;
    button.setAttribute('aria-busy', 'true');
    button.textContent = 'Loading map…';
    try {
      const { mountArea } = await import('../components/area/area');
      if (button === document.activeElement) section.querySelector<HTMLElement>('h2')?.focus({ preventScroll: true });
      button.hidden = true;
      section.classList.remove('is-still');
      mountArea(section);
      ScrollTrigger.refresh();
    } catch {
      section.classList.add('is-still');
      button.hidden = false;
      button.textContent = 'Retry service area map';
    } finally {
      button.removeAttribute('aria-busy');
    }
  });
}

/**
 * Blocks below the first screen set themselves up when they come within ~1.5 screens of the
 * viewport (a fast scroll or an anchor jump still lands on a ready block). Their reveal start
 * states are already in place (html.rv), so nothing shows before it should.
 * Block → "set it up now" (for a replayed tap); resolves once every root of the block has run
 * its setup, including a data-init module that had to be fetched first.
 */
const setUpNow = new Map<Element, () => Promise<unknown>>();

function armBlocks() {
  const blocks = new Map<Element, Array<() => unknown>>();
  const add = (el: HTMLElement, setup: () => unknown) => {
    const b = blockOf(el);
    if (!blocks.has(b)) blocks.set(b, []);
    blocks.get(b)!.push(setup);
  };
  for (const [sel, init] of behaviors) document.querySelectorAll<HTMLElement>(sel).forEach((el) => add(el, () => init(el)));
  document.querySelectorAll<HTMLElement>('[data-init]').forEach((el) => {
    for (const name of (el.dataset.init || '').split(/\s+/).filter(Boolean)) {
      const load = modules.get(name);
      if (!load) {
        console.error(`[init] no module ${name}.init.ts for`, el);
        continue;
      }
      // fetched when the block comes near, then run in the `ready` queue like the others
      add(el, () => load().then((m) => new Promise<unknown>((resolve) => ready.then(() => resolve(run(() => m.init(el)))))));
    }
  });
  const setUp = new Set<Element>();
  for (const [block, setups] of blocks) {
    let started: Promise<unknown> | null = null;
    // (through the `ready` queue: blocks that arrive together still set up one per task)
    const go = () => (started ??= new Promise((resolve) => ready.then(() => resolve(Promise.all(setups.map((s) => Promise.resolve(run(s)).catch(console.error)))))).then(() => setUp.add(block)));
    whenNear(block, go, '150% 0px');
    setUpNow.set(block, go);
  }
  // A link that a block's script turns into something else (data-replay: the ADU section's "Get a
  // price" opens its form): tapped before the block is set up, it waits for it, then runs again.
  document.addEventListener('click', (e) => {
    const a = (e.target as Element | null)?.closest?.<HTMLElement>('[data-replay]');
    if (!a) return;
    const block = blockOf(a), go = setUpNow.get(block);
    if (!go || setUp.has(block)) return;
    e.preventDefault();
    e.stopPropagation();
    void go().then(() => a.isConnected && a.click());
  }, true);
}

/** Resolves after the next frame has been rendered (its style and layout done). */
const nextFrame = () => new Promise<void>((r) => requestAnimationFrame(() => setTimeout(r, 0)));

export async function start() {
  await sectionsShown();
  armReveals();
  run(initSmoothScroll);
  run(initChrome);
  await yieldToMain();
  run(initCursor); // (its styles come with the below-the-fold CSS, applied by now)
  run(initHero);
  run(initServices);
  markReady();
  await drained();
  await nextFrame();
  run(initReveals);
  await yieldToMain();
  armBlocks();
  document.querySelectorAll<HTMLElement>('[data-area]').forEach((el) => run(() => initArea(el)));
  await yieldToMain();

  // Taps on controls made before the scripts ran, kept by the inline boot in Base.astro (each
  // control once; only a tap under 1.5 s old with no scroll since): their block is set up
  // first (a data-init module is fetched and run), then the tap is replayed.
  const taps = (window as unknown as { __luTapsOff?: () => HTMLElement[] }).__luTapsOff?.() ?? [];
  if (taps.length) {
    await Promise.all(taps.map((el) => setUpNow.get(blockOf(el))?.()));
    await drained();
    taps.forEach((el) => el.isConnected && el.click());
  }

  // Layout can shift once webfonts and late images settle — re-measure triggers then (only if
  // they had not settled already when the triggers were measured).
  if (document.fonts && document.fonts.status !== 'loaded') document.fonts.ready.then(() => ScrollTrigger.refresh());
  if (document.readyState !== 'complete') window.addEventListener('load', () => ScrollTrigger.refresh(), { once: true });
  // Warm the line-split plugin while idle, so the first heading reveal never waits on it.
  idle(3000).then(() => loadSplitText()).catch(() => {});
}
