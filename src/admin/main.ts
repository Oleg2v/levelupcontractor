/**
 * Level Up panel (/admin/). Phone first. Screens (hash routes):
 *   #invite=<token>  set up Face ID from an invite link
 *   (none)           projects: the dark map + a rail of cards; the camera flies to the card in view
 *   #p/<id>          one project: photos, place (photo GPS → address search → drag the pin), details
 *   #team            people and devices, invites
 * Data lives behind the API in deploy/worker/30-admin.js.
 */
import { api, ApiError, photoUrl, type Project, type User, type Place, type Member, type Invite } from './api';
import { register, signIn, passkeysWork } from './passkey';
import { readMeta } from './exif';
import { prepare } from './photo';
import { placeMap, overviewMap, type PlaceMap } from './map';

// — Small DOM kit (user text always goes in as text, never as HTML) —
type Kid = Node | string | number | null | undefined | false;
type Attrs = Record<string, unknown> & { class?: string; text?: string };
function h<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Attrs | null = null, ...kids: Kid[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = String(v);
    else if (k === 'text') el.textContent = String(v);
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v as EventListener);
    else if (k in el && typeof v !== 'string') (el as any)[k] = v;
    else el.setAttribute(k, v === true ? '' : String(v));
  }
  for (const c of kids) if (c != null && c !== false) el.append(c instanceof Node ? c : String(c));
  return el;
}
const icon = (name: string) => {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('class', 'i');
  s.setAttribute('viewBox', '0 0 24 24');
  s.setAttribute('aria-hidden', 'true');
  s.innerHTML = ICONS[name] || '';
  return s;
};
const ICONS: Record<string, string> = {
  back: '<path d="M15 5l-7 7 7 7"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  camera: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
  pin: '<path d="M12 21s-6.5-6.1-6.5-11A6.5 6.5 0 0 1 18.5 10C18.5 14.9 12 21 12 21z"/><circle cx="12" cy="10" r="2.3"/>',
  search: '<circle cx="11" cy="11" r="6"/><path d="M20 20l-4.3-4.3"/>',
  star: '<path d="M12 4l2.4 5 5.4.6-4 3.7 1.1 5.3L12 16l-4.9 2.6 1.1-5.3-4-3.7 5.4-.6z"/>',
  trash: '<path d="M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12"/>',
  team: '<circle cx="9" cy="9" r="3"/><path d="M3.5 19c.8-3 3-4.5 5.5-4.5s4.7 1.5 5.5 4.5"/><circle cx="17" cy="8" r="2.3"/><path d="M15.5 13.6c2.3.1 4 1.5 4.8 4"/>',
  face: '<path d="M4 8V5h3M17 5h3v3M20 16v3h-3M7 19H4v-3"/><path d="M9 9.5v1M15 9.5v1M12 9.5v3.5h-1M9.5 15.5c1.5 1.2 3.5 1.2 5 0"/>',
  share: '<path d="M12 4v11M8 8l4-4 4 4"/><path d="M6 12v7h12v-7"/>',
  copy: '<rect x="8" y="8" width="11" height="11" rx="1.5"/><path d="M5 15V5h10"/>',
  globe: '<circle cx="12" cy="12" r="8"/><path d="M4 12h16M12 4c2.5 2.3 2.5 13.7 0 16M12 4c-2.5 2.3-2.5 13.7 0 16"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  layers: '<path d="M12 4l8 4.5-8 4.5-8-4.5z"/><path d="M4 13l8 4.5 8-4.5"/>',
};

const TYPES: Record<string, string> = {
  kitchen: 'Kitchen',
  bathroom: 'Bathroom',
  adu: 'ADU',
  garage: 'Garage conversion',
  addition: 'Room addition',
  backyard: 'Backyard',
  'whole-home': 'Whole home',
  other: 'Other',
};
// how a project reads as a title ("Bathroom remodel in Encino")
const NOUNS: Record<string, string> = {
  kitchen: 'Kitchen remodel',
  bathroom: 'Bathroom remodel',
  adu: 'ADU',
  garage: 'Garage conversion',
  addition: 'Room addition',
  backyard: 'Backyard remodel',
  'whole-home': 'Whole-home remodel',
  other: 'Project',
};
const autoTitle = (p: Pick<Project, 'type' | 'city'>) => {
  const noun = (p.type && NOUNS[p.type]) || (p.city ? 'Project' : '');
  return noun && p.city ? `${noun} in ${p.city}` : noun;
};
const titleOf = (p: Project) => p.title || autoTitle(p) || 'Untitled project';
const coverOf = (p: Project) => (p.cover && p.photos.some((x) => x.id === p.cover) ? p.cover : p.photos[0]?.id) || null;
const isIOS = /iPhone|iPad/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);

const root = document.getElementById('app')!;
let me: User | null = null;
let teardown: (() => void) | null = null;

