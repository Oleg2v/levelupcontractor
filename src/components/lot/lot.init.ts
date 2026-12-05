/** Boot the address field with the site's deferred, section-scoped loader. */
import { initLookup } from './ui';

export function init(root: HTMLElement) {
  initLookup(root);
}
