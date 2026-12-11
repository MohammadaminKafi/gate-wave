import { describe, expect, test } from 'vitest';
import fc from 'fast-check';
import { parseIsc } from '../../src/engine/iscParser.js';
import { simulateTrueValue } from '../../src/engine/trueValueSim.js';
import {
  COURSE_FILES,
  codes,
  extraCircuit,
  fixture,
  loadCourse,
  netNames,
  parseOk,
  stimulusOk,
} from '../helpers.js';

// AT-01: derived statistics of the 7 course files (spec §6.2 table).
const STATS = {
  b1: {
    pis: 3,
    pos: ['10', '18', '19'],
    gates: 16,
    types: { NOT: 5, AND: 6, OR: 4, BUF: 1 },
    stems: 5,
    branches: 15,
    depth: 5,
    crit: 8,
  },
  majority: {
    pis: 5,
    pos: ['17'],
    gates: 12,
    types: { NOT: 6, OR: 3, AND: 3 },
    stems: 2,
    branches: 4,
    depth: 7,
    crit: 12,
  },
  newapla2: {
    pis: 6,
    pos: ['15', '18', '19', '20', '22', '24', '25'],
    gates: 19,
    types: { NOT: 4, AND: 15 },
    stems: 11,
    branches: 27,
    depth: 6,
    crit: 11,
  },
  newbyte: {
    pis: 5,
    pos: ['17', '18', '19', '20', '21', '22', '23', '24'],
    gates: 19,
    types: { NOT: 4, AND: 15 },
    stems: 12,
    branches: 30,
    depth: 5,
    crit: 9,
  },
  newtag: {
    pis: 8,
    pos: ['26'],
    gates: 18,
    types: { NOT: 5, AND: 6, OR: 7 },
    stems: 4,
    branches: 10,
    depth: 8,
    crit: 15,
  },
  newtpla1: {
    pis: 10,
    pos: ['23', '28'],
    gates: 18,
    types: { NOT: 5, AND: 11, OR: 2 },
    stems: 4,
    branches: 9,
    depth: 9,
    crit: 17,
  },
  t: {
    pis: 5,
    pos: ['11', '13'],
    gates: 8,
    types: { NOT: 2, OR: 3, AND: 3 },
    stems: 3,
    branches: 6,
    depth: 4,
    crit: 7,
  },
};

// Documented quirks (spec §6.1): fanout-column mismatches (net: written → derived) …
const W01 = {
  b1: { 1: [3, 4] },
  majority: { 3: [2, 1] },
  newapla2: { 3: [4, 5], 11: [1, 2] },
  newbyte: { 3: [2, 3], 4: [4, 5], 9: [1, 2] },
  newtag: {},
  newtpla1: { 1: [2, 3] },
  t: { 1: [0, 1], 4: [0, 1], 5: [0, 1] },
};
// … and header statistics that disagree with the connections.
const W03 = {
  b1: ['po', 'interior', 'stems', 'branches', 'maxFanout'],
  majority: [],
  newapla2: ['stems', 'branches', 'maxFanout'],
  newbyte: ['stems', 'branches', 'maxFanout'],
  newtag: [],
  newtpla1: ['branches', 'maxFanout'],
  t: [],
};