// — Toasts —
const toasts = h('div', { class: 'toasts', role: 'status', 'aria-live': 'polite' });
document.body.append(toasts);
function toast(text: string, kind: 'ok' | 'err' | 'info' = 'info') {
  const t = h('div', { class: 'toast toast--' + kind }, kind === 'ok' ? icon('check') : null, h('span', { text }));
  toasts.append(t);
  requestAnimationFrame(() => t.classList.add('is-in'));
  setTimeout(() => {
    t.classList.remove('is-in');
    setTimeout(() => t.remove(), 500);
  }, kind === 'err' ? 5200 : 3200);
}

function screen(...kids: Kid[]) {
  teardown?.();
  teardown = null;
  root.replaceChildren(...(kids.filter(Boolean) as Node[]));
  root.scrollTop = 0;
  window.scrollTo(0, 0);
}

const credit = () => h('p', { class: 'credit' }, 'Developed by ', h('a', { href: 'https://kikkey.com', target: '_blank', rel: 'noopener', text: 'kikkey' }));
const brand = () => h('span', { class: 'logo', role: 'img', 'aria-label': 'Level Up Contractor' });

// — Sign in / invite —
function signInScreen(note = '') {
  const err = h('p', { class: 'auth__err', role: 'alert' });
  const btn = h('button', { class: 'btn btn--primary btn--xl', type: 'button' }, icon('face'), h('span', { text: isIOS ? 'Sign in with Face ID' : 'Sign in with passkey' }));
  btn.addEventListener('click', async () => {
    err.textContent = '';
    btn.disabled = true;
    try {
      me = await signIn();
      go('');
    } catch (e) {
      err.textContent = (e as Error).message;
    } finally {
      btn.disabled = false;
    }
  });
  screen(
    h(
      'main',
      { class: 'auth' },
      h('div', { class: 'auth__glow', 'aria-hidden': 'true' }),
      h('div', { class: 'auth__card' }, brand(), h('h1', { class: 'auth__title', text: 'Panel' }), h('p', { class: 'auth__lead', text: note || 'Projects, the map and your team. No password: your face or fingerprint is the key.' }), btn, err),
      h('p', { class: 'auth__help', text: 'First time here? Open the invite link you were sent on this phone.' }),
      credit(),
    ),
  );
  if (!passkeysWork()) err.textContent = 'This browser cannot use passkeys. Open the panel in Safari or Chrome.';
}

async function inviteScreen(token: string) {
  screen(h('main', { class: 'auth' }, h('div', { class: 'auth__card' }, brand(), h('p', { class: 'auth__lead', text: 'Checking the invite…' }))));
  let inv: Awaited<ReturnType<typeof api.invite>>;
  try {
    inv = await api.invite(token);
  } catch (e) {
    history.replaceState(null, '', location.pathname);
    return signInScreen((e as Error).message);
  }
  const first = inv.name.split(' ')[0];
  const err = h('p', { class: 'auth__err', role: 'alert' });
  const what = isIOS ? 'Face ID' : 'a passkey';
  const btn = h('button', { class: 'btn btn--primary btn--xl', type: 'button' }, icon('face'), h('span', { text: 'Set up ' + what }));
  btn.addEventListener('click', async () => {
    err.textContent = '';
    btn.disabled = true;
    try {
      me = await register(token);
      history.replaceState(null, '', location.pathname);
      toast(inv.device ? 'This device is added. Welcome back.' : `Welcome, ${first}.`, 'ok');
      go('');
    } catch (e) {
      err.textContent = (e as Error).message;
      btn.disabled = false;
    }
  });
  screen(
    h(
      'main',
      { class: 'auth' },
      h('div', { class: 'auth__glow', 'aria-hidden': 'true' }),
      h(
        'div',
        { class: 'auth__card' },
        brand(),
        h('h1', { class: 'auth__title', text: inv.device ? 'Add this device' : `Hi, ${first}` }),
        h('p', {
          class: 'auth__lead',
          text: inv.device
            ? `Set up ${what} here, and you can sign in from this device too.`
            : `You are invited to the Level Up panel${inv.role === 'owner' ? ' as an owner' : ''}. Set up ${what} once — after that, signing in is a glance.`,
        }),
        btn,
        err,
      ),
      h('p', { class: 'auth__help', text: 'The link works once and expires in 7 days.' }),
      credit(),
    ),
  );
}

// — App frame —
function frame(active: 'projects' | 'team', ...kids: Kid[]) {
  const tab = (id: 'projects' | 'team', label: string, ic: string) =>
    h('a', { class: 'tab' + (active === id ? ' is-on' : ''), href: id === 'projects' ? '#' : '#team', 'aria-current': active === id ? 'page' : null }, icon(ic), h('span', { text: label }));
  return h(
    'div',
    { class: 'frame frame--' + active },
    h('header', { class: 'bar' }, h('a', { class: 'bar__brand', href: '#', 'aria-label': 'Projects' }, brand()), h('nav', { class: 'tabs', 'aria-label': 'Panel' }, tab('projects', 'Projects', 'layers'), tab('team', 'Team', 'team'))),
    ...kids,
  );
}

