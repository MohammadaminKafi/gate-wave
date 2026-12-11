#!/usr/bin/env node
// Checks spec §12: the landing page loads less than 400 KB of gzipped JavaScript.
// It follows the entry chunk and the Landing page chunk through their static imports
// in Vite's build manifest (dist/.vite/manifest.json).
import { existsSync, readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { join } from 'node:path';

const LIMIT_KB = 400;
const dist = process.argv[2] ?? 'dist';
const manifestPath = join(dist, '.vite', 'manifest.json');
if (!existsSync(manifestPath)) {
  console.error(`No build manifest at ${manifestPath}. Run "npm run build" first.`);
  process.exit(2);
}
const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));

const seen = new Set();
function collect(key) {
  const chunk = manifest[key];
  if (!chunk || seen.has(key)) return;
  seen.add(key);
  for (const dep of chunk.imports ?? []) collect(dep);
}
collect('index.html');
const landingKey = Object.keys(manifest).find((k) => k.endsWith('src/pages/Landing.jsx'));
if (landingKey) collect(landingKey);

let total = 0;
const rows = [];
for (const key of seen) {
  const file = manifest[key].file;
  if (!file.endsWith('.js')) continue;
  const size = gzipSync(readFileSync(join(dist, file))).length;
  total += size;
  rows.push([file, size]);
}
rows.sort((a, b) => b[1] - a[1]);
for (const [file, size] of rows) console.log(`${(size / 1024).toFixed(1).padStart(8)} KB  ${file}`);
const kb = total / 1024;
console.log(`landing JS (gzip): ${kb.toFixed(1)} KB (limit ${LIMIT_KB} KB)`);
if (kb >= LIMIT_KB) {
  console.error('Landing page JavaScript exceeds the size budget.');
  process.exit(1);
}
