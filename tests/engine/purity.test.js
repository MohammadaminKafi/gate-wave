import { describe, expect, test } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

// The engine is shared by the Web Worker, the Node CLI and the tests (spec §6): it must not use
// the DOM, React, Vite-only imports, or extension-less relative imports (Node requires them).
const root = fileURLToPath(new URL('../../src/engine/', import.meta.url));
const files = [];
(function walk(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p);
    else if (p.endsWith('.js')) files.push(p);
  }
})(root);

const FORBIDDEN = [
  [/from\s+['"]react/, 'React import'],
  [/import\.meta\.env/, 'Vite env'],
  [/\?raw['"]/, 'Vite ?raw import'],
  [/\bdocument\./, 'DOM access'],
  [/\bwindow\./, 'window access'],
  [/\blocalStorage\b/, 'storage access'],
  [/Math\.random\(/, 'non-deterministic randomness'],
  [/new Date\(\)/, 'wall-clock date'],
];

describe('engine purity', () => {
  test.each(files.map((f) => [f.slice(root.length), f]))('%s', (_name, file) => {
    const src = readFileSync(file, 'utf8');
    for (const [re, what] of FORBIDDEN) expect(re.test(src), what).toBe(false);
    for (const m of src.matchAll(/from\s+['"](\.{1,2}\/[^'"]+)['"]/g)) {
      expect(m[1], 'relative imports need a .js extension').toMatch(/\.js$/);
    }
  });
});
