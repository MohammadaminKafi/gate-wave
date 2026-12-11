// @ts-check
/**
 * Gate-delay, event-driven simulation with the transport delay model (spec §6.6).
 *
 * - Events (time, seq, net, value) live in a binary min-heap ordered by (time, seq).
 * - Each stimulus row's PI events are pushed when simulated time reaches that row, so the heap
 *   only holds what is in flight.
 * - Every time step is two-phase: all changes at time t are applied first, then each affected
 *   gate is evaluated once on the post-change values and its output scheduled at t + delay.
 * - Transport delay: a scheduled event is never cancelled.
 * - The optional `projected` check skips events that cannot change anything; it never changes
 *   the trace (AT-09).
 *
 * Settle report: row k owns the window [t_k, t_{k+1}). Every scheduled event is tagged "real"
 * when its value differs from the net's last scheduled value (exactly the events that will
 * change the net). Row k did not settle before the next input when real events are still in
 * flight at the moment row k+1 is applied. This does not depend on the `projected` check.
 */
import { evalGate, VU } from './logic.js';
import { makeDiagnostic } from './diagnostics.js';
import { EventQueue } from './priorityQueue.js';
import { defaultClock, resolveRowTimes, resolveRunConfig } from './runConfig.js';
import { evaluateVector } from './trueValueSim.js';
import { KIND_BRANCH } from './circuit.js';

export const SETTLED = 0;
export const UNSETTLED = 1;
export const INCOMPLETE = 2;
export const SETTLE_STATE_NAMES = ['settled', 'not settled', 'incomplete'];

/**
 * @typedef {ReturnType<typeof simulateGateDelay>} GateDelayResult
 */

/**
 * @param {import('./circuit.js').Circuit} circuit
 * @param {import('./stimulusParser.js').Stimulus} stimulus
 * @param {Parameters<typeof resolveRunConfig>[1] & { internal?: { clock?: () => number,
 *          projectedCheck?: boolean, shuffle?: (() => number) | null } }} [options]
 *   internal.projectedCheck=false pushes events even when they cannot change the net;
 *   internal.shuffle shuffles the events of each time step (tests only).
 * @param {(p: object) => void} [onProgress] called at most every 100 ms
 */
