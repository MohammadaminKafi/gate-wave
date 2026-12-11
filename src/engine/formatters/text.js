// @ts-check
/** Readable text reports (spec §10 "Text formats"); covered by snapshot tests. */
import {
  delaysLine,
  describeCircuit,
  optionLines,
  plural,
  rowVectorString,
  valueChar,
  wrapItems,
} from './common.js';
import { getTrueValueRow } from '../trueValueSim.js';
import { SETTLE_STATE_NAMES } from '../eventSim.js';

/**
 * @param {import('../trueValueSim.js').TrueValueResult} r
 * @returns {Generator<string>}
 */
export function* trueValueText(r) {
  const { circuit: c, stimulus: s, config } = r;
  const head = [
    'GateWave true-value report',
    `circuit  : ${c.name}  (${describeCircuit(c)})`,
    `stimulus : ${s.name}  (${plural(s.rowCount, 'vector')})`,
    `pi order : ${[...s.nets].map((n) => c.names[n]).join(' ')}`,
    ...optionLines(config, c, s),
  ];
  yield `${head.join('\n')}\n`;
  const scratch = new Uint8Array(c.netCount);
  const P = config.poNets;
  for (let k = 0; k < s.rowCount; k++) {
    const v = getTrueValueRow(r, k, scratch);
    const items = [];
    for (let n = 0; n < c.netCount; n++) items.push(`${c.names[n]}=${valueChar(v[n])}`);
    const time = s.times ? `  (time ${s.times[k]})` : '';
    const lines = [
      '',
      `vector ${k + 1}${time}  input ${rowVectorString(s, k)}`,
      ...wrapItems(items, '  ', '  '),
      `  PO: ${[...P].map((n) => `${c.names[n]}=${valueChar(v[n])}`).join('  ')}`,
    ];
    yield `${lines.join('\n')}\n`;
  }
}

/**
 * @param {import('../eventSim.js').GateDelayResult} r
 * @returns {Generator<string>}
 */
export function* gateDelayText(r) {
  const { circuit: c, stimulus: s, config, trace } = r;
  const times = s.times
    ? `times ${[...s.times.slice(0, 8)].join(' ')}${s.rowCount > 8 ? ' ...' : ''}`
    : `no time column: spaced every ${config.autoSpacing}`;
  const head = [
    'GateWave gate-delay report (transport delay)',
    `circuit  : ${c.name}  (${describeCircuit(c)})`,
    `stimulus : ${s.name}  (${plural(s.rowCount, 'vector')}, ${times})`,
    ...optionLines(config, c, s, { delayMode: true }),
    `delays : ${delaysLine(config.delays, config.nonDefaultDelays)}`,
  ];
  let timeW = 6;
  let netW = 6;
  if (trace.length) timeW = Math.max(6, String(trace.time[trace.length - 1]).length + 2);
  for (let i = 0; i < trace.length; i++) {
    const l = c.names[trace.net[i]].length + 2;
    if (l > netW) netW = l;
  }
  const padded = c.names.map((name) => name.padEnd(netW));
  head.push(`${'time'.padEnd(timeW)}${'net'.padEnd(netW)}old -> new`);
  yield `${head.join('\n')}\n`;

  const BLOCK = 4096;
  for (let i = 0; i < trace.length; i += BLOCK) {
    let chunk = '';
    const end = Math.min(trace.length, i + BLOCK);
    for (let j = i; j < end; j++) {
      chunk += `${String(trace.time[j]).padEnd(timeW)}${padded[trace.net[j]]}${valueChar(trace.old[j])} -> ${valueChar(trace.new[j])}\n`;
    }
    yield chunk;
  }

  const tail = [];
  if (r.status === 'capped') {
    const what =
      r.stoppedBy === 'maxEvents'
        ? `event limit ${config.maxEvents}`
        : `trace limit ${config.maxTraceRows}`;
    tail.push(
      `stopped at t=${r.stoppedAt} (${what} reached; results are partial)   changes=${trace.length}`,
    );
  } else if (r.settleTime < 0) {
    tail.push(`no value changed   changes=0`);
  } else {
    tail.push(`settled at t=${r.settleTime}   changes=${trace.length}`);
  }
  const fin = [];
  for (let n = 0; n < c.netCount; n++) fin.push(`${c.names[n]}=${valueChar(r.finalValues[n])}`);
  tail.push(...wrapItems(fin, 'final    : ', ' '.repeat(11)));
  tail.push(
    `PO final : ${[...config.poNets].map((n) => `${c.names[n]}=${valueChar(r.finalValues[n])}`).join('  ')}`,
  );

  // Settle report: one row per input vector.
  const P = config.poNets;
  const rowsOut = [];
  for (let k = 0; k < s.rowCount; k++) {
    const last = r.settle.lastChange[k];
    const po = [...P].map(
      (n, j) => `${c.names[n]}=${valueChar(r.settle.poValues[k * P.length + j])}`,
    );
    rowsOut.push([
      String(k + 1),
      String(r.rowTimes[k]),
      rowVectorString(s, k),
      last < 0 ? '-' : String(last),
      SETTLE_STATE_NAMES[r.settle.state[k]],
      po.join('  '),
    ]);
  }
  const headers = ['vector', 'time', 'input', 'last change', 'status', 'PO at end of window'];
  const widths = headers.map((h, i) =>
    i === headers.length - 1 ? 0 : Math.max(h.length, ...rowsOut.map((row) => row[i].length)) + 2,
  );
  const fmt = (/** @type {string[]} */ cells) =>
    cells
      .map((cell, i) => (widths[i] ? cell.padEnd(widths[i]) : cell))
      .join('')
      .trimEnd();
  tail.push('', 'settle report (one row per input vector)', fmt(headers), ...rowsOut.map(fmt));
  yield `${tail.join('\n')}\n`;
}
