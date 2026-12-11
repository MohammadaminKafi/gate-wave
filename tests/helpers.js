import { readFileSync } from 'node:fs';
import { parseIsc } from '../src/engine/iscParser.js';
import { parseStimulus } from '../src/engine/stimulusParser.js';

export const COURSE_FILES = ['b1', 'majority', 'newapla2', 'newbyte', 'newtag', 'newtpla1', 't'];

/** Reads a test fixture with its exact bytes (latin1 keeps every byte). */
export const fixture = (path) =>
  readFileSync(new URL(`./fixtures/${path}`, import.meta.url), 'latin1');

/** Reads one of the bundled extra circuits. */
export const extraCircuit = (name) =>
  readFileSync(new URL(`../src/assets/extra-circuits/${name}`, import.meta.url), 'latin1');

/** Parses .isc text and fails loudly when it does not produce a circuit. */
export function parseOk(text, fileName = 'test.isc') {
  const result = parseIsc(text, { fileName });
  if (!result.circuit) {
    throw new Error(`expected a circuit, got ${JSON.stringify(result.diagnostics, null, 1)}`);
  }
  return result;
}

export const loadCourse = (name) => parseOk(fixture(`course/${name}.isc`), `${name}.isc`);

/** Parses stimulus text and fails loudly on errors. */
export function stimulusOk(circuit, text, options = {}) {
  const result = parseStimulus(text, circuit, options);
  if (!result.stimulus) {
    throw new Error(`expected a stimulus, got ${JSON.stringify(result.diagnostics, null, 1)}`);
  }
  return result.stimulus;
}

/** Diagnostic codes of a list, in order. */
export const codes = (diagnostics) => diagnostics.map((d) => d.code);

/** Net display names of a list of net indices. */
export const netNames = (circuit, nets) => [...nets].map((n) => circuit.names[n]);

/** Builds `.isc` text in the course dialect from a compact description. */
export function isc(lines) {
  return lines.join('\n');
}
