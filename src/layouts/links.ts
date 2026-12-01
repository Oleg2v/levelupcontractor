/**
 * The chrome's links (design spec 1.5, 1.11): one model for the desktop bar, the services panel,
 * the phone/tablet overlay, the footer and the homepage service cards, read from series.ts and
 * routes.ts. A link never leads to a page that is not built: until it is, it goes to a fallback,
 * and it switches to the page by itself once the page exists.
 *
 * "Built" is routes.ts `built` (a page file renders the path), and for a service page also its
 * page data: routes.ts counts every service as built as soon as src/pages/[service].astro exists,
 * but the service template builds only the services that have a fills file
 * (src/data/fills/<slug>.ts, spec 2.3). Only the file names are read (a lazy ?raw glob whose
 * loaders are never called, as routes.ts reads src/pages): importing page modules from the layout
 * would pull every page's CSS into every page.
 *
 * Fallbacks (homepage sections '/#…', which are in-page anchors '#…' on the homepage):
 *   a service → the services hub (/our-services/), else /#services
 *   Gallery → /#work · About → /#ray · Contact → /#contact · Blog: left out until /blog/ is built
 *   Privacy Policy, Terms and Conditions: left out until built
 *   Design your ADU → /#design-your-adu (on the ADU and garage pages their own #design-your-adu)
 */
import { route, type Route } from '../data/routes';
import { series, seriesItem, seriesOfPath, type SeriesItem } from '../data/series';

// — Which service pages have their data (src/data/fills/<slug>.ts, or <series key>.ts) —
const fills = new Set(
  (() => {
    try {
      return Object.keys(import.meta.glob('/src/data/fills/*.ts', { query: '?raw' }));
    } catch {
      return [];
    }
  })().map((f) => f.slice(f.lastIndexOf('/') + 1, -'.ts'.length)),
);
const slugOf = (path: string) => path.split('/').filter(Boolean).join('-');

/** Is this page built? */
export function isBuilt(path: string): boolean {
  const r = route(path);
  if (!r.built) return false;
  if (r.template !== 'service') return true;
  const s = seriesOfPath(path);
  return fills.has(slugOf(path)) || (!!s && fills.has(s.key));
}

/** `path` once it is built, `fallback` until then (routes.ts href, with service pages checked). */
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

  const services = link('/our-services/', '/#services', 'Services', !!seriesOfPath(pathname));
  const seriesLinks = series.map((item): SeriesLink => {
    const real = isBuilt(item.path);
    return { item, label: item.word, href: real ? item.path : services.href, real, current: real && pathname === item.path, active: false };
  });
  // Design your ADU: the 3D studio on the homepage, and on the ADU and garage pages (their own)
  const studioHere = home || pathname === seriesItem('adus').path || pathname === seriesItem('garage').path;
  const adu: ChromeLink = { label: 'Design your ADU', href: studioHere ? '#design-your-adu' : '/#design-your-adu', real: false, current: false, active: false };
  const blogLink = link('/blog/', '', 'Blog', here?.template === 'post' || here?.template === 'category' || (here?.template === 'blog' && here.page !== undefined));
  return {
    home,
    services,
    series: seriesLinks,
    adu,
    gallery: link('/gallery/', '/#work', 'Gallery', here?.template === 'subgallery'),
    about: link('/about-us/', '/#ray', 'About'),
    blog: blogLink.real ? blogLink : null,
    contact: link('/contact-us/', '/#contact', 'Contact'),
    legal: ['/privacy-policy/', '/terms-and-conditions/'].filter((p) => isBuilt(p)).map((p) => link(p, p, route(p).label)),
  };
}
