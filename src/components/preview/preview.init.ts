// STUB: owned by track A; replaced by the real component at merge
/**
 * The preview module (design spec 1.5, 3.2, 3.7; motion rows 21, 22). Tracks E and D each stubbed it
 * for their own markup; the integration keeps both stand-ins in this one file until track A's module
 * lands, which must serve both markups (or the integrator adapts ServiceIndex and PostList):
 *   - [data-preview="follow"] (index/ServiceIndex.astro, the services hub): follow(), track E's;
 *   - [data-preview=""]       (blog/PostList.astro, the blog list): rows(), track D's.
 */
export function init(root: HTMLElement): void {
  if (root.dataset.preview === 'follow') follow(root);
  else rows(root);
}

/**
 * follow(), track E:
 * The preview module (design spec 1.5, 3.2, 3.7; motion rows 21, 22), stubbed by track E for the
 * services hub until track A's module lands. Fine pointers only: touch devices keep the inline
 * thumbnails and this module does nothing there.
 *
 * Markup contract this stub reads (index/ServiceIndex.astro writes it; the real module must keep it,
 * or the integrator adapts ServiceIndex):
 *   root   [data-init~="preview"][data-preview="follow"]  the index; position: relative (the origin)
 *   item   [data-preview-key="<key>"]                      a row (its link): hover or keyboard focus picks it
 *   image  [data-preview-img="<key>"]                      the row's frame, inside the row; all frames
 *                                                          stack at one place on fine pointers
 * State it writes:
 *   root:   .is-armed (running: the frames are displayed, hidden), .is-on (a frame is shown),
 *           --px / --py (the frames' top-left, px from the root's top-left)
 *   images: .is-on (the active frame; it wipes up over the previous one) and .is-under (the previous
 *           one, until the wipe is done)
 * Pointer: the frame trails the pointer (a 0.45-s lerp), kept inside the root. Keyboard focus: it
 * anchors at the focused row's right edge. Reduced motion: it jumps (the CSS turns the wipe off).
 */
function follow(root: HTMLElement) {
  if (root.dataset.previewReady || !matchMedia('(hover: hover) and (pointer: fine)').matches) return;
  root.dataset.previewReady = '1';
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const imgOf = (key: string) => root.querySelector<HTMLElement>(`[data-preview-img="${CSS.escape(key)}"]`);
  const rowOf = (t: EventTarget | null) => (t instanceof Element ? t.closest<HTMLElement>('[data-preview-key]') : null);
  root.classList.add('is-armed');

  let on: HTMLElement | null = null;
  let under: HTMLElement | null = null;
  let timer = 0;
  const show = (key: string) => {
    const img = imgOf(key);
    if (!img || img === on) return;
    under?.classList.remove('is-under');
    under = on;
    under?.classList.replace('is-on', 'is-under');
    img.classList.add('is-on');
    on = img;
    window.clearTimeout(timer);
    timer = window.setTimeout(() => {
      under?.classList.remove('is-under');
      under = null;
    }, 500);
  };

  // position: a lerp toward the target, time-based (95 % in about 0.45 s)
  let x = 0, y = 0, tx = 0, ty = 0, raf = 0, last = 0;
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
    else (raf = 0), (last = 0);
  };
  const go = (nx: number, ny: number, snap: boolean) => {
    tx = nx;
    ty = ny;
    if (snap || reduce) {
      cancelAnimationFrame(raf);
      (raf = 0), (last = 0), (x = tx), (y = ty);
      return write();
    }
    if (!raf) raf = requestAnimationFrame(tick);
  };
  const size = () => {
    const f = on ?? imgOf(root.querySelector<HTMLElement>('[data-preview-key]')?.dataset.previewKey ?? '');
    return { w: f?.offsetWidth || 240, h: f?.offsetHeight || 300 };
  };
  const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(Math.max(lo, hi), v));
  const visible = () => root.classList.contains('is-on');

  root.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    const row = rowOf(e.target);
    if (!row) return;
    const wasOn = visible();
    show(row.dataset.previewKey!);
    root.classList.add('is-on');
    const r = root.getBoundingClientRect();
    const { w, h } = size();
    go(clamp(e.clientX - r.left + 32, 0, r.width - w), clamp(e.clientY - r.top - h / 2, 0, r.height - h), !wasOn);
  });
  root.addEventListener('pointerleave', () => root.classList.remove('is-on'));
  root.addEventListener('focusin', (e) => {
    const row = rowOf(e.target);
    if (!row || !row.matches(':focus-visible')) return;
    const wasOn = visible();
    show(row.dataset.previewKey!);
    root.classList.add('is-on');
    const r = root.getBoundingClientRect();
    const b = row.getBoundingClientRect();
    const { w, h } = size();
    go(b.right - r.left - w, clamp(b.top - r.top + b.height / 2 - h / 2, 0, r.height - h), !wasOn);
  });
  root.addEventListener('focusout', (e) => {
    if (!root.contains(e.relatedTarget as Node | null)) root.classList.remove('is-on');
  });
}

/**
 * rows(), track D:
 * preview (design spec 1.5, 3.2, 3.7, motion 21): the pointer preview shared by the services
 * panel, the services hub and the blog list; track A writes the real module. This stand-in serves
 * the blog list (track D) so its rows can be checked, on this markup (blog/PostList.astro):
 *
 *   [data-init~="preview"][data-preview]   the root
 *   a[data-preview-key="k"]                a row (inside an <li>, the root its offset parent)
 *   [data-preview-frame]                   the frame; it moves to the row by its --y
 *   [data-preview-window]                  display:none until the root has .is-armed
 *   [data-preview-for="k"]                 one image per row that has one; .is-on shows it
 *
 * Fine pointers only. The first time a pointer enters a row the window is armed (its lazy images
 * may load from then on), then the frame follows the hovered or focused row and that row's image
 * wipes up over the last one; a row without an image leaves the frame empty.
 */
function rows(root: HTMLElement): void {
  if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
  const frame = root.querySelector<HTMLElement>('[data-preview-frame]');
  if (!frame) return;
  const images = new Map(Array.from(root.querySelectorAll<HTMLElement>('[data-preview-for]'), (el) => [el.dataset.previewFor, el]));
  let current: HTMLElement | undefined;

  const show = (row: HTMLElement) => {
    root.classList.add('is-armed');
    const item = row.closest('li') ?? row;
    const room = Math.max(0, root.clientHeight - frame.offsetHeight);
    frame.style.setProperty('--y', `${Math.min(item.offsetTop, room)}px`);
    const next = images.get(row.dataset.previewKey);
    if (next === current) return;
    current?.classList.remove('is-on');
    next?.classList.add('is-on');
    current = next;
  };

  const rowOf = (e: Event) => (e.target as Element | null)?.closest?.<HTMLElement>('[data-preview-key]');
  root.addEventListener('pointerover', (e) => {
    const row = rowOf(e);
    if (row) show(row);
  });
  root.addEventListener('focusin', (e) => {
    const row = rowOf(e);
    if (row) show(row);
  });
}
