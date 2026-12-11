/**
 * The worker's request handlers as a plain object, so they can be tested in Node without a
 * Worker. Parsed circuits, stimuli and run results stay here, addressed by client-chosen keys;
 * the UI asks for row windows, waveform segments and exports (spec §7).
 */
import { zipSync, strToU8 } from 'fflate';
import {
  buildNetIndex,
  buildReportPack,
  endTime,
  evaluateVector,
  filterTrace,
  generateStimulus,
  getExportFormat,
  getTrueValueRow,
  groupByTime,
  layoutSchematic,
  locateTime,
  lowerBound,
  parseIsc,
  parseStimulus,
  resolveRunConfig,
  rowVectorString,
  sampleWaveform,
  simulateGateDelay,
  simulateTrueValue,
  TYPE_NAMES,
  UNSETTLED,
  valueAt,
} from '../engine/index.js';
import { ERR, PROTOCOL_VERSION, SimError } from './protocol.js';
import { workerText as W } from '../i18n/en.js';

/** Fixed zip timestamp (local constructor: fflate writes local-time DOS fields). */
const ZIP_MTIME = new Date(2000, 0, 1, 0, 0, 0);

const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

/** @param {import('../engine/circuit.js').Circuit} c */
function circuitSummary(c) {
  return {
    name: c.name,
    fileName: c.fileName,
    dialect: c.dialect,
    stats: c.stats,
    header: c.header,
    pis: [...c.piNets].map((n) => c.names[n]),
    pos: [...c.poNets].map((n) => c.names[n]),
    netCount: c.netCount,
  };
}

/** Everything the UI needs to search, label and pick nets locally. @param {import('../engine/circuit.js').Circuit} c */
function netTable(c) {
  return {
    names: c.names,
    aliases: c.aliases,
    kind: c.kind.slice(),
    isPO: c.isPO.slice(),
    stemOf: c.stemOf.slice(),
    types: Array.from(c.type, (t) => TYPE_NAMES[t]),
    level: c.level.slice(),
    /** Input pins of each gate: nets faninNet[faninStart[g]] … faninNet[faninStart[g + 1] - 1]. */
    faninStart: c.faninStart.slice(),
    faninNet: c.faninNet.slice(),
  };
}

/** Largest number of changes listed with the values of one time step. */
const MAX_LISTED_CHANGES = 2000;

/** @param {import('../engine/stimulusParser.js').Stimulus} s @param {import('../engine/circuit.js').Circuit} c */
function stimulusSummary(s, c) {
  const preview = [];
  for (let r = 0; r < Math.min(5, s.rowCount); r++) preview.push(rowVectorString(s, r));
  return {
    name: s.name,
    kind: s.kind,
    rows: s.rowCount,
    ids: [...s.nets].map((n) => c.names[n]),
    timed: s.times !== null,
    firstTime: s.times ? s.times[0] : null,
    lastTime: s.times ? s.times[s.rowCount - 1] : null,
    missing: [...s.missing].map((n) => c.names[n]),
    preview,
  };
}

/** Encodes string chunks to UTF-8 bytes. @param {Iterable<string>} chunks */
function encodeChunks(chunks) {
  const enc = new TextEncoder();
  const parts = [];
  let size = 0;
  for (const c of chunks) {
    const b = enc.encode(c);
    parts.push(b);
    size += b.length;
  }
  const out = new Uint8Array(size);
  let pos = 0;
  for (const p of parts) {
    out.set(p, pos);
    pos += p.length;
  }
  return out;
}

