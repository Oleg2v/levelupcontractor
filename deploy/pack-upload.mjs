// Deterministic Pages deploy: rename the hashed assets in /_a/ to short sequential names
// (deploy/asset-names.mjs), rewrite the references, upload every file under
// key = sha256(SALT + path)[0..32]. The deployment manifest can then be rebuilt from
// (ext, count) groups + the fixed paths (every page, the root files).
// The Pages control files (_headers, _redirects, _routes.json) are never uploaded as assets:
// they go into the deployment call as form fields of the same name (README.md).
// usage: NODE_USE_ENV_PROXY=1 node pack-upload.mjs <dist> <out> <jwtFile>
//        node pack-upload.mjs <dist> <out> --dry   (rename and check only: no network; serve <out>
//                                                   to measure the pages exactly as they will ship)
import { readFileSync, writeFileSync, readdirSync, statSync, cpSync, rmSync, existsSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { createHash } from 'node:crypto';
import { shortNames, ext } from './asset-names.mjs';

const [dist, out, third] = process.argv.slice(2);
const dry = third === '--dry';
const jwt = dry ? '' : readFileSync(third, 'utf8').trim();
const API = 'https://api.cloudflare.com/client/v4';
const TEXT = new Set(['html', 'js', 'mjs', 'css', 'svg', 'json', 'webmanifest', 'txt', 'xml']);
const MIME = {
  html: 'text/html', css: 'text/css', js: 'application/javascript', mjs: 'application/javascript', json: 'application/json',
  svg: 'image/svg+xml', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', avif: 'image/avif', gif: 'image/gif',
  ico: 'image/x-icon', woff2: 'font/woff2', woff: 'font/woff', txt: 'text/plain', xml: 'application/xml',
  webmanifest: 'application/manifest+json', pdf: 'application/pdf', mp4: 'video/mp4', webm: 'video/webm',
};
const CONTROL = ['/_headers', '/_redirects', '/_routes.json'];

rmSync(out, { recursive: true, force: true });
cpSync(dist, out, { recursive: true });
const A = join(out, '_a');
const names = readdirSync(A).filter((n) => statSync(join(A, n)).isFile());
const { map, groups } = shortNames(names, process.env.PREFIX || '');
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
// leftover check: any old name still referenced anywhere? (every name: the text is tokenized once)
const old = new Set(map.keys());
let leftovers = 0;
for (const p of walk(out)) {
  if (!TEXT.has(ext(p))) continue;
  for (const m of readFileSync(p, 'utf8').matchAll(/[\w.-]+\.[a-z0-9]{2,5}\b/g)) {
    if (old.has(m[0])) { leftovers++; console.log('LEFTOVER', m[0], 'in', relative(out, p)); }
  }
}
if (leftovers) throw new Error(`${leftovers} reference(s) to old asset names: nothing uploaded`);

const key = (path) => createHash('sha256').update((process.env.SALT || 'lu1|') + path).digest('hex').slice(0, 32);
const files = walk(out)
  .map((p) => ({ p, rel: '/' + relative(out, p).split(sep).join('/') }))
  .filter((f) => !CONTROL.includes(f.rel));
for (const f of files) { f.k = key(f.rel); f.size = statSync(f.p).size; f.type = MIME[ext(f.p)] || 'application/octet-stream'; }
const unknown = [...new Set(files.filter((f) => f.type === 'application/octet-stream').map((f) => ext(f.p)))];
if (unknown.length) console.warn(`no MIME type for: ${unknown.join(', ')} (served as application/octet-stream)`);
const fixed = files.filter((f) => !f.rel.startsWith('/_a/')).map((f) => f.rel);
const control = CONTROL.filter((c) => existsSync(join(out, c.slice(1))));

if (dry) {
  console.log(JSON.stringify({ dry: true, rewrites, leftovers, total: files.length, bytes: files.reduce((n, f) => n + f.size, 0), groups, fixed, control }));
  process.exit(0);
}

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
// `control`: the Pages files to send as form fields of the deployment call (same names)
console.log(JSON.stringify({ rewrites, leftovers, total: files.length, groups, fixed, control }));
