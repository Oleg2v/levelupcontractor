// @ts-check
/**
 * Hosting files and checks, after `astro build` (Cloudflare Pages, deployed with
 * deploy/pack-upload.mjs; see deploy/README.md).
 *
 * 1. Assets in /_a/:
 *    - A `sourceMappingURL` comment pointing at a map that is not deployed (the MapLibre worker
 *      ships one) is stripped: DevTools would request it and get the 404 page.
 *    - `.mjs` files are renamed `.js` (same hashed name) and every reference is rewritten:
 *      Cloudflare's edge does not cache the .mjs extension by default, so the MapLibre worker
 *      (160 KB) was always fetched from the origin. MapLibre starts it as a module worker for
 *      any URL that does not end in .cjs, and Pages serves .js as application/javascript.
 *
 * 2. The URL map (src/data/routes.ts) against the built pages: a page that is not in the map, a
 *    route the map says is built but no page was written for, warn; a retired URL that is also a
 *    built page fails the build (Pages applies redirects before assets, so the page would be
 *    unreachable). routes.ts is evaluated with Vite's module runner, the same transforms the
 *    pages get, so `built` is exactly what the pages saw.
 *
 * 3. dist/_redirects: one explicit 301 per retired URL of routes.ts `redirects`, with and without
 *    the trailing slash (WordPress answered both). No catch-all rule ever: a pattern such as
 *    /:a/:b/ would also redirect real pages. A public/_redirects file is refused (one source).
 *
 * 4. Indexing, one build-time switch: LU_INDEX=1 (the production build). Off (the concept, by
 *    default): every page must say <meta name="robots" content="noindex, nofollow"> (written by
 *    src/data/seo.ts) and dist/_headers must keep `X-Robots-Tag: noindex, nofollow`, or the build
 *    fails. On: the X-Robots-Tag line is dropped from dist/_headers, robots.txt loses its concept
 *    note, and the homepage must say index; the build refuses to start unless `site` is
 *    https://levelupcontractor.com (canonical, og:url and the JSON-LD are built on it).
 */
import { readFile, writeFile, readdir, rename } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const TEXT = /\.(html|js|mjs|css|json|svg|xml|txt|webmanifest)$/;
/** The indexing switch (the same test as src/data/seo.ts). */
const INDEX = process.env.LU_INDEX === '1';
const NOINDEX_HEADER = /^[ \t]*X-Robots-Tag:[ \t]*noindex[^\n]*(\n|$)/im;

async function walk(dir) {
  const out = [];
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...(await walk(p)));
    else out.push(p);
  }
  return out;
}

/** @returns {import('astro').AstroIntegration} */
/** Built pages that are not part of the site's URL map (the panel: never linked, always noindex). */
const PRIVATE = ['admin/index.html'];

