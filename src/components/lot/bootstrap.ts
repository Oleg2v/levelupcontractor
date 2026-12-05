/** Each address owns its requests, animation and GPU resources until the next selection. */
import type { LotData } from './data';
import type { LotStage } from './scene/stage';

export function mountPlanner(root: HTMLElement) {
  const host = root.querySelector<HTMLElement>('#lot-stage')!;
  let stage: LotStage | undefined, data: LotData | undefined;
  let life = new AbortController();
  function reset() {
    life.abort();
    life = new AbortController();
    stage?.dispose(); stage = undefined;
    data = undefined;
    host.replaceChildren();
    root.querySelector('.lot-confirm')?.remove();
  }
  const error = (message: string) => document.dispatchEvent(new CustomEvent('lot:error', {detail:{message}}));
  async function show(next: LotData, signal: AbortSignal) {
    const {createStage} = await import('./scene/stage');
    if (signal.aborted) return;
    root.dataset.mode = 'model';
    stage = await createStage(host, next);
    if (signal.aborted) return;
    data = next;
    document.dispatchEvent(new CustomEvent('lot:ready', {detail:data}));

  }
  async function load(next: LotData) {
    reset();
    const signal = life.signal;
    try { await show(next, signal); } catch (err) {
      if (!signal.aborted) { error('The model could not open on this device. Try again or change lot.'); throw err; }
    }
  }
  document.addEventListener('lot:intent', () => {
    void import('./scene/stage').catch(() => {});
  }, {once:true});
  document.addEventListener('lot:load', event => { void load((event as CustomEvent<LotData>).detail).catch(() => {}); });
  document.addEventListener('lot:reset', reset);
  document.addEventListener('lot:flight', async event => {
    reset();
    const signal = life.signal;
    const next = await (event as CustomEvent<{lot: Promise<LotData | null>}>).detail.lot.catch(() => null);
    if (next && !signal.aborted) await load(next);
  });
  window.addEventListener('pagehide', reset);
  if (new URLSearchParams(location.search).has('lot-debug')) {
    Object.assign(window, {__lot: {load, get stage(){return stage;}, get state(){return {ready: Boolean(stage)};}, get data(){return data;}, view:(v:'orbit'|'top') => stage?.view(v)}});
  }
}
