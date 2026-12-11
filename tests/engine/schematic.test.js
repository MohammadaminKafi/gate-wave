import { describe, expect, test } from 'vitest';
import fc from 'fast-check';
import { parseIsc } from '../../src/engine/iscParser.js';
import { simulateGateDelay } from '../../src/engine/eventSim.js';
import { mulberry32 } from '../../src/engine/generators.js';
import {
  countInversions,
  layoutSchematic,
  SCHEMATIC_LIMITS,
} from '../../src/engine/schematic/layout.js';
import { schematicToSvg, wirePath } from '../../src/engine/schematic/svg.js';
import { gateShape, gateSize, leadEnd, pinOffset } from '../../src/engine/schematic/symbols.js';
import { T_AND, T_NAND, T_NOT, T_OR, T_XOR } from '../../src/engine/logic.js';
import { randomCircuitText } from '../../scripts/lib/randomCircuit.mjs';
import {
  COURSE_FILES,
  extraCircuit,
  fixture,
  loadCourse,
  parseOk,
  stimulusOk,
} from '../helpers.js';
import { checkLayout } from './schematicCheck.js';

const t = () => loadCourse('t').circuit;
const net = (c, name) => c.names.indexOf(name);
const names = (c, list) => list.map((n) => c.names[n]);

describe('schematic layout', () => {
  test.each(COURSE_FILES)('%s: every pin is wired and nothing overlaps', (file) => {
    const { circuit: c } = loadCourse(file);
    const L = layoutSchematic(c);
    expect(L.tooLarge).toBe(false);
    expect(checkLayout(c, L)).toEqual([]);
    expect(L.gates).toHaveLength(c.gateNets.length);
    expect(L.inputs.map((p) => p.net).sort((a, b) => a - b)).toEqual([...c.piNets]);
    expect(L.outputs.map((p) => p.net)).toEqual([...c.poNets]);
    expect(L.outputs.every((p) => p.po)).toBe(true);
    expect(L.inputs.some((p) => p.cut)).toBe(false);
  });

  test.each(['c17.isc', 'full_adder.isc', 'wide_gates.isc'])('%s (extra circuit)', (file) => {
    const c = parseOk(extraCircuit(file), file).circuit;
    expect(checkLayout(c, layoutSchematic(c))).toEqual([]);
  });

  test('circuit t: inputs left, gates in the columns of their levels, outputs right', () => {
    const c = t();
    const L = layoutSchematic(c);
    const xOfLevel = new Map();
    for (const g of L.gates) {
      const level = c.level[g.net];
      if (!xOfLevel.has(level)) xOfLevel.set(level, g.x);
      expect(g.x).toBe(xOfLevel.get(level));
    }
    const levels = [...xOfLevel.keys()].sort();
    expect(levels).toEqual([1, 2, 3, 4]);
    for (let i = 1; i < levels.length; i++)
      expect(xOfLevel.get(levels[i])).toBeGreaterThan(xOfLevel.get(levels[i - 1]));
    const firstGate = Math.min(...L.gates.map((g) => g.x));
    const lastGate = Math.max(...L.gates.map((g) => g.x + g.w));
    for (const p of L.inputs) expect(p.x).toBeLessThan(firstGate);
    for (const p of L.outputs) expect(p.x).toBeGreaterThan(lastGate);
    expect(
      names(
        c,
        L.outputs.map((p) => p.net),
      ),
    ).toEqual(['11', '13']);
    // Junction dots on the three stems (2, 3 and 8) only.
    expect(
      names(
        c,
        L.wires.filter((w) => w.dots.length).map((w) => w.root),
      ),
    ).toEqual(['2', '3', '8']);
    expect(L.crossings).toBeLessThanOrEqual(2);
  });

  test('pins are wired to the right nets', () => {
    const c = t();
    const L = layoutSchematic(c);
    const g10 = L.gates.find((g) => c.names[g.net] === '10');
    expect(g10.type).toBe('AND');
    expect(
      names(
        c,
        g10.pins.map((p) => p.net),
      ),
    ).toEqual(['2_1', '8_1']);
    const wire8 = L.wires.find((w) => w.root === net(c, '8'));
    const ends = [];
    for (let i = 0; i < wire8.seg.length; i += 4)
      ends.push(`${wire8.seg[i]},${wire8.seg[i + 1]}`, `${wire8.seg[i + 2]},${wire8.seg[i + 3]}`);
    expect(ends).toContain(`${g10.pins[1].x},${g10.pins[1].y}`);
  });

  test('is deterministic', () => {
    const c = loadCourse('newtpla1').circuit;
    expect(JSON.stringify(layoutSchematic(c))).toBe(JSON.stringify(layoutSchematic(c)));
  });

  test('random circuits: every layout passes the geometric checks', () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 2 ** 31 - 1 }), (seed) => {
        const rnd = mulberry32(seed);
        const { text } = randomCircuitText({
          seed,
          pis: 1 + Math.floor(rnd() * 7),
          gates: 1 + Math.floor(rnd() * 40),
          maxFanin: 1 + Math.floor(rnd() * 5),
          window: 2 + Math.floor(rnd() * 12),
        });
        const { circuit: c } = parseIsc(text);
        if (!c) return;
        expect(checkLayout(c, layoutSchematic(c))).toEqual([]);
        const po = c.poNets[Math.floor(rnd() * c.poNets.length)];
        const cone = layoutSchematic(c, { focus: po, maxGates: 1 + Math.floor(rnd() * 10) });
        expect(checkLayout(c, cone)).toEqual([]);
      }),
      { numRuns: 80 },
    );
  });

  test('a circuit over the gate limit is reported, not drawn', () => {
    const c = t();
    expect(layoutSchematic(c, { maxGates: 3 })).toEqual({
      tooLarge: true,
      gateCount: 8,
      maxGates: 3,
    });
    expect(SCHEMATIC_LIMITS.maxGates).toBe(400);
  });
});

