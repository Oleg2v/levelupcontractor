# SEO migration: levelupcontractor.com (WordPress) → the new site

Goal: the switch keeps every ranking the WordPress site holds. Each URL Google knows either answers
on the new site at the same address, or has an explicit 301 to its closest page. Source of truth:
the crawl of the live site (Dec 2026, 165 URLs, `url-map.csv` in the session scratchpad) against
`src/data/routes.ts`.

## Where each old URL goes

Checked at build time: of the 126 URLs in their sitemaps (pages, posts, categories; images left
out), 123 answer on the new site at the same path or have a 301. The three open ones are below.

| Old URL | New site | Status |
|---|---|---|
| the other pages, posts and categories | same path | built |
| 18 city pages `/home-remodeling-<city>-ca/` | same path, `src/pages/[location].astro` | built (Dec 2026) |
| `/privacy-policy/`, `/terms-and-conditions/` | same path, `src/pages/[legal].astro` | built (Dec 2026) |
| `/sitemap_index.xml`, `page-`, `post-`, `category-sitemap.xml` | same paths, written by `integrations/hosting.mjs` | built |
| `/feed/` | 301 → `/feed.xml` (RSS, 20 latest posts) | built |
| `/sitemap.xml` | 301 → `/sitemap_index.xml` | built |
| `/home/`, `/garage-conversion-contractor/`, empty categories, tag, author archives | 301 (routes.ts `redirects`, confirmed) | built |
| 4 cost calculators | 301 → matching service page (proposed) | **Ray to confirm** |
| `/pictures/` | 301 → `/gallery/` (near-duplicate) | **Ray to confirm** |
| `/video/` (42 YouTube videos) | build a video page, or 301 → `/gallery/` | **open** |
| `/how-much-does-home-remodeling-cost-in-los-angeles/` | held (prices) | **open**: rewrite without prices, or 301 → `/general-contractor-los-angeles/` |
| `/hire-the-best-los-angeles-contractor-for-your-home-remodeling-project/` | held ("Best" in the title) | **open**: publish as is, retitle, or 301 → `/about-us/` |
| `/thankyou/` (noindex) | not built | decide with Google Ads: the Ads conversion (AW-612803648) may count this page's load; the new form confirms inline |
| `wp-content/uploads/…` images | not carried | low value; image search traffic only |
| attachment pages, date archives | not carried | not indexed today |

New, not on the old site: `/service-areas/` (their city pages link to it and it answered 404).

## What the new site adds for search

- One NAP everywhere: Level Up Contractor Inc., 6700 Fallbrook Ave #224B, West Hills, CA 91307,
  (855) 665-0708 (JSON-LD `HomeAndConstructionBusiness` on every page, footer, contact page).
- JSON-LD `areaServed`: the San Fernando Valley, West Hills and the 18 city pages' cities.
- City pages: BreadcrumbList (Service areas › city) and FAQPage on each; each links to the other
  17 and to the hub; their service rows link to the service pages.
- The review of another company that appeared on all 18 city pages is gone; their real Google
  reviews remain.
- Fixed on the city pages: wrong-city headings (Malibu, Woodland Hills, Simi Valley), "City,CA"
  H1s, three spellings of the company name, run-together sentences, a Northridge line placing the
  base in Westlake Village, prices and calculator references (all in `content-edits.md`).

## Launch checklist

1. `astro.config.mjs` `site: 'https://levelupcontractor.com'`, build with `LU_INDEX=1` (pages say
   index, follow; `X-Robots-Tag` dropped; robots.txt lists the sitemap index).
2. Ray confirms or changes the proposed 301s and the open rows above.
3. Cloudflare: add the domain to the Pages project; DNS; Always Use HTTPS; one redirect rule
   `www.levelupcontractor.com/*` → `https://levelupcontractor.com/$1` (301).
4. Before switching DNS: crawl the new build against `url-map.csv` (every old URL → 200 or 301
   to a 200, no chains).
5. Google Ads: move the conversion to the form's success event before `/thankyou/` stops loading.
6. Search Console: keep the same property; submit `/sitemap_index.xml`; inspect the homepage and
   three city pages; watch Pages → "Not found (404)" daily for two weeks and add a 301 for any
   old URL that shows up.
7. Google Business Profile: website link stays `https://levelupcontractor.com/`.
8. Keep the WordPress install (not public) for a month in case something needs to be pulled back.
