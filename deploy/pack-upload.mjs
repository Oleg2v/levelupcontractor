// Deterministic Pages deploy: rename hashed assets in /_a/ to short sequential names,
// rewrite references, upload every file under key = sha256('lu1|' + path)[0..32].
// The deployment manifest can then be rebuilt from (ext, count) groups + a few fixed paths.
// usage: NODE_USE_ENV_PROXY=1 node pack-upload.mjs <dist> <out> <jwtFile>
import { readFileSync, writeFileSync, readdirSync, statSync, mkdirSync, cpSync, rmSync } from 'node:fs';
import { join, extname, relative, sep, dirname } from 'node:path';
import { createHash } from 'node:crypto';

const [dist, out, jwtFile] = process.argv.slice(2);
const jwt = readFileSync(jwtFile, 'utf8').trim();
const API = 'https://api.cloudflare.com/client/v4';
const ORDER = ['avif', 'webp', 'png', 'jpg', 'jpeg', 'js', 'mjs', 'css', 'svg', 'woff2', 'json'];
const TEXT = new Set(['html', 'js', 'mjs', 'css', 'svg', 'json', 'webmanifest', 'txt']);
const MIME = { html: 'text/html', css: 'text/css', js: 'application/javascript', mjs: 'application/javascript', json: 'application/json', svg: 'image/svg+xml', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', avif: 'image/avif', woff2: 'font/woff2', txt: 'text/plain' };

rmSync(out, { recursive: true, force: true });
cpSync(dist, out, { recursive: true });
const A = join(out, '_a');
const names = readdirSync(A).filter((n) => statSync(join(A, n)).isFile());
const ext = (n) => extname(n).slice(1).toLowerCase();
const rank = (e) => (ORDER.indexOf(e) === -1 ? 99 : ORDER.indexOf(e));
names.sort((a, b) => rank(ext(a)) - rank(ext(b)) || (ext(a) < ext(b) ? -1 : ext(a) > ext(b) ? 1 : 0) || (a < b ? -1 : 1));
const map = new Map();
const groups = [];
names.forEach((n, i) => {
  const e = ext(n);
  map.set(n, `${process.env.PREFIX || ""}${i}.${e}`);
  if (!groups.length || groups[groups.length - 1][0] !== e) groups.push([e, 0]);
  groups[groups.length - 1][1]++;
});
// rename
for (const [from, to] of map) {
  const buf = readFileSync(join(A, from));
  rmSync(join(A, from));
  writeFileSync(join(A, to), buf);
}
// rewrite references in every text file (longest names first)
const sorted = [...map.keys()].sort((a, b) => b.length - a.length);
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const re = new RegExp(`(_a/|\\./)(${sorted.map(esc).join('|')})(?=[^A-Za-z0-9_.-]|$)`, 'g');
function walk(d) { return readdirSync(d).flatMap((n) => { const p = join(d, n); return statSync(p).isDirectory() ? walk(p) : [p]; }); }
let rewrites = 0;
for (const p of walk(out)) {
  if (!TEXT.has(ext(p))) continue;
  const s = readFileSync(p, 'utf8');
  const t = s.replace(re, (_, pre, name) => { rewrites++; return pre + map.get(name); });
  if (t !== s) writeFileSync(p, t);
}
// leftover check: any old name still referenced?
let leftovers = 0;
for (const p of walk(out)) {
  if (!TEXT.has(ext(p))) continue;
  const s = readFileSync(p, 'utf8');
  for (const n of sorted.slice(0, 2000)) if (s.includes(n)) { leftovers++; console.log('LEFTOVER', n, 'in', relative(out, p)); break; }
}

const key = (path) => createHash('sha256').update((process.env.SALT || 'lu1|') + path).digest('hex').slice(0, 32);
const files = walk(out)
  .map((p) => ({ p, rel: '/' + relative(out, p).split(sep).join('/') }))
  .filter((f) => !['/_headers', '/_redirects', '/_routes.json'].includes(f.rel));
for (const f of files) { f.k = key(f.rel); f.size = statSync(f.p).size; f.type = MIME[ext(f.p)] || 'application/octet-stream'; }

async function call(path, body) {
  for (let a = 1; a <= 4; a++) {
    const res = await fetch(API + path, { method: 'POST', headers: { Authorization: `Bearer ${jwt}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const txt = await res.text();
    let j; try { j = JSON.parse(txt); } catch { j = { success: false, errors: [txt.slice(0, 200)] }; }
    if (res.ok && j.success !== false) return j;
    console.error('fail', path, res.status, JSON.stringify(j.errors).slice(0, 300));
    if (res.status === 401) throw new Error('JWT expired');
    await new Promise((r) => setTimeout(r, 1500 * a));
  }
  throw new Error('failed ' + path);
}
const missing = new Set((await call('/pages/assets/check-missing', { hashes: files.map((f) => f.k) })).result);
const up = files.filter((f) => missing.has(f.k)).sort((a, b) => b.size - a.size);
let bucket = [], size = 0, done = 0;
const flush = async () => { if (!bucket.length) return; await call('/pages/assets/upload', bucket.map((f) => ({ key: f.k, value: readFileSync(f.p).toString('base64'), metadata: { contentType: f.type }, base64: true }))); done += bucket.length; console.log(`uploaded ${done}/${up.length}`); bucket = []; size = 0; };
for (const f of up) { if (bucket.length && (size + f.size > 16e6 || bucket.length >= 200)) await flush(); bucket.push(f); size += f.size; }
await flush();
await call('/pages/assets/upsert-hashes', { hashes: files.map((f) => f.k) });
const fixed = files.filter((f) => !f.rel.startsWith('/_a/')).map((f) => f.rel);
console.log(JSON.stringify({ rewrites, leftovers, total: files.length, groups, fixed }));
