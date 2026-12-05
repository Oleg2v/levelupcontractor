import { whenNear } from '../../scripts/lazy';

/** Keep the architect's rendering visible until the visitor requests a live canvas. */
export function init(root: HTMLElement) {
  const view = root.querySelector<HTMLElement>('[data-cfg-view]')!;
  const canvas = view.querySelector<HTMLCanvasElement>('[data-cfg-canvas]')!;
  const start = view.querySelector<HTMLButtonElement>('[data-cfg-preview-start]')!;
  const showPoster = whenNear(view, () => {
    const source = view.querySelector('noscript[data-cfg-poster-source]')!;
    const poster = document.createElement('template');
    poster.innerHTML = source.textContent || '';
    source.before(poster.content);
    // Studio-lite consumes this same source when the canvas first becomes visible.
    source.textContent = '';
  }, '200px 0px');
  start.addEventListener('click', () => {
    showPoster();
    canvas.hidden = false;
    start.hidden = true;
    canvas.focus({ preventScroll: true });
  }, { once: true });
  start.hidden = false;
}