describe('course files (AT-01)', () => {
  test.each(COURSE_FILES)('%s: statistics', (name) => {
    const { circuit: c, diagnostics } = loadCourse(name);
    const e = STATS[name];
    expect(diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
    expect(c.name).toBe(name);
    expect(c.dialect).toBe('course');
    expect(c.stats.pis).toBe(e.pis);
    expect(netNames(c, c.poNets)).toEqual(e.pos);
    expect(c.stats.gates).toBe(e.gates);
    expect(c.stats.gateTypes).toEqual(e.types);
    expect([c.stats.stems, c.stats.branches]).toEqual([e.stems, e.branches]);
    expect(c.stats.depth).toBe(e.depth);
    expect(c.stats.criticalDelay).toBe(e.crit);
    expect(c.stats.maxFanin).toBe(2);
  });

  test.each(COURSE_FILES)('%s: warnings are exactly the documented quirks', (name) => {
    const { diagnostics } = loadCourse(name);
    const w01 = Object.fromEntries(
      diagnostics.filter((d) => d.code === 'ISC-W01').map((d) => [d.net, [d.written, d.derived]]),
    );
    expect(w01).toEqual(Object.fromEntries(Object.entries(W01[name]).map(([k, v]) => [k, v])));
    expect(diagnostics.filter((d) => d.code === 'ISC-W03').map((d) => d.field)).toEqual(W03[name]);
    expect(codes(diagnostics).every((c) => c === 'ISC-W01' || c === 'ISC-W03')).toBe(true);
  });

  test('b1: header claims 4 POs, the connections give 3', () => {
    const { circuit, diagnostics } = loadCourse('b1');
    expect(circuit.header.po).toBe(4);
    const po = diagnostics.find((d) => d.field === 'po');
    expect(po).toMatchObject({ written: 4, derived: 3, line: 5 });
  });
});

describe('format tolerance (spec §6.1 rules)', () => {
  const t = fixture('course/t.isc');
  const tv = (text) => {
    const { circuit } = parseOk(text);
    const s = stimulusOk(circuit, fixture('t_pdf.vec'));
    return [circuit.names.join(' '), [...simulateTrueValue(circuit, s).values].join('')];
  };
  const reference = tv(t);

  test('LF, CR-only and a trailing newline give the same circuit', () => {
    expect(tv(t.replace(/\r\n/g, '\n'))).toEqual(reference);
    expect(tv(t.replace(/\r\n/g, '\r'))).toEqual(reference);
    expect(tv(`${t}\r\n`)).toEqual(reference);
  });

  test('tabs and extra blank lines are whitespace', () => {
    expect(tv(t.replace(/ {2,}/g, '\t').replace(/\r\n/g, '\r\n\r\n'))).toEqual(reference);
  });

  test('nodes may be defined in any order', () => {
    const lines = t.split('\r\n');
    const header = lines.filter((l) => l.trim().startsWith('*'));
    const body = lines.filter((l) => !l.trim().startsWith('*') && l.trim());
    const blocks = [];
    for (const l of body) {
      if (/^\s*\d+\s+\S+\s+[a-z]/i.test(l)) blocks.push([l]);
      else blocks.at(-1).push(l);
    }
    const shuffled = [...blocks.slice(5).reverse(), ...blocks.slice(0, 5).reverse()];
    expect(tv([...header, ...shuffled.flat()].join('\n'))).toEqual(reference);
  });

  test('comments after * are ignored anywhere on a line; type keywords are case-insensitive', () => {
    const text = t.replace('6gat inv', '6gat INV').replace('>sa1', '>sa1 * trailing comment');
    expect(tv(text)).toEqual(reference);
  });

  test('the circuit name comes from the header, else from the file name', () => {
    expect(parseOk(t, 'x.isc').circuit.name).toBe('t');
    const noHeader = t.replace('Circuit: t', 'no name here');
    expect(parseOk(noHeader, 'folder/My_Circuit.isc').circuit.name).toBe('My_Circuit');
  });

  test('fault annotations are kept for Phase 2', () => {
    const { circuit } = loadCourse('t');
    expect(circuit.faults[circuit.addressToNet.get('2')]).toBe(3); // >sa0 >sa1
    expect(circuit.faults[circuit.addressToNet.get('1')]).toBe(2); // >sa1
  });
});

describe('diagnostics (AT-12)', () => {
  const PI = (a, fo = 1) => `${a} ${a}gat inpt 1 ${fo}`;
  const parse = (...lines) => parseIsc(lines.join('\n'));
  const only = (result) => codes(result.diagnostics);

  test('ISC-E01 unknown gate type', () => {
    const r = parse(PI(1), '2 2gat andd 1 0', ' 1');
    expect(r.circuit).toBeNull();
    expect(only(r)).toEqual(['ISC-E01']);
    expect(r.diagnostics[0].line).toBe(2);
  });

  test('ISC-E02 undefined fanin and undefined from stem', () => {
    expect(only(parse(PI(1), '2 2gat and 2 0', ' 1 7'))).toEqual(['ISC-E02']);
    expect(only(parse(PI(1), '2 2fan from 9gat', '3 3gat not 1 0', ' 2'))).toEqual(['ISC-E02']);
  });

  test('ISC-E03 duplicate address', () => {
    const r = parse(PI(1), '2 2gat not 1 0', ' 1', '2 2dup not 1 0', ' 1');
    expect(only(r)).toEqual(['ISC-E03']);
    expect(r.diagnostics[0].line).toBe(4);
  });

  test('ISC-E04 no fanin, or NOT/BUF with other than one fanin', () => {
    expect(only(parse(PI(1), '2 2gat and 2 0'))).toEqual(['ISC-E04']);
    expect(only(parse(PI(1), PI(3), '2 2gat not 2 0', ' 1 3'))).toEqual(['ISC-E04']);
    expect(only(parse(PI(1), PI(3), '2 2gat buff 2 0', ' 1 3'))).toEqual(['ISC-E04']);
  });

  test('ISC-E05 combinational loop lists the cycle', () => {
    const r = parseIsc(fixture('loop.isc'), { fileName: 'loop.isc' });
    expect(r.circuit).toBeNull();
    expect(only(r)).toEqual(['ISC-E05']);
    expect(r.diagnostics[0].cycle).toEqual(['4', '5', '3']);
  });

  test('ISC-E06 empty circuit or no primary inputs', () => {
    expect(only(parseIsc(''))).toEqual(['ISC-E06']);
    expect(only(parseIsc('* only comments\n*\n'))).toEqual(['ISC-E06']);
    expect(only(parse('1 1gat not 1 0', ' 1'))).toEqual(['ISC-E06']);
  });

  test('ISC-E07 malformed lines', () => {
    expect(only(parse(PI(1), 'hello world'))).toEqual(['ISC-E07']);
    expect(only(parse(' 1 2', PI(1)))).toEqual(['ISC-E07']);
    expect(only(parse(PI(1), ' 1'))).toEqual(['ISC-E07']); // integer-only line after a PI
    expect(only(parse(PI(1), '2 2gat not 1 0 banana', ' 1'))).toEqual(['ISC-E07']);
  });

  test('ISC-W01/W02 count columns, ISC-W04 unused PI', () => {
    const r = parse(PI(1, 2), PI(2, 0), '3 3gat and 2 0', ' 1 1', '4 4gat or 3 0', ' 1 3');
    expect(r.circuit).not.toBeNull();
    expect(codes(r.diagnostics).sort()).toEqual(['ISC-W01', 'ISC-W01', 'ISC-W02', 'ISC-W04']);
    expect(netNames(r.circuit, r.circuit.poNets)).toEqual(['2', '4']); // unused PI counts as a PO
  });

  test('ISC-W03 header statistics', () => {
    const text = fixture('course/t.isc').replace(
      'fanout stems ...     6',
      'fanout stems ...     7',
    );
    const r = parseIsc(text);
    expect(r.diagnostics.find((d) => d.code === 'ISC-W03')).toMatchObject({
      field: 'branches',
      written: 7,
      derived: 6,
    });
  });

  test('broken.isc demo file reports every problem', () => {
    const r = parseIsc(extraCircuit('broken.isc'), { fileName: 'broken.isc' });
    expect(r.circuit).toBeNull();
    expect(codes(r.diagnostics).sort()).toEqual([
      'ISC-E01',
      'ISC-E02',
      'ISC-E03',
      'ISC-E04',
      'ISC-E07',
    ]);
    expect(r.diagnostics.every((d) => d.line > 0 && d.hint)).toBe(true);
  });

  test('a flood of bad lines is capped per code', () => {
    const r = parseIsc(Array.from({ length: 1000 }, () => 'x y').join('\n'));
    const e07 = r.diagnostics.filter((d) => d.code === 'ISC-E07');
    expect(e07.length).toBe(201);
    expect(e07.at(-1).suppressed).toBe(800);
  });

  test('arbitrary text never throws', () => {
    const alphabet = fc.constantFrom(...' \t\r\n0123456789*>abcdefginprstuvx_'.split(''));
    fc.assert(
      fc.property(fc.array(alphabet, { maxLength: 400 }), (chars) => {
        const r = parseIsc(chars.join(''));
        expect(Array.isArray(r.diagnostics)).toBe(true);
      }),
      { numRuns: 400 },
    );
  });
});
