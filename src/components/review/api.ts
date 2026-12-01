/**
 * Review API client. Same-origin JSON endpoints served by deploy/_worker.js:
 *   POST   /api/auth             {code}                       → {name, token} | 401 | 429
 *   GET    /api/me               (Bearer)                     → {name}
 *   GET    /api/comments         (Bearer)                     → {comments, me}
 *   POST   /api/comments         (Bearer) new thread | reply  → 201 {comment}
 *   PATCH  /api/comments/<id>    (Bearer) {resolved}          → {ok}
 *   DELETE /api/comments/<id>    (Bearer) own comment/thread  → {ok, deleted}
 * The transport is swappable: production uses fetch, localhost uses the localStorage mock.
 */

export type Device = 'mobile' | 'desktop';

export interface ReviewComment {
  id: string;
  parent_id: string | null;
  author: string;
  /** The block it is pinned to: its id on the homepage ("top"), "<path>#<id>" on any other page
   *  ("/about-us/#top"); at most 200 characters (sections.ts, deploy/_worker.js). */
  section: string;
  /** Fractions (0..1) of the section's width and height; null on replies. */
  x: number | null;
  y: number | null;
  device: string | null;
  vw: number | null;
  text: string;
  created_at: string;
  /** D1 stores 0/1. */
  resolved: number | boolean;
  resolved_by: string | null;
  resolved_at: string | null;
}

export interface NewThread {
  section: string;
  x: number;
  y: number;
  device: Device;
  vw: number;
  text: string;
}
export interface NewReply {
  parent_id: string;
  text: string;
}

export type Method = 'GET' | 'POST' | 'PATCH' | 'DELETE';
export interface TransportResult {
  /** HTTP status; 0 = network failure or timeout. */
  status: number;
  data: unknown;
}
export type Transport = (method: Method, path: string, body?: unknown, token?: string | null) => Promise<TransportResult>;

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

const TIMEOUT_MS = 15000;

export const httpTransport: Transport = async (method, path, body, token) => {
  const ctrl = new AbortController();
  const timer = window.setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const headers: Record<string, string> = { accept: 'application/json' };
    if (body !== undefined) headers['content-type'] = 'application/json';
    if (token) headers.authorization = 'Bearer ' + token;
    const res = await fetch(path, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: 'no-store',
      credentials: 'same-origin',
      signal: ctrl.signal,
    });
    let data: unknown = null;
    try {
      data = await res.json();
    } catch {
      data = null;
    }
    return { status: res.status, data };
  } catch {
    return { status: 0, data: null };
  } finally {
    window.clearTimeout(timer);
  }
};

const fallbackMessage = (status: number) =>
  status === 0
    ? 'Can’t reach the review server.'
    : status === 401
      ? 'Please sign in again.'
      : status === 429
        ? 'Too many attempts. Try again in 15 minutes.'
        : status >= 500
          ? 'The review server had a problem.'
          : 'Something went wrong.';

export function createApi(transport: Transport, token: () => string | null) {
  async function call<T>(method: Method, path: string, body?: unknown, auth = true): Promise<T> {
    const r = await transport(method, path, body, auth ? token() : null);
    if (r.status >= 200 && r.status < 300) return r.data as T;
    const err = r.data && typeof r.data === 'object' ? (r.data as { error?: unknown }).error : null;
    throw new ApiError(r.status, typeof err === 'string' && err ? err : fallbackMessage(r.status));
  }
  return {
    auth: (code: string) => call<{ name: string; token: string }>('POST', '/api/auth', { code }, false),
    me: () => call<{ name: string }>('GET', '/api/me'),
    list: () => call<{ comments: ReviewComment[]; me: string }>('GET', '/api/comments'),
    create: (body: NewThread | NewReply) => call<{ comment: ReviewComment }>('POST', '/api/comments', body),
    setResolved: (id: string, resolved: boolean) =>
      call<{ ok: boolean }>('PATCH', '/api/comments/' + encodeURIComponent(id), { resolved }),
    remove: (id: string) => call<{ ok: boolean; deleted: number }>('DELETE', '/api/comments/' + encodeURIComponent(id)),
  };
}
export type ReviewApi = ReturnType<typeof createApi>;

/**
 * Read the (unverified) payload of a sign-in token: `base64url(JSON {n: name, e: expiry ms}).sig`.
 * Only used to show the name right away and to drop an expired token without a request;
 * the server verifies every call.
 */
export function readToken(token: string): { name: string; exp: number } | null {
  const body = token.split('.')[0] || '';
  try {
    const bin = atob(body.replace(/-/g, '+').replace(/_/g, '/'));
    const json = new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
    const p = JSON.parse(json) as { n?: unknown; e?: unknown };
    return typeof p.n === 'string' && p.n ? { name: p.n, exp: Number(p.e) || 0 } : null;
  } catch {
    return null;
  }
}
