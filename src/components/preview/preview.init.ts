/**
 * The preview (design spec 1.5, 3.2, 3.7; motion 21 and 22): beside a list of links, a decorative
 * picture shows the photo of the link under the pointer or with keyboard focus, and wipes up from
 * one photo to the next. One module for the three lists that have it: the services panel (the
 * chrome runs init() on its first open), the services hub's index and the blog list
 * (data-init="preview"). Every preview repeats a visible link, so it is aria-hidden. Pointer
 * previews are for fine pointers only (on touch the hub shows thumbnails instead); the panel's
 * also follows keyboard focus and taps.
 *
 * Markup
 *   root     data-init="preview" (or the element passed to init), and data-preview:
 *              "static"  the picture stays where the layout puts it (the services panel)
 *              "follow"  it trails the pointer over the list (a 0.45-s ease, kept inside the
 *                        root, 32 px right of the pointer); on keyboard focus it anchors to the
 *                        focused item's right edge (the services hub)
 *              "rows" or "" (empty)  it moves to the active item's row (the blog list)
 *   items    [data-preview-key="<key>"]: the links (or rows) inside the root
 *   images   [data-preview-img="<key>"] or [data-preview-for="<key>"]: one per key that has a
 *            photo, anywhere in the root (stacked in one window, or one inside each item); an item
 *            whose key has none leaves the picture empty (the blog's ineligible photos). One may
 *            carry .is-on in the markup: the one shown first.
 *   window   [data-preview-frame] ("rows": the element that moves)
 * State it writes
 *   root     .is-armed from the first pointer or focus on an item ("static": from init); CSS may
 *            keep the images display: none until then, so none loads earlier; armed, they all
 *            load (loading="eager"). .is-on while an item is active
 *   images   .is-on (the active one, wiping up), .is-under (the one it covers, until the wipe is
 *            done, 0.45 s)
 *   follow   --px / --py on the root: the picture's top left, in px from the root's top left
 *   rows     --y on the window: the active item's offsetTop (its <li>'s when it has one), kept
 *            inside the root; the consumer's CSS animates the move (translate, 0.45 s). The
 *            window never empties: the image marked .is-on in the markup is shown from the
 *            start beside its own row (root .is-held, set at init), an item without a photo
 *            leaves the last one where it is, and so does the pointer leaving the list
 */
