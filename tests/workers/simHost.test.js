import { describe, expect, test } from 'vitest';
import { unzipSync, strFromU8 } from 'fflate';
import { createSimHost } from '../../src/workers/simHost.js';
import { formatGateDelay } from '../../src/engine/formatters/index.js';
import { endTime, simulateGateDelay } from '../../src/engine/eventSim.js';
import { fixture, loadCourse, stimulusOk } from '../helpers.js';

/** Calls the host like the worker shell does, through structured clone. */
function call(host, type, payload) {
  let result;
  const progress = [];
  host.handle(structuredClone({ id: 1, type, payload }), (reply) => {
    const r = structuredClone(reply);
    if (r.type === 'progress') progress.push(r.payload);
    else result = r;
  });
  if (result.type === 'error') {
    const e = new Error(result.payload.message);
    e.code = result.payload.code;
    e.diagnostics = result.payload.diagnostics;
    throw e;
  }
  return { ...result.payload, _progress: progress };
}

function loadedHost() {
  const host = createSimHost();
  call(host, 'parseCircuit', { key: 'c1', text: fixture('course/t.isc'), fileName: 't.isc' });
  call(host, 'parseStimulus', {
    key: 's1',
    circuitKey: 'c1',
    text: fixture('t_pdf.vec'),
    kind: 'waveform',
    name: 't_pdf.vec',
  });
  call(host, 'parseStimulus', {
    key: 's2',
    circuitKey: 'c1',
    text: fixture('t_spaced.vec'),
    kind: 'patterns',
    name: 't_spaced.vec',
  });
  return host;
}

