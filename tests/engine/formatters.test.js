import { describe, expect, test } from 'vitest';
import { simulateGateDelay } from '../../src/engine/eventSim.js';
import { simulateTrueValue } from '../../src/engine/trueValueSim.js';
import { formatGateDelay, formatTrueValue } from '../../src/engine/formatters/index.js';
import { downloadName, delaysLine, safeName } from '../../src/engine/formatters/common.js';
import { buildSession, parseSession } from '../../src/engine/formatters/session.js';
import { vcdId } from '../../src/engine/formatters/vcd.js';
import { DEFAULT_DELAYS } from '../../src/engine/logic.js';
import { fixture, loadCourse, stimulusOk } from '../helpers.js';

const { circuit: t } = loadCourse('t');
const pdf = stimulusOk(t, fixture('t_pdf.vec'), { name: 't_pdf.vec' });
const spaced = stimulusOk(t, fixture('t_spaced.vec'), { name: 't_spaced.vec' });
const tvPdf = simulateTrueValue(t, pdf);
const gdPdf = simulateGateDelay(t, pdf);
const gdSpaced = simulateGateDelay(t, spaced);

describe('text reports (spec §10, exact)', () => {
  test('true-value report starts exactly like the spec example', () => {
    const text = formatTrueValue(tvPdf, 'txt');
    expect(text.split('\n').slice(0, 9)).toEqual([
      'GateWave true-value report',
      'circuit  : t  (5 PI, 2 PO, 8 gates, 3 stems / 6 branches)',
      'stimulus : t_pdf.vec  (2 vectors)',
      'pi order : 3 1 5 2 4',
      '',
      'vector 1  (time 0)  input 10110',
      '  1=0  2=1  2_1=1  2_2=1  3=1  3_1=1  3_2=1  4=0  5=1  6=0',
      '  7=1  8=1  8_1=1  8_2=1  9=0  10=1  11=1  12=1  13=1',
      '  PO: 11=1  13=1',
    ]);
  });

  test('gate-delay report has the spec lines in order', () => {
    const lines = formatGateDelay(gdPdf, 'txt').split('\n');
    expect(lines[0]).toBe('GateWave gate-delay report (transport delay)');
    const d = lines.indexOf('delays : NOT/INV=1  BUF/AND/NAND/OR/NOR=2  XOR/XNOR=3');
    expect(lines[d + 1]).toBe('time  net   old -> new');
    expect(lines[d + 2]).toBe('0     1     U -> 0');
    expect(lines[d + 3]).toBe('0     2     U -> 1');
    expect(lines[d + 32]).toBe('5     13    U -> 0');
    expect(lines[d + 33]).toBe('settled at t=5   changes=31');
    expect(lines[d + 34]).toMatch(/^final {4}: 1=1 {2}2=0 {2}2_1=0 /);
    expect(lines).toContain('PO final : 11=0  13=0');
  });

  test('snapshots', async () => {
    await expect(formatTrueValue(tvPdf, 'txt')).toMatchFileSnapshot('./__snapshots__/t_pdf_tv.txt');
    await expect(formatGateDelay(gdPdf, 'txt')).toMatchFileSnapshot(
      './__snapshots__/t_pdf_delay.txt',
    );
    await expect(formatGateDelay(gdSpaced, 'txt')).toMatchFileSnapshot(
      './__snapshots__/t_spaced_delay.txt',
    );
    await expect(formatGateDelay(gdSpaced, 'vcd')).toMatchFileSnapshot(
      './__snapshots__/t_spaced_delay.vcd',
    );
    await expect(formatTrueValue(tvPdf, 'csv')).toMatchFileSnapshot('./__snapshots__/t_pdf_tv.csv');
    await expect(formatGateDelay(gdSpaced, 'csv')).toMatchFileSnapshot(
      './__snapshots__/t_spaced_trace.csv',
    );
  });

  test('non-default delays are recorded in the delays line', () => {
    expect(delaysLine(DEFAULT_DELAYS, false)).toBe('NOT/INV=1  BUF/AND/NAND/OR/NOR=2  XOR/XNOR=3');
    expect(delaysLine({ ...DEFAULT_DELAYS, AND: 3 }, true)).toBe(
      'NOT/INV=1  BUF=2  AND=3  NAND=2  OR=2  NOR=2  XOR/XNOR=3  (non-default)',
    );
    const r = simulateGateDelay(t, pdf, { delays: { XOR: 4, XNOR: 4 } });
    expect(formatGateDelay(r, 'txt')).toContain('XOR/XNOR=4  (non-default)');
  });
});

