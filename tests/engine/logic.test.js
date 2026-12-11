import { describe, expect, test } from 'vitest';
import { evaluate, parseValueChar, valueChar, GATE_TYPE_NAMES } from '../../src/engine/logic.js';

// AT-04: logic matches spec §6.3 for every gate type, fanin 1–4, including Z read as U.

const U = 2;
const Z = 3;
const ALL = [0, 1, U, Z];

/** Independent reference written from the prose of spec §6.3. */
function reference(type, inputs) {
  const v = inputs.map((x) => (x === Z ? U : x)); // Z at a gate input reads as U
  const any = (x) => v.includes(x);
  const invert = (x) => (x === U ? U : 1 - x);
  switch (type) {
    case 'AND':
      return any(0) ? 0 : any(U) ? U : 1;
    case 'NAND':
      return invert(reference('AND', inputs));
    case 'OR':
      return any(1) ? 1 : any(U) ? U : 0;
    case 'NOR':
      return invert(reference('OR', inputs));
    case 'XOR':
      return any(U) ? U : v.filter((x) => x === 1).length % 2;
    case 'XNOR':
      return invert(reference('XOR', inputs));
    case 'NOT':
      return invert(v[0]);
    case 'BUF':
      return v[0];
    default:
      throw new Error(type);
  }
}

function* combos(k) {
  if (k === 0) {
    yield [];
    return;
  }
  for (const rest of combos(k - 1)) for (const x of ALL) yield [...rest, x];
}

// The two-input tables printed in spec §6.3 (rows a, columns b; order 0 1 U Z).
const TABLES = {
  AND: ['0000', '01UU', '0UUU', '0UUU'],
  OR: ['01UU', '1111', 'U1UU', 'U1UU'],
  XOR: ['01UU', '10UU', 'UUUU', 'UUUU'],
};

describe('logic (AT-04)', () => {
  test.each(Object.keys(TABLES))('%s matches the printed two-input table', (type) => {
    for (const a of ALL) {
      for (const b of ALL) {
        expect(valueChar(evaluate(type, [a, b]))).toBe(TABLES[type][a][b]);
      }
    }
  });

  for (const type of GATE_TYPE_NAMES) {
    const fanins = type === 'NOT' || type === 'BUF' ? [1] : [1, 2, 3, 4];
    test(`${type}: every input combination, fanin ${fanins.join('–')}`, () => {
      let checked = 0;
      for (const k of fanins) {
        for (const inputs of combos(k)) {
          const out = evaluate(type, inputs);
          expect(out, `${type}(${inputs.map(valueChar).join(',')})`).toBe(reference(type, inputs));
          expect(out).not.toBe(Z); // gates never output Z
          checked++;
        }
      }
      expect(checked).toBe(fanins.reduce((s, k) => s + 4 ** k, 0));
    });
  }

  test('NOT/BUF/inverting gates on U and Z', () => {
    expect(evaluate('NOT', [Z])).toBe(U);
    expect(evaluate('BUF', [Z])).toBe(U);
    expect(evaluate('NAND', [0, Z])).toBe(1);
    expect(evaluate('NOR', [1, Z])).toBe(0);
    expect(evaluate('XNOR', [1, 1, Z])).toBe(U);
  });

  test('value characters', () => {
    expect([...'01UuXxZz'].map(parseValueChar)).toEqual([0, 1, U, U, U, U, Z, Z]);
    expect(parseValueChar('2')).toBe(-1);
    expect([0, 1, U, Z].map(valueChar).join('')).toBe('01UZ');
  });
});