// — Projects: the map and the rail —
async function projectsScreen() {
  const mapBox = h('div', { class: 'atlas__map' });
  const rail = h('div', { class: 'rail', role: 'list', 'aria-label': 'Projects' });
  const back = h('button', { class: 'chip chip--glass atlas__back', type: 'button', hidden: true }, icon('back'), h('span', { text: 'All projects' }));
  const stat = h('p', { class: 'atlas__stat' });
  const add = h('button', { class: 'btn btn--primary atlas__add', type: 'button' }, icon('plus'), h('span', { text: 'New project' }));
  add.addEventListener('click', newProject);
  screen(frame('projects', h('main', { class: 'atlas' }, h('div', { class: 'atlas__stage' }, mapBox, h('div', { class: 'atlas__top' }, back, stat)), h('section', { class: 'atlas__list' }, h('div', { class: 'atlas__head' }, h('h1', { text: 'Projects' }), add), rail))));

  let list: Project[] = [];
  try {
    list = (await api.projects()).projects;
  } catch (e) {
    return fail(e);
  }
  const live = list.filter((p) => p.status === 'published').length;
  stat.textContent = list.length ? `${list.length} project${list.length === 1 ? '' : 's'} · ${live} on the site` : '';

  if (!list.length) {
    rail.replaceChildren(
      h(
        'div',
        { class: 'empty' },
        h('p', { class: 'empty__title', text: 'Put your first project on the map' }),
        h('p', { text: 'Add photos from the job. If they carry a location, the pin lands by itself; if not, type the address or tap the map.' }),
      ),
    );
  }

  // the rail: placed projects first (they have a pin to fly to), then the ones still without a place
  const placed = list.filter((p) => p.lat != null && p.lng != null);
  const rest = list.filter((p) => p.lat == null || p.lng == null);
  const cards = new Map<string, HTMLElement>();
  let active = '';
  for (const p of [...placed, ...rest]) {
    const c = coverOf(p);
    const card = h(
      'article',
      { class: 'card' + (p.lat == null ? ' card--noplace' : ''), role: 'listitem', tabIndex: 0, 'data-id': p.id },
      h('div', { class: 'card__img' }, c ? h('img', { src: photoUrl(c, true), alt: '', loading: 'lazy', decoding: 'async' }) : icon('camera')),
      h(
        'div',
        { class: 'card__body' },
        h('p', { class: 'card__kicker' }, h('span', { class: 'dot dot--' + (p.status === 'published' ? 'live' : 'draft') }), p.status === 'published' ? 'On the site' : 'Draft', p.year ? ' · ' + p.year : ''),
        h('h2', { class: 'card__title', text: titleOf(p) }),
        h('p', { class: 'card__meta', text: p.lat == null ? 'No place yet' : [p.street, p.city].filter(Boolean).join(', ') || 'Placed on the map' }),
      ),
      h('span', { class: 'card__open', 'aria-hidden': 'true' }, 'Open'),
    );
    // first tap on a card flies to it; a tap on the card in focus opens it
    card.addEventListener('click', () => (active === p.id || p.lat == null ? go('p/' + p.id) : select(p.id, true)));
    card.addEventListener('keydown', (e) => e.key === 'Enter' && go('p/' + p.id));
    cards.set(p.id, card);
    rail.append(card);
  }

  // — the camera follows the rail —
  type Atlas = Awaited<ReturnType<typeof overviewMap>>;
  let atlas: Atlas | null = null;
  const select = (id: string | null, scroll: boolean) => {
    if (id === active) return;
    if (active) cards.get(active)?.classList.remove('is-active');
    active = id || '';
    back.hidden = !id;
    if (id) {
      const card = cards.get(id);
      card?.classList.add('is-active');
      if (scroll) {
        following = false;
        card?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'nearest', inline: 'center' });
        setTimeout(() => (following = true), 700);
      }
    }
    atlas?.focus(id);
  };
  back.addEventListener('click', () => select(null, false));

  // once the user moves the rail, the card nearest the middle leads the camera
  let following = false;
  const wide = matchMedia('(min-width: 900px)');
  const touched = () => (following = true);
  rail.addEventListener('pointerdown', touched, { passive: true });
  rail.addEventListener('wheel', touched, { passive: true });
  rail.addEventListener('touchstart', touched, { passive: true });
  let raf = 0;
  const onScroll = () => {
    if (!following || raf) return;
    raf = requestAnimationFrame(() => {
      raf = 0;
      const box = rail.getBoundingClientRect();
      const mid = wide.matches ? box.top + box.height * 0.4 : box.left + box.width / 2;
      let best = '';
      let bestD = Infinity;
      for (const p of placed) {
        const r = cards.get(p.id)!.getBoundingClientRect();
        const d = Math.abs((wide.matches ? r.top + r.height / 2 : r.left + r.width / 2) - mid);
        if (d < bestD) (bestD = d), (best = p.id);
      }
      // past the placed ones (or nothing placed): back to the whole valley
      const lastPlaced = placed.length ? cards.get(placed[placed.length - 1].id)!.getBoundingClientRect() : null;
      const pastPlaced = lastPlaced && (wide.matches ? lastPlaced.bottom < box.top + 40 : lastPlaced.right < box.left + 40);
      select(pastPlaced ? null : best || null, false);
    });
  };
  rail.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('scroll', onScroll, { passive: true });
  teardown = () => {
    window.removeEventListener('scroll', onScroll);
    atlas?.destroy();
  };

  try {
    atlas = await overviewMap(
      mapBox,
      placed.map((p) => ({ id: p.id, lat: p.lat!, lng: p.lng!, live: p.status === 'published', label: titleOf(p) })),
      (id) => select(id, true),
    );
    mapBox.classList.add('is-ready');
  } catch {
    mapBox.classList.add('is-failed');
  }
}

