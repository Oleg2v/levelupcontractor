// Level Up concept: the site's API (Cloudflare Pages advanced mode). _routes.json sends only
// /api/* here; every other path is served straight from static assets.
//
// Built from deploy/worker/*.js by deploy/build-worker.mjs into deploy/_worker.js (the files are
// joined in name order; only 90-entry.js exports). Keep every file free of template literals:
// the deploy inlines the result (see deploy/README.md).
//
// Bindings on the Pages project (production):
//   DB           D1 "levelup-comments" (review comments; the panel's users, passkeys, projects)
//   PHOTOS       KV "levelup-photos" (project photos: full size and thumbnail)
//   CODES        secret JSON {"123456": "Name"} (review codes)
//   TOKEN_SECRET secret string (review tokens; the panel's session key is derived from it)
//   ZOHO_*       secrets for website leads (see 40-lead.js)

const enc = new TextEncoder();
const dec = new TextDecoder();
const DAY = 864e5;

const HEADERS = {
  'content-type': 'application/json; charset=utf-8',
  'cache-control': 'no-store',
  'x-robots-tag': 'noindex',
  'x-content-type-options': 'nosniff',
};

function json(data, status, extra) {
  const headers = Object.assign({}, HEADERS, extra || {});
  return new Response(JSON.stringify(data), { status: status || 200, headers: headers });
}

function toB64u(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function fromB64u(s) {
  return Uint8Array.from(atob(String(s).replace(/-/g, '+').replace(/_/g, '/')), function (c) {
    return c.charCodeAt(0);
  });
}
async function sha256(data) {
  return new Uint8Array(await crypto.subtle.digest('SHA-256', typeof data === 'string' ? enc.encode(data) : data));
}
function hex(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i++) s += (bytes[i] < 16 ? '0' : '') + bytes[i].toString(16);
  return s;
}
function randomBytes(n) {
  return crypto.getRandomValues(new Uint8Array(n));
}
function concatBytes(a, b) {
  const out = new Uint8Array(a.length + b.length);
  out.set(a);
  out.set(b, a.length);
  return out;
}
function sameBytes(a, b) {
  if (!a || !b || a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a[i] ^ b[i];
  return d === 0;
}

const clean = function (v, max) {
  return String(v == null ? '' : v).trim().slice(0, max);
};
function parse(raw) {
  try {
    const v = raw ? JSON.parse(raw) : null;
    return v && typeof v === 'object' ? v : {};
  } catch (e) {
    return {};
  }
}
const isoNow = function () {
  return new Date().toISOString();
};
