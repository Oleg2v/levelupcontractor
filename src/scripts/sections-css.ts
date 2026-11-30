/**
 * The sections after the first screen join the page in page order, driven by the inline boot
 * script (Base.astro, base.css .cv): Services right after the first paint, the others once the
 * below-the-fold stylesheet (split off at build time, integrations/first-paint.mjs) has applied.
 * Anything that measures the page (pins, triggers, anchors) waits for this first.
 */
type Shown = (fn: () => void) => void;

let shown: Promise<void> | null = null;

/** Resolves once every section has joined the page with its styles. */
export function sectionsShown(): Promise<void> {
  return (shown ??= new Promise((resolve) => {
    const wait = (window as unknown as { __luShown?: Shown }).__luShown;
    if (wait) wait(resolve);
    else resolve(); // (no boot script: every section is already in the page)
  }));
}
