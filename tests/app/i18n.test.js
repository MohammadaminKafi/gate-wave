/**
 * Guards for src/i18n/en.js: every lookup in the UI code names a string that exists, and the
 * components carry no hard-coded English text of their own.
 */
import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { t, workerText } from '../../src/i18n/en.js';

const ROOT = join(import.meta.dirname, '../..');
const SRC = join(ROOT, 'src');
/** The engine and the command-line tool are shared with Node and keep their own messages. */
const SKIP = ['engine', 'cli', 'i18n'].map((d) => join(SRC, d));

function sourceFiles(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = join(dir, e.name);
    if (e.isDirectory()) return SKIP.includes(p) ? [] : sourceFiles(p);
    return /\.(js|jsx)$/.test(e.name) ? [p] : [];
  });
}

const files = sourceFiles(SRC).map((p) => ({
  name: relative(ROOT, p),
  text: readFileSync(p, 'utf8'),
}));

const resolve = (base, path) =>
  path.split('.').reduce((o, k) => (o == null ? undefined : o[k]), base);

/** `ident.a.b` chains that start at a name bound to the string table in this file. */
function lookups({ text }) {
  const roots = new Map();
  if (/import \{[^}]*\bt\b[^}]*\} from '[./]*i18n\/en\.js'/.test(text)) roots.set('t', t);
  const aliasImport = /import \{[^}]*\bworkerText as (\w+)[^}]*\} from '[./]*i18n\/en\.js'/.exec(
    text,
  );
  if (aliasImport) roots.set(aliasImport[1], workerText);
  for (const m of text.matchAll(/const (\w+) = t\.([\w.]+);/g)) roots.set(m[1], resolve(t, m[2]));

  const found = [];
  for (const [name, base] of roots) {
    // Skip property access on other objects (x.t.foo) and file names in strings ('t.isc').
    const re = new RegExp(`(?<![\\w.$'"\`/:-])${name}((?:\\.[A-Za-z_$][\\w$]*)+)`, 'g');
    for (const m of text.matchAll(re)) found.push({ name, base, path: m[1].slice(1) });
  }
  return found;
}

describe('src/i18n/en.js', () => {
  it('is imported by the UI code', () => {
    expect(files.filter((f) => lookups(f).length).length).toBeGreaterThan(30);
  });

  it('has every string the UI code looks up', () => {
    const missing = [];
    for (const f of files) {
      for (const { name, base, path } of lookups(f)) {
        // A chain may end in a method of the value it reaches (`.map`, `.length`, …).
        const parts = path.split('.');
        let value = base;
        let i = 0;
        for (; i < parts.length && value != null && typeof value === 'object'; i++)
          value = value[parts[i]];
        const reachedLeaf = i === parts.length || typeof value !== 'object';
        if (value === undefined || !reachedLeaf) missing.push(`${f.name}: ${name}.${path}`);
      }
    }
    expect(missing).toEqual([]);
  });

  it('keeps hard-coded text out of JSX', () => {
    const offenders = [];
    for (const f of files.filter((x) => x.name.endsWith('.jsx'))) {
      f.text.split('\n').forEach((line, i) => {
        const where = `${f.name}:${i + 1}`;
        // Text between tags: <b>Run</b>
        if (/>\s*[^<>{}\s=&|?:;,()]*[A-Za-z]{2,}[^<>{}]*<\//.test(line))
          offenders.push(`${where}: ${line.trim()}`);
        // Literal text in attributes people read or hear.
        if (
          /\b(aria-label|aria-description|title|placeholder|label|description|alt)=["'][^"']*[A-Za-z]{2,}/.test(
            line,
          )
        )
          offenders.push(`${where}: ${line.trim()}`);
      });
    }
    expect(offenders).toEqual([]);
  });

  it('keeps hard-coded text out of toasts, the log and thrown errors', () => {
    const offenders = [];
    for (const f of files) {
      f.text.split('\n').forEach((line, i) => {
        if (/\b(toast(\.\w+)?|addLog)\([^)]*['`][A-Z][a-z]+ /.test(line))
          offenders.push(`${f.name}:${i + 1}: ${line.trim()}`);
        if (/new (\w*Error)\(\s*(\w+\.\w+,\s*)?['`][A-Z][a-z]+ /.test(line))
          offenders.push(`${f.name}:${i + 1}: ${line.trim()}`);
      });
    }
    expect(offenders).toEqual([]);
  });

  it('has no empty strings', () => {
    const empty = [];
    const walk = (o, path) => {
      if (typeof o === 'string') {
        // Gate outputs carry no tag in the trace's kind column.
        if (!o.trim() && path !== 't.trace.kindTags.1') empty.push(path);
      } else if (o && typeof o === 'object')
        for (const [k, v] of Object.entries(o)) walk(v, `${path}.${k}`);
    };
    walk(t, 't');
    expect(empty).toEqual([]);
  });
});
