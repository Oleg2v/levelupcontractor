/** Small DOM helpers for the review layer (no framework; everything is built on demand). */

export type Child = Node | string | number | null | undefined | false;
type Attrs = Record<string, unknown> | null | undefined;

/**
 * Hyperscript: h('button', { type: 'button', class: 'x', onclick: fn }, 'Label').
 * `text` sets textContent. All comment text goes in as text nodes, never as markup.
 */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, attrs?: Attrs, ...kids: Child[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  if (attrs) {
    for (const [k, v] of Object.entries(attrs)) {
      if (v == null || v === false) continue;
      if (k === 'class') el.className = String(v);
      else if (k === 'text') el.textContent = String(v);
      else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v as EventListener);
      else el.setAttribute(k, v === true ? '' : String(v));
    }
  }
  for (const c of kids) if (c != null && c !== false) el.append(c instanceof Node ? c : String(c));
  return el;
}

const svg = (d: string) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" focusable="false" aria-hidden="true">${d}</svg>`;

/** Line icons. The comment bubble has the pin's shape: round, with one square corner on the spot. */
export const ICONS = {
  comment: svg('<path d="M4 20v-8a8 8 0 1 1 8 8z"/><path d="M12 8.6v6.8M8.6 12h6.8"/>'),
  list: svg('<path d="M4 20v-8a8 8 0 1 1 8 8z"/><path d="M8.5 10.6h7M8.5 13.8h4.4"/>'),
  close: svg('<path d="M6 6l12 12M18 6 6 18"/>'),
  check: svg('<path d="m5 12.5 4.5 4.5L19 7.5"/>'),
  reopen: svg('<path d="M4.6 12a7.4 7.4 0 1 0 2.2-5.25"/><path d="M4.6 4.4v4h4"/>'),
  send: svg('<path d="M12 19V5.5"/><path d="m6.2 11.2 5.8-5.8 5.8 5.8"/>'),
  phone: svg('<rect x="7" y="3" width="10" height="18" rx="2"/><path d="M11 18h2"/>'),
  desktop: svg('<rect x="3" y="4.5" width="18" height="12" rx="1.5"/><path d="M8.5 20h7M12 16.5V20"/>'),
  signout: svg('<path d="M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4"/><path d="m9.5 16.5-4.5-4.5 4.5-4.5M5 12h10"/>'),
  plus: svg('<path d="M12 6v12M6 12h12"/>'),
} as const;
export type IconName = keyof typeof ICONS;

export function icon(name: IconName, cls = 'lu-rv-ico'): HTMLSpanElement {
  const el = h('span', { class: cls, 'aria-hidden': 'true' });
  el.innerHTML = ICONS[name]; // static SVG constants above, never user data
  return el;
}

/** "just now", "5 min ago", "2 h ago", "yesterday", "3 days ago", then "Nov 28". */
export function ago(iso: string, now = Date.now()): string {
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return '';
  const s = Math.max(0, (now - t) / 1000);
  if (s < 45) return 'just now';
  if (s < 3570) return `${Math.max(1, Math.round(s / 60))} min ago`;
  if (s < 23.5 * 3600) return `${Math.round(s / 3600)} h ago`;
  const d = Math.round(s / 86400);
  if (d <= 1) return 'yesterday';
  if (d < 7) return `${d} days ago`;
  const date = new Date(t);
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    ...(date.getFullYear() !== new Date(now).getFullYear() ? { year: 'numeric' } : {}),
  });
}

export function fullTime(iso: string): string {
  const t = Date.parse(iso);
  return Number.isFinite(t) ? new Date(t).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' }) : '';
}

export const initial = (name: string): string => (name.trim().charAt(0) || '?').toUpperCase();

/** A stable avatar tone per name (0..3), the same on every device. */
export function tone(name: string): number {
  let x = 7;
  for (const ch of name.trim().toLowerCase()) x = (Math.imul(x, 31) + ch.charCodeAt(0)) >>> 0;
  return x % 4;
}

export function focusables(box: HTMLElement): HTMLElement[] {
  return Array.from(
    box.querySelectorAll<HTMLElement>(
      'a[href], button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])',
    ),
  ).filter((el) => !el.closest('[hidden]') && el.getClientRects().length > 0);
}

/** Keep Tab / Shift+Tab inside a modal surface. */
export function trapTab(e: KeyboardEvent, box: HTMLElement) {
  const f = focusables(box);
  if (!f.length) {
    e.preventDefault();
    box.focus();
    return;
  }
  const first = f[0];
  const last = f[f.length - 1];
  const a = document.activeElement;
  if (e.shiftKey && (a === first || a === box || !box.contains(a))) {
    e.preventDefault();
    last.focus();
  } else if (!e.shiftKey && (a === last || !box.contains(a))) {
    e.preventDefault();
    first.focus();
  }
}

/** Grow a textarea with its content up to `max` px, then scroll inside it. */
export function autosize(ta: HTMLTextAreaElement, max = 220) {
  if (!ta.isConnected) return;
  ta.style.height = 'auto';
  const want = ta.scrollHeight + 2; // + borders (border-box)
  ta.style.height = Math.min(want, max) + 'px';
  ta.style.overflowY = want > max ? 'auto' : 'hidden';
}

export const isTyping = (el: EventTarget | null): boolean =>
  el instanceof HTMLElement && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));

export function submitForm(form: HTMLFormElement) {
  if (typeof form.requestSubmit === 'function') form.requestSubmit();
  else form.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
}

export const clamp01 = (v: number): number => (Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0);

/**
 * Their logo on the review cards: a clone of the page's own Level Up logo (two CSS masks of one
 * cached SVG, src/components/Logo.astro), so the layer adds no bytes for it. Null on a page
 * without one; h() skips null children.
 */
export function brandLogo(cls = 'lu-rv-brand'): HTMLElement | null {
  const src = document.querySelector<HTMLElement>('.nav__logo .logo, .logo[role="img"]');
  if (!src) return null;
  const logo = src.cloneNode(true) as HTMLElement;
  logo.className = 'logo';
  for (const a of ['role', 'aria-label', 'id']) logo.removeAttribute(a);
  return h('span', { class: cls, role: 'img', 'aria-label': 'Level Up Contractor Inc.' }, logo);
}

/**
 * "Developed by kikkey°" at the foot of the review cards: the footer's own credit mark, cloned
 * (its paths ride in every page already), with the plain domain when a page has no footer.
 */
export function credit(): HTMLAnchorElement {
  const a = h(
    'a',
    { class: 'lu-rv-credit', href: 'https://kikkey.com', target: '_blank', rel: 'noopener', 'aria-label': 'Developed by kikkey.com (opens in a new tab)' },
    h('span', { 'aria-hidden': 'true', text: 'Developed by' }),
  );
  const kk = document.querySelector('.ft__kk');
  if (kk) {
    const mark = kk.cloneNode(true) as SVGElement;
    mark.setAttribute('class', 'lu-rv-kk');
    a.append(mark);
  } else a.append(h('span', { class: 'lu-rv-kk-text', 'aria-hidden': 'true', text: 'kikkey.com' }));
  return a;
}
