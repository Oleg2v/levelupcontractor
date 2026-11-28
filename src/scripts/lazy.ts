/**
 * Run a loader once when an element approaches the viewport.
 * Used to keep three.js and MapLibre out of the initial bundle (Lighthouse).
 */
export function whenNear(el: Element, load: () => void | Promise<unknown>, rootMargin = '120% 0px') {
  let done = false;
  const run = () => {
    if (done) return;
    done = true;
    io.disconnect();
    void load();
  };
  const io = new IntersectionObserver((entries) => entries.some((e) => e.isIntersecting) && run(), { rootMargin });
  io.observe(el);
  return run; // call to force-load (e.g. user clicked a nav link to that section)
}

/** Resolve after the browser is idle (or after a timeout). */
export function idle(timeout = 1200): Promise<void> {
  return new Promise((resolve) => {
    const ric = (window as unknown as { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number })
      .requestIdleCallback;
    if (ric) ric(() => resolve(), { timeout });
    else setTimeout(resolve, 200);
  });
}

/** Yield to the main thread between chunks of setup work (keeps TBT low). */
export function yieldToMain(): Promise<void> {
  const sch = (globalThis as unknown as { scheduler?: { yield?: () => Promise<void> } }).scheduler;
  if (sch?.yield) return sch.yield();
  return new Promise((r) => setTimeout(r, 0));
}
