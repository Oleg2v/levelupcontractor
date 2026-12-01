/**
 * Review comments layer: Figma-style pins for the owner (Ray) and the designer.
 *
 * Loaded ONLY by app.ts, and only when the URL has ?review, ?review=<6-digit code> or #review,
 * or when this browser holds a review sign-in (localStorage 'lu-review-token'). Visitors never
 * download this module, its styles or the mock. "Sign out" in the comments panel forgets the
 * token and removes everything again.
 *
 * Model (contract: deploy/_worker.js): a thread is a root comment pinned to a section, with
 * x / y as fractions of that section's width and height, plus the device type and viewport
 * width it was left on; replies hang off the root. Pins are rendered INSIDE their section
 * element (an absolutely positioned layer), so they ride along with sticky / pinned layouts and
 * with any layout change above them. Pins left on the other device type are drawn hollow.
 *
 * Pages (sections.ts): a thread belongs to the page it was left on; its section is the block id
 * on the homepage ("top") and "<path>#<id>" elsewhere ("/about-us/#top"). Pins, the dock count
 * and the panel's main list show this page's threads, numbered per page in creation order; the
 * panel lists the other pages' threads below, each a link that opens that page in review mode
 * on the thread (?review&thread=<id>).
 *
 * UI: a small dock (bottom left; on phones it rides above the sticky CTA bar), a comment mode
 * that captures taps (links and buttons never fire), a composer and threads (bottom sheets on
 * phones, popovers that follow their pin on desktop), a comments panel grouped by section (then
 * by page), and a 6-digit sign-in. Page scroll is locked while a sheet is open; Esc closes;
 * focus is managed.
 *
 * On localhost / 127.0.0.1 the API is a localStorage mock (codes 111111 Ray, 222222 Kikkey).
 */
import styles from './review.css?inline';
import { ApiError, createApi, httpTransport, readToken } from './api';
import type { Device, ReviewComment, Transport } from './api';
import { HOME, keyOf, pageName, pagePath, parseKey, sectionAt, sectionEl, sectionName, sectionOf, sectionOrder } from './sections';
import { ago, autosize, brandLogo, clamp01, credit, fullTime, h, icon, initial, isTyping, submitForm, tone, trapTab } from './ui';
import { DUR, finePointer, isDesktop } from '../../scripts/motion';
import { lockScroll, scrollToTarget } from '../../scripts/smooth';
import { sectionsShown } from '../../scripts/sections-css';

const TOKEN_KEY = 'lu-review-token';
const PREF_KEY = 'lu-review-show-resolved';
const REFRESH_MS = 30_000;

type Kind = 'dialog' | 'panel' | 'sheet' | 'pop';
type SurfaceName = 'signin' | 'panel' | 'composer' | 'thread';

interface Thread {
  id: string;
  /** Stable number: creation order of the threads on its page. */
  n: number;
  /** The page it was left on ('/', '/about-us/'…) and the block id there (sections.ts). */
  page: string;
  sid: string;
  root: ReviewComment;
  replies: ReviewComment[];
  resolved: boolean;
}
interface Draft {
  /** Block id on this page */
  sid: string;
  x: number;
  y: number;
  text: string;
}
interface SurfaceOpts {
  name: SurfaceName;
  kind: Kind;
  label: string;
  content: HTMLElement;
  /** Thread id, for thread surfaces. */
  id?: string;
  focus?: () => HTMLElement | null | undefined;
  /** Popovers follow this element (the pin) while open. */
  anchor?: () => HTMLElement | null | undefined;
  /** Re-render after a refresh or an edit. */
  update?: () => void;
  onClose?: () => void;
  /** Tap on the scrim: return false to keep the surface open. */
  onDismiss?: () => boolean;
  /** Lock page scroll only once this settles (lets a scroll-to-pin finish first). */
  lockAfter?: Promise<unknown>;
  /** Where focus returns on close (default: whatever had focus when it opened). */
  opener?: Element | null;
}
interface Surface extends SurfaceOpts {
  host: HTMLElement;
  card: HTMLElement;
  modal: boolean;
  opener: Element | null;
  locked: boolean;
}

