import { describe, expect, test } from 'vitest';
import { generateStimulus, supportsPdfPreset } from '../../src/engine/generators.js';
import { rowVectorString } from '../../src/engine/stimulusParser.js';
import { fixture, loadCourse, parseOk } from '../helpers.js';

const { circuit: t } = loadCourse('t');
const { circuit: b1 } = loadCourse('b1');
const rows = (s) => Array.from({ length: s.rowCount }, (_, r) => rowVectorString(s, r));

describe('stimulus generators', () => {
  test('PDF presets reproduce the course stimuli exactly', () => {
    expect(supportsPdfPreset(t)).toBe(true);
    expect(generateStimulus(t, { preset: 'pdf' })).toMatchObject({
      name: 't_pdf.vec',
      text: fixture('t_pdf.vec'),
    });
    expect(generateStimulus(t, { preset: 'pdf-spaced' })).toMatchObject({
      name: 't_spaced.vec',
      text: fixture('t_spaced.vec'),
    });
    expect(() => generateStimulus(b1, { preset: 'pdf' })).toThrow(/circuit t/);
  });

  test('seeded random is reproducible; the seed defaults to the circuit name', () => {
    const a = generateStimulus(b1, { preset: 'random', count: 20 });
    const b = generateStimulus(b1, { preset: 'random', count: 20, seed: 'b1' });
    const c = generateStimulus(b1, { preset: 'random', count: 20, seed: 'other' });
    expect(a.text).toBe(b.text);
    expect(a.text).not.toBe(c.text);
    expect(a.stimulus.rowCount).toBe(20);
    expect(a.name).toBe('b1_random20.vec');
    expect(rows(a.stimulus).every((r) => /^[01]{3}$/.test(r))).toBe(true);
  });

  test('exhaustive, walking-one, all-0, all-1', () => {
    expect(rows(generateStimulus(b1, { preset: 'exhaustive' }).stimulus)).toEqual([
      '000',
      '001',
      '010',
      '011',
      '100',
      '101',
      '110',
      '111',
    ]);
    expect(rows(generateStimulus(t, { preset: 'walking-one' }).stimulus)).toEqual([
      '10000',
      '01000',
      '00100',
      '00010',
      '00001',
    ]);
    expect(rows(generateStimulus(t, { preset: 'all-0' }).stimulus)).toEqual(['00000']);
    expect(rows(generateStimulus(t, { preset: 'all-1' }).stimulus)).toEqual(['11111']);
  });

  test('exhaustive is limited to 12 primary inputs', () => {
    const pis = Array.from({ length: 13 }, (_, i) => `${i + 1} ${i + 1}gat inpt`).join('\n');
    const { circuit } = parseOk(`${pis}\n20 20gat and\n 1 2 3 4 5 6 7 8 9 10 11 12 13`);
    expect(() => generateStimulus(circuit, { preset: 'exhaustive' })).toThrow(/12 primary inputs/);
  });

  test('a spacing adds a time column k·Δ; no spacing leaves rows untimed', () => {
    expect([...generateStimulus(t, { preset: 'walking-one', spacing: 8 }).stimulus.times]).toEqual([
      0, 8, 16, 24, 32,
    ]);
    expect(generateStimulus(t, { preset: 'walking-one' }).stimulus.times).toBeNull();
  });
});
