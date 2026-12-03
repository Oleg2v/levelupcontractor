/**
 * The SEO head of every page, computed once per page by layouts/Base.astro: title, description,
 * robots, canonical, Open Graph and Twitter tags, the og:image, and one JSON-LD graph.
 *
 * Defaults come from the page's path (Astro.url.pathname); a page passes Base props only to
 * override them (see Base.astro `Props`):
 * - Every page in src/data/routes.ts: title and description from the map, an absolute canonical
 *   and og:url on Astro.site, breadcrumbs from trail(path), og:type website, and the og:image cut
 *   from the page's hero photo in the pages collection (src/content/pages/<slug>.json), else from
 *   the homepage hero.
 * - Posts (template 'post'): title and description from the post's `seo` fields (blog
 *   collection), og:type article with article:published_time, modified_time and section (its
 *   first category), the featured photo, and a BlogPosting whose author is the visible byline.
 * - A page outside the map (the 404 page): what it passes (title and description are required);
 *   noindex, no canonical.
 *
 * og:image: a JPEG made at build time with getImage (fit cover), 1200x630, or the largest
 * 1200:630 crop the photo allows without upscaling (a few photos are 800 px wide); emitted into
 * /_a/ under its content hash, so it is renamed and uploaded with every other asset.
 *
 * JSON-LD (one @graph): the business (verified facts from site.ts, its profiles from their
 * footer as sameAs) on every page; WebSite (no SearchAction) on the homepage; BreadcrumbList
 * where the trail has two steps or more; BlogPosting on posts; FAQPage only when the page passes
 * the `faq` it renders. No review or rating markup.
 *
 * Indexing: one build-time switch. Without it (the concept on levelup.kikkey.com) every page
 * says noindex, nofollow, and dist/_headers keeps X-Robots-Tag: noindex. `LU_INDEX=1` (the
 * production build for levelupcontractor.com, with `site` set to it; integrations/hosting.mjs
 * refuses any other host) makes pages index, follow with the directives the live site sends
 * today, keeps the 404 and thank-you pages out (noindex, follow, as live), drops the header,
 * and adds the Search Console verification tag. See deploy/README.md.
 */
import locations from './locations.json';
import type { ImageMetadata } from 'astro';
import { getImage } from 'astro:assets';
import { getCollection, getEntry, type CollectionEntry } from 'astro:content';
import { company } from './site';
import { links } from './content';
import { hero } from './images';
import { routes, trail } from './routes';

/** LU_INDEX=1 at build time: pages are indexable (the production build). */
export const indexable = import.meta.env.LU_INDEX === '1';

const ROBOTS = {
  /** the concept: every page, every crawler */
  off: 'noindex, nofollow',
  /** production: what levelupcontractor.com's pages say today (Rank Math) */
  on: 'index, follow, max-snippet:-1, max-video-preview:-1, max-image-preview:large',
  /** production, pages kept out of search (404, thank-you), as live */
  hidden: 'noindex, follow',
};

/** Their social profiles, as their footer links them (site-chrome.json); the footer's "Google"
 *  icon is a search link, not a profile, so it is not one of them. */
export const profiles = [links.facebook, links.instagram, links.youtube, links.tiktok, links.yelp, links.houzz];

export interface Crumb {
  label: string;
  /** '/about-us/' */
  path: string;
}
export interface FaqItem {
  q: string;
  /** Plain text, or the inline HTML of a post's FAQ (<a>, <strong>, <em>) */
  a: string;
}
export interface ArticleMeta {
  published: Date;
  modified?: Date;
  /** article:section */
  section?: string;
}

/** What a page may pass to Base (every field optional; see the defaults above). */
export interface SeoProps {
  /** <title> and og:title */
  title?: string;
  /** meta description and og:description */
  description?: string;
  /** The photo the og:image is cut from */
  image?: ImageMetadata;
  type?: 'website' | 'article';
  /** og article:* times and section (posts get theirs from the collection) */
  article?: ArticleMeta;
  /** The breadcrumb trail, home first; false for none */
  breadcrumbs?: Crumb[] | false;
  /** The FAQ the page renders (FAQPage JSON-LD); pass it only where the page shows it */
  faq?: FaqItem[];
  /** More JSON-LD nodes (their @context is dropped: they join the page's graph) */
  schema?: Record<string, unknown>[];
  /** true: kept out of search even in the production build; false: a page outside the map that
   *  should be indexed (it then gets a canonical) */
  noindex?: boolean;
}

export interface Head {
  title: string;
  description: string;
  robots: string;
  /** Absolute; null for a page outside the map (the 404 page) */
  canonical: string | null;
  /** The page's path as built ('/404/'): Base writes it as <html data-page> when there is no
   *  canonical, for the review layer */
  path: string;
  type: 'website' | 'article';
  siteName: string;
  image: { url: string; width: number; height: number };
  article: { published: string; modified?: string; section?: string } | null;
  /** The Search Console verification tag: on the production domain only */
  verification: boolean;
  /** The JSON-LD graph, serialized for a <script type="application/ld+json"> */
  jsonLd: string;
}

/** The pages collection by path ('/about-us/' → entry), read once per build. */
let pagesByPath: Promise<Map<string, CollectionEntry<'pages'>>> | null = null;
const pageEntry = async (path: string) => {
  pagesByPath ??= getCollection('pages').then((list) => new Map(list.map((p) => [p.data.path, p])));
  return (await pagesByPath).get(path);
};

/** The breadcrumb trail of a page in the map (home first), as Base writes it into the JSON-LD;
 *  a visible breadcrumb renders the same list ([] outside the map). */
