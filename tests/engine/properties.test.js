import { describe, expect, test } from 'vitest';
import fc from 'fast-check';
import { parseIsc } from '../../src/engine/iscParser.js';
import { parseStimulus } from '../../src/engine/stimulusParser.js';
import { simulateGateDelay } from '../../src/engine/eventSim.js';
import { getTrueValueRow, simulateTrueValue } from '../../src/engine/trueValueSim.js';
import { mulberry32 } from '../../src/engine/generators.js';
import { randomCircuitText, randomStimulusText } from '../../scripts/lib/randomCircuit.mjs';

// Spec §15 property tests on random acyclic circuits and random stimuli:
// (a) final gate-delay state = true value of the last row
// (b) identical trace with and without the `projected` optimisation
// (c) identical results when the events of a time step are shuffled
// (d) every gate-output change at t has a change on one of its input pins at t − delay(gate)

/** Builds a random circuit + stimulus from one integer seed (fast-check reports the seed). */
function scenario(seed) {
  const rnd = mulberry32(seed);
  const pis = 1 + Math.floor(rnd() * 6);
  const gates = 1 + Math.floor(rnd() * 30);
  const { text, pis: piNames } = randomCircuitText({ seed, pis, gates, maxFanin: 4, window: 8 });
  const { circuit, diagnostics } = parseIsc(text);
  if (!circuit)
    throw new Error(`generator produced an invalid circuit: ${JSON.stringify(diagnostics)}`);
  const timed = rnd() < 0.8;
  const stimText = randomStimulusText(seed ^ 0x5bd1e995, piNames, {
    rows: 1 + Math.floor(rnd() * 8),
    timed,
    uz: rnd() < 0.5 ? 0.15 : 0,
    maxGap: 1 + Math.floor(rnd() * 8),
    dropPis: true,
  });
  const { stimulus } = parseStimulus(stimText, circuit);
  if (!stimulus) throw new Error('generator produced an invalid stimulus');
  const delays =
    rnd() < 0.5
      ? {}
      : {
          NOT: 1 + Math.floor(rnd() * 3),
          AND: 1 + Math.floor(rnd() * 4),
          OR: 1 + Math.floor(rnd() * 4),
          XOR: 1 + Math.floor(rnd() * 5),
          NAND: 2,
          NOR: 3,
          BUF: 1,
        };
  return { circuit, stimulus, options: { delays } };
}

const traceKey = (r) => {
  const parts = [];
  for (let i = 0; i < r.trace.length; i++) {
    parts.push(`${r.trace.time[i]}:${r.trace.net[i]}:${r.trace.old[i]}>${r.trace.new[i]}`);
  }
  return parts.join(' ');
};

const RUNS = 300;

describe('gate-delay properties on random circuits', () => {
  test('(a) final state equals the true value of the last row', () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 2 ** 31 - 1 }), (seed) => {
        const { circuit, stimulus, options } = scenario(seed);
        const gd = simulateGateDelay(circuit, stimulus, options);
        const tv = simulateTrueValue(circuit, stimulus, options);
        expect([...gd.finalValues]).toEqual([...getTrueValueRow(tv, stimulus.rowCount - 1)]);
      }),
      { numRuns: RUNS },
    );
  });

  test('(b) the projected check does not change the trace or the settle report', () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 2 ** 31 - 1 }), (seed) => {
        const { circuit, stimulus, options } = scenario(seed);
        const a = simulateGateDelay(circuit, stimulus, options);
        const b = simulateGateDelay(circuit, stimulus, {
          ...options,
          internal: { projectedCheck: false },
        });
        expect(traceKey(b)).toBe(traceKey(a));
        expect([...b.settle.state]).toEqual([...a.settle.state]);
        expect([...b.settle.lastChange]).toEqual([...a.settle.lastChange]);
      }),
      { numRuns: RUNS },
    );
  });

  test('(c) shuffling the events of a time step changes nothing', () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 2 ** 31 - 1 }), fc.integer(), (seed, shuffleSeed) => {
        const { circuit, stimulus, options } = scenario(seed);
        const a = simulateGateDelay(circuit, stimulus, options);
        const b = simulateGateDelay(circuit, stimulus, {
          ...options,
          internal: { shuffle: mulberry32(shuffleSeed), projectedCheck: false },
        });
        expect(traceKey(b)).toBe(traceKey(a));
        expect([...b.finalValues]).toEqual([...a.finalValues]);
      }),
      { numRuns: RUNS },
    );
  });

  test('(d) every gate-output change is caused by an input-pin change one gate delay earlier', () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 2 ** 31 - 1 }), (seed) => {
        const { circuit: c, stimulus, options } = scenario(seed);
        const r = simulateGateDelay(c, stimulus, options);
        const changed = new Set();
        for (let i = 0; i < r.trace.length; i++)
          changed.add(`${r.trace.time[i]}:${r.trace.net[i]}`);
        for (let i = 0; i < r.trace.length; i++) {
          const g = r.trace.net[i];
          if (c.kind[g] !== 1) continue; // gate outputs only
          const t = r.trace.time[i] - r.config.delayByNet[g];
          let caused = false;
          for (let p = c.faninStart[g]; p < c.faninStart[g + 1] && !caused; p++) {
            caused = changed.has(`${t}:${c.faninNet[p]}`);
          }
          expect(caused, `net ${c.names[g]} at t=${r.trace.time[i]}`).toBe(true);
        }
      }),
      { numRuns: RUNS },
    );
  });

  test('vectors spaced by more than the critical delay always settle', () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 2 ** 31 - 1 }), (seed) => {
        const { circuit, stimulus, options } = scenario(seed);
        const untimed = { ...stimulus, times: null };
        const r = simulateGateDelay(circuit, untimed, options);
        expect([...r.settle.state].every((s) => s === 0)).toBe(true);
        for (let k = 0; k < r.rowTimes.length; k++) {
          const last = r.settle.lastChange[k];
          if (last >= 0) expect(last - r.rowTimes[k]).toBeLessThanOrEqual(r.config.criticalDelay);
        }
      }),
      { numRuns: 150 },
    );
  });
});
