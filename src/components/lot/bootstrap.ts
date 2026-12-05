/** Each address owns its requests, animation and GPU resources until the next selection. */
import type { LotData } from './data';
import type { LotStage } from './scene/stage';

type Play = ReturnType<typeof import('./play')['initPlay']>;
type Flight = ReturnType<typeof import('./map')['fly']>;
type FlightDetail = { match: import('./county').Match; lot: Promise<LotData | null>; signal?: AbortSignal };

export function mountPlanner(root: HTMLElement) {
  const host = root.querySelector<HTMLElement>('#lot-stage')!;
  const mapHost = root.querySelector<HTMLElement>('#lot-map')!;
  let stage: LotStage | undefined, play: Play | undefined, data: LotData | undefined;
  let releaseLead: (() => void) | undefined;
  let life = new AbortController();
  function reset() {
    life.abort();
    life = new AbortController();
    releaseLead?.(); releaseLead = undefined;
    play?.dispose(); play = undefined;
    stage?.dispose(); stage = undefined;
    data = undefined;
    host.replaceChildren();
    mapHost.replaceChildren();
    root.querySelector('.lot-confirm')?.remove();
  }
  const error = (message: string, consultation = false) =>
    document.dispatchEvent(new CustomEvent('lot:error', {detail:{message,consultation}}));
  async function show(next: LotData, signal: AbortSignal, flight?: Flight) {
    const {createStage} = await import('./scene/stage');
    if (signal.aborted) return;
    root.dataset.mode = flight ? 'flight' : 'model';
    try { stage = createStage(host, next); } catch (err) {
      if (!(err instanceof DOMException && err.name === 'NotSupportedError')) throw err;
      flight?.dispose();
      error('The 3D lot model needs WebGL 2, which is unavailable in this browser.', true);
      return;
    }
    if (signal.aborted) return;
    data = next;
    if (flight && data.location) await flight.match(stage, data);
    else flight?.dispose();
    if (signal.aborted) return;
    document.dispatchEvent(new CustomEvent('lot:ready', {detail:data}));
    const {initPlay} = await import('./play');
    if (signal.aborted) return;
    const currentStage = stage;
    const currentPlay = play = initPlay(currentStage, next);
    const {connectLead} = await import('./consultation');
    if (signal.aborted) return;
    const accept = () => { releaseLead = connectLead(next, currentStage, currentPlay); };
    // A street estimate can point at the neighbor's house. Attach a plan only
    // once its parcel is confirmed; the site's general contact route stays available.
    if (next.exact === false) await confirmParcel(next, currentStage, signal, accept);
    else accept();
  }
  async function load(next: LotData) {
    reset();
    const signal = life.signal;
    try { await show(next, signal); } catch (err) {
      if (!signal.aborted) { error('The model could not open on this device. Try again or change lot.'); throw err; }
    }
  }
  async function confirmParcel(current: LotData, currentStage: LotStage, signal: AbortSignal, accept: () => void) {
    const {centerOf} = await import('./edges');
    if (signal.aborted) return;
    currentStage.pulseParcel();
    const prompt = document.createElement('form');
    prompt.className = 'lot-confirm';
    prompt.setAttribute('aria-label', 'Confirm your lot');
    prompt.innerHTML = '<p>Is this your lot?</p><span role="status"></span><div class="lot-confirm-actions"><button type="submit">Yes, use this lot</button></div>';
    const actions = prompt.querySelector<HTMLElement>('.lot-confirm-actions')!;
    const status = prompt.querySelector<HTMLElement>('[role="status"]')!;
    const select = document.createElement('select');
    select.setAttribute('aria-label', 'Lot to use, by distance and direction from the suggested lot');
    select.add(new Option('Suggested lot', '-1'));
    const [cx,cy] = centerOf(current.lot.rings[0]);
    const directions = ['north','northeast','east','southeast','south','southwest','west','northwest'];
    const choices = current.neighbors.flatMap((ring, index) => {
      if (!/^\d{10}$/.test(current.neighborAins?.[index] ?? '')) return [];
      const [x,y] = centerOf(ring);
      const distance = Math.hypot(x-cx,y-cy);
      const direction = directions[(Math.round(Math.atan2(x-cx,y-cy) / (Math.PI/4)) + 8) % 8];
      return [{index, distance, label: Math.round(distance) + ' ft ' + direction}];
    }).sort((a,b) => a.distance-b.distance);
    for (const choice of choices) select.add(new Option(choice.label, String(choice.index)));
    if (choices.length) actions.prepend(select);
    const instructions = choices.length ? 'Tap a nearby lot or choose one below.' : 'Confirm the highlighted parcel.';
    status.textContent = instructions;
    root.querySelector('.lot-drawing')!.append(prompt);
    const local = new AbortController();
    signal.addEventListener('abort', () => local.abort(), {once:true});
    let pending: AbortController | undefined;
    local.signal.addEventListener('abort', () => pending?.abort(), {once:true});
    const focusModel = () => host.querySelector<HTMLCanvasElement>('#lot-adu')?.focus({preventScroll:true});
    async function useNeighbor(index: number) {
      const ain = current.neighborAins?.[index];
      if (!ain) return;
      const restoreFocus = prompt.contains(document.activeElement);
      pending?.abort();
      const request = new AbortController();
      pending = request;
      select.value = String(index);
      currentStage.focusParcel(index);
      status.textContent = 'Reading the selected lot…';
      try {
        const {fetchLotByAin} = await import('./county');
        if (request.signal.aborted) return;
        const lot = await fetchLotByAin(ain, request.signal);
        if (request.signal.aborted) return;
        if (!lot) throw new Error('No parcel.');
        const selected = {...lot,exact:true};
        await load(selected);
        if (restoreFocus && data === selected && document.activeElement === document.body) focusModel();
      } catch {
        if (!request.signal.aborted) status.textContent = 'This record could not be read. Choose another lot or try again.';
      }
    }
    select.addEventListener('change', () => {
      pending?.abort();
      status.textContent = instructions;
      const index = Number(select.value);
      if (index === -1) currentStage.view('orbit');
      else currentStage.focusParcel(index);
    });
    prompt.addEventListener('submit', event => {
      event.preventDefault();
      const index = Number(select.value);
      if (index !== -1) { void useNeighbor(index); return; }
      if (local.signal.aborted) return;
      local.abort();
      prompt.remove();
      accept();
      focusModel();
    });
    let start = [0,0];
    host.addEventListener('pointerdown', e => { start = [e.clientX,e.clientY]; }, {signal:local.signal});
    host.addEventListener('pointerup', e => {
      if (Math.hypot(e.clientX-start[0], e.clientY-start[1]) <= 6)
        void useNeighbor(currentStage.pickLot(e.clientX, e.clientY));
    }, {signal:local.signal});
  }
  let interactive = false;
  document.addEventListener('lot:intent', async event => {
    if (interactive) return;
    if ((event as CustomEvent).detail?.idle && import.meta.env.PROD) {
      try {
        const response = await fetch('/lot-planner-chunks.json');
        if (!response.ok || interactive) return;
        const paths: string[] = await response.json();
        for (const path of paths) {
          if (!path.startsWith('/_a/') || interactive) continue;
          const hint = document.createElement('link');
          hint.rel = 'modulepreload'; hint.fetchPriority = 'low'; hint.crossOrigin = 'anonymous';
          hint.href = path;
          document.head.append(hint);
        }
      } catch { /* The normal dynamic import still works with prefetch blocked. */ }
    } else {
      interactive = true;
      void Promise.allSettled([import('./scene/stage'), import('./map')]);
    }
  });
  document.addEventListener('lot:locating', () => {
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches)
      void import('./map').then(m => m.warmOverview()).catch(() => {});
  }, {once:true});
  document.addEventListener('lot:load', event => { void load((event as CustomEvent<LotData>).detail).catch(() => {}); });
  document.addEventListener('lot:reset', reset);
  document.addEventListener('lot:flight', async event => {
    reset();
    const operation = life;
    const signal = operation.signal;
    const detail = (event as CustomEvent<FlightDetail>).detail;
    // Reduced-motion visitors can edit the address while the prior block is loading.
    // That lookup must never reveal its lot or erase the newer address with an error.
    detail.signal?.addEventListener('abort', () => operation.abort(), {once:true, signal});
    const records = detail.lot.catch(() => null);
    let flight: Flight = null;
    try {
      if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
        const {fly} = await import('./map');
        if (signal.aborted) return;
        try { flight = fly(mapHost, detail.match, signal); } catch { /* Records can still open without a basemap. */ }
      }
      const surveyed = records.then(lot => {
        if (lot && !signal.aborted) flight?.records(lot);
        return lot;
      });
      const [lot] = await Promise.all([surveyed, flight?.arrived]);
      if (signal.aborted) return;
      if (!lot) { flight?.dispose(); error('County records are unavailable for this address. Enter dimensions to continue.'); return; }
      await show(lot, signal, flight);
    } catch {
      flight?.dispose();
      if (!signal.aborted) error('The model could not open. Change lot or enter dimensions to try again.');
    }
  });
  window.addEventListener('pagehide', event => { if (!event.persisted) reset(); });
  if (new URLSearchParams(location.search).has('lot-debug')) {
    Object.assign(window, {__lot: {load, get stage(){return stage;}, get state(){return play?.state ?? {ready:false};},
      get data(){return data;}, place:(x:number,y:number,rotation:number) => play?.place(x,y,rotation),
      set:(key:string,value:unknown) => play?.set(key,value), view:(v:'orbit'|'top') => play?.view(v)}});
  }
}