describe('simulation host (worker side)', () => {
  test('parse replies carry summaries, diagnostics and the net table', () => {
    const host = createSimHost();
    const c = call(host, 'parseCircuit', {
      key: 'c1',
      text: fixture('course/t.isc'),
      fileName: 't.isc',
    });
    expect(c.ok).toBe(true);
    expect(c.summary).toMatchObject({
      name: 't',
      pis: ['1', '2', '3', '4', '5'],
      pos: ['11', '13'],
    });
    expect(c.netTable.names.length).toBe(19);
    expect(c.diagnostics.map((d) => d.code)).toEqual(['ISC-W01', 'ISC-W01', 'ISC-W01']);
    const bad = call(host, 'parseCircuit', { key: 'c2', text: 'garbage', fileName: 'x.isc' });
    expect(bad.ok).toBe(false);
    const s = call(host, 'parseStimulus', {
      key: 's1',
      circuitKey: 'c1',
      text: fixture('t_pdf.vec'),
      kind: 'waveform',
      name: 't_pdf.vec',
    });
    expect(s.summary).toMatchObject({
      rows: 2,
      ids: ['3', '1', '5', '2', '4'],
      timed: true,
      preview: ['10110', '01001'],
    });
  });

  test('run (both): summary, consistency check and row views', () => {
    const host = loadedHost();
    const run = call(host, 'run', {
      key: 'r1',
      circuitKey: 'c1',
      stimulusKey: 's1',
      mode: 'both',
      options: {},
    });
    expect(run.delay).toMatchObject({
      changes: 31,
      settleTime: 5,
      status: 'complete',
      unsettledRows: 1,
    });
    expect(run.consistent).toBe(true);
    expect(run.options.criticalDelay).toBe(7);

    const page = call(host, 'getRows', { runKey: 'r1', view: 'trace', start: 29, count: 10 });
    expect(page.total).toBe(31);
    expect([...page.time]).toEqual([5, 5]);
    const po = call(host, 'getRows', {
      runKey: 'r1',
      view: 'trace',
      start: 0,
      count: 50,
      filter: { poOnly: true },
    });
    expect(po.total).toBe(2);
    expect(po.totalUnfiltered).toBe(31);
    const groups = call(host, 'getRows', {
      runKey: 'r1',
      view: 'traceGroups',
      start: 0,
      count: 10,
    });
    expect([...groups.time]).toEqual([0, 1, 2, 3, 5]);
    expect([...groups.count]).toEqual([9, 11, 4, 5, 2]);
    const tv = call(host, 'getRows', {
      runKey: 'r1',
      view: 'tv',
      start: 0,
      count: 2,
      nets: [16, 18],
    });
    expect([...tv.values]).toEqual([1, 1, 0, 0]);
    const poRows = call(host, 'getRows', { runKey: 'r1', view: 'po', start: 0, count: 10 });
    expect(poRows.inputs).toEqual(['10110', '01001']);
    const settle = call(host, 'getRows', { runKey: 'r1', view: 'settle', start: 0, count: 10 });
    expect([...settle.lastChange]).toEqual([0, 5]);
    expect(call(host, 'getRows', { runKey: 'r1', view: 'final' }).values.length).toBe(19);
    expect(call(host, 'locate', { runKey: 'r1', time: 2 }).index).toBe(20);
  });

  test('waveform segments and exports', () => {
    const host = loadedHost();
    call(host, 'run', {
      key: 'r2',
      circuitKey: 'c1',
      stimulusKey: 's2',
      mode: 'delay',
      options: {},
    });
    const w = call(host, 'getWaveform', { runKey: 'r2', nets: [16], t0: 0, t1: 16, pixels: 800 });
    expect([...w.value]).toEqual([2, 1, 0]);
    expect(w.endTime).toBe(16);
    const vcd = call(host, 'export', { runKey: 'r2', format: 'delay-vcd' });
    const { circuit: t } = loadCourse('t');
    const expected = formatGateDelay(
      simulateGateDelay(
        t,
        stimulusOk(t, fixture('t_spaced.vec'), { name: 't_spaced.vec', kind: 'patterns' }),
      ),
      'vcd',
    );
    expect(new TextDecoder().decode(vcd.bytes)).toBe(expected);
    expect(vcd).toMatchObject({ mime: 'text/x-vcd', ext: 'vcd' });
    const filtered = call(host, 'export', {
      runKey: 'r2',
      format: 'delay-csv',
      filter: { poOnly: true },
    });
    expect(new TextDecoder().decode(filtered.bytes).trim().split('\n').length).toBe(5);
    expect(() => call(host, 'export', { runKey: 'r2', format: 'tv-txt' })).toThrow(
      /no true-value results/,
    );
  });

  test('report pack zip for t with two stimulus sets (AT-14)', () => {
    const host = loadedHost();
    const res = call(host, 'reportPack', {
      circuitKey: 'c1',
      stimulusKeys: ['s1', 's2'],
      options: {},
      mode: 'both',
      createdAt: '2026-12-11T00:00:00Z',
    });
    const files = unzipSync(res.bytes);
    expect(Object.keys(files)).toContain('t_pdf/t_pdf_delay.txt');
    expect(Object.keys(files)).toContain('t_spaced/t_spaced_tv.txt');
    expect(strFromU8(files['README.txt'])).toContain('GateWave report pack');
    const again = call(host, 'reportPack', {
      circuitKey: 'c1',
      stimulusKeys: ['s1', 's2'],
      options: {},
      mode: 'both',
      createdAt: '2026-12-11T00:00:00Z',
    });
    expect(Buffer.from(again.bytes).equals(Buffer.from(res.bytes))).toBe(true);
  });

  test('errors carry codes; released results are gone', () => {
    const host = loadedHost();
    expect(() => call(host, 'nope', {})).toThrow(/Unknown request/);
    try {
      call(host, 'run', {
        key: 'r3',
        circuitKey: 'c1',
        stimulusKey: 's1',
        mode: 'delay',
        options: { delays: { AND: 0 } },
      });
    } catch (e) {
      expect(e.code).toBe('E_ENGINE');
      expect(e.diagnostics[0].code).toBe('RUN-E01');
    }
    call(host, 'run', { key: 'r4', circuitKey: 'c1', stimulusKey: 's1', mode: 'tv', options: {} });
    call(host, 'release', { keys: ['r4'] });
    expect(() => call(host, 'getRows', { runKey: 'r4', view: 'po' })).toThrow(
      /no longer in memory/,
    );
  });
});

describe('samples support', () => {
  test('inspect and batch over the course files', () => {
    const host = createSimHost();
    const items = ['t', 'b1', 'majority'].map((n) => ({
      name: `${n}.isc`,
      text: fixture(`course/${n}.isc`),
    }));
    const info = call(host, 'inspect', { items }).items;
    expect(info.map((x) => [x.name, x.ok, x.stats.gates, x.warnings])).toEqual([
      ['t.isc', true, 8, 3],
      ['b1.isc', true, 16, 6],
      ['majority.isc', true, 12, 1],
    ]);
    const res = call(host, 'batch', {
      items: [...items, { name: 'loop.isc', text: fixture('loop.isc') }],
      count: 32,
    });
    expect(res._progress.length).toBe(4);
    expect(
      res.rows
        .slice(0, 3)
        .every((r) => r.ok && r.consistent && r.vectors === 32 && r.unsettled === 0),
    ).toBe(true);
    expect(res.rows[3]).toMatchObject({ name: 'loop.isc', ok: false });
  });
});