const finePointer = () => matchMedia('(hover: hover) and (pointer: fine)').matches;
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export function init(root: HTMLElement) {
  if (root.dataset.previewReady) return;
  const raw = root.dataset.preview ?? 'static';
  const mode = raw === 'follow' || raw === 'static' ? raw : 'rows';
  if (mode !== 'static' && !finePointer()) return;
  root.dataset.previewReady = '1';

  const frame = root.querySelector<HTMLElement>('[data-preview-frame]');
  const images = new Map<string, HTMLElement>();
  root.querySelectorAll<HTMLElement>('[data-preview-img], [data-preview-for]').forEach((el) => {
    images.set(el.dataset.previewImg ?? el.dataset.previewFor ?? '', el);
  });
  let on: HTMLElement | null = [...images.values()].find((el) => el.classList.contains('is-on')) ?? null;
  let under: HTMLElement | null = null;
  let current: string | null = null;
  let timer = 0;

  // — the wipe: the new photo rises over the last one, which leaves once it is covered —
  const show = (key: string) => {
    if (key === current) return;
    current = key;
    const next = images.get(key) ?? null;
    if (next === on) return;
    window.clearTimeout(timer);
    under?.classList.remove('is-under');
    under = null;
    if (on) {
      on.classList.remove('is-on');
      if (next) on.classList.add('is-under');
      under = next ? on : null;
    }
    on = next;
    if (!next) return;
    next.classList.remove('is-under');
    next.classList.add('is-on');
    timer = window.setTimeout(() => {
      under?.classList.remove('is-under');
      under = null;
    }, 500);
  };

  // — follow: the picture trails the pointer, eased by time (95 % in about 0.45 s) —
  let x = 0;
  let y = 0;
  let tx = 0;
  let ty = 0;
  let raf = 0;
  let last = 0;
  const write = () => {
    root.style.setProperty('--px', `${x.toFixed(1)}px`);
    root.style.setProperty('--py', `${y.toFixed(1)}px`);
  };
  const tick = (now: number) => {
    const dt = Math.min(64, last ? now - last : 16);
    last = now;
    const k = 1 - Math.exp(-dt / 150);
    x += (tx - x) * k;
    y += (ty - y) * k;
    write();
    if (Math.abs(tx - x) + Math.abs(ty - y) > 0.4) raf = requestAnimationFrame(tick);
    else raf = last = 0;
  };
  const go = (nx: number, ny: number, snap: boolean) => {
    tx = nx;
    ty = ny;
    if (snap || reduced()) {
      cancelAnimationFrame(raf);
      raf = last = 0;
      x = tx;
      y = ty;
      write();
      return;
    }
    if (!raf) raf = requestAnimationFrame(tick);
  };
  const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(Math.max(lo, hi), v));
  const size = () => {
    const el = on ?? images.values().next().value;
    return { w: el?.offsetWidth || 240, h: el?.offsetHeight || 300 };
  };

  // — rows: the window moves to the active item's row —
  const toRow = (item: HTMLElement) => {
    if (!frame) return;
    const row = item.closest('li') ?? item;
    const room = Math.max(0, root.clientHeight - frame.offsetHeight);
    frame.style.setProperty('--y', `${Math.min(row.offsetTop, room)}px`);
  };

  // The photos load once the window is armed: lazy alone would wait until each one is shown (a
  // photo waiting in its clipped window never intersects the screen).
  let armed = false;
  const arm = () => {
    if (armed) return;
    armed = true;
    root.classList.add('is-armed');
    images.forEach((el) => {
      const imgs = el instanceof HTMLImageElement ? [el] : [...el.querySelectorAll('img')];
      imgs.forEach((img) => (img.loading = 'eager'));
    });
  };
  // (the panel's window is on screen as soon as it opens)
  if (mode === 'static') arm();

  const itemOf = (t: EventTarget | null) => (t instanceof Element ? t.closest<HTMLElement>('[data-preview-key]') : null);
  const activate = (item: HTMLElement) => {
    const was = root.classList.contains('is-on');
    arm();
    root.classList.add('is-on');
    const key = item.dataset.previewKey ?? '';
    // rows: an item without a photo leaves the window as it is (it never empties)
    if (mode === 'rows' && !images.has(key)) return was;
    show(key);
    if (mode === 'rows') toRow(item);
    return was;
  };

  // rows: the photo marked in the markup shows from the start, beside its own row (placed at
  // once, without the move)
  if (mode === 'rows' && on && frame) {
    const key = on.dataset.previewImg ?? on.dataset.previewFor ?? '';
    const item = root.querySelector<HTMLElement>(`[data-preview-key="${CSS.escape(key)}"]`);
    if (item) {
      current = key;
      frame.style.transition = 'none';
      toRow(item);
      root.classList.add('is-held');
      void frame.offsetWidth;
      frame.style.transition = '';
    }
  }

  // pointer (mouse and pen)
  root.addEventListener('pointerover', (e) => {
    if (e.pointerType === 'touch') return;
    const item = itemOf(e.target);
    if (item) activate(item);
  });
  if (mode === 'follow') {
    root.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse') return;
      const item = itemOf(e.target);
      if (!item) return;
      const was = activate(item);
      const r = root.getBoundingClientRect();
      const { w, h } = size();
      go(clamp(e.clientX - r.left + 32, 0, r.width - w), clamp(e.clientY - r.top - h / 2, 0, r.height - h), !was);
    });
  }
  root.addEventListener('pointerleave', () => {
    if (mode !== 'static' && !root.contains(document.activeElement)) root.classList.remove('is-on');
  });
  // a tap or a click: the item's photo is the one shown as its link is followed (the page
  // transition carries the visible preview into the next page's cover)
  root.addEventListener('pointerdown', (e) => {
    const item = itemOf(e.target);
    if (item && (mode === 'static' || e.pointerType !== 'touch')) activate(item);
  });
  // keyboard
  root.addEventListener('focusin', (e) => {
    const item = itemOf(e.target);
    if (!item || (mode !== 'static' && !item.matches(':focus-visible'))) return;
    const was = activate(item);
    if (mode === 'follow') {
      const r = root.getBoundingClientRect();
      const b = item.getBoundingClientRect();
      const { w, h } = size();
      go(b.right - r.left - w, clamp(b.top - r.top + b.height / 2 - h / 2, 0, r.height - h), !was);
    }
  });
  root.addEventListener('focusout', (e) => {
    if (mode !== 'static' && !root.contains(e.relatedTarget as Node | null)) root.classList.remove('is-on');
  });

  // where the pointer or the focus already is when this starts
  const here = root.querySelector<HTMLElement>('[data-preview-key]:hover, [data-preview-key]:focus-visible');
  if (here) activate(here);
}