async function newProject() {
  try {
    const { id } = await api.newProject({});
    go('p/' + id + '/new');
  } catch (e) {
    toast((e as Error).message, 'err');
  }
}

// — One project —
async function projectScreen(id: string, fresh: boolean) {
  screen(frame('projects', h('main', { class: 'editor is-loading' }, h('p', { class: 'muted', text: 'Opening…' }))));
  let p: Project | undefined;
  try {
    p = (await api.projects()).projects.find((x) => x.id === id);
  } catch (e) {
    return fail(e);
  }
  if (!p) {
    toast('This project was removed.', 'err');
    return go('');
  }
  const P = p;

  // — saving: changes queue up and go out together, one request at a time —
  const saveState = h('span', { class: 'save', 'aria-live': 'polite' });
  let pending: Record<string, unknown> = {};
  let timer = 0;
  let chain: Promise<unknown> = Promise.resolve();
  let uploads = 0;
  const showSave = (s: 'saving' | 'saved' | 'error' | 'idle', msg = '') => {
    saveState.className = 'save save--' + s;
    saveState.textContent = s === 'saving' ? 'Saving…' : s === 'saved' ? 'Saved' : s === 'error' ? msg || 'Not saved' : '';
  };
  const save = (fields: Partial<Record<keyof Project, unknown>>, now = false) => {
    Object.assign(P, fields);
    Object.assign(pending, fields);
    showSave('saving');
    clearTimeout(timer);
    timer = window.setTimeout(flush, now ? 0 : 650);
  };
  const flush = () => {
    clearTimeout(timer);
    const body = pending;
    pending = {};
    if (!Object.keys(body).length) return chain;
    if (body.photos) body.photos = (body.photos as Project['photos']).map((x) => x.id);
    chain = chain
      .then(() => api.saveProject(P.id, body))
      .then(
        () => !Object.keys(pending).length && showSave('saved'),
        (e: Error) => {
          pending = { ...body, ...pending };
          showSave('error', e.message);
          throw e;
        },
      );
    return chain;
  };

  // — header —
  const pill = h('span', { class: 'pill' });
  const paintPill = () => {
    pill.className = 'pill pill--' + (P.status === 'published' ? 'live' : 'draft');
    pill.textContent = P.status === 'published' ? 'On the site' : 'Draft';
  };
  paintPill();
  const backBtn = h('button', { class: 'chip', type: 'button' }, icon('back'), h('span', { text: 'Projects' }));
  backBtn.addEventListener('click', () => leave());

  // — photos —
  const strip = h('div', { class: 'photos', role: 'list' });
  const fileIn = h('input', { type: 'file', accept: 'image/*', multiple: true, class: 'sr' }) as HTMLInputElement;
  const addTile = h('label', { class: 'photo photo--add' }, fileIn, icon('camera'), h('span', { text: 'Add photos' }));
  const paintPhotos = () => {
    const cover = coverOf(P);
    strip.replaceChildren(
      ...P.photos.map((ph) => {
        const tile = h(
          'figure',
          { class: 'photo' + (ph.id === cover ? ' is-cover' : ''), role: 'listitem' },
          h('img', { src: photoUrl(ph.id, true), alt: '', decoding: 'async' }),
          ph.id === cover ? h('figcaption', { class: 'photo__badge' }, icon('star'), 'Cover') : null,
          h(
            'div',
            { class: 'photo__tools' },
            ph.id === cover ? null : h('button', { type: 'button', class: 'photo__tool', 'aria-label': 'Make cover', onclick: () => (save({ cover: ph.id }), paintPhotos()) }, icon('star')),
            h(
              'button',
              {
                type: 'button',
                class: 'photo__tool',
                'aria-label': 'Remove photo',
                onclick: async () => {
                  if (!confirm('Remove this photo?')) return;
                  P.photos = P.photos.filter((x) => x.id !== ph.id);
                  save({ photos: P.photos, cover: P.cover === ph.id ? null : P.cover }, true);
                  paintPhotos();
                  api.dropPhoto(ph.id).catch(() => {});
                },
              },
              icon('trash'),
            ),
          ),
        );
        return tile;
      }),
      addTile,
    );
  };
  paintPhotos();

  fileIn.addEventListener('change', async () => {
    const files = Array.from(fileIn.files || []);
    fileIn.value = '';
    if (!files.length) return;
    let gps: { lat: number; lng: number } | null = null;
    let taken: string | null = null;
    // read every photo's location first: the pin can land while the uploads run
    const metas = await Promise.all(files.map(readMeta));
    for (const m of metas) {
      if (!gps && m.lat != null && m.lng != null) gps = { lat: m.lat, lng: m.lng };
      if (!taken && m.taken) taken = m.taken;
    }
    if (gps && P.lat == null) {
      setPlace(gps.lat, gps.lng, 'photo');
    } else if (!gps && P.lat == null) {
      gpsNote.hidden = false;
      toast(files.length > 1 ? 'These photos have no location. Type the address or tap the map.' : 'This photo has no location. Type the address or tap the map.');
    }
    if (taken && !P.year) {
      const y = +taken.slice(0, 4);
      if (y >= 1990) (save({ year: y }), (yearSel.value = String(y)));
    }
    // then upload one by one (phones keep a tight memory budget)
    for (let i = 0; i < files.length; i++) {
      const ghost = h('figure', { class: 'photo is-uploading' }, h('span', { class: 'photo__spin' }), h('span', { class: 'photo__prog', text: `${i + 1} / ${files.length}` }));
      strip.insertBefore(ghost, addTile);
      uploads++;
      try {
        const prep = await prepare(files[i]);
        (ghost.querySelector('.photo__spin') as HTMLElement).replaceWith(h('img', { src: prep.preview, alt: '' }));
        const f = new FormData();
        f.append('full', prep.full, 'full.jpg');
        f.append('thumb', prep.thumb, 'thumb.jpg');
        f.append('w', String(prep.w));
        f.append('h', String(prep.h));
        f.append('project', P.id);
        const m = metas[i];
        if (m.lat != null && m.lng != null) (f.append('lat', String(m.lat)), f.append('lng', String(m.lng)));
        if (m.taken) f.append('taken', m.taken);
        const { id: photoId } = await api.upload(f);
        P.photos = [...P.photos, { id: photoId, w: prep.w, h: prep.h }];
        save({ photos: P.photos });
        URL.revokeObjectURL(prep.preview);
      } catch (e) {
        toast((e as Error).message, 'err');
      } finally {
        uploads--;
        ghost.remove();
        paintPhotos();
      }
    }
  });

  // — place —
  const where = h('p', { class: 'where' });
  const gpsNote = h(
    'p',
    { class: 'note', hidden: true },
    isIOS
      ? 'Tip: when you pick photos on iPhone, tap “Options” at the top and turn on “Location” — the pin then lands by itself.'
      : 'Tip: photos keep their location when the camera’s location setting is on.',
  );
  const q = h('input', { class: 'search__in', type: 'search', placeholder: 'Search the address', autocomplete: 'off', enterKeyHint: 'search', 'aria-label': 'Address' }) as HTMLInputElement;
  const sugg = h('ul', { class: 'search__list', role: 'listbox', hidden: true });
  const mapBox = h('div', { class: 'place__map' });
  const hint = h('p', { class: 'place__hint', text: P.lat == null ? 'Tap the map to drop the pin' : 'Drag the pin to fine-tune' });
  let pm: PlaceMap | null = null;

  const paintWhere = (source?: 'photo' | 'search' | 'map') => {
    if (P.lat == null) {
      where.replaceChildren(icon('pin'), h('span', { text: 'Not on the map yet' }));
      where.className = 'where where--none';
      return;
    }
    const line = [P.street, P.city].filter(Boolean).join(', ') || 'Pin placed';
    where.className = 'where';
    where.replaceChildren(icon('pin'), h('span', { text: line }), ...(source === 'photo' ? [h('span', { class: 'tag', text: 'from photo' })] : []));
  };
  paintWhere();

  async function setPlace(lat: number, lng: number, source: 'photo' | 'search' | 'map', place?: Place) {
    save({ lat, lng });
    hint.textContent = 'Drag the pin to fine-tune';
    gpsNote.hidden = true;
    if (source !== 'map') pm?.set(lat, lng, true);
    paintWhere(source);
    if (source === 'photo') toast('Location found in the photo', 'ok');
    let pl = place || null;
    if (!pl) {
      try {
        pl = (await api.reverse(lat, lng)).place;
      } catch {
        /* the pin is what counts */
      }
    }
    if (pl) {
      const street = pl.street || '';
      const address = pl.label || '';
      save({ street: street || null, city: pl.city || null, address: address || null });
      paintWhere(source);
      paintTitle();
    }
  }

  let qTimer = 0;
  let qSeq = 0;
  q.addEventListener('input', () => {
    clearTimeout(qTimer);
    const text = q.value.trim();
    if (text.length < 3) return void (sugg.hidden = true);
    qTimer = window.setTimeout(async () => {
      const seq = ++qSeq;
      try {
        const { places } = await api.search(text);
        if (seq !== qSeq) return;
        sugg.replaceChildren(
          ...(places.length
            ? places.map((pl) =>
                h(
                  'li',
                  { role: 'option' },
                  h(
                    'button',
                    {
                      type: 'button',
                      onclick: () => {
                        sugg.hidden = true;
                        q.value = '';
                        q.blur();
                        setPlace(pl.lat, pl.lng, 'search', pl);
                      },
                    },
                    icon('pin'),
                    h('span', { text: pl.label }),
                  ),
                ),
              )
            : [h('li', { class: 'search__none', text: 'Nothing found. Try the street and city, or tap the map.' })]),
        );
        sugg.hidden = false;
      } catch (e) {
        sugg.replaceChildren(h('li', { class: 'search__none', text: (e as Error).message }));
        sugg.hidden = false;
      }
    }, 280);
  });
  q.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') (sugg.querySelector('button') as HTMLButtonElement | null)?.click();
    if (e.key === 'Escape') sugg.hidden = true;
  });

  // — details —
  const chips = h('div', { class: 'chips', role: 'radiogroup', 'aria-label': 'Type of work' });
  const paintChips = () =>
    chips.replaceChildren(
      ...Object.entries(TYPES).map(([k, label]) =>
        h('button', { type: 'button', class: 'chip chip--choice' + (P.type === k ? ' is-on' : ''), role: 'radio', 'aria-checked': String(P.type === k), onclick: () => (save({ type: k }), paintChips(), paintTitle()) }, label),
      ),
    );
  paintChips();
  const titleIn = h('input', { class: 'field__in', type: 'text', maxLength: 80, value: P.title || '' }) as HTMLInputElement;
  const paintTitle = () => (titleIn.placeholder = autoTitle(P) || 'Kitchen remodel in Encino');
  paintTitle();
  titleIn.addEventListener('input', () => save({ title: titleIn.value.trim() || null }));
  const yearSel = h('select', { class: 'field__in' }) as HTMLSelectElement;
  const thisYear = new Date().getFullYear();
  yearSel.append(h('option', { value: '', text: '—' }));
  for (let y = thisYear; y >= 2005; y--) yearSel.append(h('option', { value: String(y), text: String(y) }));
  yearSel.value = P.year ? String(P.year) : '';
  yearSel.addEventListener('change', () => save({ year: yearSel.value ? +yearSel.value : null }));
  const textIn = h('textarea', { class: 'field__in field__in--area', rows: 4, maxLength: 700, placeholder: 'What was done, in a sentence or two. Shown on the project’s card on the site.' }) as HTMLTextAreaElement;
  textIn.value = P.text || '';
  const count = h('span', { class: 'field__count' });
  const paintCount = () => (count.textContent = `${textIn.value.length} / 700`);
  paintCount();
  textIn.addEventListener('input', () => (paintCount(), save({ text: textIn.value.trim() || null })));

  // — publish —
  const pub = h('button', { class: 'btn btn--primary btn--wide', type: 'button' });
  const paintPub = () => {
    pub.replaceChildren(P.status === 'published' ? icon('check') : icon('globe'), h('span', { text: P.status === 'published' ? 'On the site · Take down' : 'Publish to the map' }));
    pub.classList.toggle('btn--live', P.status === 'published');
  };
  paintPub();
  pub.addEventListener('click', async () => {
    const goLive = P.status !== 'published';
    if (goLive && P.lat == null) {
      toast('Place the project on the map first.', 'err');
      mapBox.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    if (goLive && !P.photos.length && !confirm('Publish without photos?')) return;
    if (!goLive && !confirm('Take this project off the site? It stays here as a draft.')) return;
    pub.disabled = true;
    try {
      await flush();
      const body: Record<string, unknown> = { status: goLive ? 'published' : 'draft' };
      if (goLive && !P.title && autoTitle(P)) body.title = autoTitle(P);
      await api.saveProject(P.id, body);
      Object.assign(P, body);
      if (body.title) titleIn.value = String(body.title);
      paintPill();
      paintPub();
      showSave('saved');
      toast(goLive ? 'Published. It is on the map now.' : 'Taken down. Saved as a draft.', 'ok');
    } catch (e) {
      toast((e as Error).message, 'err');
    } finally {
      pub.disabled = false;
    }
  });

  const del = h('button', { class: 'link link--danger', type: 'button' }, icon('trash'), h('span', { text: 'Delete project' }));
  del.addEventListener('click', async () => {
    if (!confirm('Delete this project and its photos? This cannot be undone.')) return;
    try {
      clearTimeout(timer);
      pending = {};
      await api.dropProject(P.id);
      toast('Project deleted', 'ok');
      go('');
    } catch (e) {
      toast((e as Error).message, 'err');
    }
  });

  const empty = () => !P.photos.length && P.lat == null && !P.title && !P.text && !P.type;
  async function leave() {
    if (uploads && !confirm('Photos are still uploading. Leave anyway?')) return;
    try {
      await flush();
    } catch {
      if (!confirm('The last changes were not saved. Leave anyway?')) return;
    }
    // a project opened and left untouched is not kept
    if (empty() && P.status === 'draft') api.dropProject(P.id).catch(() => {});
    go('');
  }
  const beforeUnload = (e: BeforeUnloadEvent) => {
    if (uploads || Object.keys(pending).length) e.preventDefault();
  };
  window.addEventListener('beforeunload', beforeUnload);

  screen(
    frame(
      'projects',
      h(
        'main',
        { class: 'editor' },
        h('div', { class: 'editor__bar' }, backBtn, h('div', { class: 'editor__state' }, saveState, pill)),
        h('h1', { class: 'editor__title', text: fresh ? 'New project' : titleOf(P) }),
        h('section', { class: 'block' }, h('h2', { class: 'block__title' }, h('span', { class: 'block__n', text: '01' }), 'Photos'), strip, h('p', { class: 'muted small', text: 'The star marks the cover. Photos are resized for the web before they upload.' })),
        h(
          'section',
          { class: 'block' },
          h('h2', { class: 'block__title' }, h('span', { class: 'block__n', text: '02' }), 'Place'),
          where,
          gpsNote,
          h('div', { class: 'place' }, h('div', { class: 'search' }, icon('search'), q, sugg), mapBox, hint),
          h('p', { class: 'muted small', text: 'On the public map the pin sits 60–180 m off the house, and the address is never shown.' }),
        ),
        h(
          'section',
          { class: 'block' },
          h('h2', { class: 'block__title' }, h('span', { class: 'block__n', text: '03' }), 'Details'),
          h('div', { class: 'field' }, h('span', { class: 'field__label', text: 'Type of work' }), chips),
          h('label', { class: 'field' }, h('span', { class: 'field__label', text: 'Title' }), titleIn),
          h('label', { class: 'field field--short' }, h('span', { class: 'field__label', text: 'Year finished' }), yearSel),
          h('label', { class: 'field' }, h('span', { class: 'field__label' }, 'Short description', count), textIn),
        ),
        h('div', { class: 'editor__foot' }, pub),
        h('div', { class: 'editor__danger' }, del),
      ),
    ),
  );
  teardown = () => {
    window.removeEventListener('beforeunload', beforeUnload);
    pm?.destroy();
  };
  // a new project starts with its photos: the tile draws the eye
  if (fresh) setTimeout(() => addTile.classList.add('is-hello'), 300);

  try {
    pm = await placeMap(mapBox, P.lat != null && P.lng != null ? { lat: P.lat, lng: P.lng } : null, (lat, lng) => setPlace(lat, lng, 'map'));
    mapBox.classList.add('is-ready');
  } catch {
    mapBox.classList.add('is-failed');
    hint.textContent = 'The map could not load. Check the connection.';
  }
}