export function simulateGateDelay(circuit, stimulus, options = {}, onProgress) {
  const config = resolveRunConfig(circuit, options);
  const internal = options.internal ?? {};
  const clock = internal.clock ?? defaultClock;
  const projectedCheck = internal.projectedCheck !== false;
  const shuffle = internal.shuffle ?? null;
  const { times: rowTimes, autoSpaced } = resolveRowTimes(stimulus, config);

  const N = circuit.netCount;
  const R = stimulus.rowCount;
  const H = stimulus.nets.length;
  const P = config.poNets.length;
  const { type, faninStart, faninNet, fanoutStart, fanoutGate, branchCount, kind } = circuit;
  const delay = config.delayByNet;
  const forced = config.forced;
  if (forced) {
    for (let n = 0; n < N; n++) {
      if (forced[n] >= 0 && kind[n] === KIND_BRANCH) {
        throw new RangeError(
          'Gate-delay simulation supports forced values on PI and gate-output nets only.',
        );
      }
    }
  }

  const values = new Uint8Array(N).fill(VU);
  if (config.initialState === 'steady' && R > 0)
    evaluateVector(circuit, stimulus, 0, values, forced);
  const initialValues = values.slice();
  const projected = values.slice();

  const queue = new EventQueue(Math.max(1024, H * 4));
  let traceCap = 4096;
  let trTime = new Int32Array(traceCap);
  let trNet = new Int32Array(traceCap);
  let trOld = new Uint8Array(traceCap);
  let trNew = new Uint8Array(traceCap);
  let trLen = 0;
  const growTrace = () => {
    traceCap *= 2;
    const t = new Int32Array(traceCap);
    t.set(trTime);
    trTime = t;
    const n = new Int32Array(traceCap);
    n.set(trNet);
    trNet = n;
    const o = new Uint8Array(traceCap);
    o.set(trOld);
    trOld = o;
    const w = new Uint8Array(traceCap);
    w.set(trNew);
    trNew = w;
  };

  const netStamp = new Int32Array(N).fill(-1);
  const gateStamp = new Int32Array(N).fill(-1);
  const oldVal = new Uint8Array(N);
  const changed = new Int32Array(N);
  const affected = new Int32Array(N);
  const batch = new Int32Array(N);

  const lastChange = new Int32Array(R).fill(-1);
  const state = new Uint8Array(R);
  const poAtEnd = new Uint8Array(R * P).fill(VU);
  let pendingReal = 0;
  let lastChangeTime = -1;
  let nextRow = 0;
  let step = 0;
  let events = 0;
  let simEndTime = 0;
  /** @type {'complete'|'capped'} */
  let status = 'complete';
  /** @type {null|'maxEvents'|'maxTraceRows'} */
  let stoppedBy = null;
  /** @type {number|null} */
  let stoppedAt = null;
  let lastTick = clock();
  let nextCheck = 8192;
  const includeBranches = config.includeBranchesInTrace;
  const { maxEvents, maxTraceRows, poNets } = config;

  /** @param {number} k */
  const closeRow = (k) => {
    lastChange[k] = lastChangeTime >= rowTimes[k] ? lastChangeTime : -1;
    for (let j = 0; j < P; j++) poAtEnd[k * P + j] = values[poNets[j]];
  };

  for (;;) {
    const hasEvents = queue.size > 0;
    if (!hasEvents && nextRow >= R) break;
    if (nextRow < R && (!hasEvents || rowTimes[nextRow] <= queue.peekTime())) {
      // ---- apply stimulus row `nextRow` ----------------------------------------------------
      const tR = rowTimes[nextRow];
      if (nextRow > 0) {
        closeRow(nextRow - 1);
        state[nextRow - 1] = pendingReal > 0 ? UNSETTLED : SETTLED;
      }
      if (nextRow === 0 && forced) {
        for (let n = 0; n < N; n++) {
          if (forced[n] < 0) continue;
          const v = forced[n];
          const real = v !== projected[n] ? 1 : 0;
          projected[n] = v;
          pendingReal += real;
          queue.push(tR, (n << 3) | (real << 2) | v);
        }
      }
      const base = nextRow * H;
      for (let k = 0; k < H; k++) {
        const n = stimulus.nets[k];
        if (forced && forced[n] >= 0) continue;
        const v = stimulus.values[base + k];
        const real = v !== projected[n] ? 1 : 0;
        projected[n] = v;
        pendingReal += real;
        queue.push(tR, (n << 3) | (real << 2) | v);
      }
      nextRow++;
      continue;
    }

    // ---- time step t --------------------------------------------------------------------------
    const t = queue.peekTime();
    simEndTime = t;
    let nb = 0;
    while (queue.size > 0 && queue.peekTime() === t) batch[nb++] = queue.pop();
    events += nb;
    if (shuffle) {
      for (let i = nb - 1; i > 0; i--) {
        const j = Math.floor(shuffle() * (i + 1));
        const x = batch[i];
        batch[i] = batch[j];
        batch[j] = x;
      }
    }

    // Phase 1: apply every change scheduled for time t.
    let nChanged = 0;
    for (let i = 0; i < nb; i++) {
      const p = batch[i];
      const n = p >> 3;
      const v = p & 3;
      if (p & 4) pendingReal--;
      if (netStamp[n] === step) {
        throw new Error(`internal error: two events for net ${circuit.names[n]} at t=${t}`);
      }
      netStamp[n] = step;
      if (values[n] === v) continue;
      oldVal[n] = values[n];
      values[n] = v;
      changed[nChanged++] = n;
    }
    if (nChanged > 1) changed.subarray(0, nChanged).sort();
    let nAffected = 0;
    for (let k = 0; k < nChanged; k++) {
      const n = changed[k];
      const v = values[n];
      const o = oldVal[n];
      const last = n + branchCount[n];
      for (let m = n; m <= last; m++) {
        if (m === n || includeBranches) {
          if (trLen === traceCap) growTrace();
          trTime[trLen] = t;
          trNet[trLen] = m;
          trOld[trLen] = o;
          trNew[trLen] = v;
          trLen++;
        }
        values[m] = v;
        for (let j = fanoutStart[m]; j < fanoutStart[m + 1]; j++) {
          const g = fanoutGate[j];
          if (gateStamp[g] !== step) {
            gateStamp[g] = step;
            affected[nAffected++] = g;
          }
        }
      }
    }
    if (nChanged > 0) lastChangeTime = t;

    // Phase 2: evaluate each affected gate once, on the post-change values.
    for (let k = 0; k < nAffected; k++) {
      const g = affected[k];
      if (forced && forced[g] >= 0) continue;
      const v = evalGate(type[g], values, faninNet, faninStart[g], faninStart[g + 1]);
      if (v !== projected[g]) {
        projected[g] = v;
        pendingReal++;
        queue.push(t + delay[g], (g << 3) | 4 | v);
      } else if (!projectedCheck) {
        queue.push(t + delay[g], (g << 3) | v);
      }
    }
    step++;

    if (events >= maxEvents || trLen >= maxTraceRows) {
      status = 'capped';
      stoppedBy = events >= maxEvents ? 'maxEvents' : 'maxTraceRows';
      stoppedAt = t;
      break;
    }
    if (onProgress && events >= nextCheck) {
      nextCheck = events + 8192;
      const now = clock();
      if (now - lastTick >= 100) {
        lastTick = now;
        onProgress({
          phase: 'gate-delay',
          simTime: t,
          eventsProcessed: events,
          queueSize: queue.size,
          traceRows: trLen,
          rowsApplied: nextRow,
          rowCount: R,
        });
      }
    }
  }

  const diagnostics = [...config.diagnostics];
  if (status === 'complete') {
    if (R > 0) {
      closeRow(R - 1);
      state[R - 1] = SETTLED;
    }
  } else {
    const open = Math.max(0, nextRow - 1);
    if (nextRow > 0) closeRow(open);
    for (let k = open; k < R; k++) state[k] = INCOMPLETE;
    diagnostics.push(
      makeDiagnostic(
        stoppedBy === 'maxEvents' ? 'RUN-W01' : 'RUN-W02',
        null,
        stoppedBy === 'maxEvents'
          ? `Stopped at t=${stoppedAt} after ${events} events (limit ${maxEvents}); results are partial.`
          : `Stopped at t=${stoppedAt} with ${trLen} trace rows (limit ${maxTraceRows}); results are partial.`,
      ),
    );
  }

  return {
    kind: /** @type {'gate-delay'} */ ('gate-delay'),
    circuit,
    stimulus,
    config,
    rowTimes,
    autoSpaced,
    initialValues,
    finalValues: values,
    trace: {
      length: trLen,
      time: trTime.slice(0, trLen),
      net: trNet.slice(0, trLen),
      old: trOld.slice(0, trLen),
      new: trNew.slice(0, trLen),
    },
    settle: { lastChange, state, poValues: poAtEnd },
    settleTime: lastChangeTime,
    status,
    stoppedBy,
    stoppedAt,
    stats: {
      eventsProcessed: events,
      maxQueueSize: queue.maxSize,
      traceRows: trLen,
      timeSteps: step,
      simEndTime,
    },
    diagnostics,
  };
}

/** Last time worth showing in waveforms and VCD files. @param {GateDelayResult} r */
export function endTime(r) {
  const lastRow = r.rowTimes.length ? r.rowTimes[r.rowTimes.length - 1] : 0;
  return (
    Math.max(lastRow, r.settleTime, r.stoppedAt ?? 0) +
    Math.max(2, Math.ceil(r.config.criticalDelay / 4))
  );
}
