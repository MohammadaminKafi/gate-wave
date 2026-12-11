import { describe, expect, test } from 'vitest';
import { resolveNet } from '../../src/engine/circuit.js';
import { generateStimulus } from '../../src/engine/generators.js';
import { simulateTrueValue } from '../../src/engine/trueValueSim.js';
import { extraCircuit, netNames, parseOk } from '../helpers.js';

// AT-02: ISCAS-85 c17 (NAND gates, "from" lines, columns "fanout fanin") parses and matches
// its known truth table.
describe('c17 (AT-02)', () => {
  const { circuit: c, diagnostics } = parseOk(extraCircuit('c17.isc'), 'c17.isc');

  test('parses cleanly as ISCAS-85', () => {
    expect(diagnostics).toEqual([]);
    expect(c.dialect).toBe('iscas85');
    expect(c.countOrder).toBe('fanout-fanin');
    expect(c.names.join(' ')).toBe('1 2 3 3_1 3_2 6 7 10 11 11_1 11_2 16 16_1 16_2 19 22 23');
    expect(netNames(c, c.poNets)).toEqual(['22', '23']);
    expect(c.stats.gateTypes).toEqual({ NAND: 6 });
    expect([c.stats.stems, c.stats.branches, c.stats.depth]).toEqual([3, 6, 3]);
  });

  test('explicit branches are renamed <stem>_<k> and keep address and name as aliases', () => {
    const alias = { 8: '3_1', '9fan': '3_2', 14: '11_1', 15: '11_2', '20fan': '16_1', 21: '16_2' };
    for (const [id, name] of Object.entries(alias)) expect(c.names[resolveNet(c, id)]).toBe(name);
  });

  test('truth table over all 32 input vectors', () => {
    const { stimulus } = generateStimulus(c, { preset: 'exhaustive' });
    expect(stimulus.rowCount).toBe(32);
    const r = simulateTrueValue(c, stimulus);
    const nand = (a, b) => 1 - (a & b);
    const at = (row, id) => r.values[row * c.netCount + resolveNet(c, id)];
    for (let row = 0; row < 32; row++) {
      const [n1, n2, n3, n6, n7] = [1, 2, 3, 6, 7].map((id) => at(row, String(id)));
      const n10 = nand(n1, n3);
      const n11 = nand(n3, n6);
      const n16 = nand(n2, n11);
      const n19 = nand(n11, n7);
      expect([at(row, '22'), at(row, '23')]).toEqual([nand(n10, n16), nand(n16, n19)]);
    }
  });
});