describe('schematic requests', () => {
  function ranHost() {
    const host = loadedHost();
    call(host, 'run', {
      key: 'r1',
      circuitKey: 'c1',
      stimulusKey: 's1',
      mode: 'both',
      options: {},
    });
    const { circuit } = host._state.circuits.get('c1');
    const idx = (name) => circuit.names.indexOf(name);
    const named = (nets) => Array.from(nets, (n) => circuit.names[n]);
    const chars = (v, list) => list.map((n) => '01UZ'[v.values[idx(n)]]).join('');
    return { host, circuit, idx, named, chars };
  }

  test('getSchematic: a run with its outputs, or a loaded circuit with PO overrides', () => {
    const { host, idx, named } = ranHost();
    const whole = call(host, 'getSchematic', { runKey: 'r1' });
    expect(whole.tooLarge).toBe(false);
    expect(whole.gates).toHaveLength(8);
    expect(named(whole.outputs.map((o) => o.net))).toEqual(['11', '13']);
    const marked = call(host, 'getSchematic', { circuitKey: 'c1', poOverrides: ['8'] });
    expect(named(marked.outputs.map((o) => o.net))).toEqual(['8', '11', '13']);
    const cone = call(host, 'getSchematic', { runKey: 'r1', focus: idx('13') });
    expect(named(cone.gates.map((g) => g.net)).sort()).toEqual(['12', '13', '6', '7', '8']);
    expect(call(host, 'getSchematic', { runKey: 'r1', maxGates: 3 })).toMatchObject({
      tooLarge: true,
      gateCount: 8,
      maxGates: 3,
    });
    expect(() => call(host, 'getSchematic', { runKey: 'r1', focus: 999 })).toThrow(/no net 999/);
    expect(() => call(host, 'getSchematic', { runKey: 'gone' })).toThrow(/no longer in memory/);
  });

  test('netValues (gate delay): every net just after t, what changed, the nearby change times', () => {
    const { host, named, chars } = ranHost();
    const v3 = call(host, 'netValues', { runKey: 'r1', source: 'delay', time: 3 });
    expect(chars(v3, ['1', '2', '3', '4', '5'])).toBe('10010'); // vector 01001 for 3 1 5 2 4
    expect(chars(v3, ['6', '7', '8', '9', '10', '11', '12', '13'])).toBe('10100U0U');
    expect(named(v3.changed)).toEqual(['8', '10', '12']);
    expect(Array.from(v3.changedOld)).toEqual([2, 2, 1]);
    expect(v3).toMatchObject({
      source: 'delay',
      time: 3,
      prev: 2,
      next: 5,
      first: 0,
      last: 5,
      end: 7,
      row: 1,
      rows: 2,
      rowTime: 1,
      vector: '01001',
      changedCount: 3,
      status: 'complete',
    });
    const quiet = call(host, 'netValues', { runKey: 'r1', source: 'delay', time: 4 });
    expect(quiet).toMatchObject({ changedCount: 0, prev: 3, next: 5 });
    expect(quiet.changed).toHaveLength(0);
    expect(call(host, 'netValues', { runKey: 'r1', source: 'delay', time: 1e9 }).time).toBe(7);
  });

  test('netValues agrees with replaying the trace, at every time', () => {
    const { host, circuit } = ranHost();
    const gd = host._state.runs.get('r1').gd;
    const values = gd.initialValues.slice();
    let i = 0;
    for (let time = 0; time <= endTime(gd); time++) {
      for (; i < gd.trace.length && gd.trace.time[i] <= time; i++) {
        const root = circuit.stemOf[gd.trace.net[i]];
        for (let n = 0; n < circuit.netCount; n++)
          if (circuit.stemOf[n] === root) values[n] = gd.trace.new[i];
      }
      const got = call(host, 'netValues', { runKey: 'r1', source: 'delay', time });
      expect(Array.from(got.values)).toEqual(Array.from(values));
    }
  });

  test('netValues (true value): one vector; the last equals the settled gate-delay state', () => {
    const { host, chars } = ranHost();
    const v = call(host, 'netValues', { runKey: 'r1', source: 'tv', row: 1 });
    expect(v).toMatchObject({ source: 'tv', row: 1, rows: 2, vector: '01001' });
    expect(chars(v, ['11', '13'])).toBe('00');
    const settled = call(host, 'netValues', { runKey: 'r1', source: 'delay', time: 7 });
    expect(Array.from(v.values)).toEqual(Array.from(settled.values));
    expect(call(host, 'netValues', { runKey: 'r1', source: 'tv', row: 99 }).row).toBe(1);
  });

  test('the net table carries each gate’s input pins', () => {
    const host = createSimHost();
    const { netTable } = call(host, 'parseCircuit', {
      key: 'c1',
      text: fixture('course/t.isc'),
      fileName: 't.isc',
    });
    const g10 = netTable.names.indexOf('10');
    const pins = Array.from(
      netTable.faninNet.slice(netTable.faninStart[g10], netTable.faninStart[g10 + 1]),
      (n) => netTable.names[n],
    );
    expect(pins).toEqual(['2_1', '8_1']);
  });
});
