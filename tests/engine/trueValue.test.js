import { describe, expect, test } from 'vitest';
import { getTrueValueRow, simulateTrueValue } from '../../src/engine/trueValueSim.js';
import { valueChar } from '../../src/engine/logic.js';
import { fixture, loadCourse, netNames, stimulusOk } from '../helpers.js';

// AT-06: golden true-value results for circuit t (spec §6.7), every net reported.
const NETS = '1 2 2_1 2_2 3 3_1 3_2 4 5 6 7 8 8_1 8_2 9 10 11 12 13';
const GOLDEN = [
  '0 1 1 1 1 1 1 0 1 0 1 1 1 1 0 1 1 1 1', // 10110 @0
  '1 0 0 0 0 0 0 1 0 1 0 1 1 1 0 0 0 0 0', // 01001 @1
];

describe('true value, circuit t (AT-06)', () => {
  const { circuit: t } = loadCourse('t');
  const s = stimulusOk(t, fixture('t_pdf.vec'), { name: 't_pdf.vec' });
  const r = simulateTrueValue(t, s);
  const row = (k) => [...getTrueValueRow(r, k)].map(valueChar).join(' ');

  test('every net of both vectors matches §6.7', () => {
    expect(t.names.join(' ')).toBe(NETS);
    expect(r.values.length).toBe(2 * t.netCount);
    expect([row(0), row(1)]).toEqual(GOLDEN);
  });

  test('PO vector per row', () => {
    expect(netNames(t, r.config.poNets)).toEqual(['11', '13']);
    expect([...r.poValues]).toEqual([1, 1, 0, 0]);
  });

  test('large matrices are recomputed on demand with identical values', () => {
    const lean = simulateTrueValue(t, s, { maxTvCells: 10 });
    expect(lean.values).toBeNull();
    expect(lean.diagnostics.map((d) => d.code)).toEqual(['RUN-W03']);
    expect([0, 1].map((k) => [...getTrueValueRow(lean, k)].map(valueChar).join(' '))).toEqual(
      GOLDEN,
    );
    expect([...lean.poValues]).toEqual([...r.poValues]);
  });

  test('PO overrides add nets to the PO list (display order)', () => {
    const o = simulateTrueValue(t, s, { poOverrides: ['9', '2_1', 'nope'] });
    expect(netNames(t, o.config.poNets)).toEqual(['2_1', '9', '11', '13']);
    expect(o.diagnostics.map((d) => d.code)).toEqual(['RUN-W04']);
  });

  test('forced values (Phase 2 hook) override a net and propagate', () => {
    const forced = new Int8Array(t.netCount).fill(-1);
    forced[t.addressToNet.get('8')] = 0; // net 8 stuck-at-0
    const f = simulateTrueValue(t, s, { forced });
    const v = (id) => f.values[t.addressToNet.get(id)];
    expect([v('8'), v('10'), v('11'), v('13')]).toEqual([0, 0, 0, 0]);
    expect(f.values[t.nameToNet.get('8_1')]).toBe(0);
  });
});