// — Team —
async function teamScreen() {
  screen(frame('team', h('main', { class: 'team' }, h('p', { class: 'muted', text: 'Loading…' }))));
  let data: { users: Member[]; invites: Invite[]; me: User };
  try {
    data = await api.team();
  } catch (e) {
    return fail(e);
  }
  const owner = data.me.role === 'owner';
  const ago = (iso: string | null) => {
    if (!iso) return 'not yet';
    const d = (Date.now() - Date.parse(iso)) / 864e5;
    return d < 1 ? 'today' : d < 2 ? 'yesterday' : Math.round(d) + ' days ago';
  };
  const out = h('div', { class: 'share', hidden: true });
  const showLink = (link: string, who: string) => {
    const copy = h('button', { class: 'btn', type: 'button' }, icon('copy'), h('span', { text: 'Copy' }));
    copy.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(link);
        toast('Link copied', 'ok');
      } catch {
        prompt('Copy the link:', link);
      }
    });
    const share = h('button', { class: 'btn btn--primary', type: 'button' }, icon('share'), h('span', { text: 'Send' }));
    share.addEventListener('click', () => navigator.share?.({ title: 'Level Up panel', text: `${who}, here is your invite to the Level Up panel:`, url: link }).catch(() => {}));
    out.replaceChildren(
      h('p', { class: 'share__title', text: `Invite for ${who}` }),
      h('p', { class: 'share__link', text: link }),
      h('div', { class: 'share__row' }, 'share' in navigator ? share : null, copy),
      h('p', { class: 'muted small', text: 'Works once, for 7 days. Open it on the phone that will sign in.' }),
    );
    out.hidden = false;
    out.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  const nameIn = h('input', { class: 'field__in', type: 'text', placeholder: 'Name', maxLength: 60, autocomplete: 'off' }) as HTMLInputElement;
  const roleSel = h('select', { class: 'field__in' }, h('option', { value: 'editor', text: 'Editor — projects and posts' }), h('option', { value: 'owner', text: 'Owner — also the team' })) as HTMLSelectElement;
  const inviteBtn = h('button', { class: 'btn btn--primary', type: 'submit' }, icon('plus'), h('span', { text: 'Create invite' }));
  const form = h('form', { class: 'invite' }, h('label', { class: 'field' }, h('span', { class: 'field__label', text: 'Invite a person' }), nameIn), h('label', { class: 'field' }, h('span', { class: 'field__label', text: 'Access' }), roleSel), inviteBtn);
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!nameIn.value.trim()) return nameIn.focus();
    try {
      const r = await api.newInvite({ name: nameIn.value.trim(), role: roleSel.value });
      showLink(r.link, r.name);
      nameIn.value = '';
    } catch (err) {
      toast((err as Error).message, 'err');
    }
  });
  const deviceBtn = h('button', { class: 'btn', type: 'button' }, icon('face'), h('span', { text: 'Add another device of mine' }));
  deviceBtn.addEventListener('click', async () => {
    try {
      const r = await api.newInvite({ device: true });
      showLink(r.link, 'your other device');
    } catch (err) {
      toast((err as Error).message, 'err');
    }
  });
  const outBtn = h('button', { class: 'link', type: 'button', text: 'Sign out' });
  outBtn.addEventListener('click', async () => {
    await api.logout().catch(() => {});
    me = null;
    signInScreen('Signed out.');
  });

  screen(
    frame(
      'team',
      h(
        'main',
        { class: 'team' },
        h('h1', { text: 'Team' }),
        h(
          'ul',
          { class: 'people' },
          ...data.users.map((u) =>
            h(
              'li',
              { class: 'person' },
              h('span', { class: 'person__av', 'aria-hidden': 'true', text: u.name.slice(0, 1).toUpperCase() }),
              h(
                'div',
                { class: 'person__body' },
                h('p', { class: 'person__name' }, u.name, u.id === data.me.id ? h('span', { class: 'tag', text: 'you' }) : null),
                h('p', { class: 'muted small', text: `${u.role === 'owner' ? 'Owner' : 'Editor'} · ${u.devices} device${u.devices === 1 ? '' : 's'} · last sign-in ${ago(u.last_seen)}` }),
              ),
              owner && u.id !== data.me.id
                ? h(
                    'button',
                    {
                      class: 'icon-btn',
                      type: 'button',
                      'aria-label': 'Remove ' + u.name,
                      onclick: async () => {
                        if (!confirm(`Remove ${u.name}? Their devices stop working at once.`)) return;
                        await api.dropUser(u.id).then(() => teamScreen(), (e) => toast(e.message, 'err'));
                      },
                    },
                    icon('trash'),
                  )
                : null,
            ),
          ),
        ),
        owner && data.invites.length
          ? h(
              'div',
              { class: 'pending' },
              h('h2', { class: 'block__title', text: 'Invites not used yet' }),
              ...data.invites.map((i) =>
                h(
                  'p',
                  { class: 'pending__row' },
                  h('span', { text: `${i.name}${i.user_id ? ' (new device)' : ''} · until ${new Date(i.expires_at).toLocaleDateString()}` }),
                  h('button', { class: 'link link--danger', type: 'button', text: 'Revoke', onclick: async () => api.dropInvite(i.hash).then(() => teamScreen(), (e) => toast(e.message, 'err')) }),
                ),
              ),
            )
          : null,
        owner ? form : null,
        h('div', { class: 'team__device' }, deviceBtn),
        out,
        h('div', { class: 'team__foot' }, h('p', { class: 'muted small', text: `Signed in as ${data.me.name}` }), outBtn),
        credit(),
      ),
    ),
  );
}

