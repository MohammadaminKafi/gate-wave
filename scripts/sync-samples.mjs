#!/usr/bin/env node
// Copies the course benchmark files into src/assets/samples/ with a manifest
// (name, size, sha, fetchedAt). The app ships these copies and never fetches samples itself.
// The sha is git's blob hash, the same value the GitHub Contents API reports.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SAMPLE_SOURCE, urls } from '../src/config/samples.js';

const outDir = fileURLToPath(new URL('../src/assets/samples/', import.meta.url));
const manifestPath = join(outDir, 'manifest.json');
const gitBlobSha = (buf) =>
  createHash('sha1').update(`blob ${buf.length}\0`).update(buf).digest('hex');

async function get(url, accept) {
  const res = await fetch(url, {
    headers: { 'User-Agent': 'gatewave-sync-samples', ...(accept ? { Accept: accept } : {}) },
    signal: AbortSignal.timeout(20000),
  });
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  return res;
}

async function listing() {
  try {
    const res = await get(urls.listing(), 'application/vnd.github+json');
    const items = await res.json();
    return items
      .filter((x) => x.type === 'file' && x.name.toLowerCase().endsWith(SAMPLE_SOURCE.ext))
      .map((x) => ({ name: x.name, sha: x.sha }));
  } catch (e) {
    if (!existsSync(manifestPath)) throw e;
    console.warn(`listing failed (${e.message}); refreshing the files of the existing manifest`);
    return JSON.parse(readFileSync(manifestPath, 'utf8')).files.map((f) => ({
      name: f.name,
      sha: f.sha,
    }));
  }
}

const files = [];
for (const { name } of await listing()) {
  let buf = null;
  for (const url of [urls.raw(name), urls.cdn(name)]) {
    try {
      buf = Buffer.from(await (await get(url)).arrayBuffer());
      break;
    } catch (e) {
      console.warn(`  ${e.message}`);
    }
  }
  if (!buf) throw new Error(`could not download ${name}`);
  mkdirSync(outDir, { recursive: true });
  writeFileSync(join(outDir, name), buf);
  files.push({ name, size: buf.length, sha: gitBlobSha(buf) });
  console.log(`${name.padEnd(16)} ${String(buf.length).padStart(6)} bytes`);
}
files.sort((a, b) => a.name.localeCompare(b.name));
const manifest = { source: SAMPLE_SOURCE, fetchedAt: new Date().toISOString(), files };
writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
console.log(`wrote ${files.length} files and manifest.json to src/assets/samples/`);
