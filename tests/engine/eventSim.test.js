import { describe, expect, test } from 'vitest';
import { simulateGateDelay, SETTLED, UNSETTLED, INCOMPLETE } from '../../src/engine/eventSim.js';
import { getTrueValueRow, simulateTrueValue } from '../../src/engine/trueValueSim.js';
import { generateStimulus } from '../../src/engine/generators.js';
import { valueChar } from '../../src/engine/logic.js';
import {
  COURSE_FILES,
  extraCircuit,
  fixture,
  loadCourse,
  parseOk,
  stimulusOk,
} from '../helpers.js';

/** Trace as "t | net: old→new, …" lines, the layout of spec §6.7. */
function traceTable(r) {
  const { trace, circuit: c } = r;
  const byTime = new Map();
  for (let i = 0; i < trace.length; i++) {
    const t = trace.time[i];
    if (!byTime.has(t)) byTime.set(t, []);
    byTime
      .get(t)
      .push(`${c.names[trace.net[i]]}: ${valueChar(trace.old[i])}→${valueChar(trace.new[i])}`);
  }
  return [...byTime].map(([t, l]) => `${t} | ${l.join(', ')}`);
}

const T0 = '0 | 1: U→0, 2: U→1, 2_1: U→1, 2_2: U→1, 3: U→1, 3_1: U→1, 3_2: U→1, 4: U→0, 5: U→1';
const GOLDEN_PDF = [
  T0,
  '1 | 1: 0→1, 2: 1→0, 2_1: 1→0, 2_2: 1→0, 3: 1→0, 3_1: 1→0, 3_2: 1→0, 4: 0→1, 5: 1→0, 6: U→0, 7: U→1',
  '2 | 6: 0→1, 7: 1→0, 9: U→0, 12: U→1',
  '3 | 8: U→1, 8_1: U→1, 8_2: U→1, 10: U→0, 12: 1→0',
  '5 | 11: U→0, 13: U→0',
];
const GOLDEN_SPACED = [
  T0,
  '1 | 6: U→0, 7: U→1',
  '2 | 9: U→0, 12: U→1',
  '3 | 8: U→1, 8_1: U→1, 8_2: U→1',
  '5 | 10: U→1, 13: U→1',
  '7 | 11: U→1',
  '10 | 1: 0→1, 2: 1→0, 2_1: 1→0, 2_2: 1→0, 3: 1→0, 3_1: 1→0, 3_2: 1→0, 4: 0→1, 5: 1→0',
  '11 | 6: 0→1, 7: 1→0',
  '12 | 10: 1→0, 12: 1→0',
  '14 | 11: 1→0, 13: 1→0',
];

const { circuit: t } = loadCourse('t');
const pdf = stimulusOk(t, fixture('t_pdf.vec'), { name: 't_pdf.vec' });
const spaced = stimulusOk(t, fixture('t_spaced.vec'), { name: 't_spaced.vec' });

describe('golden traces for t (AT-07)', () => {
  test('t_pdf: 31 changes, settled at t=5, first vector never settles', () => {
    const r = simulateGateDelay(t, pdf);
    expect(traceTable(r)).toEqual(GOLDEN_PDF);
    expect(r.trace.length).toBe(31);
    expect(r.settleTime).toBe(5);
    expect([...r.settle.lastChange]).toEqual([0, 5]);
    expect([...r.settle.state]).toEqual([UNSETTLED, SETTLED]);
    // POs go from U straight to 0 and never show the first vector's response.
    expect([...r.settle.poValues]).toEqual([2, 2, 0, 0]);
  });

  test('t_spaced: 34 changes, vectors settle at 7 (critical delay) and 14', () => {
    const r = simulateGateDelay(t, spaced);
    expect(traceTable(r)).toEqual(GOLDEN_SPACED);
    expect(r.trace.length).toBe(34);
    expect([...r.settle.lastChange]).toEqual([7, 14]);
    expect([...r.settle.state]).toEqual([SETTLED, SETTLED]);
    expect(r.config.criticalDelay).toBe(7);
  });
});

