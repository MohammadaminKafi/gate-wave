import { describe, expect, test } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { buildReportPack } from '../../src/engine/formatters/reportPack.js';
import { fixture, loadCourse, stimulusOk } from '../helpers.js';

const { circuit: t } = loadCourse('t');
const stimuli = [
  { name: 't_pdf.vec', text: fixture('t_pdf.vec'), kind: 'waveform' },
  { name: 't_spaced.vec', text: fixture('t_spaced.vec'), kind: 'patterns' },
].map((s) => ({ ...s, stimulus: stimulusOk(t, s.text, { name: s.name, kind: s.kind }) }));

const pack = (mode = 'both') =>
  buildReportPack({
    circuit: t,
    circuitText: fixture('course/t.isc'),
    circuitFile: 't.isc',
    stimuli,
    mode,
  });

describe('report pack (AT-14)', () => {
  test('t with two stimulus sets: true-value and gate-delay outputs for both', () => {
    const { files, runs } = pack();
    const paths = files.map((f) => f.path);
    for (const base of ['t_pdf', 't_spaced']) {
      for (const suffix of [
        'tv.txt',
        'tv.csv',
        'tv.json',
        'delay.txt',
        'delay_trace.csv',
        'delay.json',
        'delay.vcd',
        'waveform.svg',
      ]) {
        expect(paths).toContain(`${base}/${base}_${suffix}`);
      }
    }
    expect(paths).toEqual(
      expect.arrayContaining([
        'README.txt',
        'inputs/t.isc',
        'inputs/t_pdf.vec',
        'inputs/t_spaced.vec',
        'session.gatewave.json',
      ]),
    );
    expect(runs.map((r) => [r.changes, r.settleTime])).toEqual([
      [31, 5],
      [34, 14],
    ]);
    const tvText = files.find((f) => f.path === 't_pdf/t_pdf_tv.txt').content;
    expect(tvText).toContain('vector 2  (time 1)  input 01001');
    expect(files.find((f) => f.path === 'inputs/t.isc').content).toBe(fixture('course/t.isc'));
  });

  test('mode filters the outputs; the same inputs give identical files', () => {
    expect(pack('tv').files.some((f) => f.path.includes('delay'))).toBe(false);
    expect(pack('delay').files.some((f) => f.path.endsWith('_tv.txt'))).toBe(false);
    expect(JSON.stringify(pack())).toBe(JSON.stringify(pack()));
  });

  test('the CLI writes exactly the report pack files', () => {
    const root = fileURLToPath(new URL('../..', import.meta.url));
    const out = mkdtempSync(join(tmpdir(), 'gatewave-cli-'));
    try {
      execFileSync(
        process.execPath,
        [
          'cli/gatewave.mjs',
          '--circuit',
          'tests/fixtures/course/t.isc',
          '--stimulus',
          'tests/fixtures/t_pdf.vec',
          '--patterns',
          'tests/fixtures/t_spaced.vec',
          '--mode',
          'both',
          '--out',
          out,
          '--quiet',
        ],
        { cwd: root },
      );
      const written = [];
      (function walk(dir) {
        for (const name of readdirSync(dir)) {
          const p = join(dir, name);
          if (statSync(p).isDirectory()) walk(p);
          else written.push(relative(out, p));
        }
      })(out);
      const { files } = buildReportPack({
        circuit: t,
        circuitText: fixture('course/t.isc'),
        circuitFile: 't.isc',
        stimuli,
        mode: 'both',
        appVersion: JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).version,
      });
      expect(written.sort()).toEqual(files.map((f) => f.path).sort());
      for (const f of files)
        expect(readFileSync(join(out, f.path), 'latin1'), f.path).toBe(f.content);
    } finally {
      rmSync(out, { recursive: true, force: true });
    }
  });

  test('the CLI reports parse errors with a non-zero exit code', () => {
    const root = fileURLToPath(new URL('../..', import.meta.url));
    let status = 0;
    let stderr = '';
    try {
      execFileSync(
        process.execPath,
        ['cli/gatewave.mjs', '--circuit', 'tests/fixtures/loop.isc', '--generate', 'all-0'],
        {
          cwd: root,
          stdio: 'pipe',
        },
      );
    } catch (e) {
      status = e.status;
      stderr = String(e.stderr);
    }
    expect(status).toBe(1);
    expect(stderr).toContain('ISC-E05');
  });
});
