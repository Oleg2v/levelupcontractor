/**
 * Site chrome behavior: nav tone switching over light/dark sections, hide-on-scroll,
 * mobile menu overlay, sticky CTA visibility, in-page anchor links.
 *
 * Sections opt in with attributes:
 *   data-nav-tone="light"  — section background is dark → nav text light (default for hero)
 *   data-nav-tone="dark"   — section background is light → nav text dark
 *   data-hide-sticky       — hide the mobile sticky CTA while this section is in view
 */
import { scrollToTarget, lockScroll, getLenis } from './smooth';

export function initChrome() {
  const nav = document.querySelector<HTMLElement>('.nav');
  const menu = document.querySelector<HTMLElement>('#menu');
  const menuBtn = document.querySelector<HTMLButtonElement>('[data-menu-toggle]');
  const sticky = document.querySelector<HTMLElement>('.sticky-cta');

  // — Nav tone: watch a thin strip at the top of the viewport —
  if (nav) {
    const toned = Array.from(document.querySelectorAll<HTMLElement>('[data-nav-tone]'));
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) nav.dataset.tone = (e.target as HTMLElement).dataset.navTone || 'light';
        }
      },
      { rootMargin: '0px 0px -94% 0px', threshold: 0 },
    );
    toned.forEach((s) => io.observe(s));
  }

  // — Hide nav when scrolling down (after the first screen), show when scrolling up —
  let lastY = window.scrollY;
  const onScroll = (y: number) => {
    if (!nav || nav.classList.contains('is-open')) return;
    nav.classList.toggle('is-scrolled', y > 40);
    const down = y > lastY + 4;
    const up = y < lastY - 4;
    if (y > window.innerHeight * 0.9 && down) nav.classList.add('is-hidden');
    else if (up || y < 80) nav.classList.remove('is-hidden');
    lastY = y;
  };
  const lenis = getLenis();
  if (lenis) lenis.on('scroll', ({ scroll }: { scroll: number }) => onScroll(scroll));
  else window.addEventListener('scroll', () => onScroll(window.scrollY), { passive: true });

  // — Mobile menu —
  const setMenu = (open: boolean) => {
    if (!menu || !menuBtn || !nav) return;
    menu.classList.toggle('is-open', open);
    nav.classList.toggle('is-open', open);
    nav.classList.remove('is-hidden');
    menuBtn.setAttribute('aria-expanded', String(open));
    menuBtn.querySelector('[data-menu-label]')!.textContent = open ? 'Close' : 'Menu';
    menu.toggleAttribute('inert', !open);
    if (open) nav.dataset.toneBeforeMenu = nav.dataset.tone || 'light';
    nav.dataset.tone = open ? 'light' : nav.dataset.toneBeforeMenu || nav.dataset.tone;
    lockScroll(open);
    if (open) (menu.querySelector('a') as HTMLElement | null)?.focus({ preventScroll: true });
  };
  menuBtn?.addEventListener('click', () => setMenu(!menu?.classList.contains('is-open')));
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && menu?.classList.contains('is-open')) {
      setMenu(false);
      menuBtn?.focus();
    }
  });

  // — GTM events for calls and emails (their tags load only on the production domain) —
  document.addEventListener('click', (e) => {
    const a = (e.target as Element).closest<HTMLAnchorElement>('a[href^="tel:"], a[href^="mailto:"]');
    if (!a) return;
    const dl = (window as unknown as { dataLayer?: unknown[] }).dataLayer;
    dl?.push({ event: a.href.startsWith('tel:') ? 'click_to_call' : 'click_to_email' });
    (window as unknown as { fbq?: (...a: unknown[]) => void }).fbq?.('track', 'Contact');
  });

  // — Anchor links: smooth scroll with the site curve, close menu first —
  document.addEventListener('click', (e) => {
    const a = (e.target as Element).closest<HTMLAnchorElement>('a[href^="#"]');
    if (!a) return;
    const id = a.getAttribute('href')!;
    if (id === '#' || id.length < 2) return;
    const target = document.querySelector<HTMLElement>(id);
    if (!target) return;
    e.preventDefault();
    const wasOpen = menu?.classList.contains('is-open');
    if (wasOpen) setMenu(false);
    setTimeout(() => scrollToTarget(target, 0), wasOpen ? 350 : 0);
    history.replaceState(null, '', id);
  });

  // — Sticky CTA (mobile): visible after the hero, hidden over [data-hide-sticky] sections —
  if (sticky) {
    const hero = document.querySelector('#top');
    let pastHero = false;
    const hiders = new Set<Element>();
    const update = () => sticky.classList.toggle('is-visible', pastHero && hiders.size === 0);
    if (hero) {
      new IntersectionObserver(([e]) => {
        pastHero = !e.isIntersecting;
        update();
      }, { threshold: 0, rootMargin: '0px 0px -40% 0px' }).observe(hero);
    }
    const hio = new IntersectionObserver(
      (entries) => {
        for (const e of entries) e.isIntersecting ? hiders.add(e.target) : hiders.delete(e.target);
        update();
      },
      { threshold: 0, rootMargin: '-10% 0px -10% 0px' },
    );
    document.querySelectorAll('[data-hide-sticky]').forEach((s) => hio.observe(s));
  }
}
