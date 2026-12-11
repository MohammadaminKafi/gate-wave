import { describe, expect, test } from 'vitest';
import fc from 'fast-check';
import { parseStimulus, rowVectorString, stimulusToText } from '../../src/engine/stimulusParser.js';
import { simulateTrueValue } from '../../src/engine/trueValueSim.js';
import { codes, fixture, loadCourse, netNames, stimulusOk } from '../helpers.js';

const { circuit: t } = loadCourse('t');
const parse = (text, opts) => parseStimulus(text, t, opts);

describe('stimulus format (AT-05)', () => {
  test('the PDF waveform parses with header order 3 1 5 2 4', () => {
    const s = stimulusOk(t, fixture('t_pdf.vec'), { name: 't_pdf.vec' });
    expect(s.ids).toEqual(['3', '1', '5', '2', '4']);
    expect(netNames(t, s.nets)).toEqual(['3', '1', '5', '2', '4']);
    expect([...s.times]).toEqual([0, 1]);
    expect([rowVectorString(s, 0), rowVectorString(s, 1)]).toEqual(['10110', '01001']);
    expect(s.missing.length).toBe(0);
  });

  test('the k-th value goes to the k-th header identifier, not the k-th PI', () => {
    const r = simulateTrueValue(t, stimulusOk(t, fixture('t_pdf.vec')));
    const v = (id) => r.values[t.addressToNet.get(id)];
    expect(['1', '2', '3', '4', '5'].map(v)).toEqual([0, 1, 1, 0, 1]);
  });

  test('accepted variants: names, no "Input:", separated values, comments, U/X/Z', () => {
    const variants = [
      'Input: 3gat 1gat 5gat 2gat 4gat time\n10110 0\n01001 1',
      '3 1 5 2 4 time\n10110 0\n01001 1',
      'input:3 1 5 2 4\n1 0 1 1 0 0\n0 1 0 0 1 1',
      '# comment\n// another\n\nInput: 3 1 5 2 4   time\n\n10110              0\n01001              1\n',
    ];
    for (const text of variants) {
      const s = stimulusOk(t, text);
      expect([rowVectorString(s, 0), rowVectorString(s, 1), ...s.times]).toEqual([
        '10110',
        '01001',
        0,
        1,
      ]);
    }
    const s = stimulusOk(t, 'Input: 3 1 5 2 4\nuXzZ1');
    expect(rowVectorString(s, 0)).toBe('UUZZ1');
    expect(s.times).toBeNull();
  });

  test('round trip through stimulusToText', () => {
    const s = stimulusOk(t, fixture('t_spaced.vec'));
    expect(stimulusToText(s, t)).toBe(fixture('t_spaced.vec'));
  });
});

describe('stimulus diagnostics (AT-12)', () => {
  const only = (text, opts) => codes(parse(text, opts).diagnostics);
  test.each([
    ['STM-E01', 'Input: 3 1 5 2 9\n10110'],
    ['STM-E01', 'Input: 3 1 5 2 6\n10110'], // 6 is a gate, not a PI
    ['STM-E02', 'Input: 3 1 5 2 3\n10110'],
    ['STM-E03', 'Input: 3 1 5 2 4\n1011'],
    ['STM-E03', 'Input: 3 1 5 2 4\n10110 0 7'],
    ['STM-E04', 'Input: 3 1 5 2 4\n1 0 1 1 q'],
    ['STM-E05', 'Input: 3 1 5 2 4 time\n10110 5\n01001 5'],
    ['STM-E06', 'Input: 3 1 5 2 4 time\n10110 0\n01001'],
    ['STM-E07', '10110 0\n01001 1'],
    ['STM-E07', ''],
    ['STM-E08', 'Input: 3 1 5 2 4 time\n10110 -1'],
    ['STM-E08', 'Input: 3 1 5 2 4 time\n10110 9999999999'],
    ['STM-E09', 'Input: 3 1 5 2 4 time'],
  ])('%s: %j', (code, text) => {
    const r = parse(text);
    expect(r.stimulus).toBeNull();
    expect(only(text)).toEqual([code]);
  });

  test('STM-W01: a PI missing from the header is held at U', () => {
    const r = parse('Input: 3 1 5 2 time\n1011 0');
    expect(codes(r.diagnostics)).toEqual(['STM-W01']);
    expect(netNames(t, r.stimulus.missing)).toEqual(['4']);
    const tv = simulateTrueValue(t, r.stimulus);
    expect(tv.values[t.addressToNet.get('4')]).toBe(2);
  });

  test('STM-W02: no time column (warning for waveforms, info for test patterns)', () => {
    expect(parse('Input: 3 1 5 2 4\n10110').diagnostics[0]).toMatchObject({
      code: 'STM-W02',
      severity: 'warning',
    });
    expect(parse('Input: 3 1 5 2 4\n10110', { kind: 'patterns' }).diagnostics[0]).toMatchObject({
      code: 'STM-W02',
      severity: 'info',
    });
  });

  test('arbitrary text never throws', () => {
    const alphabet = fc.constantFrom(...' \n0123456789UXZ:Inputime#/'.split(''));
    fc.assert(
      fc.property(fc.array(alphabet, { maxLength: 300 }), (chars) => {
        expect(Array.isArray(parse(chars.join('')).diagnostics)).toBe(true);
      }),
      { numRuns: 400 },
    );
  });
});
