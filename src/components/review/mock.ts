/**
 * Local mock of the review API (deploy/_worker.js), used ONLY on localhost / 127.0.0.1 so the
 * whole flow can be tried on the dev server. State lives in this browser's localStorage.
 * Codes: 111111 → Ray, 222222 → Kikkey. Mirrors the worker: same routes, statuses, errors,
 * 10 wrong codes per 15 minutes → 429, 60-day tokens, replies join the root thread,
 * resolve only roots, delete only your own (a root takes its whole thread).
 */
import type { ReviewComment, Transport, TransportResult } from './api';

const DB_KEY = 'lu-review-mock-db';
const CODES: Record<string, string> = { '111111': 'Ray', '222222': 'Kikkey' };
const MAX_TEXT = 2000;
const MAX_BODY = 16384;
/** A thread's section (as the worker): "top" on the homepage, "/about-us/#top" elsewhere. */
const MAX_SECTION = 200;
const SECTION = /^(?:\/(?:[a-z0-9-]+\/)+#)?[A-Za-z][\w-]*$/;
const MAX_FAILS = 10;
const FAIL_WINDOW = 15 * 60e3;
const DAY = 864e5;
const TOKEN_DAYS = 60;

interface Db {
  comments: ReviewComment[];
  fails: number[];
}

function load(): Db {
  try {
    const v = JSON.parse(localStorage.getItem(DB_KEY) || 'null') as Partial<Db> | null;
    if (v && Array.isArray(v.comments)) return { comments: v.comments, fails: Array.isArray(v.fails) ? v.fails : [] };
  } catch {
    /* corrupt or blocked storage: start empty */
  }
  return { comments: [], fails: [] };
}
function save(db: Db) {
  try {
    localStorage.setItem(DB_KEY, JSON.stringify(db));
  } catch {
    /* storage full or blocked: the change lives until reload */
  }
}

const out = (status: number, data: unknown): TransportResult => ({ status, data: JSON.parse(JSON.stringify(data)) });
const wait = (ms: number) => new Promise((r) => window.setTimeout(r, ms));
const clean = (v: unknown, max: number) => String(v == null ? '' : v).trim().slice(0, max);
const frac = (v: unknown) => (v == null || v === '' || !Number.isFinite(+(v as number)) ? null : Math.min(Math.max(+(v as number), -1), 2));
const int = (v: unknown) => (v == null || v === '' || !Number.isFinite(+(v as number)) ? null : Math.round(+(v as number)));
const b64u = (s: string) => btoa(String.fromCharCode(...new TextEncoder().encode(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

function uuid(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const hex = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/** Same shape as the worker's token (payload.signature); the "signature" is a fixed marker. */
const makeToken = (name: string) => b64u(JSON.stringify({ n: name, e: Date.now() + TOKEN_DAYS * DAY })) + '.mock';

function whoami(token: string | null | undefined): string | null {
  const parts = String(token || '').split('.');
  if (parts.length !== 2 || parts[1] !== 'mock') return null;
  try {
    const bin = atob(parts[0].replace(/-/g, '+').replace(/_/g, '/'));
    const p = JSON.parse(new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)))) as { n?: string; e?: number };
    if (!(Number(p.e) > Date.now())) return null;
    return p.n && Object.values(CODES).includes(p.n) ? p.n : null;
  } catch {
    return null;
  }
}

export function createMockTransport(): Transport {
  console.info('[review] Local mock API (localStorage). Codes: 111111 = Ray, 222222 = Kikkey.');
  return async (method, rawPath, body, token) => {
    await wait(90 + Math.random() * 160); // feel the loading states
    const raw = body === undefined ? '' : JSON.stringify(body);
    if (raw.length > MAX_BODY) return out(413, { error: 'Request too large' });
    const b = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
    const path = rawPath.replace(/\/+$/, '');
    const db = load();
    const now = Date.now();

    if (path === '/api/auth' && method === 'POST') {
      db.fails = db.fails.filter((t) => t > now - DAY);
      if (db.fails.filter((t) => t > now - FAIL_WINDOW).length >= MAX_FAILS) {
        return out(429, { error: 'Too many attempts. Try again in 15 minutes.' });
      }
      const code = String(b.code == null ? '' : b.code).replace(/\D/g, '');
      const name = code.length === 6 && Object.prototype.hasOwnProperty.call(CODES, code) ? CODES[code] : null;
      if (!name) {
        db.fails.push(now);
        save(db);
        return out(401, { error: 'Wrong code' });
      }
      return out(200, { name, token: makeToken(name) });
    }

    const me = whoami(token);
    if (!me) return out(401, { error: 'Unauthorized' });

    if (path === '/api/me' && method === 'GET') return out(200, { name: me });

    if (path === '/api/comments' && method === 'GET') {
      const comments = [...db.comments].sort((a, c) => (a.created_at < c.created_at ? -1 : a.created_at > c.created_at ? 1 : 0));
      return out(200, { comments, me });
    }

    if (path === '/api/comments' && method === 'POST') {
      const text = clean(b.text, MAX_TEXT);
      if (!text) return out(400, { error: 'Empty comment' });
      let parentId = b.parent_id ? clean(b.parent_id, 64) : null;
      let section = clean(b.section, MAX_SECTION + 1);
      if (parentId) {
        const parent = db.comments.find((c) => c.id === parentId);
        if (!parent) return out(404, { error: 'Thread not found' });
        parentId = parent.parent_id || parent.id; // a reply to a reply joins the root thread
        section = parent.section;
      } else if (!section) {
        return out(400, { error: 'Missing section' });
      } else if (section.length > MAX_SECTION || !SECTION.test(section)) {
        return out(400, { error: 'Bad section' });
      }
      const row: ReviewComment = {
        id: uuid(),
        parent_id: parentId,
        author: me,
        section,
        x: parentId ? null : frac(b.x),
        y: parentId ? null : frac(b.y),
        device: clean(b.device, 16) || null,
        vw: int(b.vw),
        text,
        created_at: new Date().toISOString(),
        resolved: 0,
        resolved_by: null,
        resolved_at: null,
      };
      db.comments.push(row);
      save(db);
      return out(201, { comment: row });
    }

    const m = /^\/api\/comments\/([0-9a-f-]{36})$/.exec(path);
    if (m && method === 'PATCH') {
      const row = db.comments.find((c) => c.id === m[1] && !c.parent_id);
      if (!row) return out(404, { error: 'Thread not found' });
      const resolved = b.resolved ? 1 : 0;
      row.resolved = resolved;
      row.resolved_by = resolved ? me : null;
      row.resolved_at = resolved ? new Date().toISOString() : null;
      save(db);
      return out(200, { ok: true });
    }
    if (m && method === 'DELETE') {
      const row = db.comments.find((c) => c.id === m[1]);
      if (!row) return out(404, { error: 'Not found' });
      if (row.author !== me) return out(403, { error: 'Only the author can delete a comment' });
      const before = db.comments.length;
      db.comments = db.comments.filter((c) => c.id !== m[1] && c.parent_id !== m[1]);
      save(db);
      return out(200, { ok: true, deleted: before - db.comments.length });
    }
    return out(404, { error: 'Not found' });
  };
}
