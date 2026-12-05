// ===== 00-common.js =====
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

// ===== 10-review.js =====
// — Review comments (6-digit codes, pins per section; src/components/review) —

const MAX_TEXT = 2000;
const MAX_BODY = 16384;
// A thread's section: the block id on the homepage ("top"), "<path>#<id>" on any other page
// ("/about-us/#top"; post paths run to about 112 characters). See src/components/review/sections.ts.
const MAX_SECTION = 200;
const SECTION = /^(?:\/(?:[a-z0-9-]+\/)+#)?[A-Za-z][\w-]*$/;
const TOKEN_DAYS = 60;
const MAX_FAILS = 10;
const FAIL_WINDOW = 15 * 60e3;



let hmacKey = null;
let hmacFor = '';
async function key(env) {
  if (!hmacKey || hmacFor !== env.TOKEN_SECRET) {
    hmacKey = await crypto.subtle.importKey('raw', enc.encode(env.TOKEN_SECRET), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
    hmacFor = env.TOKEN_SECRET;
  }
  return hmacKey;
}

function codes(env) {
  try {
    return JSON.parse(env.CODES || '{}');
  } catch {
    return {};
  }
}

async function makeToken(env, name) {
  const body = toB64u(enc.encode(JSON.stringify({ n: name, e: Date.now() + TOKEN_DAYS * DAY })));
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', await key(env), enc.encode(body)));
  return body + '.' + toB64u(sig);
}

// The reviewer's name for a valid, unexpired token whose name still has a code
// (removing a code from CODES revokes that person's tokens).
async function whoami(env, req) {
  const token = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  const parts = token.split('.');
  if (parts.length !== 2 || !parts[0] || !parts[1]) return null;
  try {
    const ok = await crypto.subtle.verify('HMAC', await key(env), fromB64u(parts[1]), enc.encode(parts[0]));
    if (!ok) return null;
    const p = JSON.parse(dec.decode(fromB64u(parts[0])));
    if (!(p.e > Date.now())) return null;
    return Object.values(codes(env)).includes(p.n) ? p.n : null;
  } catch {
    return null;
  }
}

let ready = false;
async function init(env) {
  if (ready) return;
  await env.DB.batch([
    env.DB.prepare(
      'CREATE TABLE IF NOT EXISTS comments (id TEXT PRIMARY KEY, parent_id TEXT, author TEXT NOT NULL, section TEXT NOT NULL, x REAL, y REAL, device TEXT, vw INTEGER, text TEXT NOT NULL, created_at TEXT NOT NULL, resolved INTEGER NOT NULL DEFAULT 0, resolved_by TEXT, resolved_at TEXT)',
    ),
    env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_comments_created ON comments(created_at)'),
    env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_comments_parent ON comments(parent_id)'),
    env.DB.prepare('CREATE TABLE IF NOT EXISTS auth_attempts (ip TEXT NOT NULL, at INTEGER NOT NULL)'),
    env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_attempts ON auth_attempts(ip, at)'),
  ]);
  ready = true;
}

const frac = (v) => (v == null || v === '' || !Number.isFinite(+v) ? null : Math.min(Math.max(+v, -1), 2));
const int = (v) => (v == null || v === '' || !Number.isFinite(+v) ? null : Math.round(+v));

async function reviewApi(req, env, url) {
  if (+(req.headers.get('content-length') || 0) > MAX_BODY) return json({ error: 'Request too large' }, 413);
  const raw = req.method === 'GET' || req.method === 'HEAD' ? '' : await req.text();
  if (raw.length > MAX_BODY) return json({ error: 'Request too large' }, 413);
  const b = parse(raw);
  await init(env);
  const path = url.pathname.replace(/\/+$/, '');
  const method = req.method;

  if (path === '/api/auth' && method === 'POST') {
    const ip = req.headers.get('cf-connecting-ip') || 'unknown';
    const now = Date.now();
    const row = await env.DB.prepare('SELECT COUNT(*) AS n FROM auth_attempts WHERE ip = ? AND at > ?').bind(ip, now - FAIL_WINDOW).first();
    if ((row ? row.n : 0) >= MAX_FAILS) return json({ error: 'Too many attempts. Try again in 15 minutes.' }, 429);
    const code = String(b.code == null ? '' : b.code).replace(/\D/g, '');
    const map = codes(env);
    const name = code.length === 6 && Object.prototype.hasOwnProperty.call(map, code) ? map[code] : null;
    if (!name) {
      await env.DB.batch([
        env.DB.prepare('INSERT INTO auth_attempts (ip, at) VALUES (?, ?)').bind(ip, now),
        env.DB.prepare('DELETE FROM auth_attempts WHERE at < ?').bind(now - DAY),
      ]);
      return json({ error: 'Wrong code' }, 401);
    }
    return json({ name, token: await makeToken(env, name) });
  }

  const me = await whoami(env, req);
  if (!me) return json({ error: 'Unauthorized' }, 401);

  if (path === '/api/me' && method === 'GET') return json({ name: me });

  if (path === '/api/comments' && method === 'GET') {
    const { results } = await env.DB.prepare('SELECT * FROM comments ORDER BY created_at ASC').all();
    return json({ comments: results || [], me });
  }

  if (path === '/api/comments' && method === 'POST') {
    const text = clean(b.text, MAX_TEXT);
    if (!text) return json({ error: 'Empty comment' }, 400);
    let parentId = b.parent_id ? clean(b.parent_id, 64) : null;
    let section = clean(b.section, MAX_SECTION + 1);
    if (parentId) {
      const parent = await env.DB.prepare('SELECT id, parent_id, section FROM comments WHERE id = ?').bind(parentId).first();
      if (!parent) return json({ error: 'Thread not found' }, 404);
      parentId = parent.parent_id || parent.id; // a reply to a reply joins the root thread
      section = parent.section;
    } else if (!section) {
      return json({ error: 'Missing section' }, 400);
    } else if (section.length > MAX_SECTION || !SECTION.test(section)) {
      return json({ error: 'Bad section' }, 400);
    }
    const row = {
      id: crypto.randomUUID(),
      parent_id: parentId,
      author: me,
      section,
      x: parentId ? null : frac(b.x),
      y: parentId ? null : frac(b.y),
      device: clean(b.device, 16) || null,
      vw: int(b.vw),
      text,
      created_at: new Date().toISOString(),
    };
    await env.DB.prepare('INSERT INTO comments (id, parent_id, author, section, x, y, device, vw, text, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .bind(row.id, row.parent_id, row.author, row.section, row.x, row.y, row.device, row.vw, row.text, row.created_at)
      .run();
    return json({ comment: Object.assign(row, { resolved: 0, resolved_by: null, resolved_at: null }) }, 201);
  }

  const m = path.match(/^\/api\/comments\/([0-9a-f-]{36})$/);
  if (m && method === 'PATCH') {
    const resolved = b.resolved ? 1 : 0;
    const r = await env.DB.prepare('UPDATE comments SET resolved = ?, resolved_by = ?, resolved_at = ? WHERE id = ? AND parent_id IS NULL')
      .bind(resolved, resolved ? me : null, resolved ? new Date().toISOString() : null, m[1])
      .run();
    if (!(r.meta && r.meta.changes)) return json({ error: 'Thread not found' }, 404);
    return json({ ok: true });
  }
  if (m && method === 'DELETE') {
    const row = await env.DB.prepare('SELECT author FROM comments WHERE id = ?').bind(m[1]).first();
    if (!row) return json({ error: 'Not found' }, 404);
    if (row.author !== me) return json({ error: 'Only the author can delete a comment' }, 403);
    // Deleting a thread's first comment removes the whole thread.
    const r = await env.DB.prepare('DELETE FROM comments WHERE id = ? OR parent_id = ?').bind(m[1], m[1]).run();
    return json({ ok: true, deleted: (r.meta && r.meta.changes) || 0 });
  }
  return json({ error: 'Not found' }, 404);
}

// ===== 20-webauthn.js =====
// — Passkeys (WebAuthn: Face ID, Touch ID, a phone's fingerprint, Windows Hello) —
// Registration with 'none' attestation and login, verified with WebCrypto alone. Keys: ES256
// (every Apple, Android and most Windows authenticators) and RS256 (some Windows Hello).

function cborDecode(bytes) {
  let pos = 0;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  function size(ai) {
    let v;
    if (ai < 24) return ai;
    if (ai === 24) {
      v = view.getUint8(pos);
      pos += 1;
      return v;
    }
    if (ai === 25) {
      v = view.getUint16(pos);
      pos += 2;
      return v;
    }
    if (ai === 26) {
      v = view.getUint32(pos);
      pos += 4;
      return v;
    }
    if (ai === 27) {
      v = view.getUint32(pos) * 4294967296 + view.getUint32(pos + 4);
      pos += 8;
      return v;
    }
    throw new Error('cbor: indefinite length');
  }
  function item() {
    const b = view.getUint8(pos++);
    const mt = b >> 5;
    const ai = b & 31;
    if (mt === 7) {
      if (ai === 20) return false;
      if (ai === 21) return true;
      if (ai === 22 || ai === 23) return null;
      throw new Error('cbor: unsupported simple value');
    }
    const n = size(ai);
    if (mt === 0) return n;
    if (mt === 1) return -1 - n;
    if (mt === 2) {
      const v = bytes.slice(pos, pos + n);
      pos += n;
      return v;
    }
    if (mt === 3) {
      const t = dec.decode(bytes.subarray(pos, pos + n));
      pos += n;
      return t;
    }
    if (mt === 4) {
      const a = [];
      for (let i = 0; i < n; i++) a.push(item());
      return a;
    }
    if (mt === 5) {
      const m = new Map();
      for (let i = 0; i < n; i++) {
        const k = item();
        m.set(k, item());
      }
      return m;
    }
    if (mt === 6) return item();
    throw new Error('cbor: unsupported type');
  }
  return { value: item(), end: pos };
}

// authenticatorData: rpIdHash (32) | flags (1) | signCount (4) | [aaguid (16) | idLen (2) | id | COSE key]
function parseAuthData(ad) {
  if (!ad || ad.length < 37) throw new Error('authenticator data too short');
  const dv = new DataView(ad.buffer, ad.byteOffset, ad.byteLength);
  const out = { rpIdHash: ad.slice(0, 32), flags: ad[32], counter: dv.getUint32(33) };
  if (out.flags & 0x40) {
    const idLen = dv.getUint16(53);
    out.credId = ad.slice(55, 55 + idLen);
    out.cose = cborDecode(ad.subarray(55 + idLen)).value;
  }
  return out;
}

function coseToJwk(m) {
  if (!(m instanceof Map)) throw new Error('bad key');
  const kty = m.get(1);
  const alg = m.get(3);
  if (kty === 2 && alg === -7 && m.get(-1) === 1) {
    return { alg: -7, jwk: { kty: 'EC', crv: 'P-256', x: toB64u(m.get(-2)), y: toB64u(m.get(-3)), ext: true } };
  }
  if (kty === 3 && alg === -257) {
    return { alg: -257, jwk: { kty: 'RSA', n: toB64u(m.get(-1)), e: toB64u(m.get(-2)), alg: 'RS256', ext: true } };
  }
  throw new Error('unsupported passkey type');
}

async function importPasskey(alg, jwk) {
  if (alg === -7) return crypto.subtle.importKey('jwk', jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
  if (alg === -257) return crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
  throw new Error('unsupported passkey type');
}

// An ES256 WebAuthn signature is DER (SEQUENCE of two INTEGERs); WebCrypto wants r || s.
function derToRaw(der) {
  let p = 2;
  if (der[1] & 0x80) p = 2 + (der[1] & 0x7f);
  function part() {
    if (der[p++] !== 2) throw new Error('bad signature');
    const l = der[p++];
    let v = der.subarray(p, p + l);
    p += l;
    while (v.length > 32 && v[0] === 0) v = v.subarray(1);
    const o = new Uint8Array(32);
    o.set(v, 32 - v.length);
    return o;
  }
  const r = part();
  const s = part();
  return concatBytes(r, s);
}

async function verifyPasskey(alg, jwk, sig, data) {
  const k = await importPasskey(alg, jwk);
  if (alg === -7) return crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, k, derToRaw(sig), data);
  return crypto.subtle.verify('RSASSA-PKCS1-v1_5', k, sig, data);
}

// clientDataJSON must name the ceremony, carry our challenge and come from this site.
function checkClientData(bytes, type, challenge, origin) {
  let c;
  try {
    c = JSON.parse(dec.decode(bytes));
  } catch (e) {
    return 'bad client data';
  }
  if (c.type !== type) return 'wrong ceremony';
  if (c.challenge !== challenge) return 'challenge mismatch';
  if (c.origin !== origin) return 'wrong origin';
  return '';
}

// User presence (0x01) and user verification (0x04: Face ID, fingerprint or device PIN).
async function checkAuthData(ad, rpId) {
  if (!sameBytes(ad.rpIdHash, await sha256(rpId))) return 'wrong site';
  if (!(ad.flags & 0x01)) return 'no user presence';
  if (!(ad.flags & 0x04)) return 'no user verification';
  return '';
}

// ===== 30-admin.js =====
// — The panel (/admin/): people, passkeys, projects and their photos —
// Sessions: an HttpOnly cookie (Path=/api/adm) signed with a key derived from TOKEN_SECRET.
// Every change also needs the header x-lu-admin: 1 (with SameSite=Strict: no cross-site writes).

const ADM_COOKIE = 'lu_adm';
const ADM_DAYS = 30;
const INVITE_DAYS = 7;
const CHALLENGE_MS = 5 * 60e3;
const ADM_FAILS = 20;
const PHOTO_MAX = 6 * 1024 * 1024;
const THUMB_MAX = 1024 * 1024;
const JSON_MAX = 64 * 1024;
const TYPES = ['kitchen', 'bathroom', 'adu', 'garage', 'addition', 'backyard', 'whole-home', 'other'];
const ROLES = ['owner', 'editor'];
const PROJECT_FIELDS = ['status', 'type', 'title', 'address', 'street', 'city', 'lat', 'lng', 'year', 'text', 'photos', 'cover'];

let admKey = null;
let admKeyFor = '';
async function admHmac(env) {
  if (!admKey || admKeyFor !== env.TOKEN_SECRET) {
    admKey = await crypto.subtle.importKey('raw', enc.encode(env.TOKEN_SECRET + '|panel'), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
    admKeyFor = env.TOKEN_SECRET;
  }
  return admKey;
}

let admReady = false;
async function admInit(env) {
  if (admReady) return;
  await env.DB.batch([
    env.DB.prepare('CREATE TABLE IF NOT EXISTS adm_users (id TEXT PRIMARY KEY, name TEXT NOT NULL, email TEXT, role TEXT NOT NULL, created_at TEXT NOT NULL)'),
    env.DB.prepare(
      'CREATE TABLE IF NOT EXISTS adm_creds (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, alg INTEGER NOT NULL, jwk TEXT NOT NULL, counter INTEGER NOT NULL DEFAULT 0, device TEXT, created_at TEXT NOT NULL, used_at TEXT)',
    ),
    env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_adm_creds_user ON adm_creds(user_id)'),
    env.DB.prepare(
      'CREATE TABLE IF NOT EXISTS adm_invites (hash TEXT PRIMARY KEY, name TEXT NOT NULL, email TEXT, role TEXT NOT NULL, user_id TEXT, created_by TEXT, created_at TEXT NOT NULL, expires_at INTEGER NOT NULL, used_at TEXT)',
    ),
    env.DB.prepare('CREATE TABLE IF NOT EXISTS adm_challenges (id TEXT PRIMARY KEY, challenge TEXT NOT NULL, kind TEXT NOT NULL, ref TEXT, expires_at INTEGER NOT NULL)'),
    env.DB.prepare(
      "CREATE TABLE IF NOT EXISTS projects (id TEXT PRIMARY KEY, status TEXT NOT NULL DEFAULT 'draft', type TEXT, title TEXT, address TEXT, street TEXT, city TEXT, lat REAL, lng REAL, year INTEGER, text TEXT, photos TEXT NOT NULL DEFAULT '[]', cover TEXT, created_by TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, published_at TEXT)",
    ),
    env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_projects_status ON projects(status)'),
    env.DB.prepare(
      'CREATE TABLE IF NOT EXISTS photos (id TEXT PRIMARY KEY, project_id TEXT, w INTEGER, h INTEGER, bytes INTEGER, mime TEXT, lat REAL, lng REAL, taken_at TEXT, created_at TEXT NOT NULL)',
    ),
    env.DB.prepare('CREATE TABLE IF NOT EXISTS auth_attempts (ip TEXT NOT NULL, at INTEGER NOT NULL)'),
  ]);
  admReady = true;
}

// — Sessions —
async function admToken(env, uid) {
  const body = toB64u(enc.encode(JSON.stringify({ u: uid, e: Date.now() + ADM_DAYS * DAY })));
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', await admHmac(env), enc.encode(body)));
  return body + '.' + toB64u(sig);
}
function admCookie(value, maxAge) {
  return ADM_COOKIE + '=' + value + '; Path=/api/adm; HttpOnly; Secure; SameSite=Strict; Max-Age=' + maxAge;
}
function readCookie(req, name) {
  const all = req.headers.get('cookie') || '';
  const parts = all.split(/;\s*/);
  for (let i = 0; i < parts.length; i++) {
    const eq = parts[i].indexOf('=');
    if (eq > 0 && parts[i].slice(0, eq) === name) return parts[i].slice(eq + 1);
  }
  return '';
}
async function admUser(env, req) {
  const token = readCookie(req, ADM_COOKIE);
  const parts = token.split('.');
  if (parts.length !== 2 || !parts[0] || !parts[1]) return null;
  try {
    const ok = await crypto.subtle.verify('HMAC', await admHmac(env), fromB64u(parts[1]), enc.encode(parts[0]));
    if (!ok) return null;
    const p = JSON.parse(dec.decode(fromB64u(parts[0])));
    if (!(p.e > Date.now())) return null;
    return await env.DB.prepare('SELECT id, name, email, role FROM adm_users WHERE id = ?').bind(String(p.u)).first();
  } catch (e) {
    return null;
  }
}
async function signedIn(env, user, body, status) {
  return json(body, status || 200, { 'set-cookie': admCookie(await admToken(env, user.id), ADM_DAYS * 86400) });
}

async function tooMany(env, ip) {
  const row = await env.DB.prepare('SELECT COUNT(*) AS n FROM auth_attempts WHERE ip = ? AND at > ?').bind('adm:' + ip, Date.now() - FAIL_WINDOW).first();
  return (row ? row.n : 0) >= ADM_FAILS;
}
async function failed(env, ip) {
  const now = Date.now();
  await env.DB.batch([
    env.DB.prepare('INSERT INTO auth_attempts (ip, at) VALUES (?, ?)').bind('adm:' + ip, now),
    env.DB.prepare('DELETE FROM auth_attempts WHERE at < ?').bind(now - DAY),
  ]);
}

async function inviteFor(env, token) {
  const t = clean(token, 100);
  if (t.length < 20) return null;
  const h = hex(await sha256(t));
  const inv = await env.DB.prepare('SELECT * FROM adm_invites WHERE hash = ?').bind(h).first();
  if (!inv || inv.used_at || inv.expires_at < Date.now()) return null;
  return inv;
}

async function newChallenge(env, kind, ref) {
  const id = crypto.randomUUID();
  const challenge = toB64u(randomBytes(32));
  const now = Date.now();
  await env.DB.batch([
    env.DB.prepare('DELETE FROM adm_challenges WHERE expires_at < ?').bind(now),
    env.DB.prepare('INSERT INTO adm_challenges (id, challenge, kind, ref, expires_at) VALUES (?, ?, ?, ?, ?)').bind(id, challenge, kind, ref || null, now + CHALLENGE_MS),
  ]);
  return { id: id, challenge: challenge };
}
async function takeChallenge(env, id, kind) {
  const row = await env.DB.prepare('SELECT * FROM adm_challenges WHERE id = ?').bind(clean(id, 64)).first();
  if (!row) return null;
  await env.DB.prepare('DELETE FROM adm_challenges WHERE id = ?').bind(row.id).run();
  if (row.kind !== kind || row.expires_at < Date.now()) return null;
  return row;
}

// — Projects —
const num = function (v) {
  return v == null || v === '' || !Number.isFinite(+v) ? null : +v;
};
function projectFields(b) {
  const out = {};
  if ('status' in b) out.status = b.status === 'published' ? 'published' : 'draft';
  if ('type' in b) out.type = TYPES.indexOf(b.type) >= 0 ? b.type : 'other';
  if ('title' in b) out.title = clean(b.title, 80) || null;
  if ('address' in b) out.address = clean(b.address, 160) || null;
  if ('street' in b) out.street = clean(b.street, 80) || null;
  if ('city' in b) out.city = clean(b.city, 60) || null;
  if ('lat' in b) {
    const v = num(b.lat);
    out.lat = v != null && v >= -90 && v <= 90 ? v : null;
  }
  if ('lng' in b) {
    const v = num(b.lng);
    out.lng = v != null && v >= -180 && v <= 180 ? v : null;
  }
  if ('year' in b) {
    const y = num(b.year);
    out.year = y != null && y >= 1990 && y <= 2100 ? Math.round(y) : null;
  }
  if ('text' in b) out.text = clean(b.text, 700) || null;
  if ('photos' in b) {
    const ids = Array.isArray(b.photos) ? b.photos : [];
    out.photos = JSON.stringify(
      ids
        .map(function (x) {
          return clean(x, 40);
        })
        .filter(function (x) {
          return /^[0-9a-f-]{36}$/.test(x);
        })
        .slice(0, 12),
    );
  }
  if ('cover' in b) out.cover = /^[0-9a-f-]{36}$/.test(String(b.cover || '')) ? b.cover : null;
  return out;
}

// The public point: about 60-180 m from the real one, the same every time for a project, so the
// map shows the neighborhood and never the house.
async function fuzz(id, lat, lng) {
  const h = await sha256('lu-project|' + id);
  const angle = ((h[0] * 256 + h[1]) / 65536) * 2 * Math.PI;
  const d = 60 + (h[2] / 255) * 120;
  const dLat = (d * Math.cos(angle)) / 111320;
  const dLng = (d * Math.sin(angle)) / (111320 * Math.cos((lat * Math.PI) / 180));
  return [Math.round((lat + dLat) * 1e5) / 1e5, Math.round((lng + dLng) * 1e5) / 1e5];
}

async function photoRows(env, ids) {
  if (!ids.length) return {};
  const marks = ids
    .map(function () {
      return '?';
    })
    .join(',');
  const st = env.DB.prepare('SELECT id, w, h FROM photos WHERE id IN (' + marks + ')');
  const res = await st.bind.apply(st, ids).all();
  const map = {};
  (res.results || []).forEach(function (r) {
    map[r.id] = { id: r.id, w: r.w, h: r.h };
  });
  return map;
}

async function publicProjects(env) {
  const res = await env.DB.prepare("SELECT * FROM projects WHERE status = 'published' AND lat IS NOT NULL AND lng IS NOT NULL ORDER BY COALESCE(year, 0) DESC, published_at DESC").all();
  const rows = res.results || [];
  const ids = [];
  rows.forEach(function (r) {
    JSON.parse(r.photos || '[]').forEach(function (p) {
      ids.push(p);
    });
  });
  const photos = await photoRows(env, ids);
  const out = [];
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    const at = await fuzz(r.id, r.lat, r.lng);
    const list = JSON.parse(r.photos || '[]')
      .map(function (p) {
        return photos[p];
      })
      .filter(Boolean);
    out.push({ id: r.id, type: r.type, title: r.title, street: r.street, city: r.city, year: r.year, text: r.text, lat: at[0], lng: at[1], photos: list, cover: r.cover });
  }
  return out;
}

async function deleteProjectPhotos(env, ids) {
  for (let i = 0; i < ids.length; i++) {
    await env.PHOTOS.delete('p:' + ids[i]);
    await env.PHOTOS.delete('t:' + ids[i]);
    await env.DB.prepare('DELETE FROM photos WHERE id = ?').bind(ids[i]).run();
  }
}

// — Address search and naming a point (OpenStreetMap data through Photon; low volume, the
//   panel's own use) —
const GEO_UA = 'LevelUpPanel/1.0 (+https://levelup.kikkey.com)';
function geoPlace(f) {
  const p = f.properties || {};
  const c = (f.geometry && f.geometry.coordinates) || [];
  const street = p.street || (p.type === 'street' ? p.name : '') || '';
  // (in Los Angeles the neighborhood says more than the city: Encino, not Los Angeles)
  const city = p.district || p.city || p.locality || p.county || '';
  const line = [p.housenumber ? p.housenumber + ' ' + street : street || p.name || '', city, p.state].filter(Boolean).join(', ');
  return { label: line, street: street, house: p.housenumber || '', city: city, lat: c[1], lng: c[0] };
}
async function geo(url) {
  const r = await fetch(url, { headers: { 'user-agent': GEO_UA, accept: 'application/json' } });
  if (!r.ok) throw new Error('geo ' + r.status);
  const d = await r.json();
  return (d.features || []).map(geoPlace);
}

async function adminApi(req, env, url, path, method) {
  if (!env.TOKEN_SECRET) return json({ error: 'Panel not configured' }, 503);
  await admInit(env);
  const origin = url.origin;
  const rpId = url.hostname;
  const ip = req.headers.get('cf-connecting-ip') || 'unknown';

  // — Public: published projects and photos —
  if (path === '/api/projects' && method === 'GET') {
    return json({ projects: await publicProjects(env) }, 200, { 'cache-control': 'public, max-age=60' });
  }
  const ph = path.match(/^\/api\/photo\/([0-9a-f-]{36})(\/t)?$/);
  if (ph && method === 'GET') {
    if (!env.PHOTOS) return json({ error: 'Not found' }, 404);
    const r = await env.PHOTOS.getWithMetadata((ph[2] ? 't:' : 'p:') + ph[1], { type: 'stream' });
    if (!r || !r.value) return json({ error: 'Not found' }, 404);
    return new Response(r.value, {
      headers: {
        'content-type': (r.metadata && r.metadata.mime) || 'image/jpeg',
        'cache-control': 'public, max-age=31536000, immutable',
        'x-content-type-options': 'nosniff',
      },
    });
  }

  if (!path.startsWith('/api/adm/')) return json({ error: 'Not found' }, 404);
  const write = method !== 'GET' && method !== 'HEAD';
  if (write && req.headers.get('x-lu-admin') !== '1') return json({ error: 'Forbidden' }, 403);

  // photos are binary (multipart); everything else is a small JSON body
  let b = {};
  if (write && path !== '/api/adm/photos') {
    if (+(req.headers.get('content-length') || 0) > JSON_MAX) return json({ error: 'Request too large' }, 413);
    const raw = await req.text();
    if (raw.length > JSON_MAX) return json({ error: 'Request too large' }, 413);
    b = parse(raw);
  }

  // — Invites, sign-up and sign-in (no session needed) —
  if (path === '/api/adm/invite' && method === 'POST') {
    const inv = await inviteFor(env, b.token);
    if (!inv) return json({ error: 'This invite link has expired or was already used. Ask for a new one.' }, 404);
    return json({ name: inv.name, email: inv.email, role: inv.role, device: !!inv.user_id });
  }

  if (path === '/api/adm/register/start' && method === 'POST') {
    const inv = await inviteFor(env, b.token);
    if (!inv) return json({ error: 'This invite link has expired or was already used. Ask for a new one.' }, 404);
    const uid = inv.user_id || crypto.randomUUID();
    const ch = await newChallenge(env, 'register', JSON.stringify({ invite: inv.hash, uid: uid }));
    const others = await env.DB.prepare('SELECT id FROM adm_creds WHERE user_id = ?').bind(uid).all();
    return json({
      challengeId: ch.id,
      publicKey: {
        challenge: ch.challenge,
        rp: { id: rpId, name: 'Level Up Contractor' },
        user: { id: toB64u(enc.encode(uid)), name: inv.email || inv.name, displayName: inv.name },
        pubKeyCredParams: [
          { type: 'public-key', alg: -7 },
          { type: 'public-key', alg: -257 },
        ],
        authenticatorSelection: { residentKey: 'required', requireResidentKey: true, userVerification: 'required' },
        attestation: 'none',
        timeout: 120000,
        excludeCredentials: (others.results || []).map(function (c) {
          return { type: 'public-key', id: c.id };
        }),
      },
    });
  }

  if (path === '/api/adm/register/finish' && method === 'POST') {
    if (await tooMany(env, ip)) return json({ error: 'Too many attempts. Try again in 15 minutes.' }, 429);
    const ch = await takeChallenge(env, b.challengeId, 'register');
    if (!ch) return json({ error: 'This sign-up took too long. Please try again.' }, 400);
    const ref = parse(ch.ref);
    const inv = await env.DB.prepare('SELECT * FROM adm_invites WHERE hash = ?').bind(String(ref.invite || '')).first();
    if (!inv || inv.used_at || inv.expires_at < Date.now()) return json({ error: 'This invite link has expired or was already used.' }, 404);
    const cred = b.credential || {};
    const resp = cred.response || {};
    try {
      const cdj = fromB64u(resp.clientDataJSON || '');
      const bad = checkClientData(cdj, 'webauthn.create', ch.challenge, origin);
      if (bad) throw new Error(bad);
      const att = cborDecode(fromB64u(resp.attestationObject || '')).value;
      const ad = parseAuthData(att.get('authData'));
      const bad2 = await checkAuthData(ad, rpId);
      if (bad2) throw new Error(bad2);
      if (!ad.credId || !ad.cose) throw new Error('no passkey in the response');
      const credId = toB64u(ad.credId);
      if (credId !== clean(cred.rawId || cred.id, 1400)) throw new Error('passkey id mismatch');
      const key = coseToJwk(ad.cose);
      await importPasskey(key.alg, key.jwk);
      const now = isoNow();
      const uid = String(ref.uid);
      const ops = [];
      const exists = await env.DB.prepare('SELECT id FROM adm_users WHERE id = ?').bind(uid).first();
      if (!exists) ops.push(env.DB.prepare('INSERT INTO adm_users (id, name, email, role, created_at) VALUES (?, ?, ?, ?, ?)').bind(uid, inv.name, inv.email, inv.role, now));
      ops.push(
        env.DB.prepare('INSERT INTO adm_creds (id, user_id, alg, jwk, counter, device, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)').bind(
          credId,
          uid,
          key.alg,
          JSON.stringify(key.jwk),
          ad.counter,
          clean(b.device, 60) || null,
          now,
        ),
      );
      ops.push(env.DB.prepare('UPDATE adm_invites SET used_at = ? WHERE hash = ?').bind(now, inv.hash));
      await env.DB.batch(ops);
      const user = await env.DB.prepare('SELECT id, name, email, role FROM adm_users WHERE id = ?').bind(uid).first();
      return signedIn(env, user, { user: user }, 201);
    } catch (e) {
      await failed(env, ip);
      return json({ error: 'Could not save this passkey (' + (e && e.message ? e.message : 'error') + '). Please try again.' }, 400);
    }
  }

  if (path === '/api/adm/login/start' && method === 'POST') {
    const ch = await newChallenge(env, 'login', null);
    return json({ challengeId: ch.id, publicKey: { challenge: ch.challenge, rpId: rpId, userVerification: 'required', timeout: 120000, allowCredentials: [] } });
  }

  if (path === '/api/adm/login/finish' && method === 'POST') {
    if (await tooMany(env, ip)) return json({ error: 'Too many attempts. Try again in 15 minutes.' }, 429);
    const ch = await takeChallenge(env, b.challengeId, 'login');
    if (!ch) return json({ error: 'Sign-in took too long. Please try again.' }, 400);
    const cred = b.credential || {};
    const resp = cred.response || {};
    const row = await env.DB.prepare('SELECT * FROM adm_creds WHERE id = ?').bind(clean(cred.rawId || cred.id, 1400)).first();
    if (!row) {
      await failed(env, ip);
      return json({ error: 'This passkey is not registered here. Use your invite link first.' }, 401);
    }
    try {
      const cdj = fromB64u(resp.clientDataJSON || '');
      const bad = checkClientData(cdj, 'webauthn.get', ch.challenge, origin);
      if (bad) throw new Error(bad);
      const adBytes = fromB64u(resp.authenticatorData || '');
      const ad = parseAuthData(adBytes);
      const bad2 = await checkAuthData(ad, rpId);
      if (bad2) throw new Error(bad2);
      const data = concatBytes(adBytes, await sha256(cdj));
      const ok = await verifyPasskey(row.alg, JSON.parse(row.jwk), fromB64u(resp.signature || ''), data);
      if (!ok) throw new Error('signature');
      // (many authenticators always report 0; a counter that goes backwards means a copied key)
      if (ad.counter !== 0 && ad.counter <= row.counter) throw new Error('counter');
      await env.DB.prepare('UPDATE adm_creds SET counter = ?, used_at = ? WHERE id = ?').bind(ad.counter, isoNow(), row.id).run();
      const user = await env.DB.prepare('SELECT id, name, email, role FROM adm_users WHERE id = ?').bind(row.user_id).first();
      if (!user) throw new Error('no user');
      return signedIn(env, user, { user: user });
    } catch (e) {
      await failed(env, ip);
      return json({ error: 'Sign-in did not go through. Please try again.' }, 401);
    }
  }

  if (path === '/api/adm/logout' && method === 'POST') return json({ ok: true }, 200, { 'set-cookie': admCookie('', 0) });

  // — Everything below needs a session —
  const me = await admUser(env, req);
  if (!me) return json({ error: 'Signed out' }, 401);
  const owner = me.role === 'owner';

  if (path === '/api/adm/me' && method === 'GET') return json({ user: me });

  // — Team (owners) —
  if (path === '/api/adm/team' && method === 'GET') {
    const users = await env.DB.prepare('SELECT u.id, u.name, u.email, u.role, u.created_at, COUNT(c.id) AS devices, MAX(c.used_at) AS last_seen FROM adm_users u LEFT JOIN adm_creds c ON c.user_id = u.id GROUP BY u.id ORDER BY u.created_at').all();
    const invites = owner
      ? await env.DB.prepare('SELECT hash, name, email, role, user_id, created_at, expires_at FROM adm_invites WHERE used_at IS NULL AND expires_at > ? ORDER BY created_at DESC').bind(Date.now()).all()
      : { results: [] };
    return json({ users: users.results || [], invites: invites.results || [], me: me });
  }
  if (path === '/api/adm/invites' && method === 'POST') {
    // an owner invites a person; anyone may invite their own new device
    const device = !!b.device;
    if (!device && !owner) return json({ error: 'Only an owner can invite people' }, 403);
    const name = device ? me.name : clean(b.name, 60);
    if (!name) return json({ error: 'Add a name' }, 400);
    const role = device ? me.role : ROLES.indexOf(b.role) >= 0 ? b.role : 'editor';
    const token = toB64u(randomBytes(24));
    const now = Date.now();
    await env.DB.prepare('INSERT INTO adm_invites (hash, name, email, role, user_id, created_by, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
      .bind(hex(await sha256(token)), name, device ? me.email : clean(b.email, 120) || null, role, device ? me.id : null, me.id, isoNow(), now + INVITE_DAYS * DAY)
      .run();
    return json({ link: origin + '/admin/#invite=' + token, expires: now + INVITE_DAYS * DAY, name: name }, 201);
  }
  const invDel = path.match(/^\/api\/adm\/invites\/([0-9a-f]{64})$/);
  if (invDel && method === 'DELETE') {
    if (!owner) return json({ error: 'Only an owner can do that' }, 403);
    await env.DB.prepare('DELETE FROM adm_invites WHERE hash = ? AND used_at IS NULL').bind(invDel[1]).run();
    return json({ ok: true });
  }
  const userDel = path.match(/^\/api\/adm\/users\/([0-9a-f-]{36})$/);
  if (userDel && method === 'DELETE') {
    if (!owner) return json({ error: 'Only an owner can do that' }, 403);
    if (userDel[1] === me.id) return json({ error: 'You cannot remove yourself' }, 400);
    await env.DB.batch([env.DB.prepare('DELETE FROM adm_creds WHERE user_id = ?').bind(userDel[1]), env.DB.prepare('DELETE FROM adm_users WHERE id = ?').bind(userDel[1])]);
    return json({ ok: true });
  }

  // — Projects —
  if (path === '/api/adm/projects' && method === 'GET') {
    const res = await env.DB.prepare('SELECT * FROM projects ORDER BY updated_at DESC').all();
    const rows = res.results || [];
    const ids = [];
    rows.forEach(function (r) {
      JSON.parse(r.photos || '[]').forEach(function (p) {
        ids.push(p);
      });
    });
    const photos = await photoRows(env, ids);
    return json({
      projects: rows.map(function (r) {
        return Object.assign({}, r, {
          photos: JSON.parse(r.photos || '[]')
            .map(function (p) {
              return photos[p];
            })
            .filter(Boolean),
        });
      }),
      types: TYPES,
    });
  }
  if (path === '/api/adm/projects' && method === 'POST') {
    const f = projectFields(b);
    const id = crypto.randomUUID();
    const now = isoNow();
    await env.DB.prepare('INSERT INTO projects (id, status, created_by, created_at, updated_at) VALUES (?, ?, ?, ?, ?)').bind(id, 'draft', me.id, now, now).run();
    if (Object.keys(f).length) await updateProject(env, id, f);
    return json({ id: id }, 201);
  }
  const pm = path.match(/^\/api\/adm\/projects\/([0-9a-f-]{36})$/);
  if (pm && method === 'PATCH') {
    const cur = await env.DB.prepare('SELECT * FROM projects WHERE id = ?').bind(pm[1]).first();
    if (!cur) return json({ error: 'Not found' }, 404);
    const f = projectFields(b);
    if (f.status === 'published') {
      const lat = 'lat' in f ? f.lat : cur.lat;
      const lng = 'lng' in f ? f.lng : cur.lng;
      if (lat == null || lng == null) return json({ error: 'Place the project on the map before publishing' }, 400);
      if (cur.status !== 'published') f.published_at = isoNow();
    }
    await updateProject(env, pm[1], f);
    return json({ ok: true });
  }
  if (pm && method === 'DELETE') {
    const cur = await env.DB.prepare('SELECT photos FROM projects WHERE id = ?').bind(pm[1]).first();
    if (!cur) return json({ error: 'Not found' }, 404);
    await deleteProjectPhotos(env, JSON.parse(cur.photos || '[]'));
    await env.DB.prepare('DELETE FROM projects WHERE id = ?').bind(pm[1]).run();
    return json({ ok: true });
  }

  // — Photos: the panel sends a resized full image and a thumbnail (multipart) —
  if (path === '/api/adm/photos' && method === 'POST') {
    if (!env.PHOTOS) return json({ error: 'Photo storage is not set up' }, 503);
    if (+(req.headers.get('content-length') || 0) > PHOTO_MAX + THUMB_MAX + 65536) return json({ error: 'Photo too large' }, 413);
    let form;
    try {
      form = await req.formData();
    } catch (e) {
      return json({ error: 'Bad upload' }, 400);
    }
    const full = form.get('full');
    const thumb = form.get('thumb');
    if (!full || typeof full === 'string' || !thumb || typeof thumb === 'string') return json({ error: 'Bad upload' }, 400);
    const mime = /^image\/(jpeg|webp)$/.test(full.type) ? full.type : '';
    if (!mime || full.size > PHOTO_MAX || thumb.size > THUMB_MAX) return json({ error: 'Use a JPEG photo up to 6 MB' }, 400);
    const id = crypto.randomUUID();
    await env.PHOTOS.put('p:' + id, await full.arrayBuffer(), { metadata: { mime: mime } });
    await env.PHOTOS.put('t:' + id, await thumb.arrayBuffer(), { metadata: { mime: /^image\/(jpeg|webp)$/.test(thumb.type) ? thumb.type : mime } });
    const lat = num(form.get('lat'));
    const lng = num(form.get('lng'));
    await env.DB.prepare('INSERT INTO photos (id, project_id, w, h, bytes, mime, lat, lng, taken_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .bind(
        id,
        clean(form.get('project'), 40) || null,
        Math.round(num(form.get('w')) || 0),
        Math.round(num(form.get('h')) || 0),
        full.size,
        mime,
        lat,
        lng,
        clean(form.get('taken'), 40) || null,
        isoNow(),
      )
      .run();
    return json({ id: id }, 201);
  }
  const phd = path.match(/^\/api\/adm\/photos\/([0-9a-f-]{36})$/);
  if (phd && method === 'DELETE') {
    await deleteProjectPhotos(env, [phd[1]]);
    return json({ ok: true });
  }

  // — Address search / naming a point —
  if (path === '/api/adm/geo/search' && method === 'GET') {
    const q = clean(url.searchParams.get('q'), 120);
    if (q.length < 3) return json({ places: [] });
    try {
      const places = await geo('https://photon.komoot.io/api/?limit=6&lang=en&lat=34.2&lon=-118.5&q=' + encodeURIComponent(q));
      return json({ places: places });
    } catch (e) {
      return json({ error: 'Address search is not answering right now. Place the point by tapping the map.' }, 502);
    }
  }
  if (path === '/api/adm/geo/reverse' && method === 'GET') {
    const lat = num(url.searchParams.get('lat'));
    const lng = num(url.searchParams.get('lng'));
    if (lat == null || lng == null) return json({ error: 'Bad point' }, 400);
    try {
      const places = await geo('https://photon.komoot.io/reverse?lang=en&lat=' + lat + '&lon=' + lng);
      return json({ place: places[0] || null });
    } catch (e) {
      return json({ place: null });
    }
  }

  return json({ error: 'Not found' }, 404);
}

async function updateProject(env, id, f) {
  const keys = Object.keys(f).filter(function (k) {
    return PROJECT_FIELDS.indexOf(k) >= 0 || k === 'published_at';
  });
  if (!keys.length) return;
  const sets = keys
    .map(function (k) {
      return k + ' = ?';
    })
    .join(', ');
  const vals = keys.map(function (k) {
    return f[k];
  });
  vals.push(isoNow(), id);
  const st = env.DB.prepare('UPDATE projects SET ' + sets + ', updated_at = ? WHERE id = ?');
  await st.bind.apply(st, vals).run();
}

// ===== 40-lead.js =====
// ===== 40-lead.js =====
// Website leads: POST /api/lead. Every form on the site (the contact band, /contact-us/, the ADU
// studio and the homepage configurator) sends here. A lead is kept twice, so it is never lost:
// a copy in D1 first, then a new record in Ray's Zoho CRM (Leads, Lead Source "Website").
// The answer is ok when either copy was made; the form shows its thank-you only then.
//
// Secrets on the Pages project (never in the repo):
//   ZOHO_CLIENT_ID, ZOHO_CLIENT_SECRET, ZOHO_REFRESH_TOKEN  (scope ZohoCRM.modules.leads.CREATE)
//   ZOHO_ACCOUNTS (optional, default https://accounts.zoho.com)
//   ZOHO_API      (optional, default https://www.zohoapis.com)

const LEAD_MAX_BODY = 24576;
const LEAD_HITS = 6; // per address per window
const LEAD_WINDOW = 10 * 60e3;
const LEAD_TEXT = { name: 120, phone: 40, email: 160, zip: 10, form: 60, page: 300, project: 300, message: 4000, design: 4000, link: 1000, sms_consent: 10 };

let leadReady = false;
async function leadInit(env) {
  if (leadReady) return;
  await env.DB.batch([
    env.DB.prepare(
      'CREATE TABLE IF NOT EXISTS leads (id TEXT PRIMARY KEY, created_at TEXT NOT NULL, form TEXT, page TEXT, name TEXT, phone TEXT, email TEXT, zip TEXT, payload TEXT NOT NULL, zoho_id TEXT, zoho_error TEXT)'
    ),
    env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_leads_created ON leads(created_at)'),
    env.DB.prepare('CREATE TABLE IF NOT EXISTS lead_hits (who TEXT NOT NULL, at INTEGER NOT NULL)'),
    env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_lead_hits ON lead_hits(who, at)'),
  ]);
  leadReady = true;
}

/** The fields a form may send, trimmed and capped. Unknown keys are dropped. */
function leadFields(b) {
  const name = clean(b.name, LEAD_TEXT.name);
  const first = clean(b.first_name, LEAD_TEXT.name);
  const last = clean(b.last_name, LEAD_TEXT.name);
  return {
    first: first || name.split(/\s+/)[0] || '',
    last: last || (first ? '' : name.split(/\s+/).slice(1).join(' ')),
    phone: clean(b.phone, LEAD_TEXT.phone),
    email: clean(b.email, LEAD_TEXT.email),
    zip: clean(b.zip, LEAD_TEXT.zip),
    form: clean(b.form, LEAD_TEXT.form),
    page: clean(b.page, LEAD_TEXT.page),
    project: clean(b.project, LEAD_TEXT.project),
    message: clean(b.message, LEAD_TEXT.message),
    design: clean(b.design, LEAD_TEXT.design),
    link: clean(b.link, LEAD_TEXT.link),
    sms: clean(b.sms_consent, LEAD_TEXT.sms_consent) === 'yes',
  };
}

/** Why a lead cannot be taken, or '' when it can. */
function leadProblem(f) {
  if (!f.first && !f.last) return 'Please enter your name.';
  const digits = f.phone.replace(/\D/g, '');
  if (!digits && !f.email) return 'Please enter a phone number or an email.';
  if (digits && (digits.length < 10 || digits.length > 15)) return 'Please check the phone number.';
  if (f.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email)) return 'Please check the email.';
  return '';
}

/** Everything the CRM record's Description carries: the message, then the facts, one per line. */
function leadDescription(f) {
  const facts = [];
  if (f.project) facts.push('Project: ' + f.project);
  if (f.zip) facts.push('ZIP: ' + f.zip);
  if (f.sms) facts.push('SMS consent: yes');
  const blocks = [f.message, facts.join('\n'), f.design, f.link ? 'Design link: ' + f.link : ''];
  blocks.push('Form: ' + (f.form || 'website') + (f.page ? ' (' + f.page + ')' : ''));
  return blocks.filter(Boolean).join('\n\n');
}

/** The Zoho Leads record. Last Name is required there, so a one-word name goes into it. */
function zohoRecord(f, minimal) {
  const r = { Last_Name: f.last || f.first, Lead_Source: 'Website', Description: leadDescription(f) };
  if (f.last && f.first) r.First_Name = f.first;
  if (f.phone) r.Phone = f.phone;
  if (f.email) r.Email = f.email;
  if (f.zip && !minimal) r.Zip_Code = f.zip;
  return r;
}

let zohoToken = '';
let zohoTokenExp = 0;
async function zohoAccess(env, fresh) {
  if (!fresh && zohoToken && Date.now() < zohoTokenExp) return zohoToken;
  const body = new URLSearchParams({
    grant_type: 'refresh_token',
    client_id: env.ZOHO_CLIENT_ID,
    client_secret: env.ZOHO_CLIENT_SECRET,
    refresh_token: env.ZOHO_REFRESH_TOKEN,
  });
  const res = await fetch((env.ZOHO_ACCOUNTS || 'https://accounts.zoho.com') + '/oauth/v2/token', { method: 'POST', body: body });
  const j = parse(await res.text());
  if (!j.access_token) throw new Error('zoho token: ' + (j.error || res.status));
  zohoToken = j.access_token;
  zohoTokenExp = Date.now() + Math.max(60, (+j.expires_in || 3600) - 300) * 1000;
  return zohoToken;
}

async function zohoPost(env, record) {
  const token = await zohoAccess(env, false);
  const send = function (t) {
    return fetch((env.ZOHO_API || 'https://www.zohoapis.com') + '/crm/v8/Leads', {
      method: 'POST',
      headers: { authorization: 'Zoho-oauthtoken ' + t, 'content-type': 'application/json' },
      body: JSON.stringify({ data: [record] }),
    });
  };
  let res = await send(token);
  if (res.status === 401) res = await send(await zohoAccess(env, true));
  const j = parse(await res.text());
  const row = j.data && j.data[0];
  if (row && row.status === 'success' && row.details && row.details.id) return { id: String(row.details.id) };
  return { error: ((row && row.code) || j.code || 'HTTP ' + res.status) + (row && row.details && row.details.api_name ? ' ' + row.details.api_name : '') };
}

/** Sends the lead to Zoho. A field Zoho refuses (say, an odd ZIP) is not worth losing the lead
 *  over: the record is sent again with only the core fields, the rest stays in Description. */
async function zohoLead(env, f) {
  if (!env.ZOHO_CLIENT_ID || !env.ZOHO_CLIENT_SECRET || !env.ZOHO_REFRESH_TOKEN) return { error: 'not configured' };
  try {
    const first = await zohoPost(env, zohoRecord(f, false));
    if (first.id || !/INVALID_DATA/.test(first.error)) return first;
    return await zohoPost(env, zohoRecord(f, true));
  } catch (err) {
    return { error: String((err && err.message) || err).slice(0, 200) };
  }
}

async function leadApi(req, env) {
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405, { allow: 'POST' });
  // only this site's own pages send leads
  const origin = req.headers.get('origin');
  if (origin && origin !== new URL(req.url).origin) return json({ error: 'Forbidden' }, 403);
  if (+(req.headers.get('content-length') || 0) > LEAD_MAX_BODY) return json({ error: 'Request too large' }, 413);
  const raw = await req.text();
  if (raw.length > LEAD_MAX_BODY) return json({ error: 'Request too large' }, 413);
  const b = parse(raw);
  // a field people never see: only a bot fills it in (answered as if taken)
  if (clean(b.website, 200)) return json({ ok: true });
  const f = leadFields(b);
  const problem = leadProblem(f);
  if (problem) return json({ error: problem }, 400);

  await leadInit(env);
  const now = Date.now();
  const who = hex(await sha256(enc.encode('lead|' + (req.headers.get('cf-connecting-ip') || 'unknown')))).slice(0, 32);
  const hits = await env.DB.prepare('SELECT COUNT(*) AS n FROM lead_hits WHERE who = ? AND at > ?').bind(who, now - LEAD_WINDOW).first();
  if (hits && hits.n >= LEAD_HITS) return json({ error: 'Too many requests. Please call us instead.' }, 429);

  const id = hex(randomBytes(12));
  let stored = false;
  try {
    await env.DB.batch([
      env.DB.prepare('INSERT INTO lead_hits (who, at) VALUES (?, ?)').bind(who, now),
      env.DB.prepare('DELETE FROM lead_hits WHERE at < ?').bind(now - DAY),
      env.DB.prepare('INSERT INTO leads (id, created_at, form, page, name, phone, email, zip, payload) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)').bind(
        id, isoNow(), f.form, f.page, (f.first + ' ' + f.last).trim(), f.phone, f.email, f.zip, JSON.stringify(f)
      ),
    ]);
    stored = true;
  } catch (err) {
    console.error('lead store', err && err.stack ? err.stack : err);
  }

  const z = await zohoLead(env, f);
  if (z.error) console.error('lead zoho', z.error);
  if (stored) {
    await env.DB.prepare('UPDATE leads SET zoho_id = ?, zoho_error = ? WHERE id = ?').bind(z.id || null, z.error || null, id).run().catch(function () {});
  }
  if (!stored && !z.id) return json({ error: 'Could not send. Please call us.' }, 502);
  return json({ ok: true });
}

// ===== 90-entry.js =====
// — Routing —
const PANEL = /^\/api\/(adm\/|projects$|photo\/)/;

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (url.pathname.startsWith('/api/')) {
      const path = url.pathname.replace(/\/+$/, '');
      try {
        if (path === '/api/lead') return await leadApi(req, env);
        if (PANEL.test(path)) return await adminApi(req, env, url, path, req.method);
        return await reviewApi(req, env, url);
      } catch (err) {
        console.error('api', err && err.stack ? err.stack : err);
        return json({ error: 'Server error' }, 500);
      }
    }
    return env.ASSETS.fetch(req);
  },
};
