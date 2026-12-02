/**
 * Site chrome behavior (design spec 1.5, 1.7, 1.10): the bar's tone over light and dark blocks,
 * hide-on-scroll, the services panel (desktop), the menu overlay (phones and tablets), the sticky
 * CTA (phones), in-page anchor links, and the address's #fragment after a return (the boot takes
 * it out so that the reader's position wins; it comes back here). (The bar's tint once the page
 * is scrolled is set by the inline boot script, Base.astro, from the first frame on; its frosted
 * blur and the tone over light and dark blocks start here.)
 *
 * Blocks opt in with attributes:
 *   data-nav-tone="light"  — the block is dark → the bar's text is light (the homepage hero)
 *   data-nav-tone="dark"   — the block is light → the bar's text is dark
 *   data-hide-sticky       — the sticky CTA hides while this block is in view
 *   [data-hero-ctas]       — the first screen's call to action: the sticky CTA shows once it has
 *                            left the screen (the hero's buttons, a cover's actions)
 */
import { scrollToTarget, lockScroll, getLenis } from './smooth';

export function initChrome() {
  const nav = document.querySelector<HTMLElement>('.nav');
  const menu = document.querySelector<HTMLElement>('#menu');
  const menuBtn = document.querySelector<HTMLButtonElement>('[data-menu-toggle]');
  const panel = document.querySelector<HTMLElement>('#svc-panel');
  const sheet = panel?.querySelector<HTMLElement>('.svc-panel__sheet') ?? null;
  const chev = document.querySelector<HTMLButtonElement>('[data-svc-toggle]');
  const svc = chev?.closest<HTMLElement>('.nav__svc') ?? null;
  const sticky = document.querySelector<HTMLElement>('.sticky-cta');
  const desk = matchMedia('(min-width: 1200px)');
  // (from here on the bar gets its frosted blur, and the panel opens through this file only)
  nav?.classList.add('is-live');

  // — The bar's tone. While the menu or the services panel is open over the page the bar is
  //   theirs (.is-open / .is-svc): light on their graphite. The tone of the block under it is kept
  //   meanwhile and comes back when they close. —
  const taken = () => !!nav && (nav.classList.contains('is-open') || nav.classList.contains('is-svc'));
  const hold = (cls: 'is-open' | 'is-svc', on: boolean) => {
    if (!nav) return;
    const was = taken();
    nav.classList.toggle(cls, on);
    if (on && !was) nav.dataset.toneBeforeMenu = nav.dataset.tone || 'light';
    if (on) nav.dataset.tone = 'light';
    else if (!taken()) nav.dataset.tone = nav.dataset.toneBeforeMenu || nav.dataset.tone;
  };
  // A thin strip at the top of the viewport: where two blocks share it, the one that arrived last
  // sets the tone, and when it leaves the other one takes over (a jump onto a boundary never keeps
  // the tone of a block that is gone).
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
        if (taken()) nav.dataset.toneBeforeMenu = tone;
        else nav.dataset.tone = tone;
      },
      { rootMargin: '0px 0px -94% 0px', threshold: 0 },
    );
    document.querySelectorAll<HTMLElement>('[data-nav-tone]').forEach((s) => io.observe(s));
  }

  // — Sticky CTA (phones): shows once the first screen's call to action has left the screen
  //   ([data-hero-ctas]; else #top, else the first block), hides over [data-hide-sticky] blocks.
  //   On pages with the chapter bar (html.has-contents, under 1200 px) it hides whenever the bar
  //   is visible, so the fixed chrome never takes more than a quarter of a 667-px screen
  //   (spec 1.7: bar 68 + chapter bar 36 while scrolling up; 3-px line + sticky CTA reading down). —
  let updateSticky = () => {};
  if (sticky) {
    const trigger = document.querySelector('[data-hero-ctas]') ?? document.querySelector('#top') ?? document.querySelector('main > :not(script)');
    const barPage = document.documentElement.classList.contains('has-contents');
    let past = false;
    const hiders = new Set<Element>();
    updateSticky = () =>
      sticky.classList.toggle('is-visible', past && hiders.size === 0 && !(barPage && !desk.matches && !!nav && !nav.classList.contains('is-hidden')));
    if (trigger) {
      // (above the screen, or under the bar: past it)
      const top = nav ? Math.round(nav.getBoundingClientRect().height) : 0;
      new IntersectionObserver(
        ([e]) => {
          past = !e.isIntersecting && e.boundingClientRect.top < (e.rootBounds?.top ?? top);
          updateSticky();
        },
        { threshold: 0, rootMargin: `-${top}px 0px 0px 0px` },
      ).observe(trigger);
    }
    const hio = new IntersectionObserver(
      (entries) => {
        for (const e of entries) e.isIntersecting ? hiders.add(e.target) : hiders.delete(e.target);
        updateSticky();
      },
      { threshold: 0, rootMargin: '-10% 0px -10% 0px' },
    );
    document.querySelectorAll('[data-hide-sticky]').forEach((s) => hio.observe(s));
  }

  // — The services panel (desktop; spec 1.5): a disclosure under the bar. Opens on hover intent
  //   (mouse, 120 ms; closes after 300 ms of grace off it) and on the chevron; Esc closes it and
  //   gives focus back to the chevron; so do a click outside, focus leaving it, scrolling and
  //   leaving the page. Its links to other pages leave it open: the page transition carries the
  //   preview and the word into the next page's cover (pagehide then closes it). —
  let svcOpen = false;
  let byPointer = false;
  let openY = 0;
  let openTimer = 0;
  let closeTimer = 0;
  let preview = false;
  const setPanel = (open: boolean, focusChevron = false) => {
    window.clearTimeout(openTimer);
    window.clearTimeout(closeTimer);
    if (!panel || !chev || svcOpen === open) return;
    svcOpen = open;
    // (its photos load with the first open: chrome.css keeps them display: none until then)
    if (open) panel.classList.add('is-seen');
    panel.classList.toggle('is-open', open);
    chev.setAttribute('aria-expanded', String(open));
    hold('is-svc', open);
    if (open) {
      openY = window.scrollY;
      nav?.classList.remove('is-hidden');
      // the preview's behavior, the first time (its images load with the first open)
      const root = panel.querySelector<HTMLElement>('[data-preview]');
      if (!preview && root) {
        preview = true;
        import('../components/preview/preview.init').then((m) => m.init(root)).catch(() => {});
      }
    }
    if (focusChevron) chev.focus();
  };
  if (panel && sheet && chev && svc) {
    const enter = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse' || !desk.matches) return;
      window.clearTimeout(closeTimer);
      if (!svcOpen) {
        window.clearTimeout(openTimer);
        openTimer = window.setTimeout(() => {
          byPointer = true;
          setPanel(true);
        }, 120);
      }
    };
    const leave = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      window.clearTimeout(openTimer);
      if (svcOpen && byPointer) closeTimer = window.setTimeout(() => setPanel(false), 300);
    };
    for (const el of [svc, sheet]) {
      el.addEventListener('pointerenter', enter);
      el.addEventListener('pointerleave', leave);
    }
    chev.addEventListener('click', () => {
      byPointer = false;
      setPanel(!svcOpen);
    });
    // keyboard: the panel comes right after the chevron in the tab order, and Tab past its last
    // link goes on to the bar's next link
    chev.addEventListener('keydown', (e) => {
      const first = panel.querySelector<HTMLElement>('a[href]');
      if (e.key === 'Tab' && !e.shiftKey && svcOpen && first) {
        e.preventDefault();
        first.focus();
      }
    });
    panel.addEventListener('keydown', (e) => {
      if (e.key !== 'Tab') return;
      const links = [...panel.querySelectorAll<HTMLElement>('a[href]')];
      if (e.shiftKey && document.activeElement === links[0]) {
        e.preventDefault();
        chev.focus();
      } else if (!e.shiftKey && document.activeElement === links[links.length - 1]) {
        e.preventDefault();
        setPanel(false);
        (svc.nextElementSibling as HTMLElement | null)?.focus();
      }
    });
    // a click outside it (the dimmed page included) closes it
    document.addEventListener('pointerdown', (e) => {
      const t = e.target as Node;
      if (svcOpen && !sheet.contains(t) && !svc.contains(t)) setPanel(false);
    });
    // focus moving elsewhere closes it
    document.addEventListener('focusin', (e) => {
      const t = e.target as Node;
      if (svcOpen && !panel.contains(t) && !svc.contains(t) && !(byPointer && svc.matches(':hover'))) setPanel(false);
    });
    // an open panel the page outgrows or no longer shows
    desk.addEventListener('change', () => !desk.matches && setPanel(false));
  }

  // — Hide the bar when scrolling down (after the first screen), show it when scrolling up —
  let lastY = window.scrollY;
  const onScroll = (y: number) => {
    if (svcOpen && Math.abs(y - openY) > 40) setPanel(false);
    if (!nav || taken()) return;
    const down = y > lastY + 4;
    const up = y < lastY - 4;
    const was = nav.classList.contains('is-hidden');
    if (y > window.innerHeight * 0.9 && down) nav.classList.add('is-hidden');
    else if (up || y < 80) nav.classList.remove('is-hidden');
    if (was !== nav.classList.contains('is-hidden')) updateSticky();
    lastY = y;
  };
  const lenis = getLenis();
  if (lenis) lenis.on('scroll', ({ scroll }: { scroll: number }) => onScroll(scroll));
  else window.addEventListener('scroll', () => onScroll(window.scrollY), { passive: true });

  // — The menu overlay (phones and tablets) —
  const setMenu = (open: boolean) => {
    if (!menu || !menuBtn || !nav || menu.classList.contains('is-open') === open) return;
    menu.classList.toggle('is-open', open);
    hold('is-open', open);
    nav.classList.remove('is-hidden');
    menuBtn.setAttribute('aria-expanded', String(open));
    menuBtn.querySelector('[data-menu-label]')!.textContent = open ? 'Close' : 'Menu';
    menu.toggleAttribute('inert', !open);
    if (open) menu.scrollTop = 0;
    lockScroll(open);
    if (open) (menu.querySelector('a') as HTMLElement | null)?.focus({ preventScroll: true });
  };
  menuBtn?.addEventListener('click', () => setMenu(!menu?.classList.contains('is-open')));
  desk.addEventListener('change', () => desk.matches && setMenu(false));
  // Leaving the page with the menu or the panel open (one of their links goes to another page,
  // which they leave open for the page transition): they close at once, without their
  // transition, so the page the back/forward cache restores is never left behind them with its
  // scroll locked.
  window.addEventListener('pagehide', () => {
    const quiet = [
      menu,
      nav,
      panel,
      sheet,
      ...(menu ? menu.querySelectorAll<HTMLElement>('.menu__top, .menu__sub a') : []),
      ...(panel ? panel.querySelectorAll<HTMLElement>('.svc-panel__list a') : []),
    ].filter(Boolean) as HTMLElement[];
    if (!menu?.classList.contains('is-open') && !svcOpen) return;
    quiet.forEach((el) => (el.style.transition = 'none'));
    setMenu(false);
    setPanel(false);
    void document.body.offsetWidth; // (the closed state is applied now, not animated)
    quiet.forEach((el) => (el.style.transition = ''));
  });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (menu?.classList.contains('is-open')) {
      setMenu(false);
      menuBtn?.focus();
    }
    if (svcOpen) {
      const a = document.activeElement;
      setPanel(false, !!a && (!!panel?.contains(a) || !!svc?.contains(a)));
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

  // — In-page anchor links: smooth scroll with the site curve (the menu and the panel close
  //   first), then the focus moves there too: to the block's heading when it can take it (a
  //   heading with tabindex="-1": "Book a free consultation" lands on the contact band's H2,
  //   never on a field; spec 1.10), else to the target itself, made focusable (tabindex="-1"):
  //   "Skip to content" (#main) and "Back to top" (#top) move the focus, so the next Tab goes on
  //   from there, not from the link (WCAG 2.4.1, 2.4.3) —
  document.addEventListener('click', (e) => {
    if (e.defaultPrevented) return;
    const a = (e.target as Element).closest<HTMLAnchorElement>('a[href^="#"]');
    if (!a) return;
    const id = a.getAttribute('href')!;
    if (id === '#' || id.length < 2) return;
    const target = document.querySelector<HTMLElement>(id);
    if (!target) return;
    e.preventDefault();
    const wasOpen = menu?.classList.contains('is-open');
    if (wasOpen) setMenu(false);
    setPanel(false);
    const label = target.getAttribute('aria-labelledby');
    const heading = label ? document.getElementById(label.split(' ')[0]) : null;
    const to = heading?.hasAttribute('tabindex') ? heading : target;
    if (!to.hasAttribute('tabindex') && !to.matches('a[href], button, input, select, textarea')) to.setAttribute('tabindex', '-1');
    // (an element that cannot take the focus yet, e.g. not shown: try again until it can, for 3 s,
    // unless the reader has moved the focus meanwhile)
    const from = document.activeElement;
    const focus = (n = 0) => {
      const now = document.activeElement;
      if (now === to || (now !== from && now !== document.body)) return;
      to.focus({ preventScroll: true });
      if (document.activeElement !== to && n < 30) setTimeout(() => focus(n + 1), 100);
    };
    setTimeout(() => {
      scrollToTarget(target, 0);
      focus();
    }, wasOpen ? 350 : 0);
    history.replaceState(null, '', id);
  });

  // — Coming back (reload, back/forward), the boot took the address's #fragment out before the
  //   document was parsed, so the browser restores the reader's position instead of jumping to it
  //   (Base.astro). It goes back into the address once the page has loaded (the browser has
  //   restored the position by then, and replaceState never scrolls), unless a jump has written
  //   its own meanwhile. —
  const hash = (window as unknown as { __luHash?: string }).__luHash;
  if (hash) {
    const putBack = () => location.hash || history.replaceState(history.state, '', location.pathname + location.search + hash);
    if (document.readyState === 'complete') setTimeout(putBack);
    else window.addEventListener('load', () => setTimeout(putBack), { once: true });
  }
}
