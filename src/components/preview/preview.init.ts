// STUB: owned by track A; replaced by the real component at merge
/**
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
export function init(root: HTMLElement): void {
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
