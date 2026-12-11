#!/usr/bin/env node
// Measures the spec §12 engine targets on generated circuits:
//   parse a 10,000-line .isc < 200 ms; true value 1,000 vectors × 5,000 gates < 1 s;
//   gate delay ≥ 1 M events/s.
import { performance } from 'node:perf_hooks';
import {
  generateStimulus,
  parseIsc,
  simulateGateDelay,
  simulateTrueValue,
} from '../src/engine/index.js';
import { randomCircuitText } from './lib/randomCircuit.mjs';

const best = (n, fn) => {
  let t = Infinity;
  let out;
  for (let i = 0; i < n; i++) {
    const t0 = performance.now();
    out = fn();
    t = Math.min(t, performance.now() - t0);
  }
  return { ms: t, out };
};

const { text } = randomCircuitText({
  seed: 7,
  pis: 64,
  gates: 5000,
  maxFanin: 3,
  window: 300,
  name: 'bench5000',
});
const lineCount = text.split('\n').length;
const parse = best(5, () => parseIsc(text, { fileName: 'bench5000.isc' }));
const circuit = parse.out.circuit;
if (!circuit) throw new Error('generated circuit failed to parse');

const { stimulus: stim1000 } = generateStimulus(circuit, { preset: 'random', count: 1000 });
const tv = best(3, () => simulateTrueValue(circuit, stim1000));

const { stimulus: dense } = generateStimulus(circuit, { preset: 'random', count: 400, spacing: 4 });
const gd = best(3, () =>
  simulateGateDelay(circuit, dense, { includeBranchesInTrace: false, maxTraceRows: 50_000_000 }),
);
const eventsPerSec = gd.out.stats.eventsProcessed / (gd.ms / 1000);

const rows = [
  ['parse', `${lineCount} lines`, `${parse.ms.toFixed(1)} ms`, '< 200 ms', parse.ms < 200],
  [
    'true value',
    `1000 vectors × ${circuit.stats.gates} gates`,
    `${tv.ms.toFixed(1)} ms`,
    '< 1000 ms',
    tv.ms < 1000,
  ],
  [
    'gate delay',
    `${gd.out.stats.eventsProcessed.toLocaleString('en')} events`,
    `${(eventsPerSec / 1e6).toFixed(2)} M events/s`,
    '≥ 1 M events/s',
    eventsPerSec >= 1e6,
  ],
];
console.log(
  `circuit: ${circuit.stats.pis} PI, ${circuit.stats.gates} gates, ${circuit.netCount} nets, depth ${circuit.stats.depth}`,
);
for (const [what, size, result, target, ok] of rows) {
  console.log(
    `${ok ? 'PASS' : 'FAIL'}  ${what.padEnd(11)} ${size.padEnd(32)} ${result.padEnd(20)} target ${target}`,
  );
}
if (rows.some((r) => !r[4])) process.exit(1);
