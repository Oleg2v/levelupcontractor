/**
 * App entry — the only script the page's HTML asks for, and a tiny one. Nothing else is fetched
 * until the first contentful paint has happened: then boot.ts loads GSAP, Lenis and the section
 * behavior and starts them in small tasks (no long main-thread task during load).
 *
 * Content never waits for any of it: everything is visible and usable without JS (anchors,
 * links and forms are native), scroll reveals arm only for what the reader has not reached
 * yet (motion.ts armReveals), and a tap on a control before the scripts run is replayed.
 */
let started = false;
let booted: Promise<unknown> = Promise.resolve();

function start() {
  if (started) return;
  started = true;
  // (a task after the paint, so the work never lands inside the frame that paints)
  booted = new Promise((resolve) =>
    setTimeout(() => {
      import('./boot')
        .then((m) => m.boot())
        .catch((e) => {
          console.error('[boot]', e);
          // (a chunk that did not arrive: the page falls back to its no-JS self, Base.astro)
          (window as unknown as { __luFail?: () => void }).__luFail?.();
        })
        .finally(() => resolve(undefined));
    }, 0),
  );
  void booted.then(maybeReview);
}

/** Start right after the first contentful paint. (Not on `load`: with few resources it can
 *  fire before the first paint.) */
function afterFirstPaint(run: () => void) {
  const painted = () => performance.getEntriesByName('first-contentful-paint').length > 0;
  if (painted()) return run();
  if (typeof PerformanceObserver !== 'undefined' && PerformanceObserver.supportedEntryTypes?.includes('paint')) {
    const po = new PerformanceObserver(() => {
      if (!painted()) return;
      po.disconnect();
      run();
    });
    po.observe({ type: 'paint', buffered: true });
    setTimeout(run, 4000); // a tab opened in the background never paints until it is shown
  } else {
    // no paint timing: two frames after the document is parsed
    requestAnimationFrame(() => requestAnimationFrame(run));
  }
}

afterFirstPaint(start);

// Review comments layer (owner + designer only): ?review, ?review=<code>, #review or a saved review
// sign-in. Everyone else never downloads it; this cheap check is all that runs for visitors.
const review = () => import('../components/review/review').then((m) => m.initReview()).catch((e) => console.error('[review]', e));
const reviewSignedIn = () => {
  try {
    return !!localStorage.getItem('lu-review-token');
  } catch {
    return false;
  }
};
function maybeReview() {
  if (/[?&]review(=|&|$)/.test(location.search) || location.hash === '#review' || reviewSignedIn()) void review();
  else addEventListener('hashchange', () => location.hash === '#review' && void booted.then(review));
}
