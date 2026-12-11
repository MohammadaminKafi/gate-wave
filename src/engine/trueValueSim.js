// @ts-check
/**
 * True-value (zero-delay) simulation (spec §6.5): every stimulus row is evaluated on its own,
 * gates in topological order.
 */
import { evalGate, VU } from './logic.js';
import { makeDiagnostic } from './diagnostics.js';
import { defaultClock, resolveRunConfig } from './runConfig.js';

/**
 * Evaluates one stimulus row into `out` (one value per net).
 * `forced` (optional, Phase 2 hook): Int8Array with a value ≥ 0 for every forced net, else -1.
 * @param {import('./circuit.js').Circuit} c
 * @param {import('./stimulusParser.js').Stimulus} s
 * @param {number} row
 * @param {Uint8Array} out
 * @param {Int8Array|null} [forced]
 */
export function evaluateVector(c, s, row, out, forced = null) {
  out.fill(VU);
  if (forced) for (let n = 0; n < c.netCount; n++) if (forced[n] >= 0) out[n] = forced[n];
  const H = s.nets.length;
  const base = row * H;
  const { branchCount } = c;
  for (let k = 0; k < H; k++) {
    const n = s.nets[k];
    const v = forced && forced[n] >= 0 ? forced[n] : s.values[base + k];
    out[n] = v;
    for (let b = n + 1; b <= n + branchCount[n]; b++)
      out[b] = forced && forced[b] >= 0 ? forced[b] : v;
  }
  if (forced) {
    // Branches of forced PIs missing from the header follow their (forced) stem.
    for (let n = 0; n < c.netCount; n++) {
      if (forced[n] >= 0 && branchCount[n]) {
        for (let b = n + 1; b <= n + branchCount[n]; b++) if (forced[b] < 0) out[b] = forced[n];
      }
    }
  }
  const { topo, type, faninStart, faninNet } = c;
  for (let i = 0; i < topo.length; i++) {
    const g = topo[i];
    let v = evalGate(type[g], out, faninNet, faninStart[g], faninStart[g + 1]);
    if (forced && forced[g] >= 0) v = forced[g];
    out[g] = v;
    for (let b = g + 1; b <= g + branchCount[g]; b++)
      out[b] = forced && forced[b] >= 0 ? forced[b] : v;
  }
  return out;
}

/**
 * @typedef {ReturnType<typeof simulateTrueValue>} TrueValueResult
 */

/**
 * @param {import('./circuit.js').Circuit} circuit
 * @param {import('./stimulusParser.js').Stimulus} stimulus
 * @param {Parameters<typeof resolveRunConfig>[1]} [options]
 * @param {(p: object) => void} [onProgress]
 */
export function simulateTrueValue(circuit, stimulus, options = {}, onProgress) {
  const config = resolveRunConfig(circuit, options);
  const clock =
    /** @type {{clock?: () => number}} */ (options.internal ?? {}).clock ?? defaultClock;
  const N = circuit.netCount;
  const R = stimulus.rowCount;
  const P = config.poNets.length;
  const store = R * N <= config.maxTvCells;
  const values = store ? new Uint8Array(R * N) : null;
  const poValues = new Uint8Array(R * P);
  const scratch = new Uint8Array(N);
  let lastTick = clock();
  for (let r = 0; r < R; r++) {
    const out = values ? values.subarray(r * N, (r + 1) * N) : scratch;
    evaluateVector(circuit, stimulus, r, out, config.forced);
    for (let j = 0; j < P; j++) poValues[r * P + j] = out[config.poNets[j]];
    if (onProgress && (r & 1023) === 1023) {
      const now = clock();
      if (now - lastTick >= 100) {
        lastTick = now;
        onProgress({ phase: 'true-value', rowsDone: r + 1, rowCount: R });
      }
    }
  }
  const diagnostics = [...config.diagnostics];
  if (!store) {
    diagnostics.push(
      makeDiagnostic(
        'RUN-W03',
        null,
        `${R} vectors × ${N} nets is too large to keep; rows are recomputed when viewed.`,
      ),
    );
  }
  return {
    kind: /** @type {'true-value'} */ ('true-value'),
    circuit,
    stimulus,
    config,
    rowCount: R,
    netCount: N,
    values,
    poValues,
    diagnostics,
    stats: { rows: R, storedMatrix: store },
  };
}

/**
 * Values of every net for row r (a view into the stored matrix, or recomputed into `out`).
 * @param {TrueValueResult} result @param {number} r @param {Uint8Array} [out]
 */
export function getTrueValueRow(result, r, out) {
  const N = result.netCount;
  if (result.values) return result.values.subarray(r * N, (r + 1) * N);
  return evaluateVector(
    result.circuit,
    result.stimulus,
    r,
    out ?? new Uint8Array(N),
    result.config.forced,
  );
}