describe('fan-in cones', () => {
  test('cone of 13: only the gates it depends on, with their inputs', () => {
    const c = t();
    const L = layoutSchematic(c, { focus: net(c, '13') });
    expect(checkLayout(c, L)).toEqual([]);
    expect(
      names(
        c,
        L.gates.map((g) => g.net),
      ).sort(),
    ).toEqual(['12', '13', '6', '7', '8']);
    expect(
      names(
        c,
        L.inputs.map((p) => p.net),
      ),
    ).toEqual(['2', '3', '4', '5']);
    expect(L.inputs.some((p) => p.cut)).toBe(false);
    expect(L.outputs).toEqual([expect.objectContaining({ net: net(c, '13'), po: true })]);
    expect(L).toMatchObject({ focus: net(c, '13'), coneGates: 5, truncated: false });
  });

  test('a cone over the limit keeps whole levels and cuts the rest', () => {
    const c = t();
    const L = layoutSchematic(c, { focus: net(c, '13'), maxGates: 2 });
    expect(checkLayout(c, L)).toEqual([]);
    expect(
      names(
        c,
        L.gates.map((g) => g.net),
      ),
    ).toEqual(['13']);
    expect(L.inputs.map((p) => [c.names[p.net], p.cut])).toEqual([
      ['8', true],
      ['12', true],
    ]);
    expect(L).toMatchObject({ truncated: true, coneGates: 5 });
  });

  test('the cone of a primary input or a branch', () => {
    const c = t();
    const pi = layoutSchematic(c, { focus: net(c, '2') });
    expect(pi.gates).toEqual([]);
    expect(checkLayout(c, pi)).toEqual([]);
    expect(pi.outputs).toEqual([expect.objectContaining({ net: net(c, '2'), po: false })]);
    const branch = layoutSchematic(c, { focus: net(c, '8_2') });
    expect(checkLayout(c, branch)).toEqual([]);
    expect(
      names(
        c,
        branch.gates.map((g) => g.net),
      ).sort(),
    ).toEqual(['6', '7', '8']);
    expect(
      names(
        c,
        branch.outputs.map((p) => p.net),
      ),
    ).toEqual(['8_2']);
  });

  test('an unknown focus is an error', () => {
    expect(() => layoutSchematic(t(), { focus: 99 })).toThrow(RangeError);
  });
});