describe('machine-readable formats', () => {
  test('JSON parses and carries settings, trace, final state and settle report', () => {
    const j = JSON.parse(formatGateDelay(gdSpaced, 'json'));
    expect(j).toMatchObject({ app: 'gatewave', format: 'gate-delay', settleTime: 14, changes: 34 });
    expect(j.settings.delays).toEqual(DEFAULT_DELAYS);
    expect(j.trace[0]).toEqual([0, '1', 'U', '0']);
    expect(j.trace.length).toBe(34);
    expect(j.final).toBe('1000000101011100000');
    expect(j.settle.map((s) => [s.lastChange, s.status])).toEqual([
      [7, 'settled'],
      [14, 'settled'],
    ]);
    const tv = JSON.parse(formatTrueValue(tvPdf, 'json'));
    expect(tv.vectors[0]).toEqual({
      vector: 1,
      time: 0,
      input: '10110',
      values: '0111111010111101111',
      po: '11',
    });
  });

  test('CSV trace and matrix headers', () => {
    expect(formatGateDelay(gdPdf, 'csv').split('\n').slice(0, 3)).toEqual([
      'time,net,old,new',
      '0,1,U,0',
      '0,2,U,1',
    ]);
    expect(formatTrueValue(tvPdf, 'csv').split('\n').slice(0, 2)).toEqual([
      'net,kind,po,v1@0,v2@1',
      '1,PI,,0,1',
    ]);
  });

  test('VCD: header, aliases for branches, x for U, closing time', () => {
    const v = formatGateDelay(gdSpaced, 'vcd');
    expect(v).toContain('$timescale 1ns $end');
    expect(v).not.toContain('$date');
    expect(v).toMatch(/\$var wire 1 " n2 \$end\n\$var wire 1 " n2_1 \$end/);
    expect(v).toContain('#0\n$dumpvars\n');
    expect(v).toMatch(/xx?/); // U nets dumped as x
    expect(v.trimEnd().split('\n').at(-1)).toBe('#16');
    expect(new Set(Array.from({ length: 10000 }, (_, i) => vcdId(i))).size).toBe(10000);
  });

  test('SVG waveform is deterministic', () => {
    const a = formatGateDelay(gdSpaced, 'svg');
    expect(a.startsWith('<svg xmlns="http://www.w3.org/2000/svg"')).toBe(true);
    expect(formatGateDelay(simulateGateDelay(t, spaced), 'svg')).toBe(a);
  });

  test('every export is byte-identical across runs (spec §12)', () => {
    const again = simulateGateDelay(t, spaced);
    for (const f of ['txt', 'csv', 'json', 'vcd']) {
      expect(formatGateDelay(again, f)).toBe(formatGateDelay(gdSpaced, f));
    }
  });
});

describe('file names and sessions', () => {
  test('download names follow <circuit>_<stimulus>_<mode>_<YYYYMMDD-HHmm>.<ext>', () => {
    const date = new Date(2026, 11, 11, 9, 5);
    expect(
      downloadName({ circuit: 't', stimulus: 't_pdf.vec', mode: 'delay', ext: 'vcd', date }),
    ).toBe('t_pdf_delay_20261211-0905.vcd');
    expect(safeName('my circuit (v2).isc')).toBe('my_circuit_v2');
  });

  test('session round trip, unknown app and newer schema rejected', () => {
    const text = buildSession({
      createdAt: '2026-12-11T12:00:00Z',
      circuit: { name: 't.isc', source: 'github:ProjectFiles/t.isc', text: 'x' },
      waveform: { name: 't_pdf.vec', text: 'y' },
      settings: { delays: DEFAULT_DELAYS, poOverrides: [] },
    });
    const { session, error } = parseSession(text);
    expect(error).toBeNull();
    expect(session).toMatchObject({
      app: 'gatewave',
      schema: 1,
      patterns: null,
      circuit: { source: 'github:ProjectFiles/t.isc' },
    });
    expect(parseSession('{"app":"other","schema":1}').error).toMatch(/not made by GateWave/);
    expect(parseSession('{"app":"gatewave","schema":2}').error).toMatch(/newer GateWave/);
    expect(parseSession('not json').error).toMatch(/not valid JSON/);
  });
});
