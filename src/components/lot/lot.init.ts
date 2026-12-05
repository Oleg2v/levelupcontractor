/** Boot the address field with the site's deferred, section-scoped loader. */
import { initLookup } from './ui';
import { mountPlanner } from './bootstrap';

export function init(root: HTMLElement) {
  mountPlanner(root);
  initLookup(root);
}
