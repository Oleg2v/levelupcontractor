# AGENTS.md

This is the concept website for Level Up Contractor Inc., a Los Angeles design-build contractor (ADUs, kitchens, bathrooms, additions). It is built with Astro 7 + TypeScript, three.js r0.187, GSAP and Lenis. It is a static build, deployed to Cloudflare Pages by the maintainer.

**For 3D / ADU Studio work, read `3d/README.md` first.** It has the brief, the definition of done and the measuring tools.

## Commands

```bash
bash 3d/setup.sh                                   # install (Node 22.23+, npm ci, Playwright Chromium, TypeScript). ~1 min
npx astro dev --host 127.0.0.1 --port 4321         # dev server (Astro 7 runs it in the background; `npx astro dev stop` stops it)
BASE=http://127.0.0.1:4321 node 3d/tools/motion.cjs   # 3D flicker / jank meter against the dev server
BASE=http://127.0.0.1:4321 node 3d/tools/checks/lite.cjs     # "Design your ADU" section checks
BASE=http://127.0.0.1:4321 node 3d/tools/checks/verify.cjs   # studio checks
npx tsc -p 3d/tsconfig.json                        # type check (studio, configurator, scripts): must print nothing
npm run build                                      # astro build + copy lint (must pass before the PR)
npx astro preview --host 127.0.0.1 --port 4399     # serve dist/ (the tools default to BASE=http://127.0.0.1:4399)
npm run test:sizing                                # image sizing check (needs a build)
```

**The first full build on a fresh machine is slow.** It generates about 5,300 image variants (AVIF/WebP/JPEG). That takes about an hour on 4 cores. The variants are then cached in `node_modules/.astro`, and later builds take about a minute. So iterate against the dev server, and start the first `npm run build` early, in the background. Final numbers (Lighthouse, final checks) come from the build served by `astro preview`.

Headless checks of anything 3D need the GPU path. Use the flags `--use-gl=angle --use-angle=swiftshader --enable-unsafe-swiftshader` and the init script `3d/tools/fakegpu.js`. The tools in `3d/tools/` already do this.

## Rules

**Security and live services**
- **The repository is public.** Never commit secrets, tokens, API keys, `.env` files, or the review-layer access codes.
- **Do not deploy.** Do not call Cloudflare or change DNS, Workers, Pages, D1 or KV. The maintainer reviews, merges and deploys.
- **Do not fetch, scrape or test against `levelupcontractor.com`.** That is the client's live site. Everything needed is in this repo.

**Site copy**
- American English.
- No prices or dollar amounts.
- No ranking claims or superlatives ("best", "top-rated", "#1", "premier", ...). `npm run build` fails on them; see `scripts/lint-copy.mjs`.
- Do not invent facts: no new licenses, numbers, reviews, awards or project details.

**Indexing:** pages stay `noindex`. Leave `robots.txt`, the head's indexing switch and `_headers` as they are.

**Heavy files**
- Never commit `.blend`, `.hdr`, raw asset downloads, videos, or anything under `3d/.cache/`.
- Ship only web-ready, compressed assets: KTX2/WebP/AVIF textures, meshopt/Draco GLB.

**Dependencies:** add new npm dependencies only when they clearly earn their bytes. Prefer what three.js ships in `three/examples/jsm`.

**Code style:** follow the existing code.
- Doc comments say what a module does and why.
- Small pure functions.
- No dead code.
- No `console.log` left in `src/`.

**Scope:** keep changes scoped. Don't restyle or rewrite parts of the site the task doesn't need.

## Git

- Work on a branch named `codex/<topic>`, started from the default branch `claude/level-up-contractor-homepage-2w9uaz`.
- Never push to the default branch.
- Make small commits, each with a clear message, and keep the site building after every one.
- When done, open a pull request into the default branch. Its description must include the report the brief asks for: numbers before and after, and screenshots.