export function createSimHost() {
  /** @type {Map<string, { circuit: any, text: string, fileName: string }>} */
  const circuits = new Map();
  /** @type {Map<string, { stimulus: any, text: string, circuitKey: string, kind: string, name: string }>} */
  const stimuli = new Map();
  /** @type {Map<string, any>} */
  const runs = new Map();

  const getCircuit = (key) => {
    const c = circuits.get(key);
    if (!c) throw new SimError(ERR.UNKNOWN_CIRCUIT, W.circuitMissing(key));
    return c;
  };
  const getStimulus = (key) => {
    const s = stimuli.get(key);
    if (!s) throw new SimError(ERR.UNKNOWN_STIMULUS, W.stimulusMissing(key));
    return s;
  };
  const getRun = (key) => {
    const r = runs.get(key);
    if (!r) throw new SimError(ERR.UNKNOWN_RUN, W.runGone);
    return r;
  };
  const needDelay = (run) => {
    if (!run.gd) throw new SimError(ERR.BAD_REQUEST, W.noDelay);
    return run.gd;
  };
  const needTv = (run) => {
    if (!run.tv) throw new SimError(ERR.BAD_REQUEST, W.noTrueValue);
    return run.tv;
  };
  /** Filtered trace rows, cached per run for the last filter. */
  const traceRows = (run, filter) => {
    const key = JSON.stringify(filter ?? null);
    if (run.filterKey !== key) {
      run.filterKey = key;
      run.filterRows = filterTrace(run.gd, filter ?? null);
    }
    return run.filterRows;
  };
  const netIndex = (run) => (run.index ??= buildNetIndex(run.gd));
  const runEngine = (fn) => {
    try {
      return fn();
    } catch (e) {
      if (e instanceof SimError) throw e;
      throw new SimError(
        ERR.ENGINE,
        e instanceof Error ? e.message : String(e),
        e?.diagnostics ?? [],
      );
    }
  };

  const handlers = {
    hello: () => ({ protocol: PROTOCOL_VERSION }),

    parseCircuit({ key, text, fileName }) {
      const { circuit, diagnostics, info } = parseIsc(text, { fileName });
      if (circuit) circuits.set(key, { circuit, text, fileName });
      else circuits.delete(key);
      return {
        key,
        ok: !!circuit,
        info,
        diagnostics,
        summary: circuit ? circuitSummary(circuit) : null,
        netTable: circuit ? netTable(circuit) : null,
      };
    },

    parseStimulus({ key, circuitKey, text, kind, name }) {
      const { circuit } = getCircuit(circuitKey);
      const { stimulus, diagnostics } = parseStimulus(text, circuit, { kind, name });
      if (stimulus) stimuli.set(key, { stimulus, text, circuitKey, kind, name });
      else stimuli.delete(key);
      return {
        key,
        ok: !!stimulus,
        diagnostics,
        summary: stimulus ? stimulusSummary(stimulus, circuit) : null,
      };
    },

    generateStimulus({ circuitKey, preset, count, seed, spacing }) {
      const { circuit } = getCircuit(circuitKey);
      const g = runEngine(() => generateStimulus(circuit, { preset, count, seed, spacing }));
      return { name: g.name, text: g.text };
    },

    circuitStats({ circuitKey, delays, poOverrides }) {
      const { circuit } = getCircuit(circuitKey);
      const config = runEngine(() => resolveRunConfig(circuit, { delays, poOverrides }));
      return {
        criticalDelay: config.criticalDelay,
        autoSpacing: config.autoSpacing,
        pos: [...config.poNets].map((n) => circuit.names[n]),
        diagnostics: config.diagnostics,
      };
    },

    run({ key, circuitKey, stimulusKey, mode, options }, progress) {
      const { circuit } = getCircuit(circuitKey);
      const st = getStimulus(stimulusKey);
      const s = st.stimulus;
      const wall = {};
      let tv = null;
      let gd = null;
      if (mode !== 'delay') {
        const t0 = now();
        tv = runEngine(() => simulateTrueValue(circuit, s, options, progress));
        wall.tv = now() - t0;
      }
      if (mode !== 'tv') {
        const t0 = now();
        gd = runEngine(() => simulateGateDelay(circuit, s, options, progress));
        wall.delay = now() - t0;
      }
      // Invariant (AT-11): the final gate-delay state equals the true value of the last vector.
      let consistent = null;
      if (gd && gd.status === 'complete' && s.rowCount > 0) {
        const last = tv
          ? getTrueValueRow(tv, s.rowCount - 1, new Uint8Array(circuit.netCount))
          : evaluateVector(
              circuit,
              s,
              s.rowCount - 1,
              new Uint8Array(circuit.netCount),
              gd.config.forced,
            );
        consistent = last.every((v, i) => v === gd.finalValues[i]);
      }
      const config = (gd ?? tv).config;
      runs.set(key, { key, circuitKey, stimulusKey, mode, tv, gd, circuit, stimulus: s });
      return {
        key,
        mode,
        circuitName: circuit.name,
        stimulusName: s.name,
        stimulusKind: st.kind,
        rowCount: s.rowCount,
        poNets: [...config.poNets],
        options: {
          delays: config.delays,
          nonDefaultDelays: config.nonDefaultDelays,
          criticalDelay: config.criticalDelay,
          autoSpacing: config.autoSpacing,
          initialState: config.initialState,
          includeBranchesInTrace: config.includeBranchesInTrace,
          maxEvents: config.maxEvents,
          maxTraceRows: config.maxTraceRows,
          poOverrides: config.poOverrides,
        },
        tv: tv
          ? { storedMatrix: tv.stats.storedMatrix, diagnostics: tv.diagnostics, wallMs: wall.tv }
          : null,
        delay: gd
          ? {
              changes: gd.trace.length,
              settleTime: gd.settleTime,
              status: gd.status,
              stoppedBy: gd.stoppedBy,
              stoppedAt: gd.stoppedAt,
              autoSpaced: gd.autoSpaced,
              endTime: endTime(gd),
              rowTimes: Array.from(gd.rowTimes.subarray(0, 10000)),
              unsettledRows: gd.settle.state.reduce((n, x) => n + (x === UNSETTLED ? 1 : 0), 0),
              stats: { ...gd.stats, wallMs: wall.delay },
              diagnostics: gd.diagnostics,
            }
          : null,
        consistent,
      };
    },

    getRows({ runKey, view, start = 0, count = 100, filter = null, nets = null }) {
      const run = getRun(runKey);
      const s = run.stimulus;
      const c = run.circuit;
      switch (view) {
        case 'trace': {
          const gd = needDelay(run);
          const rows = traceRows(run, filter);
          const total = rows ? rows.length : gd.trace.length;
          const a = Math.max(0, Math.min(start, total));
          const b = Math.min(total, a + count);
          const pick = (arr, Ctor) => {
            const out = new Ctor(b - a);
            for (let i = a; i < b; i++) out[i - a] = arr[rows ? rows[i] : i];
            return out;
          };
          return {
            total,
            totalUnfiltered: gd.trace.length,
            start: a,
            time: pick(gd.trace.time, Int32Array),
            net: pick(gd.trace.net, Int32Array),
            old: pick(gd.trace.old, Uint8Array),
            new: pick(gd.trace.new, Uint8Array),
          };
        }
        case 'traceGroups': {
          const gd = needDelay(run);
          const rows = traceRows(run, filter);
          const key = run.filterKey;
          if (run.groupsKey !== key) {
            run.groupsKey = key;
            run.groups = groupByTime(gd, rows);
          }
          const g = run.groups;
          const total = g.time.length;
          const a = Math.max(0, Math.min(start, total));
          const b = Math.min(total, a + count);
          const LIMIT = 500;
          const offsets = new Int32Array(b - a + 1);
          const net = [];
          const old = [];
          const nw = [];
          const truncated = [];
          for (let k = a; k < b; k++) {
            offsets[k - a] = net.length;
            const n = Math.min(g.count[k], LIMIT);
            truncated.push(g.count[k] - n);
            for (let i = g.start[k]; i < g.start[k] + n; i++) {
              const row = rows ? rows[i] : i;
              net.push(gd.trace.net[row]);
              old.push(gd.trace.old[row]);
              nw.push(gd.trace.new[row]);
            }
          }
          offsets[b - a] = net.length;
          return {
            total,
            start: a,
            time: g.time.slice(a, b),
            count: g.count.slice(a, b),
            truncated,
            offsets,
            net: Int32Array.from(net),
            old: Uint8Array.from(old),
            new: Uint8Array.from(nw),
          };
        }
        case 'tv': {
          // Block of the nets × vectors matrix: vectors [start, start+count) × the given nets.
          const tv = needTv(run);
          const list = nets ?? Array.from({ length: c.netCount }, (_, i) => i);
          const a = Math.max(0, Math.min(start, s.rowCount));
          const b = Math.min(s.rowCount, a + count);
          const values = new Uint8Array((b - a) * list.length);
          const scratch = new Uint8Array(c.netCount);
          const inputs = [];
          for (let r = a; r < b; r++) {
            const row = getTrueValueRow(tv, r, scratch);
            for (let j = 0; j < list.length; j++) values[(r - a) * list.length + j] = row[list[j]];
            inputs.push(rowVectorString(s, r));
          }
          return {
            start: a,
            count: b - a,
            total: s.rowCount,
            width: list.length,
            values,
            inputs,
            times: s.times ? s.times.slice(a, b) : null,
          };
        }
        case 'po': {
          const tv = needTv(run);
          const P = tv.config.poNets.length;
          const a = Math.max(0, Math.min(start, s.rowCount));
          const b = Math.min(s.rowCount, a + count);
          const inputs = [];
          for (let r = a; r < b; r++) inputs.push(rowVectorString(s, r));
          return {
            start: a,
            total: s.rowCount,
            times: s.times ? s.times.slice(a, b) : null,
            inputs,
            values: tv.poValues.slice(a * P, b * P),
          };
        }
        case 'settle': {
          const gd = needDelay(run);
          const P = gd.config.poNets.length;
          const a = Math.max(0, Math.min(start, s.rowCount));
          const b = Math.min(s.rowCount, a + count);
          const inputs = [];
          for (let r = a; r < b; r++) inputs.push(rowVectorString(s, r));
          return {
            start: a,
            total: s.rowCount,
            times: gd.rowTimes.slice(a, b),
            inputs,
            lastChange: gd.settle.lastChange.slice(a, b),
            state: gd.settle.state.slice(a, b),
            values: gd.settle.poValues.slice(a * P, b * P),
          };
        }
        case 'final': {
          const gd = needDelay(run);
          return { values: gd.finalValues.slice() };
        }
        case 'vectors': {
          const a = Math.max(0, Math.min(start, s.rowCount));
          const b = Math.min(s.rowCount, a + count);
          const inputs = [];
          for (let r = a; r < b; r++) inputs.push(rowVectorString(s, r));
          const times = run.gd ? run.gd.rowTimes.slice(a, b) : s.times ? s.times.slice(a, b) : null;
          return { start: a, total: s.rowCount, times, inputs };
        }
        default:
          throw new SimError(ERR.BAD_REQUEST, W.unknownView(view));
      }
    },

    locate({ runKey, filter = null, time }) {
      const run = getRun(runKey);
      needDelay(run);
      return { index: locateTime(run.gd, traceRows(run, filter), time) };
    },

    /**
     * Schematic layout: of a run's circuit with the run's outputs, or of a loaded circuit with
     * the given PO overrides. `focus` ≥ 0 draws the fan-in cone of that net only.
     */
    getSchematic({ runKey = null, circuitKey = null, focus = -1, maxGates, poOverrides = [] }) {
      let circuit;
      let poNets;
      let holder;
      if (runKey) {
        holder = getRun(runKey);
        circuit = holder.circuit;
        poNets = (holder.gd ?? holder.tv).config.poNets;
      } else {
        holder = getCircuit(circuitKey);
        circuit = holder.circuit;
        poNets = runEngine(() => resolveRunConfig(circuit, { poOverrides })).poNets;
      }
      const f = Number.isInteger(focus) && focus >= 0 ? focus : -1;
      if (f >= circuit.netCount) throw new SimError(ERR.BAD_REQUEST, W.noSuchNet(focus));
      const cacheKey = `${f}|${maxGates ?? ''}|${Array.from(poNets).join(',')}`;
      holder.schematics ??= new Map();
      let layout = holder.schematics.get(cacheKey);
      if (!layout) {
        layout = runEngine(() => layoutSchematic(circuit, { focus: f, maxGates, poNets }));
        if (holder.schematics.size >= 8) holder.schematics.clear();
        holder.schematics.set(cacheKey, layout);
      }
      return layout;
    },

    /**
     * The value of every net at one moment: gate delay just after time `time`, or the true value
     * of vector `row`. For gate delay it also lists what changed at that time, the neighbouring
     * change times and the input vector in effect.
     */
    netValues({ runKey, source = 'delay', time = 0, row = 0 }) {
      const run = getRun(runKey);
      const c = run.circuit;
      const s = run.stimulus;
      const N = c.netCount;
      if (source === 'tv') {
        const tv = needTv(run);
        const r = Math.max(0, Math.min(Math.trunc(Number(row) || 0), s.rowCount - 1));
        const values = getTrueValueRow(tv, r, new Uint8Array(N)).slice();
        return {
          source,
          row: r,
          rows: s.rowCount,
          time: s.times ? s.times[r] : null,
          vector: rowVectorString(s, r),
          values,
        };
      }
      const gd = needDelay(run);
      const idx = netIndex(run);
      const end = endTime(gd);
      const at = Math.max(0, Math.min(Math.floor(Number(time) || 0), end));
      const values = new Uint8Array(N);
      for (let n = 0; n < N; n++) values[n] = valueAt(gd, idx, n, at);

      const groups = (run.allGroups ??= groupByTime(gd, null));
      const G = groups.time.length;
      const k = lowerBound(groups.time, 0, G, at);
      const here = k < G && groups.time[k] === at ? k : -1;
      /** Roots (stems, PIs, gate outputs) that changed at this time, with their old values. */
      const changed = [];
      const changedOld = [];
      const seen = new Set();
      if (here >= 0) {
        for (let i = groups.start[here]; i < groups.start[here] + groups.count[here]; i++) {
          const root = c.stemOf[gd.trace.net[i]];
          if (seen.has(root)) continue;
          seen.add(root);
          if (changed.length < MAX_LISTED_CHANGES) {
            changed.push(root);
            changedOld.push(gd.trace.old[i]);
          }
        }
      }
      const order = changed.map((_, i) => i).sort((a, b) => changed[a] - changed[b]);
      const R = gd.rowTimes.length;
      const inEffect = R ? lowerBound(gd.rowTimes, 0, R, at + 1) - 1 : -1;
      return {
        source: 'delay',
        time: at,
        end,
        values,
        changed: Int32Array.from(order, (i) => changed[i]),
        changedOld: Uint8Array.from(order, (i) => changedOld[i]),
        changedCount: seen.size,
        prev: (here >= 0 ? here : k) > 0 ? groups.time[(here >= 0 ? here : k) - 1] : null,
        next: (here >= 0 ? here + 1 : k) < G ? groups.time[here >= 0 ? here + 1 : k] : null,
        first: G ? groups.time[0] : null,
        last: G ? groups.time[G - 1] : null,
        row: inEffect,
        rows: s.rowCount,
        rowTime: inEffect >= 0 ? gd.rowTimes[inEffect] : null,
        vector: inEffect >= 0 ? rowVectorString(s, inEffect) : null,
        status: gd.status,
        stoppedAt: gd.stoppedAt ?? null,
      };
    },

    getWaveform({ runKey, nets, t0, t1, pixels }) {
      const run = getRun(runKey);
      const gd = needDelay(run);
      const seg = sampleWaveform(gd, netIndex(run), nets, t0, t1, pixels);
      return { ...seg, endTime: endTime(gd), rowTimes: Array.from(gd.rowTimes.subarray(0, 20000)) };
    },

    export({ runKey, format, filter = null }) {
      const run = getRun(runKey);
      const f = getExportFormat(format);
      const result = f.mode === 'tv' ? needTv(run) : needDelay(run);
      const rows = format === 'delay-csv' && filter ? traceRows(run, filter) : null;
      const bytes = runEngine(() =>
        encodeChunks(f.id === 'delay-csv' ? f.gen(result, rows) : f.gen(result)),
      );
      return { bytes, mime: f.mime, ext: f.ext, suffix: f.suffix };
    },

    reportPack(
      { circuitKey, stimulusKeys, options, mode, createdAt, appVersion, sources },
      progress,
    ) {
      const { circuit, text, fileName } = getCircuit(circuitKey);
      const list = stimulusKeys.map((k) => {
        const st = getStimulus(k);
        return { name: st.name, text: st.text, kind: st.kind, stimulus: st.stimulus };
      });
      progress?.({ phase: 'report-pack' });
      const { files, runs: summary } = runEngine(() =>
        buildReportPack({
          circuit,
          circuitText: text,
          circuitFile: fileName,
          stimuli: list,
          options,
          mode,
          createdAt,
          appVersion,
          sources,
        }),
      );
      /** @type {Record<string, [Uint8Array, { mtime: Date }]>} */
      const entries = {};
      for (const f of files) entries[f.path] = [strToU8(f.content), { mtime: ZIP_MTIME }];
      const bytes = zipSync(entries, { level: 6, mtime: ZIP_MTIME });
      return { bytes, runs: summary, files: files.map((f) => f.path) };
    },

    /** Statistics of circuits without keeping them (Samples page cards). */
    inspect({ items }) {
      return {
        items: items.map(({ name, text }) => {
          const { circuit, diagnostics } = parseIsc(text, { fileName: name });
          const count = (sev) => diagnostics.filter((d) => d.severity === sev).length;
          return {
            name,
            ok: !!circuit,
            stats: circuit ? circuit.stats : null,
            pos: circuit ? [...circuit.poNets].map((n) => circuit.names[n]) : [],
            errors: count('error'),
            warnings: count('warning'),
          };
        }),
      };
    },

    /**
     * "Run all samples": each circuit gets `count` random vectors seeded by its name, both modes,
     * plus the AT-11 consistency check (final gate-delay state = true value of the last vector).
     */
    batch({ items, count = 32, options = {} }, progress) {
      const rows = [];
      items.forEach(({ name, text }, i) => {
        progress?.({ phase: 'batch', done: i, total: items.length, current: name });
        const t0 = now();
        const { circuit, diagnostics } = parseIsc(text, { fileName: name });
        if (!circuit) {
          rows.push({
            name,
            ok: false,
            error: diagnostics.find((d) => d.severity === 'error')?.message ?? 'Parse error',
          });
          return;
        }
        try {
          const seed = circuit.name;
          const { stimulus } = generateStimulus(circuit, { preset: 'random', count, seed });
          const tv = simulateTrueValue(circuit, stimulus, options);
          const gd = simulateGateDelay(circuit, stimulus, options);
          const last = getTrueValueRow(tv, stimulus.rowCount - 1, new Uint8Array(circuit.netCount));
          rows.push({
            name,
            ok: true,
            circuit: circuit.name,
            pis: circuit.stats.pis,
            pos: circuit.stats.pos,
            gates: circuit.stats.gates,
            vectors: stimulus.rowCount,
            seed,
            events: gd.stats.eventsProcessed,
            changes: gd.trace.length,
            settleTime: gd.settleTime,
            criticalDelay: gd.config.criticalDelay,
            status: gd.status,
            unsettled: gd.settle.state.reduce((n, x) => n + (x === UNSETTLED ? 1 : 0), 0),
            consistent: gd.status === 'complete' && last.every((v, k) => v === gd.finalValues[k]),
            wallMs: now() - t0,
          });
        } catch (e) {
          rows.push({ name, ok: false, error: e instanceof Error ? e.message : String(e) });
        }
      });
      return { rows };
    },

    release({ keys = [] }) {
      for (const k of keys) {
        circuits.delete(k);
        stimuli.delete(k);
        runs.delete(k);
      }
      return { released: keys.length };
    },
  };

  return {
    /**
     * Handles one request and posts the reply (and progress messages) through `post`.
     * @param {{ id: number, type: string, payload: any }} msg
     * @param {(reply: object, transfer?: Transferable[]) => void} post
     */
    handle(msg, post) {
      const { id, type, payload } = msg ?? {};
      const fn = handlers[type];
      if (!fn) {
        post({
          id,
          type: 'error',
          payload: { code: ERR.BAD_REQUEST, message: `Unknown request "${type}".` },
        });
        return;
      }
      const progress = (p) => post({ id, type: 'progress', payload: p });
      try {
        const result = fn(payload ?? {}, progress);
        const transfer = result && result.bytes instanceof Uint8Array ? [result.bytes.buffer] : [];
        post({ id, type: 'result', payload: result }, transfer);
      } catch (e) {
        post({
          id,
          type: 'error',
          payload: {
            code: e?.code && String(e.code).startsWith('E_') ? e.code : ERR.ENGINE,
            message: e instanceof Error ? e.message : String(e),
            diagnostics: e?.diagnostics ?? [],
          },
        });
      }
    },
    /** For tests: direct access to the stored state. */
    _state: { circuits, stimuli, runs },
  };
}