describe('transport delay and simultaneous events (AT-09, AT-10)', () => {
  test('t_spaced: no event on net 8 after t=3 (6 and 7 switch together at t=11)', () => {
    const r = simulateGateDelay(t, spaced);
    const n8 = t.addressToNet.get('8');
    const changes = [];
    for (let i = 0; i < r.trace.length; i++)
      if (r.trace.net[i] === n8) changes.push(r.trace.time[i]);
    expect(changes).toEqual([3]);
  });

  test('simultaneous swap on AND(a, b): no output event', () => {
    const { circuit } = parseOk('1 1gat inpt\n2 2gat inpt\n3 3gat and\n 1 2');
    const s = stimulusOk(circuit, 'Input: 1 2 time\n01 0\n10 10');
    const r = simulateGateDelay(circuit, s);
    const out = circuit.addressToNet.get('3');
    const times = [];
    for (let i = 0; i < r.trace.length; i++)
      if (r.trace.net[i] === out) times.push(r.trace.time[i]);
    expect(times).toEqual([2]); // U→0 once, nothing at 12
  });

  test('a 1-unit pulse survives a chain of BUF gates (transport, not inertial)', () => {
    const chain = ['1 1gat inpt'];
    for (let i = 2; i <= 6; i++) chain.push(`${i} ${i}gat buff`, ` ${i - 1}`);
    const { circuit } = parseOk(chain.join('\n'));
    const s = stimulusOk(circuit, 'Input: 1 time\n0 0\n1 10\n0 11');
    for (const projectedCheck of [true, false]) {
      const r = simulateGateDelay(circuit, s, { internal: { projectedCheck } });
      const out = circuit.addressToNet.get('6');
      const seen = [];
      for (let i = 0; i < r.trace.length; i++) {
        if (r.trace.net[i] === out) seen.push(`${r.trace.time[i]}:${valueChar(r.trace.new[i])}`);
      }
      expect(seen).toEqual(['10:0', '20:1', '21:0']); // delay 2 per BUF × 5
    }
  });

  test('the projected check never changes the trace (golden stimuli)', () => {
    for (const s of [pdf, spaced]) {
      const a = simulateGateDelay(t, s);
      const b = simulateGateDelay(t, s, { internal: { projectedCheck: false } });
      expect(traceTable(b)).toEqual(traceTable(a));
      expect([...b.settle.state]).toEqual([...a.settle.state]);
      expect(b.stats.eventsProcessed).toBeGreaterThanOrEqual(a.stats.eventsProcessed);
    }
  });
});

describe('final state equals the true value of the last vector (AT-11)', () => {
  const circuits = [
    ...COURSE_FILES.map((name) => [name, loadCourse(name).circuit]),
    ...['c17.isc', 'full_adder.isc', 'wide_gates.isc'].map((f) => [
      f,
      parseOk(extraCircuit(f), f).circuit,
    ]),
  ];
  test.each(circuits)('%s with seeded random stimuli', (_name, circuit) => {
    for (const spacing of [null, 1, 3]) {
      const { stimulus } = generateStimulus(circuit, { preset: 'random', count: 24, spacing });
      const gd = simulateGateDelay(circuit, stimulus);
      const tv = simulateTrueValue(circuit, stimulus);
      expect(gd.status).toBe('complete');
      expect([...gd.finalValues]).toEqual([...getTrueValueRow(tv, stimulus.rowCount - 1)]);
      if (spacing === null) {
        // Auto-spacing (critical delay + 1) lets every vector settle before the next one.
        expect([...gd.settle.state].every((s) => s === SETTLED)).toBe(true);
        for (let k = 0; k < stimulus.rowCount; k++) {
          const P = gd.config.poNets.length;
          expect([...gd.settle.poValues.subarray(k * P, (k + 1) * P)]).toEqual([
            ...tv.poValues.subarray(k * P, (k + 1) * P),
          ]);
        }
      }
    }
  });
});

