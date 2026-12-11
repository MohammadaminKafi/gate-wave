import { describe, expect, test } from 'vitest';
import { simulateGateDelay } from '../../src/engine/eventSim.js';
import {
  buildNetIndex,
  DENSE,
  filterTrace,
  groupByTime,
  locateTime,
  sampleWaveform,
  valueAt,
} from '../../src/engine/traceQuery.js';
import { fixture, loadCourse, parseOk, stimulusOk } from '../helpers.js';

const { circuit: t } = loadCourse('t');
const spaced = simulateGateDelay(t, stimulusOk(t, fixture('t_spaced.vec')));
const net = (id) => t.nameToNet.get(id) ?? t.addressToNet.get(id);

describe('trace queries', () => {
  const idx = buildNetIndex(spaced);

  test('value of a net at a time (branches follow their stem)', () => {
    const n11 = net('11');
    expect([0, 6, 7, 13, 14, 99].map((x) => valueAt(spaced, idx, n11, x))).toEqual([
      2, 2, 1, 1, 0, 0,
    ]);
    expect(valueAt(spaced, idx, net('8_2'), 3)).toBe(1);
    expect(valueAt(spaced, idx, net('8_2'), 2)).toBe(2);
  });

  test('filters: hide branches, POs only, nets, time range', () => {
    expect(filterTrace(spaced, {})).toBeNull();
    expect(filterTrace(spaced, { hideBranches: true }).length).toBe(24);
    const po = filterTrace(spaced, { poOnly: true });
    expect([...po].map((i) => t.names[spaced.trace.net[i]])).toEqual(['13', '11', '11', '13']);
    const range = filterTrace(spaced, { t0: 10, t1: 12 });
    expect(new Set([...range].map((i) => spaced.trace.time[i]))).toEqual(new Set([10, 11, 12]));
    const only = filterTrace(spaced, { nets: [net('6'), net('7')] });
    expect(only.length).toBe(4);
  });

  test('locate a time and group rows by time step', () => {
    expect(locateTime(spaced, null, 10)).toBe(19);
    expect(locateTime(spaced, null, 8)).toBe(19);
    const g = groupByTime(spaced, null);
    expect([...g.time]).toEqual([0, 1, 2, 3, 5, 7, 10, 11, 12, 14]);
    expect([...g.count]).toEqual([9, 2, 2, 3, 2, 1, 9, 2, 2, 2]);
    const po = filterTrace(spaced, { poOnly: true });
    expect(locateTime(spaced, po, 7)).toBe(1);
  });

  test('waveform segments, merged into DENSE spans below one pixel', () => {
    const w = sampleWaveform(spaced, idx, [net('11')], 0, 16, 1000);
    const segs = Array.from(w.value, (v, i) => [w.start[i], w.end[i], v]);
    expect(segs).toEqual([
      [0, 7, 2],
      [7, 14, 1],
      [14, 16, 0],
    ]);
    // A fast clock seen from far away: many changes per pixel become one dense span.
    const { circuit } = parseOk('1 1gat inpt\n2 2gat buff\n 1');
    const rows = ['Input: 1 time'];
    for (let k = 0; k < 200; k++) rows.push(`${k % 2} ${k}`);
    const r = simulateGateDelay(circuit, stimulusOk(circuit, rows.join('\n')));
    const ws = sampleWaveform(r, buildNetIndex(r), [circuit.addressToNet.get('1')], 0, 200, 20);
    expect(Array.from(ws.value)).toContain(DENSE);
    expect(ws.value.length).toBeLessThan(10);
  });
});
