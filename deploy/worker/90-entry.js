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
