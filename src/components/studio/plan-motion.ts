import { designEase } from './design-motion';

// The compositor moves the paper edge while RAF moves the building and the ink.
// Sampling their shared curve keeps the two within half a pixel on a 900px sheet.
const stops = Array.from({ length: 65 }, (_, i) => designEase(i / 64).toFixed(5));
const timing = `linear(${stops.join(',')})`;
const planEasing = typeof CSS !== 'undefined' && CSS.supports('animation-timing-function', timing)
  ? timing : 'cubic-bezier(.32,0,.35,1)';

export function planTiming(reduced: boolean): KeyframeAnimationOptions {
  return {
    duration: reduced ? 120 : 500,
    easing: reduced ? 'cubic-bezier(.333333,1,.666667,1)' : planEasing,
    fill: 'forwards',
  };
}

/** Move corresponding SVG geometry in floor coordinates. The current attributes remain a
 * complete sample, so a new edit can start there without replaying either endpoint. */
export function morphPlan(from: SVGSVGElement, to: SVGSVGElement): () => void {
  const paint: ((t: number) => void)[] = [];
  const cleanup: (() => void)[] = [];
  const numeric = /-?(?:\d*\.\d+|\d+)(?:e[+-]?\d+)?/gi;
  const coordinates = ['viewBox', 'x', 'y', 'x1', 'y1', 'x2', 'y2', 'width', 'height', 'cx', 'cy', 'r', 'font-size', 'd', 'transform'];

  function move(a: Element, b: Element): boolean {
    const steps: ((t: number) => void)[] = [];
    const old = [a, ...a.querySelectorAll('*')], next = [b, ...b.querySelectorAll('*')];
    if (old.length !== next.length) return false;
    for (let i = 0; i < old.length; i++) {
      const u = old[i], v = next[i];
      if (u.tagName !== v.tagName) return false;
      for (const name of coordinates) {
        const start = u.getAttribute(name), end = v.getAttribute(name);
        if (start === end) continue;
        if (!start || !end || start.replace(numeric, '#') !== end.replace(numeric, '#')) return false;
        const a = (start.match(numeric) || []).map(Number), b = (end.match(numeric) || []).map(Number);
        const parts = end.split(numeric);
        steps.push(t => {
          if (t === 1) { v.setAttribute(name, end); return; }
          let value = parts[0];
          for (let j = 0; j < a.length; j++) value += +(a[j] + (b[j] - a[j]) * t).toFixed(4) + parts[j + 1];
          v.setAttribute(name, value);
        });
      }
      if (!u.children.length && !v.children.length && u.textContent !== v.textContent) {
        const original = u.textContent, target = v.textContent;
        steps.push(t => { const text = t < .5 ? original : target; if (v.textContent !== text) v.textContent = text; });
      }
    }
    paint.push(...steps);
    return true;
  }

  // The viewport is also in floor coordinates. A single SVG keeps the wall and its
  // openings on the same camera path as dimensions and room names.
  const a = from.viewBox.baseVal, b = to.viewBox.baseVal;
  const origin = [a.x, a.y, a.width, a.height], target = [b.x, b.y, b.width, b.height];
  paint.push(t => to.setAttribute('viewBox', origin.map((n, i) => n + (target[i] - n) * t).join(' ')));

  const old = Array.from(from.children) as SVGElement[], used = new Set<SVGElement>();
  function fade(node: SVGElement, start: number, end: number) {
    const label = node.dataset.part?.startsWith('label-');
    paint.push(t => {
      const progress = label ? (end ? Math.max(0, (t - .45) / .55) : Math.min(1, t / .45)) : t;
      node.style.opacity = String(start + (end - start) * progress);
    });
    cleanup.push(() => { if (end) node.style.removeProperty('opacity'); else node.remove(); });
  }
  for (const node of Array.from(to.children) as SVGElement[]) {
    const key = node.dataset.part;
    const previous = key && old.find(el => {
      if (used.has(el) || el.dataset.part !== key) return false;
      if (move(el, node)) return true;
      // Dimensions and line breaks can change while a room keeps the same name.
      // Move the lettered group as one label, even when its number of text runs changes.
      if (!key.startsWith('label-') || !(el instanceof SVGGElement) || !(node instanceof SVGGElement)) return false;
      const a = el.getBBox(), b = node.getBBox(), transform = el.transform.baseVal.consolidate()?.matrix;
      const dx = a.x + a.width / 2 + (transform?.e || 0) - b.x - b.width / 2;
      const dy = a.y + a.height / 2 + (transform?.f || 0) - b.y - b.height / 2;
      paint.push(t => node.setAttribute('transform', `translate(${dx * (1 - t)} ${dy * (1 - t)})`));
      cleanup.push(() => node.removeAttribute('transform'));
      return true;
    });
    if (previous) {
      used.add(previous);
      if (previous.style.opacity) fade(node, Number(previous.style.opacity), 1);
    } else fade(node, 0, 1);
  }
  // Place retiring elements in drawing order, below the next retained sibling. This
  // keeps a removed room's floor underneath its partitions, fixtures and lettering.
  for (const [i, previous] of old.entries()) if (!used.has(previous)) {
    const anchor = old.slice(i + 1).find(el => used.has(el));
    const before = anchor && Array.from(to.children).find(el => (el as SVGElement).dataset.part === anchor.dataset.part);
    const ghost = previous.cloneNode(true) as SVGElement;
    to.insertBefore(ghost, before || null);
    fade(ghost, Number(previous.style.opacity || 1), 0);
  }
  const start = performance.now();
  let raf = 0;
  function frame(now: number) {
    const progress = Math.min(1, Math.max(0, (now - start) / 500)), t = designEase(progress);
    for (const apply of paint) apply(t);
    if (progress < 1) raf = requestAnimationFrame(frame);
    else for (const done of cleanup) done();
  }
  frame(start);
  return () => cancelAnimationFrame(raf);
}
