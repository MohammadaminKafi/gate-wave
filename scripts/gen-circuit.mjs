#!/usr/bin/env node
// Writes a random acyclic .isc circuit (course dialect), e.g. for load testing the app:
//   node scripts/gen-circuit.mjs --pis 64 --gates 5000 --seed 7 --out big.isc
import { writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { randomCircuitText } from './lib/randomCircuit.mjs';

const { values } = parseArgs({
  options: {
    pis: { type: 'string', default: '16' },
    gates: { type: 'string', default: '200' },
    seed: { type: 'string', default: '1' },
    fanin: { type: 'string', default: '3' },
    window: { type: 'string', default: '300' },
    name: { type: 'string' },
    out: { type: 'string' },
  },
});
const gates = Number(values.gates);
const { text } = randomCircuitText({
  seed: Number(values.seed),
  pis: Number(values.pis),
  gates,
  maxFanin: Number(values.fanin),
  window: Number(values.window),
  name: values.name ?? `random${gates}`,
});
if (values.out) {
  writeFileSync(values.out, text);
  console.error(`wrote ${values.out} (${text.split('\n').length} lines)`);
} else {
  process.stdout.write(text);
}
