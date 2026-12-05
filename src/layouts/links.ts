/**
 * The chrome's links (design spec 1.5, 1.11): one model for the desktop bar, the services panel,
 * the phone/tablet overlay, the footer and the homepage service cards, read from series.ts and
 * routes.ts. A link never leads to a page that is not built: until it is, it goes to a fallback,
 * and it switches to the page by itself once the page exists.
 *
 * "Built" is routes.ts `built`: a page file renders the path and, for a dynamic route, this round's
 * data is ready for it (src/data/scope.ts: a service once its fills file exists, the sub-galleries
 * and blog pages listed there and the posts they list). The layout never imports page modules:
 * that would pull every page's CSS into every page.
 *
 * Fallbacks (homepage sections '/#…', which are in-page anchors '#…' on the homepage):
 *   a service → the services hub (/our-services/), else /#services
 *   Gallery → /#work · About → /#ray · Contact → /#contact · Blog: left out until /blog/ is built
 *   Privacy Policy, Terms and Conditions: left out until built
 *   Design your ADU → the ADU page's #design-your-adu once it is built, else /#design-your-adu
 *   (the homepage and the ADU and garage pages: their own #design-your-adu)
 */
import { route, type Route } from '../data/routes';
import { series, seriesItem, seriesOfPath, type SeriesItem } from '../data/series';

/** Is this page built? (routes.ts `built`) */
export function isBuilt(path: string): boolean {
  return route(path).built;
}

/** `path` once it is built, `fallback` until then (routes.ts href). */
export function linkTo(path: string, fallback: string): string {
  return isBuilt(path) ? path : fallback;
}

// — The model —
export interface ChromeLink {
  label: string;
  href: string;
  /** The link goes to the page itself (not a fallback): a door may name its photo and word */
  real: boolean;
  /** aria-current="page": this is the page */
  current: boolean;
  /** .is-active: the page is under this one (a service under Services, a post under Blog…) */
  active: boolean;
}
export interface SeriesLink extends ChromeLink {
  item: SeriesItem;
}
export interface ChromeModel {
  home: boolean;
  /** The services hub (Services) */
  services: ChromeLink;
  /** The seven services, in series order */
  series: SeriesLink[];
  adu: ChromeLink;
  lotPlanner: ChromeLink;
  gallery: ChromeLink;
  about: ChromeLink;
  /** null while /blog/ is not built */
  blog: ChromeLink | null;
  contact: ChromeLink;
  /** The built legal pages (footer) */
  legal: ChromeLink[];
}

const routeOf = (path: string): Route | undefined => {
  try {
    return route(path);
  } catch {
    return undefined;
  }
};

const cache = new Map<string, ChromeModel>();

/** The chrome's links as seen from `pathname` (Astro.url.pathname). */
export function chromeModel(pathname: string): ChromeModel {
  let m = cache.get(pathname);
  if (!m) {
    m = build(pathname);
    cache.set(pathname, m);
  }
  return m;
}

function build(pathname: string): ChromeModel {
  const home = pathname === '/';
  const here = routeOf(pathname);
  // a homepage section is an in-page anchor on the homepage
  const local = (h: string) => (home && h.startsWith('/#') ? h.slice(1) : h);
  const link = (path: string, fallback: string, label: string, active = false): ChromeLink => {
    const real = isBuilt(path);
    return { label, href: real ? path : local(fallback), real, current: real && pathname === path, active: active && pathname !== path };
  };

  const lotPlannerPath = '/adu-on-your-lot/';
  const services = link('/our-services/', '/#services', 'Services', !!seriesOfPath(pathname) || pathname === lotPlannerPath);
  const seriesLinks = series.map((item): SeriesLink => {
    const real = isBuilt(item.path);
    return { item, label: item.word, href: real ? item.path : services.href, real, current: real && pathname === item.path, active: false };
  });
  // Design your ADU: the 3D studio on the homepage, and on the ADU and garage pages (their own)
  // (elsewhere: the ADU page's own studio once it is built, so what follows it is ADU content, not
  // the homepage's other services: the owner's review; the homepage's until then)
  const aduPath = seriesItem('adus').path;
  const studioHere = home || pathname === aduPath || pathname === seriesItem('garage').path;
  const adu: ChromeLink = { label: 'Design your ADU', href: studioHere ? '#design-your-adu' : isBuilt(aduPath) ? `${aduPath}#design-your-adu` : '/#design-your-adu', real: false, current: false, active: false };
  const blogLink = link('/blog/', '', 'Blog', here?.template === 'post' || here?.template === 'category' || (here?.template === 'blog' && here.page !== undefined));
  return {
    home,
    services,
    series: seriesLinks,
    adu,
    lotPlanner: link(lotPlannerPath, services.href, route(lotPlannerPath).label),
    gallery: link('/gallery/', '/#work', 'Gallery', here?.template === 'subgallery'),
    about: link('/about-us/', '/#ray', 'About'),
    blog: blogLink.real ? blogLink : null,
    contact: link('/contact-us/', '/#contact', 'Contact'),
    legal: ['/privacy-policy/', '/terms-and-conditions/'].filter((p) => isBuilt(p)).map((p) => link(p, p, route(p).label)),
  };
}
