/**
 * Site chrome behavior: nav tone switching over light/dark sections, hide-on-scroll,
 * mobile menu overlay, sticky CTA visibility, in-page anchor links. (The nav's bar once the page
 * is scrolled is set by the inline boot script, Base.astro, from the first frame on; its frosted
 * blur and the tone over light/dark sections start here.)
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
  // (from here on the bar gets its frosted blur, chrome.css)
  nav?.classList.add('is-live');

  // — Nav tone: watch a thin strip at the top of the viewport. Where two sections share it, the
  //   one that arrived last sets the tone, and when it leaves the other one takes over (a jump
  //   onto a boundary no longer leaves the tone of a section that is gone). While the menu is
  //   open the nav stays light on the dark menu: the tone of the section under it is kept for
  //   its close (setMenu), so a menu opened before this observer's first report still closes
  //   onto the right tone. —
  if (nav) {
    const inStrip: HTMLElement[] = []; // in order of arrival
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          const el = e.target as HTMLElement;
          const i = inStrip.indexOf(el);
          if (i >= 0) inStrip.splice(i, 1);
          if (e.isIntersecting) inStrip.push(el);
        }
        const under = inStrip[inStrip.length - 1];
        if (!under) return;
        const tone = under.dataset.navTone || 'light';
        if (nav.classList.contains('is-open')) nav.dataset.toneBeforeMenu = tone;
        else nav.dataset.tone = tone;
      },
      { rootMargin: '0px 0px -94% 0px', threshold: 0 },
    );
    document.querySelectorAll<HTMLElement>('[data-nav-tone]').forEach((s) => io.observe(s));
  }

  // — Hide nav when scrolling down (after the first screen), show when scrolling up —
  let lastY = window.scrollY;
  const onScroll = (y: number) => {
    if (!nav || nav.classList.contains('is-open')) return;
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
    if (!menu || !menuBtn || !nav || menu.classList.contains('is-open') === open) return;
    menu.classList.toggle('is-open', open);
    nav.classList.toggle('is-open', open);
    nav.classList.remove('is-hidden');
    menuBtn.setAttribute('aria-expanded', String(open));
    menuBtn.querySelector('[data-menu-label]')!.textContent = open ? 'Close' : 'Menu';
    menu.toggleAttribute('inert', !open);
    // On the dark menu the nav is light. The tone of the section under it is kept meanwhile (the
    // tone observer above writes it there while the menu is open), and restored on close.
    if (open) nav.dataset.toneBeforeMenu = nav.dataset.tone || 'light';
    nav.dataset.tone = open ? 'light' : nav.dataset.toneBeforeMenu || nav.dataset.tone;
    lockScroll(open);
    if (open) (menu.querySelector('a') as HTMLElement | null)?.focus({ preventScroll: true });
  };
  menuBtn?.addEventListener('click', () => setMenu(!menu?.classList.contains('is-open')));
  // Leaving the page with the menu open (one of its links goes to another page): it closes at
  // once, without its transition, so the page the back/forward cache restores is not left
  // behind the menu with its scroll locked.
  window.addEventListener('pagehide', () => {
    if (!menu?.classList.contains('is-open')) return;
    const quiet = [menu, nav, ...menu.querySelectorAll<HTMLElement>('.menu__item > a')].filter(Boolean) as HTMLElement[];
    quiet.forEach((el) => (el.style.transition = 'none'));
    setMenu(false);
    void menu.offsetWidth; // (the closed state is applied now, not animated)
    quiet.forEach((el) => (el.style.transition = ''));
  });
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

  // — Sticky CTA (mobile): visible once the first screen has left (#top, or the first block of
  //   a page without one), hidden over [data-hide-sticky] sections —
  if (sticky) {
    const hero = document.querySelector('#top') ?? document.querySelector('main > :not(script)');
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
