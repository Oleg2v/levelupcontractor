import { queueLotAddress } from '../lot/entry-address';

/** Keep the native planner link available until its address form can submit. */
export function init(root: HTMLElement) {
  const form = root.querySelector<HTMLFormElement>('[data-lot-entry]')!;
  const input = form.querySelector('input')!;
  const link = root.querySelector<HTMLAnchorElement>('[data-lot-entry-link]')!;

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const address = input.value.trim();
    if (!address) {
      input.value = '';
      input.reportValidity();
      return;
    }
    queueLotAddress(address);
    window.location.assign(form.action);
  });
  form.hidden = false;
  link.hidden = true;
}
