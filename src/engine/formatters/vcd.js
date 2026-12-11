// @ts-check
/**
 * Value Change Dump (IEEE 1364) of a gate-delay run: opens in GTKWave or Surfer.
 * U is written as x and Z as z. Branches are declared with the identifier code of their stem
 * (they always carry the same value). Deterministic: no $date.
 */
import { delaysLine } from './common.js';
import { endTime } from '../eventSim.js';

const VCD_CHARS = ['0', '1', 'x', 'z'];

/** Identifier code for index i: base-94 over the printable ASCII range. @param {number} i */
export function vcdId(i) {
  let s = '';
  let n = i;
  do {
    s += String.fromCharCode(33 + (n % 94));
    n = Math.floor(n / 94);
  } while (n > 0);
  return s;
}

/** @param {string} s */
const vcdName = (s) => String(s).replace(/[^A-Za-z0-9_]/g, '_');

/** @param {import('../eventSim.js').GateDelayResult} r @returns {Generator<string>} */
export function* vcd(r) {
  const { circuit: c, stimulus: s, config, trace } = r;
  const N = c.netCount;
  const id = new Array(N);
  let next = 0;
  for (let n = 0; n < N; n++) id[n] = c.stemOf[n] === n ? vcdId(next++) : null;
  for (let n = 0; n < N; n++) if (id[n] === null) id[n] = id[c.stemOf[n]];
  const scope = /^[A-Za-z_]/.test(c.name) ? vcdName(c.name) : `c_${vcdName(c.name)}`;

  const head = [
    '$comment',
    '  GateWave gate-delay simulation (transport delay model)',
    `  circuit ${c.name}, stimulus ${s.name}`,
    `  1 time unit = 1 gate-delay unit; delays ${delaysLine(config.delays, config.nonDefaultDelays)}`,
    '$end',
    '$timescale 1ns $end',
    `$scope module ${scope} $end`,
  ];
  for (let n = 0; n < N; n++) head.push(`$var wire 1 ${id[n]} n${vcdName(c.names[n])} $end`);
  head.push('$upscope $end', '$enddefinitions $end');
  yield `${head.join('\n')}\n`;

  // Initial values at #0 already include the changes made at time 0.
  const value = Uint8Array.from(r.initialValues);
  let i = 0;
  while (i < trace.length && trace.time[i] === 0) {
    value[trace.net[i]] = trace.new[i];
    i++;
  }
  let dump = '#0\n$dumpvars\n';
  for (let n = 0; n < N; n++) if (c.stemOf[n] === n) dump += `${VCD_CHARS[value[n]]}${id[n]}\n`;
  yield `${dump}$end\n`;

  let chunk = '';
  let lastT = 0;
  for (; i < trace.length; i++) {
    const n = trace.net[i];
    if (c.stemOf[n] !== n) continue;
    const t = trace.time[i];
    if (t !== lastT) {
      chunk += `#${t}\n`;
      lastT = t;
    }
    chunk += `${VCD_CHARS[trace.new[i]]}${id[n]}\n`;
    if (chunk.length > 65536) {
      yield chunk;
      chunk = '';
    }
  }
  yield `${chunk}#${Math.max(endTime(r), lastT + 1)}\n`;
}