export function breadcrumbsOf(path: string): Crumb[] {
  const r = routes.find((x) => x.path === path);
  return r ? trail(r.path).map((x) => ({ label: x.label, path: x.path })) : [];
}

const OG = { width: 1200, height: 630 };

/** The og:image: 1200x630 (cover), or the largest crop of that shape the photo has. */
async function ogImage(src: ImageMetadata, site: URL) {
  const scale = Math.min(1, src.width / OG.width, src.height / OG.height);
  const width = Math.min(src.width, Math.round(OG.width * scale));
  const height = Math.min(src.height, Math.round(OG.height * scale));
  const img = await getImage({ src, width, height, fit: 'cover', format: 'jpg', quality: 80 });
  return { url: new URL(img.src, site).href, width, height };
}

const slugOf = (path: string) => path.split('/').filter(Boolean).at(-1) || '';

export async function seoFor(path: string, site: URL | undefined, o: SeoProps = {}): Promise<Head> {
  if (!site) throw new Error('seo: `site` is not set in astro.config.mjs (canonical and og:url need it)');
  const r = routes.find((x) => x.path === path) || null;
  const post = r?.template === 'post' ? await getEntry('blog', slugOf(r.path)) : undefined;
  const page = r && !post ? await pageEntry(r.path) : undefined;

  const title = o.title ?? (post ? post.data.seo.title : r?.title);
  const description = o.description ?? (post ? post.data.seo.description : r?.description);
  if (!title || !description) {
    throw new Error(`seo: ${path} has no ${title ? 'description' : 'title'}: it is not in src/data/routes.ts, so pass title and description to Base`);
  }

  const hidden = o.noindex ?? (!r || r.template === 'thankyou');
  const robots = !indexable ? ROBOTS.off : hidden ? ROBOTS.hidden : ROBOTS.on;
  const canonical = r || o.noindex === false ? new URL(path, site).href : null;
  const origin = site.origin;

  // (collection photos are ImageMetadata at run time; schemas.ts types image() loosely, for its
  // checker outside Astro)
  const photo = (post?.data.featured.src ?? page?.data.hero?.src) as ImageMetadata | undefined;
  const image = await ogImage(o.image ?? photo ?? hero.desktop, site);
  const type = o.type ?? (post ? 'article' : 'website');
  const art: ArticleMeta | undefined = o.article ?? (post ? { published: post.data.date, modified: post.data.modified, section: post.data.categories[0] } : undefined);
  const article = type === 'article' && art ? { published: art.published.toISOString(), modified: art.modified?.toISOString(), section: art.section } : null;

  // — JSON-LD —
  const businessId = `${company.liveSite}/#business`;
  const graph: Record<string, unknown>[] = [
    {
      '@type': 'HomeAndConstructionBusiness',
      '@id': businessId,
      name: company.legalName,
      url: company.liveSite,
      telephone: '+1-855-665-0708',
      email: company.email,
      founder: { '@type': 'Person', name: company.owner, jobTitle: company.ownerTitle },
      address: {
        '@type': 'PostalAddress',
        streetAddress: company.address.street,
        addressLocality: company.address.city,
        addressRegion: company.address.region,
        postalCode: company.address.postalCode,
        addressCountry: company.address.country,
      },
      // (the Valley, the office's city and every city page: src/data/locations.json)
      areaServed: ['San Fernando Valley', 'West Hills', ...locations.map((l) => l.city)].map((name) => ({ '@type': 'Place', name })),
      hasCredential: {
        '@type': 'EducationalOccupationalCredential',
        credentialCategory: 'license',
        name: `California Contractors State License Board — License #${company.licenseNumber} (B, General Building)`,
      },
      knowsAbout: ['Kitchen remodeling', 'Bathroom remodeling', 'ADU construction', 'Garage conversions', 'Room additions', 'Backyard remodeling', 'Whole-home remodeling'],
      sameAs: profiles,
    },
  ];
  if (path === '/') {
    graph.push({ '@type': 'WebSite', '@id': `${origin}/#website`, url: `${origin}/`, name: company.shortName, publisher: { '@id': businessId } });
  }
  const crumbs = o.breadcrumbs === false ? [] : (o.breadcrumbs ?? breadcrumbsOf(path));
  if (crumbs.length > 1) {
    graph.push({
      '@type': 'BreadcrumbList',
      itemListElement: crumbs.map((c, i) => ({ '@type': 'ListItem', position: i + 1, name: c.label, item: new URL(c.path, site).href })),
    });
  }
  if (post && canonical) {
    graph.push({
      '@type': 'BlogPosting',
      '@id': `${canonical}#article`,
      mainEntityOfPage: canonical,
      headline: post.data.title,
      description,
      image: image.url,
      datePublished: post.data.date.toISOString(),
      dateModified: post.data.modified.toISOString(),
      author: { '@type': 'Person', name: post.data.byline },
      publisher: { '@id': businessId },
      articleSection: post.data.categories,
    });
  }
  if (o.faq?.length) {
    graph.push({
      '@type': 'FAQPage',
      mainEntity: o.faq.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })),
    });
  }
  for (const extra of o.schema ?? []) {
    const { '@context': _context, ...node } = extra;
    graph.push(node);
  }
  // (`<` escaped: a post's FAQ answers carry inline HTML, and nothing may close the <script>)
  const jsonLd = JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }).replace(/</g, '\\u003c');

  return {
    title,
    description,
    robots,
    canonical,
    path,
    type,
    siteName: company.shortName,
    image,
    article,
    verification: /(^|\.)levelupcontractor\.com$/.test(site.hostname),
    jsonLd,
  };
}