describe('gate symbols', () => {
  test('box size grows with the fanin; pins are spread evenly', () => {
    expect(gateSize(T_AND, 2).h).toBe(32);
    expect(gateSize(T_AND, 5).h).toBe(80);
    expect([0, 1, 2].map((p) => pinOffset(48, 3, p))).toEqual([8, 24, 40]);
    expect(gateSize(T_NAND, 2).w).toBeGreaterThan(gateSize(T_AND, 2).w); // the bubble
    expect(gateSize(T_XOR, 2).bodyX).toBeGreaterThan(gateSize(T_OR, 2).bodyX); // the extra curve
  });

  test('input leads end on the curved back of OR gates and the flat back of AND gates', () => {
    const { bodyX } = gateSize(T_AND, 2);
    expect(leadEnd(T_AND, 32, 8)).toBe(bodyX);
    expect(leadEnd(T_OR, 32, 16)).toBeGreaterThan(leadEnd(T_OR, 32, 8));
    expect(leadEnd(T_OR, 32, 0)).toBe(bodyX);
  });

  test('shapes: bubbles only on inverting gates, a back curve only on XOR / XNOR', () => {
    expect(gateShape(T_NOT, 1, 0, 0).bubble).toMatchObject({ r: 4 });
    expect(gateShape(T_AND, 2, 0, 0).bubble).toBeNull();
    expect(gateShape(T_XOR, 2, 0, 0).back).toMatch(/^M/);
    expect(gateShape(T_OR, 2, 0, 0).back).toBeNull();
  });
});

describe('schematic SVG', () => {
  const values = () => {
    const c = t();
    const stimulus = stimulusOk(c, fixture('t_pdf.vec'));
    return simulateGateDelay(c, stimulus).finalValues;
  };

  test('circuit t with the values after the PDF example (snapshot)', async () => {
    const c = t();
    const L = layoutSchematic(c);
    const options = {
      names: c.names,
      stemOf: c.stemOf,
      values: values(),
      changed: [net(c, '11')],
      title: 't',
      caption: 'values at t = 7 (gate delay)',
    };
    const svg = schematicToSvg(L, options);
    expect(svg).toBe(schematicToSvg(L, options));
    expect(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg"')).toBe(true);
    expect(svg).not.toMatch(/style=|NaN|undefined/);
    for (const name of ['1', '5', '6', '13']) expect(svg).toContain(`>${name}</text>`);
    await expect(svg).toMatchFileSnapshot('./__snapshots__/t_schematic.svg');
  });

  test('without values every wire is drawn plain', () => {
    const c = t();
    const svg = schematicToSvg(layoutSchematic(c), { names: c.names, stemOf: c.stemOf });
    expect(svg).not.toMatch(/stroke-dasharray="5 3"|stroke-width="2.5"/);
    // No value labels: pin values are 9 px text, terminal values 10 px.
    expect(svg).not.toMatch(/font-size="(9|10)"/);
  });

  test('wire paths: one move and one line per segment', () => {
    expect(wirePath([0, 0, 10, 0, 10, 0, 10, 5.555])).toBe('M0 0L10 0M10 0L10 5.56');
  });
});

describe('countInversions', () => {
  test('matches a brute-force count', () => {
    fc.assert(
      fc.property(fc.array(fc.integer({ min: -5, max: 5 }), { maxLength: 40 }), (a) => {
        let brute = 0;
        for (let i = 0; i < a.length; i++)
          for (let j = i + 1; j < a.length; j++) if (a[i] > a[j]) brute++;
        expect(countInversions(a)).toBe(brute);
      }),
    );
  });
});
