// @ts-check
/**
 * Queries over a gate-delay trace: per-net change index, value at a time, filtered row lists,
 * time lookup, grouping by time step, and waveform segments downsampled to a pixel width.
 * Branch nets always equal their stem, so the index covers stem (root) nets only.
 */
import { KIND_BRANCH } from './circuit.js';

/** Segment value used when several changes fall inside one pixel. */
export const DENSE = 4;

/**
 * @typedef {import('./eventSim.js').GateDelayResult} GateDelayResult
 * @typedef {{ start: Int32Array, rows: Int32Array }} NetIndex
 */

/** @param {GateDelayResult} r @returns {NetIndex} */
export function buildNetIndex(r) {
  const { circuit: c, trace } = r;
  const N = c.netCount;
  const start = new Int32Array(N + 1);
  for (let i = 0; i < trace.length; i++) {
    const n = trace.net[i];
    if (c.stemOf[n] === n) start[n + 1]++;
  }
  for (let n = 0; n < N; n++) start[n + 1] += start[n];
  const fill = start.slice(0, N);
  const rows = new Int32Array(start[N]);
  for (let i = 0; i < trace.length; i++) {
    const n = trace.net[i];
    if (c.stemOf[n] === n) rows[fill[n]++] = i;
  }
  return { start, rows };
}

/**
 * Index (into idx.rows) of the last change of `root` at or before time t, or -1.
 * @param {GateDelayResult} r @param {NetIndex} idx @param {number} root @param {number} t
 */
function lastChangeAtOrBefore(r, idx, root, t) {
  let lo = idx.start[root];
  let hi = idx.start[root + 1] - 1;
  let ans = -1;
  const time = r.trace.time;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (time[idx.rows[mid]] <= t) {
      ans = mid;
      lo = mid + 1;
    } else hi = mid - 1;
  }
  return ans;
}

/**
 * Value of a net just after all changes at time t.
 * @param {GateDelayResult} r @param {NetIndex} idx @param {number} net @param {number} t
 */
export function valueAt(r, idx, net, t) {
  const root = r.circuit.stemOf[net];
  const k = lastChangeAtOrBefore(r, idx, root, t);
  return k < 0 ? r.initialValues[net] : r.trace.new[idx.rows[k]];
}

/**
 * @typedef {{ hideBranches?: boolean, poOnly?: boolean, nets?: ArrayLike<number>|null,
 *             t0?: number|null, t1?: number|null }} TraceFilter
 */

/** True when the filter keeps every row. @param {TraceFilter|null|undefined} f */
export const isEmptyFilter = (f) =>
  !f || (!f.hideBranches && !f.poOnly && !f.nets && f.t0 == null && f.t1 == null);

/**
 * Row indices of the trace that pass the filter (null = every row).
 * @param {GateDelayResult} r @param {TraceFilter|null} [filter]
 * @returns {Int32Array|null}
 */
export function filterTrace(r, filter) {
  if (isEmptyFilter(filter)) return null;
  const f = /** @type {TraceFilter} */ (filter);
  const { trace, circuit: c } = r;
  const lo = f.t0 == null ? 0 : lowerBound(trace.time, 0, trace.length, f.t0);
  const hi = f.t1 == null ? trace.length : lowerBound(trace.time, 0, trace.length, f.t1 + 1);
  let allow = null;
  if (f.nets) {
    allow = new Uint8Array(c.netCount);
    for (let i = 0; i < f.nets.length; i++) allow[f.nets[i]] = 1;
  }
  const isPO = r.config.isPO;
  const out = new Int32Array(Math.max(0, hi - lo));
  let n = 0;
  for (let i = lo; i < hi; i++) {
    const net = trace.net[i];
    if (f.hideBranches && c.kind[net] === KIND_BRANCH) continue;
    if (f.poOnly && !isPO[net]) continue;
    if (allow && !allow[net]) continue;
    out[n++] = i;
  }
  return out.slice(0, n);
}

/** First index in [lo, hi) whose value is ≥ x (array sorted ascending). @param {ArrayLike<number>} a @param {number} lo @param {number} hi @param {number} x */
export function lowerBound(a, lo, hi, x) {
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (a[mid] < x) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

/**
 * Position (in the filtered row list, or in the whole trace) of the first row at or after time t.
 * @param {GateDelayResult} r @param {Int32Array|null} rows @param {number} t
 */
export function locateTime(r, rows, t) {
  const time = r.trace.time;
  if (!rows) return lowerBound(time, 0, r.trace.length, t);
  let lo = 0;
  let hi = rows.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (time[rows[mid]] < t) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

/**
 * Groups rows by time step: one entry per distinct time.
 * @param {GateDelayResult} r @param {Int32Array|null} rows
 * @returns {{ time: Int32Array, start: Int32Array, count: Int32Array }}
 */
export function groupByTime(r, rows) {
  const time = r.trace.time;
  const total = rows ? rows.length : r.trace.length;
  const at = (/** @type {number} */ i) => time[rows ? rows[i] : i];
  const t = [];
  const s = [];
  const n = [];
  for (let i = 0; i < total; i++) {
    if (i === 0 || at(i) !== at(i - 1)) {
      t.push(at(i));
      s.push(i);
      n.push(0);
    }
    n[n.length - 1]++;
  }
  return { time: Int32Array.from(t), start: Int32Array.from(s), count: Int32Array.from(n) };
}

/**
 * Waveform segments of nets over [t0, t1], merged where several changes fall inside one pixel
 * (those spans get the value DENSE).
 * @param {GateDelayResult} r @param {NetIndex} idx @param {ArrayLike<number>} nets
 * @param {number} t0 @param {number} t1 @param {number} pixels
 * @returns {{ offsets: Int32Array, start: Float64Array, end: Float64Array, value: Uint8Array }}
 */
export function sampleWaveform(r, idx, nets, t0, t1, pixels) {
  const dt = (t1 - t0) / Math.max(1, pixels);
  const starts = [];
  const ends = [];
  const vals = [];
  const offsets = new Int32Array(nets.length + 1);
  const { time, new: newVal } = r.trace;
  for (let i = 0; i < nets.length; i++) {
    offsets[i] = starts.length;
    const net = nets[i];
    const root = r.circuit.stemOf[net];
    const k0 = lastChangeAtOrBefore(r, idx, root, t0);
    let curStart = t0;
    let curVal = k0 < 0 ? r.initialValues[net] : newVal[idx.rows[k0]];
    let lastNarrow = false;
    const push = (/** @type {number} */ s, /** @type {number} */ e, /** @type {number} */ v) => {
      if (e <= s) return;
      const narrow = e - s < dt;
      const j = vals.length - 1;
      if (narrow && lastNarrow && j >= offsets[i] && ends[j] === s) {
        ends[j] = e;
        vals[j] = DENSE;
        return;
      }
      starts.push(s);
      ends.push(e);
      vals.push(v);
      lastNarrow = narrow;
    };
    for (
      let k = k0 + 1 < idx.start[root] ? idx.start[root] : k0 + 1;
      k < idx.start[root + 1];
      k++
    ) {
      const row = idx.rows[k];
      const tc = time[row];
      if (tc <= t0) continue;
      if (tc > t1) break;
      push(curStart, tc, curVal);
      curStart = tc;
      curVal = newVal[row];
    }
    push(curStart, t1, curVal);
  }
  offsets[nets.length] = starts.length;
  return {
    offsets,
    start: Float64Array.from(starts),
    end: Float64Array.from(ends),
    value: Uint8Array.from(vals),
  };
}
