/**
 * FOOTER — the "Level Up" signature rises letter by letter the first time it comes into
 * view (its own overflow clip is the mask). Columns fade up through the shared
 * `data-reveal="fade"` hooks. Reduced motion: the signature simply sits there.
 */
import { gsap, EASE, DUR, STAGGER, ready, reducedMotion, loadSplitText, seen } from '../../scripts/motion';

export function initFooter(root: HTMLElement) {
  if (root.dataset.ftReady) return;
  root.dataset.ftReady = '1';

  const sig = root.querySelector<HTMLElement>('[data-ft-sig]');
  if (!sig) return;

  ready.then(() => {
    if (reducedMotion() || seen(sig)) return;
    loadSplitText()
      .then((SplitText) =>
        SplitText.create(sig, {
          type: 'chars',
          charsClass: 'ft__char',
          aria: 'none', // the signature is aria-hidden: the logo already names the company
          autoSplit: true,
          onSplit(self) {
            return gsap.from(self.chars, {
              yPercent: 118,
              duration: DUR.hero,
              ease: EASE,
              stagger: STAGGER,
              scrollTrigger: { trigger: sig, start: 'top 94%', once: true },
            });
          },
        }),
      )
      .catch(() => {}); // offline: the signature simply stays put
  });
}