export default function hosting() {
  let root = process.cwd();
  /** @type {URL | null} */
  let siteUrl = null;
  return {
    name: 'lu-hosting',
    hooks: {
      'astro:config:done': ({ config }) => {
        root = fileURLToPath(config.root);
        const site = config.site ? new URL(config.site) : null;
        siteUrl = site;
        if (INDEX && !(site && site.protocol === 'https:' && /^(www\.)?levelupcontractor\.com$/.test(site.hostname))) {
          throw new Error(
            `lu-hosting: LU_INDEX=1 makes every page indexable, but site is ${site ? site.href : 'not set'}: set site to https://levelupcontractor.com in astro.config.mjs first (canonical, og:url and the JSON-LD are built on it). The concept builds without LU_INDEX.`,
          );
        }
      },
      'astro:build:done': async ({ dir, logger }) => {
        const out = fileURLToPath(dir);
        const assets = path.join(out, '_a');
        const files = await walk(out);

        // — 1. Assets —
        let stripped = 0;
        for (const f of files.filter((p) => p.startsWith(assets) && /\.(m?js|css)$/.test(p))) {
          const s = await readFile(f, 'utf8');
          const m = s.match(/\n?(?:\/\/# sourceMappingURL=(\S+)|\/\*# sourceMappingURL=(\S+) \*\/)\s*$/);
          if (!m || existsSync(path.join(path.dirname(f), m[1] || m[2]))) continue;
          await writeFile(f, s.slice(0, m.index));
          stripped++;
        }
        const renames = new Map();
        for (const f of files.filter((p) => p.startsWith(assets) && p.endsWith('.mjs'))) {
          const to = f.slice(0, -'.mjs'.length) + '.js';
          if (existsSync(to)) throw new Error(`lu-hosting: cannot rename ${path.basename(f)}: ${path.basename(to)} exists`);
          await rename(f, to);
          renames.set(path.basename(f), path.basename(to));
        }
        if (renames.size) {
          let refs = 0;
          const list = (await walk(out)).filter((p) => TEXT.test(p));
          for (const f of list) {
            const s = await readFile(f, 'utf8');
            let t = s;
            for (const [a, b] of renames) t = t.split(a).join(b);
            if (t !== s) {
              refs += 1;
              await writeFile(f, t);
            }
          }
          if (!refs) logger.warn(`renamed ${[...renames.keys()].join(', ')} to .js but found no reference to rewrite`);
        }
        logger.info(`assets: ${stripped} dangling source-map comment(s) stripped; ${renames.size} .mjs file(s) served as .js (${[...renames.values()].join(', ') || 'none'})`);

        // — 2. The URL map against the built pages —
        const { runnerImport } = await import('vite');
        const { module: map } = await runnerImport('/src/data/routes.ts', { root, configFile: false, logLevel: 'silent' });
        /** @type {import('../src/data/routes.ts').Route[]} */
        const routes = map.routes;
        /** @type {import('../src/data/routes.ts').Redirect[]} */
        const redirects = map.redirects;
        const pages = new Set(
          (await walk(out))
            .filter((p) => p.endsWith('.html'))
            .map((p) => path.relative(out, p).split(path.sep).join('/'))
            .filter((p) => p !== '404.html' && !PRIVATE.includes(p))
            .map((p) => '/' + p.replace(/(^|\/)index\.html$/, '$1')),
        );
        const known = new Map(routes.map((r) => [r.path, r]));
        const unlisted = [...pages].filter((p) => !known.has(p));
        const missing = routes.filter((r) => r.built && !pages.has(r.path)).map((r) => r.path);
        const underived = [...pages].filter((p) => known.has(p) && !known.get(p)?.built);
        for (const p of unlisted) logger.warn(`routes: ${p} was built but is not in src/data/routes.ts`);
        for (const p of missing) logger.warn(`routes: ${p} is marked built (a page file matches it) but no page was written`);
        for (const p of underived) logger.warn(`routes: ${p} was built but routes.ts does not see its page file (name a dynamic route's parameter after the template, e.g. [post].astro)`);
        const shadowed = redirects.filter((x) => pages.has(x.from)).map((x) => x.from);
        if (shadowed.length) throw new Error(`lu-hosting: retired URL(s) that are also built pages (the redirect would hide them): ${shadowed.join(', ')}`);

        // — 3. _redirects —
        const target = path.join(out, '_redirects');
        if (existsSync(target)) throw new Error('lu-hosting: dist/_redirects already exists (public/_redirects?): retired URLs belong in src/data/routes.ts `redirects`');
        const line = (from, to) => `${from} ${to} 301`;
        const both = (x) => [line(x.from, x.to), ...(x.from.length > 1 && x.from.endsWith('/') ? [line(x.from.slice(0, -1), x.to)] : [])];
        const body = [
          '# Generated at build time from src/data/routes.ts (integrations/hosting.mjs). Edit the source, not this file.',
          '# Explicit 301s only, each with and without the trailing slash. No catch-alls: Pages applies redirects before assets.',
          ...redirects.filter((x) => x.confirmed).flatMap(both),
          '# Proposed in the URL map, the owner to confirm:',
          ...redirects.filter((x) => !x.confirmed).flatMap(both),
          '',
        ].join('\n');
        await writeFile(target, body);
        const rules = body.split('\n').filter((l) => l && !l.startsWith('#')).length;
        const pending = redirects.filter((x) => !x.to.endsWith('.xml') && !known.get(x.to)?.built).map((x) => x.to);
        const built = routes.filter((r) => r.built).length;
        logger.info(`routes: ${built} of ${routes.length} kept URLs built; ${pages.size} page(s) in dist (+ 404.html)`);
        logger.info(`_redirects: ${rules} rules for ${redirects.length} retired URLs${pending.length ? `; ${new Set(pending).size} target(s) not built yet: ${[...new Set(pending)].join(', ')}` : ''}`);

        // — 5. Sitemaps and the feed at their WordPress addresses (Yoast: /sitemap_index.xml →
        //   page-, post-, category-sitemap.xml; WordPress: /feed/, 301 to /feed.xml in routes.ts),
        //   so what Search Console and readers already know keeps answering. Built pages of the
        //   URL map only (no paged lists, no thank-you page); posts with their dates. —
        if (siteUrl) {
          const abs = (p) => new URL(p, siteUrl).href;
          const esc = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
          const blogDir = path.join(root, 'src/content/blog');
          const posts = new Map();
          for (const f of (await readdir(blogDir)).filter((f) => f.endsWith('.json'))) {
            const p = JSON.parse(await readFile(path.join(blogDir, f), 'utf8'));
            posts.set(p.path, p);
          }
          const live = routes.filter((r) => r.built && pages.has(r.path) && !/\/page\/\d+\/$/.test(r.path) && r.template !== 'thankyou');
          const urlset = (list) =>
            `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${list
              .map((r) => {
                const p = posts.get(r.path);
                const mod = p ? p.modified || p.date : null;
                return `  <url><loc>${esc(abs(r.path))}</loc>${mod ? `<lastmod>${esc(mod)}</lastmod>` : ''}</url>`;
              })
              .join('\n')}\n</urlset>\n`;
          const maps = {
            'page-sitemap.xml': live.filter((r) => r.template !== 'post' && r.template !== 'category'),
            'post-sitemap.xml': live.filter((r) => r.template === 'post'),
            'category-sitemap.xml': live.filter((r) => r.template === 'category'),
          };
          for (const [name, list] of Object.entries(maps)) await writeFile(path.join(out, name), urlset(list));
          await writeFile(
            path.join(out, 'sitemap_index.xml'),
            `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${Object.keys(maps)
              .map((n) => `  <sitemap><loc>${esc(abs('/' + n))}</loc></sitemap>`)
              .join('\n')}\n</sitemapindex>\n`,
          );
          const feedPosts = [...posts.values()]
            .filter((p) => !p.draft && known.get(p.path)?.built)
            .sort((a, b) => (a.date < b.date ? 1 : -1))
            .slice(0, 20);
          await writeFile(
            path.join(out, 'feed.xml'),
            `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">\n<channel>\n  <title>Level Up Contractor</title>\n  <link>${esc(abs('/blog/'))}</link>\n  <atom:link href="${esc(abs('/feed.xml'))}" rel="self" type="application/rss+xml" />\n  <description>${esc(known.get('/blog/')?.description ?? 'Level Up Contractor blog')}</description>\n  <language>en-US</language>\n${feedPosts
              .map(
                (p) =>
                  `  <item><title>${esc(p.title)}</title><link>${esc(abs(p.path))}</link><guid isPermaLink="true">${esc(abs(p.path))}</guid><pubDate>${new Date(p.date).toUTCString()}</pubDate>${p.excerpt ? `<description>${esc(p.excerpt)}</description>` : ''}</item>`,
              )
              .join('\n')}\n</channel>\n</rss>\n`,
          );
          logger.info(`sitemaps: ${Object.entries(maps).map(([n, l]) => `${n} ${l.length}`).join(', ')} (+ sitemap_index.xml); feed.xml ${feedPosts.length} posts`);
        }

        // — 4. Indexing (LU_INDEX=1) —
        const headersFile = path.join(out, '_headers');
        const headers = existsSync(headersFile) ? await readFile(headersFile, 'utf8') : '';
        const htmlFiles = (await walk(out)).filter((p) => p.endsWith('.html'));
        if (INDEX) {
          await writeFile(headersFile, headers.replace(NOINDEX_HEADER, ''));
          await writeFile(path.join(out, 'robots.txt'), `User-agent: *\nAllow: /\n${siteUrl ? `\nSitemap: ${new URL('/sitemap_index.xml', siteUrl).href}\n` : ''}`);
          const home = await readFile(path.join(out, 'index.html'), 'utf8');
          if (!/<meta name="robots" content="index, follow/.test(home)) throw new Error('lu-hosting: LU_INDEX=1 but the homepage is not index, follow (src/data/seo.ts)');
          logger.warn('indexing: ON (LU_INDEX=1): pages say index, follow; X-Robots-Tag dropped from _headers. This build is for levelupcontractor.com only.');
        } else {
          if (!NOINDEX_HEADER.test(headers)) throw new Error('lu-hosting: dist/_headers has no `X-Robots-Tag: noindex` (public/_headers): the concept must stay out of search');
          const open = [];
          for (const f of htmlFiles) if (!(await readFile(f, 'utf8')).includes('<meta name="robots" content="noindex, nofollow">')) open.push(path.relative(out, f));
          if (open.length) throw new Error(`lu-hosting: page(s) without <meta name="robots" content="noindex, nofollow"> (render them with layouts/Base.astro): ${open.join(', ')}`);
          logger.info(`indexing: off (the concept): ${htmlFiles.length} page(s) noindex, nofollow + X-Robots-Tag in _headers. LU_INDEX=1 turns it on (deploy/README.md).`);
        }
      },
    },
  };
}
