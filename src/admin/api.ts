/**
 * The panel's calls to its API (deploy/worker/30-admin.js). The session is an HttpOnly cookie
 * scoped to /api/adm; every change carries x-lu-admin: 1 (the worker refuses writes without it).
 */
export type User = { id: string; name: string; email: string | null; role: 'owner' | 'editor' };
export type Photo = { id: string; w: number; h: number };
export type Project = {
  id: string;
  status: 'draft' | 'published';
  type: string | null;
  title: string | null;
  address: string | null;
  street: string | null;
  city: string | null;
  lat: number | null;
  lng: number | null;
  year: number | null;
  text: string | null;
  photos: Photo[];
  cover: string | null;
  updated_at: string;
  published_at: string | null;
};
export type Place = { label: string; street: string; house: string; city: string; lat: number; lng: number };
export type Member = { id: string; name: string; email: string | null; role: string; created_at: string; devices: number; last_seen: string | null };
export type Invite = { hash: string; name: string; email: string | null; role: string; user_id: string | null; created_at: string; expires_at: number };

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  const init: RequestInit = { method, credentials: 'same-origin', headers: {} };
  if (method !== 'GET') (init.headers as Record<string, string>)['x-lu-admin'] = '1';
  if (body instanceof FormData) init.body = body;
  else if (body !== undefined) {
    (init.headers as Record<string, string>)['content-type'] = 'application/json';
    init.body = JSON.stringify(body);
  }
  let res: Response;
  try {
    res = await fetch('/api/' + path, init);
  } catch {
    throw new ApiError('No connection. Check the internet and try again.', 0);
  }
  let data: any = null;
  try {
    data = await res.json();
  } catch {
    /* empty or not JSON */
  }
  if (!res.ok) throw new ApiError((data && data.error) || 'Something went wrong (' + res.status + ').', res.status);
  return data as T;
}

export const api = {
  me: () => call<{ user: User }>('GET', 'adm/me'),
  invite: (token: string) => call<{ name: string; email: string | null; role: string; device: boolean }>('POST', 'adm/invite', { token }),
  registerStart: (token: string) => call<{ challengeId: string; publicKey: any }>('POST', 'adm/register/start', { token }),
  registerFinish: (body: unknown) => call<{ user: User }>('POST', 'adm/register/finish', body),
  loginStart: () => call<{ challengeId: string; publicKey: any }>('POST', 'adm/login/start', {}),
  loginFinish: (body: unknown) => call<{ user: User }>('POST', 'adm/login/finish', body),
  logout: () => call<{ ok: true }>('POST', 'adm/logout', {}),

  team: () => call<{ users: Member[]; invites: Invite[]; me: User }>('GET', 'adm/team'),
  newInvite: (body: { name?: string; role?: string; device?: boolean }) => call<{ link: string; expires: number; name: string }>('POST', 'adm/invites', body),
  dropInvite: (hash: string) => call<{ ok: true }>('DELETE', 'adm/invites/' + hash),
  dropUser: (id: string) => call<{ ok: true }>('DELETE', 'adm/users/' + id),

  projects: () => call<{ projects: Project[]; types: string[] }>('GET', 'adm/projects'),
  newProject: (body: Record<string, unknown>) => call<{ id: string }>('POST', 'adm/projects', body),
  saveProject: (id: string, body: Record<string, unknown>) => call<{ ok: true }>('PATCH', 'adm/projects/' + id, body),
  dropProject: (id: string) => call<{ ok: true }>('DELETE', 'adm/projects/' + id),
  upload: (form: FormData) => call<{ id: string }>('POST', 'adm/photos', form),
  dropPhoto: (id: string) => call<{ ok: true }>('DELETE', 'adm/photos/' + id),

  search: (q: string) => call<{ places: Place[] }>('GET', 'adm/geo/search?q=' + encodeURIComponent(q)),
  reverse: (lat: number, lng: number) => call<{ place: Place | null }>('GET', 'adm/geo/reverse?lat=' + lat.toFixed(6) + '&lng=' + lng.toFixed(6)),
};

export const photoUrl = (id: string, thumb = false) => '/api/photo/' + id + (thumb ? '/t' : '');
