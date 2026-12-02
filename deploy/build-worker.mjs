// Joins deploy/worker/*.js (name order) into deploy/_worker.js, the Pages advanced-mode worker.
// The deploy inlines the result in a String.raw template, so it must hold no backtick and no "${".
import fs from 'node:fs';
import path from 'node:path';
const dir = path.join(path.dirname(new URL(import.meta.url).pathname), 'worker');
const files = fs.readdirSync(dir).filter((f) => f.endsWith('.js')).sort();
const out = files.map((f) => '// ===== ' + f + ' =====\n' + fs.readFileSync(path.join(dir, f), 'utf8')).join('\n');
const bad = out.indexOf('`') >= 0 ? '`' : out.indexOf('${') >= 0 ? '${' : '';
if (bad) {
  console.error('build-worker: deploy/worker holds a ' + bad + ' (not allowed: the deploy inlines the worker)');
  process.exit(1);
}
if ((out.match(/\bexport\b/g) || []).length !== 1) {
  console.error('build-worker: exactly one export (90-entry.js) is allowed');
  process.exit(1);
}
const target = path.join(path.dirname(dir), '_worker.js');
fs.writeFileSync(target, out);
console.log('build-worker: ' + files.length + ' files -> ' + target + ' (' + out.length + ' bytes)');
