// Level Up concept: review comments API (Cloudflare Pages advanced mode).
// _routes.json sends only /api/* here; every other path is served straight from static assets.
// Bindings on the Pages project (production): DB = D1 "levelup-comments",
// CODES = secret JSON {"123456": "Name"}, TOKEN_SECRET = secret string.
// Keep this file free of template literals: the deploy inlines it (see deploy/README.md).

const enc = new TextEncoder();
const dec = new TextDecoder();
const MAX_TEXT = 2000;
const MAX_BODY = 16384;
// A thread's section: the block id on the homepage ("top"), "<path>#<id>" on any other page
// ("/about-us/#top"; post paths run to about 112 characters). See src/components/review/sections.ts.
const MAX_SECTION = 200;
const SECTION = /^(?:\/(?:[a-z0-9-]+\/)+#)?[A-Za-z][\w-]*$/;
const TOKEN_DAYS = 60;
const MAX_FAILS = 10;
const FAIL_WINDOW = 15 * 60e3;
const DAY = 864e5;

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      'x-robots-tag': 'noindex',
      'x-content-type-options': 'nosniff',
    },
  });

const toB64u = (bytes) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const fromB64u = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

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

const clean = (v, max) => String(v == null ? '' : v).trim().slice(0, max);
const frac = (v) => (v == null || v === '' || !Number.isFinite(+v) ? null : Math.min(Math.max(+v, -1), 2));
const int = (v) => (v == null || v === '' || !Number.isFinite(+v) ? null : Math.round(+v));
function parse(raw) {
  try {
    const v = raw ? JSON.parse(raw) : null;
    return v && typeof v === 'object' ? v : {};
  } catch {
    return {};
  }
}

async function api(req, env, url) {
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

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (url.pathname.startsWith('/api/')) {
      try {
        return await api(req, env, url);
      } catch (err) {
        console.error('review api', err && err.stack ? err.stack : err);
        return json({ error: 'Server error' }, 500);
      }
    }
    return env.ASSETS.fetch(req);
  },
};
