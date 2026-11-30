/**
 * Boot — loaded by app.ts after the first contentful paint.
 * The heavy modules are evaluated one per task (GSAP core, then ScrollTrigger, then the site's
 * own code), with a yield in between, so no single long task appears while the page loads.
 * main.ts then starts chrome and every section in its own task as well.
 */
import { yieldToMain } from './lazy';

export async function boot() {
  await import('gsap');
  await yieldToMain();
  await import('gsap/ScrollTrigger');
  await yieldToMain();
  const { start } = await import('./main');
  await yieldToMain();
  await start();
}