const store = {
  get(key: string): string | null {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  set(key: string, value: string) {
    try {
      localStorage.setItem(key, value);
    } catch {
      /* private mode: the sign-in lasts for this page only */
    }
  },
  del(key: string) {
    try {
      localStorage.removeItem(key);
    } catch {
      /* nothing stored */
    }
  },
};

const isExplicit = () => /[?&]review(=|&|$)/.test(location.search) || location.hash === '#review';

/** ?review=123456 → keep "?review" in the address bar, never the code (replaceState: not in history either). */
function takeCode(): string | null {
  const m = /[?&]review=([^&#]*)/.exec(location.search);
  if (!m) return null;
  let raw = m[1];
  try {
    raw = decodeURIComponent(raw.replace(/\+/g, ' '));
  } catch {
    /* keep it raw */
  }
  const search = location.search.replace(/([?&]review)=[^&#]*/, '$1');
  history.replaceState(history.state, '', location.pathname + search + location.hash);
  const code = raw.replace(/\D/g, '');
  return code || null;
}

/** A query string without empty "=" (keeps "?review", not "?review="). */
const query = (params: URLSearchParams) => {
  const qs = params.toString().replace(/=(?=&|$)/g, '');
  return qs ? '?' + qs : '';
};

/**
 * ?review&thread=<id> (a thread listed in another page's comments panel): the thread to open once
 * the comments have loaded. It leaves the address bar (replaceState: not in history either).
 */
function takeThread(): string | null {
  const params = new URLSearchParams(location.search);
  const id = params.get('thread');
  if (id === null) return null;
  params.delete('thread');
  history.replaceState(history.state, '', location.pathname + query(params) + location.hash);
  return /^[0-9a-f-]{36}$/.test(id) ? id : null;
}

/** The address of a thread on its own page, in review mode. */
const threadUrl = (page: string, id: string) => `${page}?review&thread=${encodeURIComponent(id)}`;

function dropReviewFromUrl() {
  const params = new URLSearchParams(location.search);
  params.delete('review');
  params.delete('thread');
  const hash = location.hash === '#review' ? '' : location.hash;
  history.replaceState(history.state, '', location.pathname + query(params) + hash);
}

/** Resolves once the preloader has lifted, so the dock arrives on a visible page. */
function pageShown(): Promise<void> {
  if (!document.documentElement.classList.contains('is-loading')) return Promise.resolve();
  return new Promise((resolve) => {
    document.addEventListener('lu:loaded', () => resolve(), { once: true });
    window.setTimeout(resolve, 2500);
  });
}

/** Resolves when the page has stopped scrolling (after a scrollToTarget). */
function settle(max = 2400): Promise<void> {
  return new Promise((resolve) => {
    const t0 = performance.now();
    let last = window.scrollY;
    let still = 0;
    let moved = false;
    const tick = () => {
      const y = window.scrollY;
      if (Math.abs(y - last) > 0.5) {
        moved = true;
        still = 0;
      } else still++;
      last = y;
      const t = performance.now() - t0;
      if ((still > 8 && (moved || t > 360)) || t > max) return resolve();
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
}

const device = (): Device => (isDesktop() ? 'desktop' : 'mobile');
const deviceName = (d: string | null) => (d === 'mobile' ? 'Phone' : d === 'desktop' ? 'Desktop' : 'Unknown device');
const round = (v: number) => Math.round(v * 1e4) / 1e4;
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const isMac = () => /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
const validComment = (c: unknown): c is ReviewComment =>
  !!c && typeof c === 'object' && typeof (c as ReviewComment).id === 'string' && typeof (c as ReviewComment).text === 'string';
const byTime = (a: ReviewComment, b: ReviewComment) => (a.created_at < b.created_at ? -1 : a.created_at > b.created_at ? 1 : 0);

let instance: { destroy: (forget: boolean) => void } | null = null;
let starting = false;

export async function initReview(): Promise<void> {
  if (instance || starting) return;
  starting = true;
  try {
    const explicit = isExplicit();
    const code = takeCode();
    const thread = takeThread();
    const local = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
    const transport = local ? (await import('./mock')).createMockTransport() : httpTransport;
    instance = mount(transport, code, explicit, thread);
  } finally {
    starting = false;
  }
}

function mount(transport: Transport, code: string | null, explicit: boolean, deepLink: string | null) {
  /** This page, as its threads store it (sections.ts). */
  const here = pagePath();
  const S = {
    token: store.get(TOKEN_KEY),
    me: '',
    comments: [] as ReviewComment[],
    threads: [] as Thread[],
    byId: new Map<string, Thread>(),
    loaded: false,
    failed: false,
    commenting: false,
    showResolved: store.get(PREF_KEY) === '1',
    filter: 'open' as 'open' | 'resolved',
    activeId: null as string | null,
    draft: null as Draft | null,
    lastSync: 0,
  };
  /** A typed comment interrupted by an expired sign-in comes back after signing in again. */
  let resumeDraft: Draft | null = null;
  const api = createApi(transport, () => S.token);
  const ac = new AbortController();
  const signal = ac.signal;
  const html = document.documentElement;

  // ——————————————————————————————————————————— shell
  const style = h('style', { 'data-review-ui': '' });
  style.textContent = styles;
  document.head.append(style);

  const live = h('div', { class: 'lu-rv-sr', role: 'status', 'aria-live': 'polite' });
  const toastEl = h('div', { class: 'lu-rv-toast', role: 'status', 'aria-live': 'polite', 'data-theme': 'dark' });
  const capture = h('div', { class: 'lu-rv-capture', hidden: true });
  const doneBtn = h('button', { type: 'button', class: 'lu-rv-btn lu-rv-btn--brand lu-rv-banner__done' }, 'Done');
  const banner = h(
    'div',
    { class: 'lu-rv-banner', 'data-theme': 'dark' },
    h('span', { class: 'lu-rv-banner__dot', 'aria-hidden': 'true' }),
    h('span', { class: 'lu-rv-banner__text', text: `${finePointer() ? 'Click' : 'Tap'} anywhere to leave a comment` }),
    doneBtn,
  );

  const ava = h('span', { class: 'lu-rv-ava lu-rv-dock__ava', 'aria-hidden': 'true' });
  const commentBtn = h(
    'button',
    { type: 'button', class: 'lu-rv-dbtn lu-rv-dbtn--comment', 'aria-pressed': 'false', 'aria-keyshortcuts': 'C' },
    icon('comment'),
    h('span', { text: 'Comment' }),
  );
  const countEl = h('span', { class: 'lu-rv-count' });
  const listBtn = h(
    'button',
    { type: 'button', class: 'lu-rv-dbtn lu-rv-dbtn--list', 'aria-haspopup': 'dialog', 'aria-expanded': 'false' },
    icon('list'),
    countEl,
  );
  const dockIn = h('div', { class: 'lu-rv-dock__row' }, ava, commentBtn, listBtn);
  const signInBtn = h('button', { type: 'button', class: 'lu-rv-dbtn lu-rv-dbtn--brand' }, 'Sign in');
  const exitBtn = h('button', { type: 'button', class: 'lu-rv-dbtn lu-rv-dbtn--icon', 'aria-label': 'Exit review mode' }, icon('close'));
  const dockOut = h(
    'div',
    { class: 'lu-rv-dock__row', hidden: true },
    h('span', { class: 'lu-rv-dock__tag' }, icon('comment'), h('span', { text: 'Review' })),
    signInBtn,
    exitBtn,
  );
  const dock = h('div', { class: 'lu-rv-dock', role: 'group', 'aria-label': 'Review comments', 'data-theme': 'dark' }, dockIn, dockOut);

  const root = h('div', { id: 'lu-review', class: 'lu-rv', 'data-review-ui': '' }, capture, banner, dock, toastEl, live);
  document.body.append(root);
  html.classList.add('lu-rv-on');

  commentBtn.addEventListener('click', () => setCommenting(!S.commenting));
  listBtn.addEventListener('click', () => (current?.name === 'panel' ? closeSurface() : openPanel()));
  signInBtn.addEventListener('click', () => openSignIn());
  exitBtn.addEventListener('click', () => destroy(true));
  doneBtn.addEventListener('click', () => setCommenting(false));
  capture.addEventListener('click', onCapture);

  // Phones: the dock rides above the sticky "Book a consultation" bar while it is up.
  const sticky = document.querySelector<HTMLElement>('.sticky-cta');
  const lift = () => {
    const up = !!sticky && sticky.classList.contains('is-visible') && sticky.getClientRects().length > 0;
    root.style.setProperty('--lu-rv-lift', up ? Math.round(sticky!.offsetHeight + 8) + 'px' : '0px');
  };
  const stickyWatch = sticky ? new MutationObserver(lift) : null;
  stickyWatch?.observe(sticky!, { attributes: true, attributeFilter: ['class'] });
  lift();

  // ——————————————————————————————————————————— helpers
  let toastTimer = 0;
  function toastMsg(msg: string) {
    toastEl.textContent = msg;
    toastEl.classList.add('is-on');
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => toastEl.classList.remove('is-on'), 2800);
  }
  function say(msg: string) {
    live.textContent = '';
    window.setTimeout(() => (live.textContent = msg), 40);
  }
  const closeButton = (label: string) =>
    h('button', { type: 'button', class: 'lu-rv-x', 'aria-label': label, onclick: () => closeSurface() }, icon('close'));
  const textarea = (placeholder: string, label: string, rows = 1) =>
    h('textarea', { class: 'lu-rv-ta', rows: String(rows), placeholder, 'aria-label': label, maxlength: '2000' });
  const deviceIcon = (d: string | null) => (d === 'mobile' || d === 'desktop' ? icon(d === 'mobile' ? 'phone' : 'desktop', 'lu-rv-ico lu-rv-ico--s') : null);
  const isOther = (t: Thread) => !!t.root.device && t.root.device !== device();
  const numClass = (t: Thread) => 'lu-rv-num' + (t.resolved ? ' is-resolved' : '') + (isOther(t) ? ' is-other' : '');
  const errorMessage = (x: unknown, lead: string) => {
    if (!(x instanceof ApiError)) return `${lead} Please try again.`;
    if (x.status === 0) return `${lead} Check your connection and try again.`;
    if (x.status === 429) return x.message;
    if (x.status >= 500) return `${lead} The review server had a problem, try again.`;
    return `${lead} ${x.message}.`.replace(/\.\.$/, '.');
  };
  const authMessage = (x: unknown) => {
    const st = x instanceof ApiError ? x.status : -1;
    if (st === 401) return 'That code didn’t work. Check the 6 digits and try again.';
    if (st === 429) return (x as ApiError).message || 'Too many attempts. Try again in 15 minutes.';
    if (st === 0) return 'Can’t reach the review server. Check your connection and try again.';
    return 'Something went wrong. Please try again.';
  };

  // ——————————————————————————————————————————— data
  /** Every page's threads (the API returns all); each numbered within its own page. */
  function rebuild() {
    const roots = S.comments.filter((c) => !c.parent_id).sort(byTime);
    const replies = new Map<string, ReviewComment[]>();
    for (const c of S.comments) {
      if (!c.parent_id) continue;
      const list = replies.get(c.parent_id);
      if (list) list.push(c);
      else replies.set(c.parent_id, [c]);
    }
    const count = new Map<string, number>();
    S.threads = roots.map((r) => {
      const { page, id: sid } = parseKey(r.section);
      const n = (count.get(page) || 0) + 1;
      count.set(page, n);
      return {
        id: r.id,
        n,
        page,
        sid,
        root: r,
        replies: (replies.get(r.id) || []).sort(byTime),
        resolved: Number(r.resolved) > 0,
      };
    });
    S.byId = new Map(S.threads.map((t) => [t.id, t]));
  }
  /** This page's threads. */
  const local = () => S.threads.filter((t) => t.page === here);
  function addLocal(c: ReviewComment) {
    if (!S.comments.some((x) => x.id === c.id)) S.comments.push(c);
    rebuild();
  }
  function removeLocal(id: string) {
    S.comments = S.comments.filter((c) => c.id !== id && c.parent_id !== id);
    rebuild();
  }
  function adopt(name: string, token: string) {
    S.token = token;
    S.me = name;
    store.set(TOKEN_KEY, token);
    renderDock();
  }

  function applyList(r: { comments: ReviewComment[]; me: string }) {
    S.comments = (Array.isArray(r.comments) ? r.comments : []).filter(validComment);
    if (r.me) S.me = r.me;
    S.loaded = true;
    S.failed = false;
    S.lastSync = Date.now();
    rebuild();
    renderAll();
    if (deepLink) {
      const id = deepLink;
      deepLink = null;
      void openLinked(id);
    }
  }

  /** The thread a link from another page's panel asked for (?review&thread=<id>). */
  async function openLinked(id: string) {
    const t = S.byId.get(id);
    if (!t) {
      toastMsg('That thread was deleted');
      return;
    }
    if (t.page !== here) {
      toastMsg(`That thread is on ${pageName(t.page)}`);
      return;
    }
    await sectionsShown(); // (its pin's place is final once every block has joined)
    if (S.byId.has(id) && !current) navigate(id);
  }

  let inflight: Promise<void> | null = null;
  function refresh(): Promise<void> {
    if (!S.token) return Promise.resolve();
    if (inflight) return inflight;
    inflight = (async () => {
      try {
        applyList(await api.list());
      } catch (x) {
        if (handleAuth(x)) return;
        if (!S.failed) toastMsg(errorMessage(x, 'Couldn’t load comments.'));
        S.failed = true;
      } finally {
        inflight = null;
        renderDock();
      }
    })();
    return inflight;
  }

  /** A 401 mid-session: the code was revoked or the token expired. */
  function handleAuth(x: unknown): boolean {
    if (!(x instanceof ApiError) || x.status !== 401 || !S.token) return false;
    const keep = S.draft && S.draft.text.trim() ? { ...S.draft } : null;
    store.del(TOKEN_KEY);
    S.token = null;
    S.me = '';
    S.comments = [];
    S.loaded = false;
    rebuild();
    setCommenting(false);
    resumeDraft = keep;
    renderAll();
    openSignIn('Your sign-in has expired. Enter your code again.');
    return true;
  }

  // ——————————————————————————————————————————— pins (inside each section)
  const layers = new Map<string, HTMLElement>();
  const positioned: HTMLElement[] = [];
  const pinEls = new Map<string, HTMLButtonElement>();
  let draftEl: HTMLElement | null = null;

  function layerFor(id: string): HTMLElement | null {
    const sec = sectionEl(id);
    if (!sec) return null;
    const have = layers.get(id);
    if (have && have.parentElement === sec) return have;
    // (the homepage's sections are all positioned; a static block of another page becomes
    // relative while review mode is on, so the layer covers it, and goes back on exit)
    if (getComputedStyle(sec).position === 'static') {
      sec.style.position = 'relative';
      positioned.push(sec);
    }
    const layer = h('div', { class: 'lu-rv-layer', 'data-review-ui': '', 'data-section': id });
    sec.append(layer);
    layers.set(id, layer);
    return layer;
  }

  /** The bubble's square corner sits exactly on the spot; it flips near the right / top edge. */
  function place(el: HTMLElement, layer: HTMLElement, x: number, y: number) {
    el.style.left = (x * 100).toFixed(4) + '%';
    el.style.top = (y * 100).toFixed(4) + '%';
    const w = layer.clientWidth;
    el.classList.toggle('is-flip-x', x * w > w - 48);
    el.classList.toggle('is-flip-y', y * layer.clientHeight < 40);
  }

  function renderPins() {
    const keep = new Set<string>();
    for (const t of S.threads) {
      const r = t.root;
      if (t.page !== here || r.x == null || r.y == null) continue;
      if (t.resolved && !S.showResolved && t.id !== S.activeId) continue;
      const layer = layerFor(t.sid);
      if (!layer) continue;
      keep.add(t.id);
      let el = pinEls.get(t.id);
      if (!el) {
        el = h('button', { type: 'button', class: 'lu-rv-pin', 'data-id': t.id, 'aria-haspopup': 'dialog' }, h('span', { class: 'lu-rv-pin__b' }));
        el.addEventListener('click', (e) => {
          e.preventDefault();
          e.stopPropagation();
          const id = (e.currentTarget as HTMLElement).dataset.id!;
          if (current?.name === 'thread' && current.id === id) closeSurface();
          else openThread(id);
        });
        pinEls.set(t.id, el);
      }
      if (el.parentElement !== layer) layer.append(el);
      place(el, layer, clamp01(Number(r.x)), clamp01(Number(r.y)));
      const active = t.id === S.activeId;
      el.classList.toggle('is-resolved', t.resolved);
      el.classList.toggle('is-other', isOther(t));
      el.classList.toggle('is-active', active);
      el.setAttribute('aria-expanded', String(active));
      el.firstElementChild!.textContent = String(t.n);
      const replies = t.replies.length ? `, ${plural(t.replies.length, 'reply', 'replies')}` : '';
      el.setAttribute('aria-label', `Comment ${t.n} by ${r.author}${t.resolved ? ', resolved' : ''}${replies}`);
    }
    for (const [id, el] of pinEls) {
      if (keep.has(id)) continue;
      el.remove();
      pinEls.delete(id);
    }
    renderDraftPin();
  }

  function renderDraftPin() {
    const d = S.draft;
    const layer = d ? layerFor(d.sid) : null;
    if (!d || !layer) {
      draftEl?.remove();
      draftEl = null;
      return;
    }
    draftEl ??= h('span', { class: 'lu-rv-pin is-draft', 'aria-hidden': 'true' }, h('span', { class: 'lu-rv-pin__b' }, icon('plus')));
    if (draftEl.parentElement !== layer) layer.append(draftEl);
    place(draftEl, layer, d.x, d.y);
  }

  function pinUnder(x: number, y: number): string | null {
    for (const el of document.elementsFromPoint(x, y)) {
      const pin = el.closest<HTMLElement>('.lu-rv-pin[data-id]');
      if (pin) return pin.dataset.id || null;
    }
    return null;
  }

  // ——————————————————————————————————————————— dock & comment mode
  function renderDock() {
    root.classList.toggle('is-modal', !!current?.modal); // toasts move to the top over sheets
    const signedIn = !!S.token;
    dockIn.hidden = !signedIn;
    dockOut.hidden = signedIn;
    if (!signedIn) {
      dock.setAttribute('aria-label', 'Review comments, signed out');
      return;
    }
    ava.textContent = initial(S.me || '·');
    ava.dataset.tone = String(tone(S.me));
    ava.title = S.me ? `Signed in as ${S.me}` : '';
    dock.setAttribute('aria-label', S.me ? `Review comments, signed in as ${S.me}` : 'Review comments');
    commentBtn.setAttribute('aria-pressed', String(S.commenting));
    const open = local().filter((t) => !t.resolved).length;
    countEl.textContent = S.loaded ? String(open) : '–';
    countEl.classList.toggle('is-zero', !open);
    listBtn.setAttribute('aria-label', S.loaded ? `Comments, ${open} open on this page` : 'Comments');
    listBtn.setAttribute('aria-expanded', String(current?.name === 'panel'));
  }

  function setCommenting(on: boolean) {
    if (on && !S.token) {
      openSignIn();
      return;
    }
    if (on === S.commenting) return;
    S.commenting = on;
    capture.hidden = !on;
    banner.classList.toggle('is-on', on);
    html.classList.toggle('lu-rv-commenting', on);
    if (!on && current?.name === 'composer') closeSurface({ restoreFocus: false });
    renderDock();
    say(on ? `Comment mode on. ${finePointer() ? 'Click' : 'Tap'} any spot on the page to comment there. Escape to finish.` : 'Comment mode off.');
  }

  /** Comment mode: the tap lands on the capture layer, so nothing on the page reacts to it. */
  function onCapture(e: MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    const pinId = pinUnder(e.clientX, e.clientY);
    if (pinId) {
      openThread(pinId);
      return;
    }
    const hit = sectionAt(e.clientX, e.clientY);
    if (!hit) return;
    const r = hit.el.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) return;
    startDraft(hit.id, clamp01((e.clientX - r.left) / r.width), clamp01((e.clientY - r.top) / r.height));
  }

  function startDraft(sid: string, x: number, y: number) {
    const text = S.draft?.text ?? '';
    S.draft = { sid, x, y, text };
    if (S.activeId) S.activeId = null;
    renderPins();
    if (current?.name === 'composer' && current.kind === 'pop') {
      // Desktop: a click elsewhere moves the draft and keeps what was typed.
      current.update?.();
      current.focus?.()?.focus({ preventScroll: true });
      return;
    }
    openComposer();
  }

  // ——————————————————————————————————————————— surfaces (one at a time)
  let current: Surface | null = null;
  let followRaf = 0;
  let vvOff: (() => void) | null = null;
  let lockDepth = 0;
  let lockedBefore = false;
  const lock = () => {
    if (lockDepth++ === 0) {
      lockedBefore = html.classList.contains('scroll-locked');
      if (!lockedBefore) lockScroll(true);
    }
  };
  const unlock = () => {
    if (lockDepth > 0 && --lockDepth === 0 && !lockedBefore) lockScroll(false);
  };

  function openSurface(o: SurfaceOpts): Surface {
    const prev = current;
    const opener = o.opener !== undefined ? o.opener : prev ? prev.opener : document.activeElement;
    if (prev) closeSurface({ restoreFocus: false });
    const modal = o.kind !== 'pop';
    const card = h('div', {
      class: `lu-rv-card lu-rv-card--${o.kind}`,
      role: 'dialog',
      'aria-modal': String(modal),
      'aria-label': o.label,
      tabindex: '-1',
    });
    if (o.kind === 'sheet' || (!isDesktop() && modal)) card.append(h('span', { class: 'lu-rv-grab', 'aria-hidden': 'true' }));
    card.append(o.content);
    const host = h('div', { class: `lu-rv-host lu-rv-host--${o.kind}`, 'data-review-ui': '' });
    const scrim = modal ? h('div', { class: 'lu-rv-scrim' }) : null;
    if (scrim) host.append(scrim);
    host.append(card);
    root.append(host);
    const s: Surface = { ...o, host, card, modal, opener, locked: false };
    current = s;
    scrim?.addEventListener('click', () => {
      if (current !== s || o.onDismiss?.() === false) return;
      closeSurface();
    });
    if (modal) {
      const doLock = () => {
        if (current === s && !s.locked) {
          s.locked = true;
          lock();
        }
      };
      if (o.lockAfter) void o.lockAfter.then(doLock);
      else doLock();
      watchViewport();
    } else {
      startFollow(s);
    }
    void host.offsetWidth; // commit the start state so the entrance transitions
    host.classList.add('is-in');
    (o.focus?.() || card).focus({ preventScroll: true });
    renderDock();
    return s;
  }

  function closeSurface(opt: { restoreFocus?: boolean } = {}) {
    const s = current;
    if (!s) return;
    current = null;
    stopFollow();
    vvOff?.();
    if (s.locked) {
      s.locked = false;
      unlock();
    }
    if (s.card.contains(document.activeElement)) (document.activeElement as HTMLElement).blur();
    s.host.classList.remove('is-in');
    s.host.classList.add('is-out');
    window.setTimeout(() => s.host.remove(), DUR.ui * 1000 + 80);
    s.onClose?.();
    const back = s.opener as HTMLElement | null;
    if (opt.restoreFocus !== false && !current && back && back.isConnected && typeof back.focus === 'function') {
      back.focus({ preventScroll: true });
    }
    renderDock();
  }

  /** Phones: keep bottom sheets above the on-screen keyboard. */
  function watchViewport() {
    const vv = window.visualViewport;
    if (!vv || vvOff) return;
    const f = () => {
      root.style.setProperty('--lu-rv-kb', Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop)) + 'px');
      root.style.setProperty('--lu-rv-vh', Math.round(vv.height) + 'px');
    };
    f();
    vv.addEventListener('resize', f);
    vv.addEventListener('scroll', f);
    vvOff = () => {
      vv.removeEventListener('resize', f);
      vv.removeEventListener('scroll', f);
      root.style.removeProperty('--lu-rv-kb');
      vvOff = null;
    };
  }

  /** Desktop popovers follow their pin every frame (Lenis glide, pinned sections, resizes). */
  function startFollow(s: Surface) {
    stopFollow();
    const tick = () => {
      if (current !== s) return;
      placePop(s);
      followRaf = requestAnimationFrame(tick);
    };
    tick();
  }
  function stopFollow() {
    if (followRaf) cancelAnimationFrame(followRaf);
    followRaf = 0;
  }
  function placePop(s: Surface) {
    const card = s.card;
    const bubble = s.anchor?.()?.querySelector('.lu-rv-pin__b');
    const W = document.documentElement.clientWidth;
    const H = window.innerHeight;
    const M = 16;
    const G = 12;
    const w = card.offsetWidth;
    const ch = card.offsetHeight;
    let left: number;
    let top: number;
    let away = false;
    if (!bubble) {
      left = (W - w) / 2;
      top = Math.max(M, (H - ch) / 2);
    } else {
      const a = bubble.getBoundingClientRect();
      const right = a.right + G + w <= W - M;
      const leftSide = a.left - G - w >= M;
      if (right) left = a.right + G;
      else if (leftSide) left = a.left - G - w;
      else left = Math.min(Math.max(M, a.left), W - M - w);
      top = right || leftSide ? a.top - 6 : a.bottom + G;
      const inView = a.bottom > 0 && a.top < H;
      if (inView) top = Math.min(Math.max(M, top), H - M - ch);
      away = !inView;
    }
    card.style.left = Math.round(left) + 'px';
    card.style.top = Math.round(top) + 'px';
    card.classList.toggle('is-away', away);
  }

  // ——————————————————————————————————————————— sign-in
  function openSignIn(message = '') {
    if (S.commenting) setCommenting(false);
    const input = h('input', {
      id: 'lu-rv-code',
      class: 'lu-rv-code',
      type: 'text',
      inputmode: 'numeric',
      autocomplete: 'one-time-code',
      pattern: '[0-9]*',
      enterkeyhint: 'go',
      autocapitalize: 'off',
      autocorrect: 'off',
      spellcheck: 'false',
      placeholder: '000000',
      'aria-describedby': 'lu-rv-code-help lu-rv-code-err',
    });
    const err = h('p', { id: 'lu-rv-code-err', class: 'lu-rv-err', role: 'alert' }, message);
    if (message) input.setAttribute('aria-invalid', 'true');
    const submit = h('button', { type: 'submit', class: 'lu-rv-btn lu-rv-btn--brand lu-rv-btn--block', disabled: true }, 'Sign in');
    const form = h(
      'form',
      { class: 'lu-rv-signin__form', novalidate: true },
      h('label', { class: 'lu-rv-label', for: 'lu-rv-code', text: '6-digit code' }),
      input,
      err,
      submit,
    );
    let busy = false;
    const setBusy = (b: boolean) => {
      busy = b;
      input.readOnly = b;
      submit.textContent = b ? 'Signing in…' : 'Sign in';
      submit.disabled = b || input.value.length !== 6;
    };
    input.addEventListener('input', () => {
      const v = input.value.replace(/\D/g, '').slice(0, 6);
      if (v !== input.value) input.value = v;
      if (busy) return;
      input.removeAttribute('aria-invalid');
      err.textContent = '';
      submit.disabled = v.length !== 6;
      if (v.length === 6) submitForm(form); // typed, pasted or autofilled: go
    });
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (busy) return;
      const v = input.value;
      if (!/^\d{6}$/.test(v)) {
        err.textContent = 'Enter all 6 digits of your code.';
        input.setAttribute('aria-invalid', 'true');
        input.focus();
        return;
      }
      setBusy(true);
      try {
        const r = await api.auth(v);
        adopt(r.name, r.token);
        if (current?.name === 'signin') closeSurface({ restoreFocus: false });
        toastMsg(`Signed in as ${r.name}`);
        await refresh();
        if (resumeDraft && S.token) {
          S.draft = resumeDraft;
          resumeDraft = null;
          setCommenting(true);
          renderPins();
          openComposer();
        }
      } catch (x) {
        setBusy(false);
        err.textContent = authMessage(x);
        input.setAttribute('aria-invalid', 'true');
        input.focus();
        input.select();
      }
    });
    const content = h(
      'div',
      { class: 'lu-rv-signin' },
      h('div', { class: 'lu-rv-head lu-rv-head--bare lu-rv-head--brand' }, brandLogo(), closeButton('Close')),
      h('p', { class: 'lu-rv-kicker lu-rv-signin__kicker' }, icon('comment', 'lu-rv-ico lu-rv-ico--s'), 'Review mode'),
      h('h2', { class: 'lu-rv-signin__title', text: 'Enter your review code' }),
      h('p', { id: 'lu-rv-code-help', class: 'lu-rv-signin__sub', text: 'Use the 6-digit code from your review link to pin comments anywhere on this page.' }),
      form,
      h('button', { type: 'button', class: 'lu-rv-link lu-rv-signin__exit', onclick: () => destroy(true) }, 'Exit review mode'),
      credit(),
    );
    openSurface({ name: 'signin', kind: 'dialog', label: 'Sign in to review', content, focus: () => input });
  }

  // ——————————————————————————————————————————— composer
  function openComposer() {
    const d = S.draft;
    if (!d) return;
    const where = h('p', { class: 'lu-rv-meta' });
    const ta = textarea('Add a comment…', 'Comment', 3);
    ta.value = d.text;
    const err = h('p', { class: 'lu-rv-err', role: 'alert' });
    const post = h('button', { type: 'submit', class: 'lu-rv-btn lu-rv-btn--brand', disabled: !d.text.trim() }, 'Post');
    const cancel = h('button', { type: 'button', class: 'lu-rv-btn lu-rv-btn--quiet', onclick: () => closeSurface() }, 'Cancel');
    const hint = finePointer() ? h('span', { class: 'lu-rv-hint', text: `${isMac() ? '⌘' : 'Ctrl'} + Enter to post` }) : null;
    const form = h(
      'form',
      { class: 'lu-rv-compose', novalidate: true },
      h(
        'div',
        { class: 'lu-rv-head' },
        h('span', { class: 'lu-rv-num is-draft', 'aria-hidden': 'true' }, icon('plus')),
        h('div', { class: 'lu-rv-head__text' }, h('p', { class: 'lu-rv-title', text: 'New comment' }), where),
        closeButton('Cancel comment'),
      ),
      h('div', { class: 'lu-rv-compose__body' }, ta, err),
      h('div', { class: 'lu-rv-compose__foot' }, hint, cancel, post),
    );
    let busy = false;
    const update = () => {
      const dd = S.draft;
      if (dd) where.textContent = `${sectionName(dd.sid)} · ${deviceName(device())}`;
    };
    update();
    ta.addEventListener('input', () => {
      if (S.draft) S.draft.text = ta.value;
      post.disabled = busy || !ta.value.trim();
      err.textContent = '';
      autosize(ta, 240);
    });
    ta.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        submitForm(form);
      }
    });
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const dd = S.draft;
      const text = ta.value.trim();
      if (busy || !dd || !text) return;
      busy = true;
      post.disabled = true;
      post.textContent = 'Posting…';
      ta.readOnly = true;
      try {
        const { comment } = await api.create({
          section: keyOf(here, dd.sid),
          x: round(dd.x),
          y: round(dd.y),
          device: device(),
          vw: Math.round(window.innerWidth),
          text,
        });
        addLocal(comment);
        S.draft = null;
        if (current?.name === 'composer') closeSurface({ restoreFocus: false });
        renderAll();
        const t = S.byId.get(comment.id);
        toastMsg(t ? `Comment ${t.n} posted` : 'Comment posted');
      } catch (x) {
        busy = false;
        post.textContent = 'Post';
        post.disabled = !ta.value.trim();
        ta.readOnly = false;
        if (!handleAuth(x)) err.textContent = errorMessage(x, 'Couldn’t post your comment.');
      }
    });
    openSurface({
      name: 'composer',
      kind: isDesktop() ? 'pop' : 'sheet',
      label: 'New comment',
      content: form,
      focus: () => ta,
      update,
      anchor: () => draftEl,
      onDismiss: () => {
        if (!ta.value.trim()) return true;
        ta.focus({ preventScroll: true }); // keep a typed comment; Cancel / Esc discards it
        return false;
      },
      onClose: () => {
        if (!S.draft) return;
        S.draft = null;
        renderDraftPin();
      },
    });
    autosize(ta, 240);
  }

  // ——————————————————————————————————————————— thread
  function openThread(id: string, opts: { lockAfter?: Promise<unknown>; opener?: Element | null } = {}) {
    const t = S.byId.get(id);
    if (!t) return;
    S.activeId = id;
    if (S.draft && current?.name !== 'composer') S.draft = null;
    renderPins();
    const v = threadView(id);
    const pin = () => pinEls.get(id) || null;
    const kind: Kind = isDesktop() ? (pin() ? 'pop' : 'dialog') : 'sheet';
    openSurface({
      name: 'thread',
      id,
      kind,
      label: `Comment ${t.n}, ${sectionName(t.sid, t.page)}`,
      content: v.el,
      update: v.update,
      focus: v.focus,
      anchor: pin,
      lockAfter: opts.lockAfter,
      opener: opts.opener,
      onClose: () => {
        if (S.activeId !== id) return;
        S.activeId = null;
        renderPins();
      },
    });
  }

  function threadView(id: string) {
    const num = h('span', { class: 'lu-rv-num', 'aria-hidden': 'true' });
    const title = h('p', { class: 'lu-rv-title' });
    const meta = h('p', { class: 'lu-rv-meta' });
    const resolveBtn = h('button', { type: 'button', class: 'lu-rv-btn lu-rv-btn--quiet lu-rv-btn--sm lu-rv-resolve' });
    const head = h('div', { class: 'lu-rv-head' }, num, h('div', { class: 'lu-rv-head__text' }, title, meta), resolveBtn, closeButton('Close thread'));
    const state = h('p', { class: 'lu-rv-state', hidden: true });
    const note = h('p', { class: 'lu-rv-note', hidden: true });
    const list = h('ol', { class: 'lu-rv-msgs', role: 'list' });
    const scroll = h('div', { class: 'lu-rv-scroll', 'data-lenis-prevent': '' }, state, note, list);
    const ta = textarea('Reply…', 'Reply');
    const send = h('button', { type: 'submit', class: 'lu-rv-btn lu-rv-btn--brand lu-rv-btn--icon', 'aria-label': 'Post reply', disabled: true }, icon('send'));
    const err = h('p', { class: 'lu-rv-err', role: 'alert' });
    const form = h('form', { class: 'lu-rv-reply', novalidate: true }, h('div', { class: 'lu-rv-reply__row' }, ta, send), err);
    const el = h('div', { class: 'lu-rv-thread' }, head, scroll, form);
    const rows = new Map<string, { li: HTMLElement; time: HTMLElement }>();
    let busy = false;

    resolveBtn.addEventListener('click', async () => {
      const t = S.byId.get(id);
      if (!t || resolveBtn.disabled) return;
      resolveBtn.disabled = true;
      try {
        await setResolved(t, !t.resolved);
      } finally {
        resolveBtn.disabled = false;
      }
    });
    ta.addEventListener('input', () => {
      send.disabled = busy || !ta.value.trim();
      err.textContent = '';
      autosize(ta, 140);
    });
    ta.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        submitForm(form);
      }
    });
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const text = ta.value.trim();
      if (busy || !text) return;
      busy = true;
      send.disabled = true;
      ta.readOnly = true;
      try {
        const { comment } = await api.create({ parent_id: id, text });
        addLocal(comment);
        ta.value = '';
        autosize(ta, 140);
        renderAll();
        scroll.scrollTop = scroll.scrollHeight;
        say('Reply posted');
      } catch (x) {
        if (!handleAuth(x)) err.textContent = errorMessage(x, 'Couldn’t post your reply.');
      } finally {
        busy = false;
        ta.readOnly = false;
        send.disabled = !ta.value.trim();
      }
    });

    function row(c: ReviewComment, isRoot: boolean) {
      const time = h('time', { datetime: c.created_at, title: fullTime(c.created_at) });
      const mine = !!S.me && c.author === S.me;
      const li = h(
        'li',
        { class: 'lu-rv-msg' + (isRoot ? ' is-root' : ''), 'data-id': c.id },
        h('span', { class: 'lu-rv-ava', 'data-tone': String(tone(c.author)), 'aria-hidden': 'true', text: initial(c.author) }),
        h(
          'div',
          { class: 'lu-rv-msg__body' },
          h('p', { class: 'lu-rv-msg__meta' }, h('span', { class: 'lu-rv-msg__name', text: c.author }), time),
          h('p', { class: 'lu-rv-msg__text', text: c.text }),
          mine ? h('div', { class: 'lu-rv-msg__actions' }, deleteButton(c, isRoot)) : null,
        ),
      );
      return { li, time };
    }

    function deleteButton(c: ReviewComment, isRoot: boolean) {
      const label = isRoot ? 'Delete thread' : 'Delete';
      const b = h('button', { type: 'button', class: 'lu-rv-link lu-rv-link--quiet lu-rv-delete' }, label);
      let armed = 0;
      const disarm = () => {
        window.clearTimeout(armed);
        armed = 0;
        b.textContent = label;
        b.classList.remove('is-armed');
      };
      b.addEventListener('click', async () => {
        if (!armed) {
          b.textContent = isRoot ? 'Confirm: delete thread' : 'Confirm delete';
          b.classList.add('is-armed');
          armed = window.setTimeout(disarm, 4000);
          say('Press again to confirm');
          return;
        }
        disarm();
        b.disabled = true;
        try {
          await api.remove(c.id);
          removeLocal(c.id);
          if (isRoot) {
            if (current?.name === 'thread' && current.id === id) closeSurface({ restoreFocus: false });
            toastMsg('Thread deleted');
          } else {
            say('Reply deleted');
            current?.card.focus({ preventScroll: true });
          }
          renderAll();
        } catch (x) {
          b.disabled = false;
          if (x instanceof ApiError && x.status === 404) {
            removeLocal(c.id);
            renderAll();
            toastMsg('That was already deleted');
          } else if (!handleAuth(x)) toastMsg(errorMessage(x, 'Couldn’t delete it.'));
        }
      });
      return b;
    }

    function update() {
      const t = S.byId.get(id);
      if (!t) {
        if (current?.name === 'thread' && current.id === id) {
          closeSurface({ restoreFocus: false });
          toastMsg('That thread was deleted');
        }
        return;
      }
      num.textContent = String(t.n);
      num.className = numClass(t);
      title.textContent = sectionName(t.sid, t.page);
      const devIco = deviceIcon(t.root.device);
      const devText = `${deviceName(t.root.device)}${t.root.vw ? ` · ${t.root.vw}px` : ''}`;
      if (devIco) meta.replaceChildren(devIco, devText);
      else meta.replaceChildren(devText);
      resolveBtn.replaceChildren(icon(t.resolved ? 'reopen' : 'check'), t.resolved ? 'Reopen' : 'Resolve');
      resolveBtn.setAttribute('aria-label', `${t.resolved ? 'Reopen' : 'Resolve'} comment ${t.n}`);
      state.hidden = !t.resolved;
      if (t.resolved) {
        const by = t.root.resolved_by ? ` by ${t.root.resolved_by}` : '';
        const when = t.root.resolved_at ? ` · ${ago(t.root.resolved_at)}` : '';
        state.replaceChildren(icon('check', 'lu-rv-ico lu-rv-ico--s'), `Resolved${by}${when}`);
      }
      note.hidden = !isOther(t);
      if (isOther(t)) {
        note.textContent = `Left on ${t.root.device === 'mobile' ? 'a phone' : 'a desktop'}${t.root.vw ? ` (${t.root.vw}px wide)` : ''}. At this screen size the spot can sit a little off.`;
      }
      const all = [t.root, ...t.replies];
      const ids = new Set(all.map((c) => c.id));
      for (const [cid, r] of rows) {
        if (ids.has(cid)) continue;
        r.li.remove();
        rows.delete(cid);
      }
      for (const c of all) {
        let r = rows.get(c.id);
        if (!r) {
          r = row(c, c === t.root);
          rows.set(c.id, r);
          list.append(r.li);
        }
        r.time.textContent = ago(c.created_at);
      }
    }
    update();
    // Desktop: straight into the reply box. Phones: read first (no keyboard jumping up).
    return { el, update, focus: () => (isDesktop() ? ta : null) };
  }

  async function setResolved(t: Thread, on: boolean) {
    try {
      await api.setResolved(t.id, on);
      const r = S.comments.find((c) => c.id === t.id);
      if (r) {
        r.resolved = on ? 1 : 0;
        r.resolved_by = on ? S.me : null;
        r.resolved_at = on ? new Date().toISOString() : null;
      }
      rebuild();
      renderAll();
      toastMsg(on ? `Comment ${t.n} resolved` : `Comment ${t.n} reopened`);
    } catch (x) {
      if (x instanceof ApiError && x.status === 404) {
        removeLocal(t.id);
        renderAll();
        toastMsg('That thread was deleted');
      } else if (!handleAuth(x)) toastMsg(errorMessage(x, on ? 'Couldn’t resolve it.' : 'Couldn’t reopen it.'));
    }
  }

  // ——————————————————————————————————————————— comments panel
  function openPanel() {
    const sub = h('p', { class: 'lu-rv-meta' });
    const tabOpen = h('button', { type: 'button', class: 'lu-rv-tab' });
    const tabDone = h('button', { type: 'button', class: 'lu-rv-tab' });
    const body = h('div', { class: 'lu-rv-scroll lu-rv-panel__list', 'data-lenis-prevent': '' });
    const sw = h(
      'button',
      { type: 'button', role: 'switch', class: 'lu-rv-switch' },
      h('span', { class: 'lu-rv-switch__track', 'aria-hidden': 'true' }, h('span', { class: 'lu-rv-switch__thumb' })),
      h('span', { text: 'Show resolved pins' }),
    );
    const content = h(
      'div',
      { class: 'lu-rv-panel' },
      h('div', { class: 'lu-rv-head lu-rv-head--panel' }, h('div', { class: 'lu-rv-head__text' }, brandLogo('lu-rv-brand lu-rv-brand--s'), h('h2', { class: 'lu-rv-title lu-rv-title--lg', text: 'Comments' }), sub), closeButton('Close comments')),
      h('div', { class: 'lu-rv-tabs', role: 'group', 'aria-label': 'Filter threads' }, tabOpen, tabDone),
      body,
      h(
        'div',
        { class: 'lu-rv-panel__foot' },
        sw,
        h(
          'div',
          { class: 'lu-rv-who' },
          h('span', { class: 'lu-rv-ava', 'data-tone': String(tone(S.me)), 'aria-hidden': 'true', text: initial(S.me || '·') }),
          h('p', { class: 'lu-rv-who__text' }, 'Signed in as ', h('b', { text: S.me || '…' })),
          h('button', { type: 'button', class: 'lu-rv-link lu-rv-signout', onclick: () => destroy(true) }, icon('signout', 'lu-rv-ico lu-rv-ico--s'), 'Sign out'),
        ),
        credit(),
      ),
    );
    tabOpen.addEventListener('click', () => {
      S.filter = 'open';
      update();
    });
    tabDone.addEventListener('click', () => {
      S.filter = 'resolved';
      update();
    });
    sw.addEventListener('click', () => {
      S.showResolved = !S.showResolved;
      store.set(PREF_KEY, S.showResolved ? '1' : '0');
      renderPins();
      update();
    });

    // A thread of this page scrolls to its pin; one of another page is a link to that page in
    // review mode, opening on the thread.
    const item = (t: Thread) => {
      const away = t.page !== here;
      const main = h(
        'span',
        { class: 'lu-rv-item__main' },
        h('span', { class: 'lu-rv-sr', text: `Comment ${t.n}${away ? ` on ${pageName(t.page)}, ${sectionName(t.sid, t.page)}` : ''}: ` }),
        h(
          'span',
          { class: 'lu-rv-item__meta' },
          h('b', { text: t.root.author }),
          h('span', { text: ago(t.root.created_at) }),
          deviceIcon(t.root.device),
          away ? h('span', { class: 'lu-rv-item__where', text: sectionName(t.sid, t.page) }) : null,
        ),
        h('span', { class: 'lu-rv-item__text', text: t.root.text }),
        t.replies.length ? h('span', { class: 'lu-rv-item__sub', text: plural(t.replies.length, 'reply', 'replies') }) : null,
      );
      const num = h('span', { class: numClass(t), 'aria-hidden': 'true', text: String(t.n) });
      return h(
        'li',
        null,
        away
          ? h('a', { class: 'lu-rv-item', 'data-id': t.id, href: threadUrl(t.page, t.id) }, num, main)
          : h('button', { type: 'button', class: 'lu-rv-item', 'data-id': t.id, onclick: () => navigate(t.id) }, num, main),
      );
    };
    const group = (title: string, label: string, ts: Thread[], cls = '') =>
      h(
        'div',
        { class: 'lu-rv-group', role: 'group', 'aria-label': label },
        h('p', { class: 'lu-rv-group__title' + cls, 'aria-hidden': 'true' }, title, h('span', { text: String(ts.length) })),
        h('ul', { class: 'lu-rv-items', role: 'list' }, ...ts.map(item)),
      );

    let sig = '';
    function update() {
      const mine = local();
      const open = mine.filter((t) => !t.resolved);
      const done = mine.filter((t) => t.resolved);
      const wanted = (t: Thread) => (S.filter === 'open' ? !t.resolved : t.resolved);
      const away = S.threads.filter((t) => t.page !== here && wanted(t));
      tabOpen.replaceChildren('Open', h('span', { class: 'lu-rv-tab__n', text: String(open.length) }));
      tabDone.replaceChildren('Resolved', h('span', { class: 'lu-rv-tab__n', text: String(done.length) }));
      tabOpen.setAttribute('aria-pressed', String(S.filter === 'open'));
      tabDone.setAttribute('aria-pressed', String(S.filter === 'resolved'));
      sw.setAttribute('aria-checked', String(S.showResolved));
      const others = S.threads.length - mine.length;
      sub.textContent = S.loaded
        ? `${plural(mine.length, 'thread', 'threads')} on this page${others ? ` · ${others} elsewhere` : ''} · updated ${ago(new Date(S.lastSync).toISOString())}`
        : S.failed
          ? 'Couldn’t load comments yet'
          : 'Loading…';
      const shown = S.filter === 'open' ? open : done;
      const next = [
        S.filter,
        S.loaded,
        Math.floor(Date.now() / 30000),
        ...[...shown, ...away].map((t) => `${t.id}:${t.n}:${t.replies.length}:${isOther(t)}`),
      ].join('|');
      if (next === sig) return;
      sig = next;
      const focused = (document.activeElement as HTMLElement | null)?.closest?.('.lu-rv-item')?.getAttribute('data-id');
      const empty = (title: string, text: string) =>
        h('div', { class: 'lu-rv-empty' + (away.length ? ' lu-rv-empty--s' : '') }, h('p', { class: 'lu-rv-empty__title', text: title }), h('p', { text }));
      const parts: HTMLElement[] = [];
      if (!shown.length) {
        parts.push(
          S.filter === 'open'
            ? empty('No open comments on this page', `Tap Comment, then ${finePointer() ? 'click' : 'tap'} any spot on the page.`)
            : empty('Nothing resolved on this page yet', 'Resolved threads show up here.'),
        );
      } else {
        // this page: by block, in page order
        const bySection = new Map<string, Thread[]>();
        for (const t of shown) {
          const g = bySection.get(t.sid);
          if (g) g.push(t);
          else bySection.set(t.sid, [t]);
        }
        parts.push(
          ...[...bySection.entries()]
            .sort((a, b) => sectionOrder(a[0]) - sectionOrder(b[0]))
            .map(([sid, ts]) => group(sectionName(sid), sectionName(sid), ts)),
        );
      }
      if (away.length) {
        // the other pages: home first, then by path
        const byPage = new Map<string, Thread[]>();
        for (const t of away) {
          const g = byPage.get(t.page);
          if (g) g.push(t);
          else byPage.set(t.page, [t]);
        }
        parts.push(
          h('p', { class: 'lu-rv-pages', 'aria-hidden': 'true', text: 'Other pages' }),
          ...[...byPage.entries()]
            .sort((a, b) => (a[0] === HOME ? -1 : b[0] === HOME ? 1 : a[0] < b[0] ? -1 : 1))
            .map(([page, ts]) => group(pageName(page), `Other page: ${pageName(page)}`, ts, ' lu-rv-group__title--page')),
        );
      }
      body.replaceChildren(...parts);
      if (focused) body.querySelector<HTMLElement>(`.lu-rv-item[data-id="${focused}"]`)?.focus({ preventScroll: true });
    }
    update();
    openSurface({ name: 'panel', kind: 'panel', label: 'Comments', content, update, focus: () => (S.filter === 'open' ? tabOpen : tabDone) });
  }

  /** From the panel: scroll the page to the pin (site curve) and open its thread. */
  function navigate(id: string) {
    const t = S.byId.get(id);
    if (!t) return;
    if (t.page !== here) {
      location.assign(threadUrl(t.page, t.id)); // (the panel links there; this is the fallback)
      return;
    }
    const opener = current?.name === 'panel' ? current.opener : null; // back to the list button on close
    closeSurface({ restoreFocus: false });
    S.activeId = id;
    renderPins();
    const pin = pinEls.get(id);
    if (!pin) {
      openThread(id, { opener });
      return;
    }
    const desk = isDesktop();
    // A page Y (not the element): Lenis would also subtract the nav's scroll-padding from an element.
    const y = pin.getBoundingClientRect().top + window.scrollY - Math.round(window.innerHeight * (desk ? 0.38 : 0.22));
    scrollToTarget(Math.max(0, Math.round(y)));
    // Desktop: the popover rides along with the scroll. Phones: the sheet opens now and locks
    // the page once the scroll has landed.
    openThread(id, { lockAfter: desk ? undefined : settle(), opener });
  }

  function renderAll() {
    renderPins();
    renderDock();
    current?.update?.();
  }

  // ——————————————————————————————————————————— global keys, clicks, resize, refresh
  document.addEventListener(
    'keydown',
    (e) => {
      if (e.defaultPrevented) return;
      if (e.key === 'Escape') {
        if (current) {
          e.preventDefault();
          closeSurface();
        } else if (S.commenting) {
          e.preventDefault();
          setCommenting(false);
          commentBtn.focus({ preventScroll: true });
        }
        return;
      }
      if (e.key === 'Tab' && current?.modal) {
        trapTab(e, current.card);
        return;
      }
      if (
        (e.key === 'c' || e.key === 'C') &&
        !e.metaKey &&
        !e.ctrlKey &&
        !e.altKey &&
        S.token &&
        !current?.modal &&
        !isTyping(e.target) &&
        !html.classList.contains('scroll-locked')
      ) {
        e.preventDefault();
        setCommenting(!S.commenting);
      }
    },
    { signal },
  );

  // Comment mode, keyboard: Enter on a focused part of the page drops a pin on it (instead of
  // following the link / pressing the button).
  window.addEventListener(
    'keydown',
    (e) => {
      if (!S.commenting || current || e.key !== 'Enter' || e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target;
      if (!(t instanceof HTMLElement) || t === document.body || root.contains(t) || t.closest('.lu-rv-layer')) return;
      const hit = sectionOf(t);
      if (!hit) return;
      e.preventDefault();
      e.stopPropagation();
      const r = t.getBoundingClientRect();
      const s = hit.el.getBoundingClientRect();
      startDraft(hit.id, clamp01((r.left + Math.min(r.width / 2, 24) - s.left) / s.width), clamp01((r.top + r.height / 2 - s.top) / s.height));
    },
    { capture: true, signal },
  );

  // Desktop popovers close on a press elsewhere (comment mode moves the draft instead).
  document.addEventListener(
    'pointerdown',
    (e) => {
      const s = current;
      if (!s || s.kind !== 'pop') return;
      const t = e.target as Element | null;
      if (!t || s.card.contains(t) || t.closest('.lu-rv-pin, .lu-rv-dock, .lu-rv-banner, .lu-rv-capture, .lu-rv-toast')) return;
      closeSurface({ restoreFocus: false });
    },
    { capture: true, signal },
  );

  let wasDesktop = isDesktop();
  let resizeTimer = 0;
  window.addEventListener(
    'resize',
    () => {
      window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(() => {
        lift();
        const desk = isDesktop();
        if (desk !== wasDesktop) {
          wasDesktop = desk;
          // Sheets become popovers (and back): reopen the same thing in the new form.
          const s = current;
          if (s) {
            const keep = s.name === 'composer' && S.draft ? { ...S.draft } : null;
            closeSurface({ restoreFocus: false });
            if (s.name === 'panel') openPanel();
            else if (s.name === 'signin') openSignIn();
            else if (s.name === 'thread' && s.id) openThread(s.id);
            else if (keep) {
              S.draft = keep;
              renderPins();
              openComposer();
            }
          }
        }
        renderPins();
      }, 160);
    },
    { signal },
  );

  const timer = window.setInterval(() => {
    if (document.visibilityState === 'visible' && S.token) void refresh();
  }, REFRESH_MS);
  document.addEventListener(
    'visibilitychange',
    () => {
      if (document.visibilityState === 'visible' && S.token && Date.now() - S.lastSync > REFRESH_MS / 2) void refresh();
    },
    { signal },
  );

  // ——————————————————————————————————————————— exit
  function destroy(forget: boolean) {
    if (forget) store.del(TOKEN_KEY);
    const s = current;
    if (s) {
      closeSurface({ restoreFocus: false });
      s.host.remove();
    }
    window.clearInterval(timer);
    window.clearTimeout(toastTimer);
    window.clearTimeout(resizeTimer);
    ac.abort();
    stickyWatch?.disconnect();
    stopFollow();
    vvOff?.();
    while (lockDepth > 0) unlock();
    for (const layer of layers.values()) layer.remove();
    layers.clear();
    pinEls.clear();
    draftEl = null;
    for (const sec of positioned) sec.style.removeProperty('position');
    html.classList.remove('lu-rv-on', 'lu-rv-commenting');
    root.remove();
    style.remove();
    dropReviewFromUrl();
    instance = null;
  }

  // ——————————————————————————————————————————— start
  async function start() {
    await pageShown();
    root.classList.add('is-ready');
    renderDock();
    if (code) {
      try {
        const r = await api.auth(code);
        adopt(r.name, r.token);
        toastMsg(`Signed in as ${r.name}`);
      } catch (x) {
        if (!S.token) {
          openSignIn(authMessage(x));
          return;
        }
        toastMsg(`The code in the link didn’t work. ${authMessage(x)}`);
      }
    }
    if (!S.token) {
      openSignIn();
      return;
    }
    const info = readToken(S.token);
    if (info && info.exp > Date.now()) {
      S.me ||= info.name;
      renderDock();
      try {
        applyList(await api.list());
        return;
      } catch (x) {
        if (!(x instanceof ApiError) || x.status !== 401) {
          S.failed = true;
          renderDock();
          toastMsg(errorMessage(x, 'Couldn’t load comments.'));
          return;
        }
      }
    }
    // Expired or revoked sign-in. Without ?review / #review in the address the page stays a
    // plain page: a stale token alone never shows review UI.
    store.del(TOKEN_KEY);
    S.token = null;
    S.me = '';
    if (!explicit) {
      destroy(false);
      return;
    }
    renderDock();
    openSignIn('Your sign-in has expired. Enter your code again.');
  }

  renderDock();
  void start();
  return { destroy };
}