function fail(e: unknown) {
  if (e instanceof ApiError && e.status === 401) return signInScreen();
  screen(h('main', { class: 'auth' }, h('div', { class: 'auth__card' }, brand(), h('p', { class: 'auth__lead', text: (e as Error).message }), h('button', { class: 'btn btn--primary', type: 'button', text: 'Try again', onclick: () => route() }))));
}

// — Routing —
function go(hash: string) {
  const next = hash ? '#' + hash : location.pathname;
  if (location.hash === (hash ? '#' + hash : '')) route();
  else history.pushState(null, '', next), route();
}

async function route() {
  const hash = location.hash.slice(1);
  if (hash.startsWith('invite=')) return inviteScreen(decodeURIComponent(hash.slice(7)));
  if (!me) {
    try {
      me = (await api.me()).user;
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) return signInScreen();
      return fail(e);
    }
  }
  const pm = hash.match(/^p\/([0-9a-f-]{36})(\/new)?$/);
  if (pm) {
    // "/new" only marks the first visit: drop it so a reload does not count as new
    if (pm[2]) history.replaceState(null, '', '#p/' + pm[1]);
    return projectScreen(pm[1], !!pm[2]);
  }
  if (hash === 'team') return teamScreen();
  return projectsScreen();
}

window.addEventListener('popstate', route);
route();
