# Deploy: levelup.kikkey.com

The concept site runs on the Cloudflare Pages project `levelup-concept` (custom domain
`levelup.kikkey.com`, kept out of search engines with `noindex`). There is no Wrangler
API token in this setup, so deploys go through the Cloudflare MCP (`cloudflare.request`)
plus a small upload script.

## Files

| File | Purpose |
| --- | --- |
| `pack-upload.mjs` | Copies `dist/`, renames hashed assets in `/_a/` to `<PREFIX><n>.<ext>`, rewrites references, uploads every file under `key = sha256(SALT + path)[0..32]`. |
| `_worker.js` | Review comments API (`/api/*`), Pages advanced mode. Everything else is static. |
| `_routes.json` | Sends only `/api/*` to the worker. |

## Steps

1. Build: `npx astro build` (output in `dist/`).
2. Get an upload JWT through the MCP and save it to a private file (umask 077):
   `GET /accounts/<account>/pages/projects/levelup-concept/upload-token` → `result.jwt`.
3. Upload with a NEW salt and prefix on every deploy (assets are cached as immutable):
   `SALT='lu11|' PREFIX='v11-' NODE_USE_ENV_PROXY=1 node deploy/pack-upload.mjs dist <outDir> <jwtFile>`
   The last line prints `{ groups, fixed }`.
4. Create the deployment through the MCP: rebuild the manifest from `groups` and `fixed`
   with the same `SALT`/`PREFIX`, then `POST /accounts/<account>/pages/projects/levelup-concept/deployments`
   with form fields `manifest`, `branch=main`, `_headers`, `_routes.json` and `_worker.js`.
   The worker source is inlined in the MCP code as a `String.raw` template, which is why
   `_worker.js` must not contain backticks or `${`. Return `sha256(worker source)` from the
   MCP call and compare it with `sha256sum deploy/_worker.js`.
5. `_headers` used:

   ```
   /*
     X-Robots-Tag: noindex, nofollow
     X-Content-Type-Options: nosniff
     Referrer-Policy: strict-origin-when-cross-origin
   /
     Cache-Control: public, max-age=0, must-revalidate
   /_a/*
     Cache-Control: public, max-age=31536000, immutable
   /fonts/*
     Cache-Control: public, max-age=31536000, immutable
   ```

## Review comments

- Storage: D1 database `levelup-comments`, bound as `DB` on the production deployment.
- Secrets on the Pages project: `CODES` (JSON map of six-digit code → reviewer name) and
  `TOKEN_SECRET` (HMAC key for 60-day sign-in tokens). The codes live only there and in a
  private note, never in this repository.
- Removing a code from `CODES` revokes that reviewer's tokens; rotating `TOKEN_SECRET`
  signs everyone out.
- Wrong codes are rate-limited: 10 failures per IP per 15 minutes.
- The review UI loads only with `?review`, `?review=<code>` (signs in, then removes the code
  from the address bar) or `#review`, or when the browser already holds a review token.
  Normal visitors never download it.
- Open threads: `SELECT * FROM comments WHERE resolved = 0 ORDER BY created_at`
  (D1 query through the MCP).