describe('run options', () => {
  test('a test-pattern file runs in both modes (AT-13)', () => {
    const s = stimulusOk(t, 'Input: 3 1 5 2 4\n10110\n01001\n11111', {
      kind: 'patterns',
      name: 'p.vec',
    });
    const tv = simulateTrueValue(t, s);
    const gd = simulateGateDelay(t, s);
    expect(tv.poValues.length).toBe(6);
    expect(gd.autoSpaced).toBe(true);
    expect([...gd.rowTimes]).toEqual([0, 8, 16]); // Δ = critical delay 7 + 1
    expect([...gd.finalValues]).toEqual([...getTrueValueRow(tv, 2)]);
  });

  test('hiding branches drops their rows only (31 → 21, 34 → 24)', () => {
    expect(simulateGateDelay(t, pdf, { includeBranchesInTrace: false }).trace.length).toBe(21);
    const r = simulateGateDelay(t, spaced, { includeBranchesInTrace: false });
    expect(r.trace.length).toBe(24);
    expect([...r.finalValues]).toEqual([...simulateGateDelay(t, spaced).finalValues]);
  });

  test('steady-state start: the first vector produces no changes', () => {
    const r = simulateGateDelay(t, spaced, { initialState: 'steady' });
    expect(r.trace.time[0]).toBe(10);
    expect(traceTable(r)).toEqual(GOLDEN_SPACED.slice(6));
    expect(r.settle.lastChange[0]).toBe(-1);
  });

  test('custom delays change timing and the auto spacing', () => {
    const r = simulateGateDelay(t, pdf, { delays: { NOT: 2, OR: 3, AND: 1 } });
    expect(r.config.criticalDelay).toBe(2 + 3 + 1 + 3); // 4→7→8→10→11
    expect(r.config.nonDefaultDelays).toBe(true);
    expect(() => simulateGateDelay(t, pdf, { delays: { AND: 0 } })).toThrow(/whole number/);
  });

  test('limits stop the run with a partial trace that is a prefix of the full one', () => {
    const { stimulus } = generateStimulus(t, { preset: 'random', count: 50, spacing: 2 });
    const full = simulateGateDelay(t, stimulus);
    const capped = simulateGateDelay(t, stimulus, { maxEvents: 40 });
    expect(capped.status).toBe('capped');
    expect(capped.stoppedBy).toBe('maxEvents');
    expect(capped.diagnostics.map((d) => d.code)).toContain('RUN-W01');
    expect([...capped.trace.time]).toEqual([...full.trace.time.subarray(0, capped.trace.length)]);
    expect([...capped.trace.net]).toEqual([...full.trace.net.subarray(0, capped.trace.length)]);
    expect([...capped.settle.state]).toContain(INCOMPLETE);
    const byRows = simulateGateDelay(t, stimulus, { maxTraceRows: 30 });
    expect(byRows.stoppedBy).toBe('maxTraceRows');
  });

  test('forced values on gate outputs (Phase 2 hook) match true value', () => {
    const forced = new Int8Array(t.netCount).fill(-1);
    forced[t.addressToNet.get('8')] = 0;
    const gd = simulateGateDelay(t, spaced, { forced });
    const tv = simulateTrueValue(t, spaced, { forced });
    expect([...gd.finalValues]).toEqual([...getTrueValueRow(tv, 1)]);
  });

  test('progress callbacks are throttled to one per 100 ms of the injected clock', () => {
    let now = 0;
    const calls = [];
    const { stimulus } = generateStimulus(t, { preset: 'random', count: 5000, spacing: 1 });
    // Each clock read advances 60 ms, so a callback fires on every second check (8192 events apart).
    const r = simulateGateDelay(t, stimulus, { internal: { clock: () => (now += 60) } }, (p) =>
      calls.push(p),
    );
    expect(calls.length).toBeGreaterThan(0);
    expect(calls.length).toBeLessThanOrEqual(Math.ceil(r.stats.eventsProcessed / 8192));
    expect(calls[0]).toMatchObject({ phase: 'gate-delay' });
    expect(Object.keys(calls[0]).sort()).toEqual(
      [
        'eventsProcessed',
        'phase',
        'queueSize',
        'rowCount',
        'rowsApplied',
        'simTime',
        'traceRows',
      ].sort(),
    );
  });
});
