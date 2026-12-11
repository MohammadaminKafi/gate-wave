import { describe, expect, test } from 'vitest';
import { resolveNet, KIND_BRANCH } from '../../src/engine/circuit.js';
import { codes, loadCourse, netNames, parseOk } from '../helpers.js';

const pinsOf = (c, g) => {
  const out = [];
  for (let i = c.faninStart[g]; i < c.faninStart[g + 1]; i++) out.push(c.names[c.faninNet[i]]);
  return out;
};
const net = (c, id) => {
  const n = resolveNet(c, id);
  if (n < 0) throw new Error(`no net ${id}`);
  return n;
};

describe('circuit t (AT-03)', () => {
  const { circuit: c } = loadCourse('t');

  test('display order: PIs and gates by address, each followed by its branches', () => {
    expect(c.names.join(' ')).toBe('1 2 2_1 2_2 3 3_1 3_2 4 5 6 7 8 8_1 8_2 9 10 11 12 13');
  });

  test('branch naming and the gate each branch drives (spec §6.2 table)', () => {
    const drives = {};
    for (let n = 0; n < c.netCount; n++) {
      if (c.kind[n] !== KIND_BRANCH) continue;
      expect(c.fanoutStart[n + 1] - c.fanoutStart[n]).toBe(1);
      drives[c.names[n]] = c.names[c.fanoutGate[c.fanoutStart[n]]];
    }
    expect(drives).toEqual({
      '2_1': '10',
      '2_2': '12',
      '3_1': '6',
      '3_2': '9',
      '8_1': '10',
      '8_2': '13',
    });
  });

  test('gate inputs read branches of stems, direct nets otherwise', () => {
    const pins = Object.fromEntries([...c.gateNets].map((g) => [c.names[g], pinsOf(c, g)]));
    expect(pins).toEqual({
      6: ['3_1'],
      7: ['4'],
      8: ['6', '7'],
      9: ['1', '3_2'],
      10: ['2_1', '8_1'],
      11: ['9', '10'],
      12: ['2_2', '5'],
      13: ['8_2', '12'],
    });
  });

  test('levels and topological order', () => {
    const level = Object.fromEntries([...c.gateNets].map((g) => [c.names[g], c.level[g]]));
    expect(level).toEqual({ 6: 1, 7: 1, 9: 1, 12: 1, 8: 2, 10: 3, 13: 3, 11: 4 });
    const pos = new Map([...c.topo].map((g, i) => [g, i]));
    for (const g of c.topo) {
      for (let i = c.faninStart[g]; i < c.faninStart[g + 1]; i++) {
        const src = c.stemOf[c.faninNet[i]];
        if (pos.has(src)) expect(pos.get(src)).toBeLessThan(pos.get(g));
      }
    }
  });

  test('identifiers resolve by address, display name, original name or alias', () => {
    expect(c.names[net(c, '11')]).toBe('11');
    expect(c.names[net(c, '11gat')]).toBe('11');
    expect(c.names[net(c, '11GAT')]).toBe('11');
    expect(c.names[net(c, '2_1')]).toBe('2_1');
    expect(resolveNet(c, 'nope')).toBe(-1);
    expect(c.aliases[net(c, '8')]).toEqual(['8gat']);
  });
});

describe('ISCAS-85 "from" branches (non-conformant cases)', () => {
  test('an unused from-branch is a PO tap (ISC-W05)', () => {
    const { circuit: c, diagnostics } = parseOk(
      [
        '1 1gat inpt',
        '2 2gat inpt',
        '3 3fan from 1gat',
        '4 4fan from 1gat',
        '5 5gat and',
        ' 3 2',
      ].join('\n'),
    );
    expect(codes(diagnostics)).toEqual(['ISC-W05']);
    expect(c.names.join(' ')).toBe('1 1_1 1_2 2 5');
    expect(netNames(c, c.poNets)).toEqual(['1_2', '5']);
    expect(c.names[net(c, '3fan')]).toBe('1_1');
    expect(c.names[net(c, '4')]).toBe('1_2');
  });

  test('a stem used directly and through a from-line gets one branch per pin', () => {
    const { circuit: c } = parseOk(
      ['1 1gat inpt', '2 2fan from 1gat', '3 3gat not', ' 2', '4 4gat buf', ' 1'].join('\n'),
    );
    expect(c.names.join(' ')).toBe('1 1_1 1_2 3 4');
    expect(pinsOf(c, net(c, '3'))).toEqual(['1_1']);
    expect(pinsOf(c, net(c, '4'))).toEqual(['1_2']);
    expect(c.aliases[net(c, '1_1')]).toEqual(['2', '2fan']);
  });

  test('a from-line on a net with fanout 1 is just an alias of the stem', () => {
    const { circuit: c } = parseOk(
      ['1 1gat inpt', '2 2fan from 1gat', '3 3gat not', ' 2'].join('\n'),
    );
    expect(c.names.join(' ')).toBe('1 3');
    expect(c.names[net(c, '2fan')]).toBe('1');
  });

  test('a from-line used by two pins yields two branches', () => {
    const { circuit: c } = parseOk(
      [
        '1 1gat inpt',
        '2 2gat inpt',
        '3 3fan from 1gat',
        '4 4gat and',
        ' 3 2',
        '5 5gat or',
        ' 3 2',
      ].join('\n'),
    );
    expect(c.names.join(' ')).toBe('1 1_1 1_2 2 2_1 2_2 4 5');
    expect(pinsOf(c, net(c, '5'))).toEqual(['1_2', '2_2']);
  });
});
