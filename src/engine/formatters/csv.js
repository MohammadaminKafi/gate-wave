// @ts-check
/** CSV exports: true-value matrix (nets × vectors) and gate-delay time trace. */
import { csvField, valueChar } from './common.js';
import { getTrueValueRow } from '../trueValueSim.js';
import { TYPE_NAMES } from '../logic.js';

/**
 * Nets × vectors with PI/PO marked. When the full matrix is not kept in memory (very large
 * runs) the file is written one row per vector instead, so it can be streamed.
 * @param {import('../trueValueSim.js').TrueValueResult} r
 * @returns {Generator<string>}
 */
export function* trueValueCsv(r) {
  const { circuit: c, stimulus: s, config } = r;
  const R = s.rowCount;
  if (!r.values) {
    yield `vector,time,${c.names.map(csvField).join(',')}\n`;
    const scratch = new Uint8Array(c.netCount);
    for (let k = 0; k < R; k++) {
      const v = getTrueValueRow(r, k, scratch);
      let line = `${k + 1},${s.times ? s.times[k] : ''}`;
      for (let n = 0; n < c.netCount; n++) line += `,${valueChar(v[n])}`;
      yield `${line}\n`;
    }
    return;
  }
  const head = ['net', 'kind', 'po'];
  for (let k = 0; k < R; k++) head.push(s.times ? `v${k + 1}@${s.times[k]}` : `v${k + 1}`);
  yield `${head.join(',')}\n`;
  const N = c.netCount;
  for (let n = 0; n < N; n++) {
    let line = `${csvField(c.names[n])},${TYPE_NAMES[c.type[n]]},${config.isPO[n] ? 'PO' : ''}`;
    for (let k = 0; k < R; k++) line += `,${valueChar(r.values[k * N + n])}`;
    yield `${line}\n`;
  }
}

/**
 * time, net, old value, new value — one row per change.
 * @param {import('../eventSim.js').GateDelayResult} r
 * @param {Int32Array|null} [rows] optional subset (filtered view)
 * @returns {Generator<string>}
 */
export function* traceCsv(r, rows = null) {
  const { trace, circuit: c } = r;
  yield 'time,net,old,new\n';
  const names = c.names.map(csvField);
  const total = rows ? rows.length : trace.length;
  const BLOCK = 8192;
  for (let i = 0; i < total; i += BLOCK) {
    let chunk = '';
    const end = Math.min(total, i + BLOCK);
    for (let j = i; j < end; j++) {
      const k = rows ? rows[j] : j;
      chunk += `${trace.time[k]},${names[trace.net[k]]},${valueChar(trace.old[k])},${valueChar(trace.new[k])}\n`;
    }
    yield chunk;
  }
}
