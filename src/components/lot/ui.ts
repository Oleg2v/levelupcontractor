/** Address lookup is independent of the drawing engine. Each edit cancels the preceding
 * lookup so late County responses cannot replace a newer site or a manual model. */
import { permitAuthority, residential, type LotData } from './data';
import { takeLotAddress } from './entry-address';
import type { Suggestion } from './county';

const NO_MATCH = 'This address wasn’t found in Los Angeles County records. For Ventura County or an unlisted address, enter your dimensions.';
const UNAVAILABLE = 'County records are unavailable. Try the address again or enter dimensions to draw a typical lot.';
// Match the locality at the end of an address, with or without commas. Oak Park
// Avenue in Los Angeles is a street name and still belongs in the County search.
const isVentura = (text: string) => /(?:^|[\s,])(?:Oak Park|Thousand Oaks|Simi Valley)(?:[\s,]+(?:CA|California))?(?:[\s,]+\d{5}(?:-\d{4})?)?(?:[\s,]+USA?)?$/i.test(text.trim());
const format = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });

export function initLookup(root: HTMLElement) {
  const get = <T extends HTMLElement = HTMLElement>(s: string) => root.querySelector<T>(s)!;
  const input = get<HTMLInputElement>('#lot-address');
  const search = get<HTMLFormElement>('#lot-search');
  const list = get<HTMLUListElement>('#lot-options');
  const nav = document.querySelector<HTMLElement>('.nav');
  const status = get('#lot-status');
  const manual = get<HTMLFormElement>('#lot-manual');
  const flightManual = get<HTMLButtonElement>('#lot-flight-status button');
  const flightStatus = get('#lot-flight-status span');
  // Global chrome normally points at an in-page contact band. The planner's
  // consultation includes the plan when available, and uses the site contact page on entry.
  document.querySelectorAll<HTMLAnchorElement>('.nav__cta, .menu__cta, .sticky-cta a[href="#contact"]').forEach(link => {
    link.href = '/contact-us/#contact';
    link.addEventListener('click', event => {
      const consult = get<HTMLButtonElement>('#lot-lead button');
      if (!consult || root.dataset.mode !== 'model' || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      const menuToggle = link.closest('#menu') && document.querySelector<HTMLButtonElement>('[data-menu-toggle][aria-expanded="true"]');
      if (menuToggle) menuToggle.click();
      (menuToggle || link).focus({preventScroll:true});
      consult.click();
    });
  });
  let options: Suggestion[] = [];
  let active = -1;
  let request: AbortController | undefined;
  let timeout: number | undefined;
  let slow: number | undefined;
  let waitingForSuggestions = false;
  let intentSent = false;

  function intent() {
    if (intentSent) return;
    intentSent = true;
    document.dispatchEvent(new CustomEvent('lot:intent', { detail: { idle: false } }));
    document.removeEventListener('pointermove', nearInput);
  }
  function nearInput(e: PointerEvent) {
    const r = input.getBoundingClientRect();
    if (e.clientX >= r.left - 64 && e.clientX <= r.right + 64 && e.clientY >= r.top - 64 && e.clientY <= r.bottom + 64) intent();
  }
  document.addEventListener('pointermove', nearInput, { passive: true });
  input.addEventListener('focus', intent);
  const idle = () => window.setTimeout(() => {
    if (!intentSent) document.dispatchEvent(new CustomEvent('lot:intent', { detail: { idle: true } }));
  }, 2000);
  if (document.readyState === 'complete') idle();
  else window.addEventListener('load', idle, { once: true });

  function close() {
    list.hidden = true;
    list.replaceChildren();
    input.setAttribute('aria-expanded', 'false');
    input.removeAttribute('aria-activedescendant');
    active = -1;
    options = [];
  }
  function cancel() {
    window.clearTimeout(timeout);
    request?.abort();
    request = undefined;
    settled();
    close();
  }
  function dismissSuggestions() {
    if (waitingForSuggestions) {
      cancel();
      status.textContent = '';
    } else if (!list.hidden) close();
  }
  function mode(value: string) {
    root.dataset.mode = value;
    manual.hidden = value !== 'manual';
  }
  function failure(message: string, consultation = false) {
    cancel();
    document.dispatchEvent(new Event('lot:reset'));
    mode('arrival');
    status.textContent = message;
    if (consultation) {
      const contact = document.createElement('a');
      contact.href = '/contact-us/#contact';
      contact.textContent = 'Get a free consultation';
      status.append(' ', contact);
      contact.focus({preventScroll:true});
    }
  }
  function pending(text: string) {
    search.setAttribute('aria-busy', 'true');
    status.textContent = text;
    flightStatus.textContent = 'Locating your block…';
    clearTimeout(slow);
    slow = window.setTimeout(() => {
      status.textContent = 'The County is taking longer to respond. You can keep waiting or enter your dimensions.';
      flightStatus.textContent = 'County records are taking longer to arrive.';
      flightManual.hidden = false;
    }, 6000);
  }
  function settled() {
    waitingForSuggestions = false;
    clearTimeout(slow);
    search.removeAttribute('aria-busy');
    flightManual.hidden = true;
  }

  // Fit above the keyboard, including when iOS pans its visual viewport.
  function fitList() {
    if (list.hidden) return;
    const bounds = list.parentElement!.getBoundingClientRect();
    const vv = window.visualViewport;
    const top = vv?.offsetTop ?? 0;
    const bottom = top + (vv?.height ?? window.innerHeight);
    // The suggestions float from the input border. Keep the first match below
    // the fixed navigation even when the list opens upward in landscape.
    const below = bottom - bounds.bottom - 8;
    const above = bounds.top - Math.max(top, nav?.getBoundingClientRect().bottom ?? 0) - 8;
    const up = below < 110 && above > below;
    list.toggleAttribute('data-above', up);
    list.style.setProperty('--list-room', Math.max(44, up ? above : below) + 'px');
  }
  // WebKit may send visualViewport.resize before a media-query layout settles.
  // Reposition again when the entry changes size around a focused address.
  new ResizeObserver(fitList).observe(get('.lot-entry'));
  window.addEventListener('resize', () => {
    if (!list.hidden) requestAnimationFrame(fitList);
  });
  window.addEventListener('scroll', fitList, { passive: true });
  window.visualViewport?.addEventListener('resize', fitList);
  window.visualViewport?.addEventListener('scroll', fitList);
  function show(matches: Suggestion[]) {
    close();
    if (!matches.length) {
      status.textContent = NO_MATCH;
      return;
    }
    status.textContent = '';
    options = matches;
    list.replaceChildren(...matches.map((option, i) => {
      const row = document.createElement('li');
      row.setAttribute('role', 'option');
      row.id = 'lot-option-' + i;
      row.setAttribute('aria-selected', 'false');
      row.textContent = option.text;
      row.addEventListener('pointerdown', e => { if (e.pointerType === 'mouse') e.preventDefault(); });
      row.addEventListener('click', () => void choose(option));
      return row;
    }));
    list.hidden = false;
    input.setAttribute('aria-expanded', 'true');
    fitList();
  }
  function lookup(submitted = false) {
    cancel();
    intent();
    const term = input.value.trim();
    status.textContent = '';
    if (term.length < 3) {
      if (submitted) {
        status.textContent = 'Enter your street number and street name.';
        input.focus({ preventScroll: true });
      }
      return;
    }
    if (isVentura(term)) { status.textContent = NO_MATCH; return; }
    const signal = (request = new AbortController()).signal;
    waitingForSuggestions = true;
    timeout = window.setTimeout(async () => {
      pending('Looking for matching addresses…');
      try {
        const { suggest, exactSuggestion } = await import('./county');
        const matches = await suggest(term, signal);
        if (signal.aborted) return;
        settled();
        const match = submitted && exactSuggestion(term, matches);
        if (match) { void choose(match); return; }
        show(matches);
        if (submitted && matches.length) {
          status.textContent = 'Choose your address from the matches.';
          input.focus({ preventScroll: true });
        }
      } catch {
        if (!signal.aborted) { settled(); status.textContent = UNAVAILABLE; }
      }
    }, 150);
  }
  async function choose(option?: Suggestion) {
    const term = option?.text ?? input.value.trim();
    if (!term) return;
    cancel();
    intent();
    input.value = term;
    if (isVentura(term)) { status.textContent = NO_MATCH; return; }
    pending('Finding your lot…');
    document.dispatchEvent(new Event('lot:locating'));
    const signal = (request = new AbortController()).signal;
    try {
      const { geocode, fetchLot } = await import('./county');
      const match = await geocode(term, option?.magicKey, signal);
      if (signal.aborted) return;
      if (!match) { failure(NO_MATCH); return; }
      input.blur();
      get('#lot-title').textContent = match.label;
      const lot = fetchLot(match, signal);
      document.dispatchEvent(new CustomEvent('lot:flight', { detail: { match, lot, signal } }));
      const data = await lot;
      if (signal.aborted) return;
      if (!data) { failure(NO_MATCH); return; }
      settled();
    } catch {
      if (!signal.aborted) failure(UNAVAILABLE);
    }
  }
  search.addEventListener('submit', e => { e.preventDefault(); void choose(options[active]); });
  input.addEventListener('input', () => lookup());
  input.addEventListener('keydown', e => {
    if (e.key === 'Escape') { cancel(); status.textContent = ''; return; }
    if (e.key === 'Tab') { dismissSuggestions(); return; }
    if (!options.length || (e.key !== 'ArrowDown' && e.key !== 'ArrowUp')) return;
    e.preventDefault();
    active = e.key === 'ArrowDown' ? (active + 1) % options.length : active <= 0 ? options.length - 1 : active - 1;
    [...list.children].forEach((row, i) => row.setAttribute('aria-selected', String(i === active)));
    const row = list.children[active] as HTMLElement;
    input.setAttribute('aria-activedescendant', row.id);
    list.scrollTop = Math.max(row.offsetTop + row.offsetHeight - list.clientHeight, Math.min(list.scrollTop, row.offsetTop));
  });
  document.addEventListener('pointerdown', e => {
    if (e.target instanceof Node && !search.contains(e.target)) dismissSuggestions();
  });
  function openModel(data: LotData) {
    get('#lot-title').textContent = data.manual ? 'Typical lot, not your records.' : data.address || 'Example parcel';
    get('#lot-area').textContent = format.format(data.lot.area);
    get('#lot-record').hidden = Boolean(data.manual);
    get('#lot-living-label').textContent = residential(data) ? 'Living area' : 'Floor area';
    get('#lot-living').textContent = data.lot.house.sqft ? format.format(data.lot.house.sqft) + ' sq ft' : 'Unrecorded';
    get('#lot-year').textContent = String(data.lot.house.yearBuilt || 'Unrecorded');
    get('#lot-permit').textContent = permitAuthority(data.lot.jurisdiction);
    const update = data.parcelDate ? 'Parcels updated ' + data.parcelDate + '. ' : '';
    get('#lot-source').textContent = 'Lot lines and buildings from County of Los Angeles public records. ' + update + 'Buildings from the 2020 survey. Not a survey. We confirm everything on site.';
    const note = [];
    if (data.manual) note.push('Based on your dimensions.');
    else {
      if (!residential(data) && data.lot.use) note.push('Recorded use: ' + data.lot.use + '. This study checks physical space only.');
      if (!data.buildings.some(b => b.onLot)) note.push('The 2020 survey shows no building on this lot. Check existing structures on site.');
      if (data.buildings.some(b => b.height == null)) note.push('Unrecorded building heights are drawn at 14 ft.');
    }
    get('#lot-record-note').textContent = note.join(' ');
    mode('model');
  }
  document.addEventListener('lot:flight', () => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      // Keep the poster, address field and manual entry visible until records arrive.
      if (flightManual.hidden) status.textContent = 'Reading your lot and building records…';
    } else mode('flight');
  });
  document.addEventListener('lot:load', e => openModel((e as CustomEvent<LotData>).detail));
  document.addEventListener('lot:ready', e => openModel((e as CustomEvent<LotData>).detail));
  document.addEventListener('lot:error', e => {
    const detail = (e as CustomEvent).detail;
    failure(detail?.message || UNAVAILABLE, detail?.consultation);
  });

  function showManual() {
    cancel();
    intent();
    document.dispatchEvent(new Event('lot:reset'));
    mode('manual');
    get('#lot-width').focus();
  }
  root.querySelectorAll('[data-lot-manual]').forEach(button => button.addEventListener('click', showManual));
  root.querySelectorAll('[data-lot-back]').forEach(button => button.addEventListener('click', () => {
    cancel();
    document.dispatchEvent(new Event('lot:reset'));
    mode('arrival');
    status.textContent = '';
    input.focus();
  }));
  const house = get<HTMLInputElement>('#lot-house');
  manual.addEventListener('input', () => house.setCustomValidity(''));
  manual.addEventListener('submit', async e => {
    e.preventDefault();
    const width = get<HTMLInputElement>('#lot-width').valueAsNumber;
    const depth = get<HTMLInputElement>('#lot-depth').valueAsNumber;
    if (house.valueAsNumber >= width * depth) {
      house.setCustomValidity('Enter a house footprint smaller than the lot.');
      house.reportValidity();
      return;
    }
    const { manualLot } = await import('./data');
    if (root.dataset.mode !== 'manual') return;
    document.dispatchEvent(new CustomEvent('lot:load', { detail: manualLot(width, depth, house.valueAsNumber) }));
  });
  async function loadSample() {
    cancel();
    intent();
    const signal = (request = new AbortController()).signal;
    try {
      const { default: fixture } = await import('../../../3d/lot/fixtures/pie.json');
      if (!signal.aborted) document.dispatchEvent(new CustomEvent('lot:load', { detail: fixture }));
    } catch {
      if (!signal.aborted) status.textContent = 'The sample could not load. Try again or enter your dimensions.';
    }
  }
  get('#lot-sample').addEventListener('click', loadSample);
  // The field accepts input before the deferred module runs.
  root.dispatchEvent(new Event('lot:armed'));
  const pendingAction = root.dataset.pending;
  delete root.dataset.pending;
  const address = takeLotAddress();
  if (pendingAction === 'search') search.requestSubmit();
  else if (pendingAction === 'sample') void loadSample();
  else if (pendingAction === 'manual') showManual();
  else if (input.value.trim()) lookup();
  else if (address && !pendingAction) {
    input.value = address;
    lookup(true);
  }
  else if (document.activeElement === input) intent();
}
