/** Each address owns its requests, animation and GPU resources until the next selection. */
import type { LotData } from './data';
import type { LotStage } from './scene/stage';

type Play = ReturnType<typeof import('./play')['initPlay']>;
type Flight = ReturnType<typeof import('./map')['fly']>;
type FlightDetail = { match: import('./county').Match; lot: Promise<LotData | null> };

export function mountPlanner(root: HTMLElement) {
  const host = root.querySelector<HTMLElement>('#lot-stage')!;
  const mapHost = root.querySelector<HTMLElement>('#lot-map')!;
  let stage: LotStage | undefined, play: Play | undefined, data: LotData | undefined;
  let life = new AbortController();
  function reset() {
    life.abort();
    life = new AbortController();
    play?.dispose(); play = undefined;
    stage?.dispose(); stage = undefined;
    data = undefined;
    host.replaceChildren();
    root.querySelector('.lot-confirm')?.remove();
  }
  const error = (message: string) => document.dispatchEvent(new CustomEvent('lot:error', {detail:{message}}));
  async function show(next: LotData, signal: AbortSignal, flight?: Flight) {
    const {createStage} = await import('./scene/stage');
    if (signal.aborted) return;
    root.dataset.mode = flight ? 'flight' : 'model';
    stage = createStage(host, next);
    if (signal.aborted) return;
    data = next;
    if (flight && data.location) await flight.match(stage, data);
    else flight?.dispose();
    if (signal.aborted) return;
    document.dispatchEvent(new CustomEvent('lot:ready', {detail:data}));
    const {initPlay} = await import('./play');
    if (signal.aborted) return;
    play = initPlay(stage, data);
    if (data.exact === false) confirmParcel(data, stage, signal);
  }
  async function load(next: LotData) {
    reset();
    const signal = life.signal;
    try { await show(next, signal); } catch (err) {
      if (!signal.aborted) { error('The model could not open on this device. Try again or change lot.'); throw err; }
    }
  }
  function confirmParcel(current: LotData, currentStage: LotStage, signal: AbortSignal) {
    currentStage.pulseParcel();
    const prompt = document.createElement('div');
    prompt.className = 'lot-confirm';
    prompt.innerHTML = '<p>Is this your lot?</p><span>Tap a neighboring lot to select it.</span><button type="button">Yes, use this lot</button>';
    root.querySelector('.lot-drawing')!.append(prompt);
    const local = new AbortController();
    signal.addEventListener('abort', () => local.abort(), {once:true});
    prompt.querySelector('button')!.onclick = () => { local.abort(); prompt.remove(); };
    let selection = 0;
    let start = [0,0];
    host.addEventListener('pointerdown', e => { start = [e.clientX,e.clientY]; }, {signal:local.signal});
    host.addEventListener('pointerup', async e => {
      if (Math.hypot(e.clientX-start[0], e.clientY-start[1]) > 6) return;
      const idx = currentStage.pickLot(e.clientX, e.clientY);
      const ain = current.neighborAins?.[idx];
      if (!ain) return;
      const request = ++selection;
      currentStage.focusParcel(idx);
      prompt.querySelector('span')!.textContent = 'Reading the selected lot…';
      try {
        const {fetchLotByAin} = await import('./county');
        const lot = await fetchLotByAin(ain, local.signal);
        if (request !== selection || local.signal.aborted) return;
        if (!lot) throw new Error('No parcel.');
        await load({...lot,exact:true});
      } catch {
        if (!local.signal.aborted && request === selection) {
          currentStage.view('orbit');
          prompt.querySelector('span')!.textContent = 'This record could not be read. Tap to try again.';
        }
      }
    }, {signal:local.signal});
  }
  document.addEventListener('lot:intent', () => {
    void Promise.allSettled([import('./scene/stage'), import('./map')]);
  }, {once:true});
  document.addEventListener('lot:load', event => { void load((event as CustomEvent<LotData>).detail).catch(() => {}); });
  document.addEventListener('lot:reset', reset);
  document.addEventListener('lot:flight', async event => {
    reset();
    const signal = life.signal;
    const detail = (event as CustomEvent<FlightDetail>).detail;
    const records = detail.lot.catch(() => null);
    let flight: Flight = null;
    try {
      if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
        const {fly} = await import('./map');
        if (signal.aborted) return;
        try { flight = fly(mapHost, detail.match, signal); } catch { /* Records can still open without a basemap. */ }
      }
      const [lot] = await Promise.all([records, flight?.arrived]);
      if (signal.aborted) return;
      if (!lot) { flight?.dispose(); error('County records are unavailable for this address. Enter dimensions to continue.'); return; }
      await show(lot, signal, flight);
    } catch {
      flight?.dispose();
      if (!signal.aborted) error('The model could not open. Change lot or enter dimensions to try again.');
    }
  });
  window.addEventListener('pagehide', reset);
  if (new URLSearchParams(location.search).has('lot-debug')) {
    Object.assign(window, {__lot: {load, get stage(){return stage;}, get state(){return play?.state ?? {ready:false};},
      get data(){return data;}, place:(x:number,y:number,rotation:number) => play?.place(x,y,rotation),
      set:(key:string,value:unknown) => play?.set(key,value), view:(v:'orbit'|'top') => play?.view(v)}});
  }
}
