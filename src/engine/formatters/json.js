// @ts-check
/**
 * Machine-readable JSON results, including the settings used (spec §10). Values are strings of
 * value characters in net display order ("nets" array), which keeps the files compact and the
 * key order deterministic.
 */
import { getTrueValueRow } from '../trueValueSim.js';
import { SETTLE_STATE_NAMES } from '../eventSim.js';
import { rowVectorString, valueChar } from './common.js';

const J = JSON.stringify;

/** @param {import('../circuit.js').Circuit} c */
function circuitInfo(c) {
  const s = c.stats;
  return {
    name: c.name,
    file: c.fileName,
    dialect: c.dialect,
    pis: s.pis,
    pos: s.pos,
    gates: s.gates,
    gateTypes: s.gateTypes,
    stems: s.stems,
    branches: s.branches,
    depth: s.depth,
  };
}

/** @param {import('../stimulusParser.js').Stimulus} s @param {import('../circuit.js').Circuit} c */
const stimulusInfo = (s, c) => ({
  name: s.name,
  kind: s.kind,
  piOrder: [...s.nets].map((n) => c.names[n]),
  missing: [...s.missing].map((n) => c.names[n]),
  vectors: s.rowCount,
});

/** @param {import('../runConfig.js').RunConfig} config @param {import('../circuit.js').Circuit} c */
const settingsInfo = (config, c) => ({
  delayModel: 'transport',
  delays: config.delays,
  nonDefaultDelays: config.nonDefaultDelays,
  criticalDelay: config.criticalDelay,
  autoSpacing: config.autoSpacing,
  initialState: config.initialState,
  includeBranchesInTrace: config.includeBranchesInTrace,
  maxEvents: config.maxEvents,
  maxTraceRows: config.maxTraceRows,
  poOverrides: config.poOverrides,
  pos: [...config.poNets].map((n) => c.names[n]),
});

/** Pretty-printed header object followed by a streamed array member. */
function* objectWithArray(
  /** @type {Record<string, unknown>} */ head,
  /** @type {string} */ key,
  /** @type {Iterable<string>} */ items,
  /** @type {Record<string, unknown>} */ tail = {},
) {
  const headText = J(head, null, 2);
  yield `${headText.slice(0, -2)},\n  ${J(key)}: [`;
  let first = true;
  for (const item of items) {
    yield `${first ? '\n' : ',\n'}    ${item}`;
    first = false;
  }
  yield first ? ']' : '\n  ]';
  for (const [k, v] of Object.entries(tail)) yield `,\n  ${J(k)}: ${J(v)}`;
  yield '\n}\n';
}

/** @param {import('../trueValueSim.js').TrueValueResult} r @returns {Generator<string>} */
export function* trueValueJson(r) {
  const { circuit: c, stimulus: s, config } = r;
  const head = {
    app: 'gatewave',
    format: 'true-value',
    version: 1,
    circuit: circuitInfo(c),
    stimulus: stimulusInfo(s, c),
    settings: { poOverrides: config.poOverrides, pos: [...config.poNets].map((n) => c.names[n]) },
    nets: c.names,
  };
  const scratch = new Uint8Array(c.netCount);
  const P = config.poNets;
  function* vectors() {
    for (let k = 0; k < s.rowCount; k++) {
      const v = getTrueValueRow(r, k, scratch);
      let values = '';
      for (let n = 0; n < c.netCount; n++) values += valueChar(v[n]);
      let po = '';
      for (let j = 0; j < P.length; j++) po += valueChar(r.poValues[k * P.length + j]);
      yield J({
        vector: k + 1,
        time: s.times ? s.times[k] : null,
        input: rowVectorString(s, k),
        values,
        po,
      });
    }
  }
  yield* objectWithArray(head, 'vectors', vectors());
}

/** @param {import('../eventSim.js').GateDelayResult} r @returns {Generator<string>} */
export function* gateDelayJson(r) {
  const { circuit: c, stimulus: s, config, trace } = r;
  const P = config.poNets;
  const finalValues = Array.from(r.finalValues, valueChar).join('');
  const head = {
    app: 'gatewave',
    format: 'gate-delay',
    version: 1,
    circuit: circuitInfo(c),
    stimulus: { ...stimulusInfo(s, c), times: [...r.rowTimes], autoSpaced: r.autoSpaced },
    settings: settingsInfo(config, c),
    status: r.status,
    stoppedBy: r.stoppedBy,
    stoppedAt: r.stoppedAt,
    settleTime: r.settleTime,
    changes: trace.length,
    stats: {
      eventsProcessed: r.stats.eventsProcessed,
      maxQueueSize: r.stats.maxQueueSize,
      timeSteps: r.stats.timeSteps,
    },
    nets: c.names,
  };
  const settle = Array.from({ length: s.rowCount }, (_, k) => ({
    vector: k + 1,
    time: r.rowTimes[k],
    input: rowVectorString(s, k),
    lastChange: r.settle.lastChange[k] < 0 ? null : r.settle.lastChange[k],
    status: SETTLE_STATE_NAMES[r.settle.state[k]],
    po: Array.from(P, (_, j) => valueChar(r.settle.poValues[k * P.length + j])).join(''),
  }));
  function* rows() {
    for (let i = 0; i < trace.length; i++) {
      yield `[${trace.time[i]},${J(c.names[trace.net[i]])},"${valueChar(trace.old[i])}","${valueChar(trace.new[i])}"]`;
    }
  }
  yield* objectWithArray(head, 'trace', rows(), {
    final: finalValues,
    poFinal: Array.from(P, (n) => valueChar(r.finalValues[n])).join(''),
    settle,
  });
}
