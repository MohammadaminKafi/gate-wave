// @ts-check
/** Export registry: one entry per downloadable format (spec §10). */
import { collect } from './common.js';
import { gateDelayText, trueValueText } from './text.js';
import { trueValueCsv, traceCsv } from './csv.js';
import { gateDelayJson, trueValueJson } from './json.js';
import { vcd } from './vcd.js';
import { waveformSvg } from '../waveform/export.js';

/**
 * @typedef {{ id: string, mode: 'tv'|'delay', ext: string, mime: string, label: string,
 *             suffix: string, gen: (r: any, opts?: any) => Iterable<string> }} ExportFormat
 */

/** @type {ExportFormat[]} */
export const EXPORT_FORMATS = [
  {
    id: 'tv-txt',
    mode: 'tv',
    ext: 'txt',
    suffix: 'tv',
    mime: 'text/plain',
    label: 'True-value report (.txt)',
    gen: trueValueText,
  },
  {
    id: 'tv-csv',
    mode: 'tv',
    ext: 'csv',
    suffix: 'tv',
    mime: 'text/csv',
    label: 'True-value matrix (.csv)',
    gen: trueValueCsv,
  },
  {
    id: 'tv-json',
    mode: 'tv',
    ext: 'json',
    suffix: 'tv',
    mime: 'application/json',
    label: 'True-value results (.json)',
    gen: trueValueJson,
  },
  {
    id: 'delay-txt',
    mode: 'delay',
    ext: 'txt',
    suffix: 'delay',
    mime: 'text/plain',
    label: 'Gate-delay report (.txt)',
    gen: gateDelayText,
  },
  {
    id: 'delay-csv',
    mode: 'delay',
    ext: 'csv',
    suffix: 'delay_trace',
    mime: 'text/csv',
    label: 'Time trace (.csv)',
    gen: traceCsv,
  },
  {
    id: 'delay-json',
    mode: 'delay',
    ext: 'json',
    suffix: 'delay',
    mime: 'application/json',
    label: 'Gate-delay results (.json)',
    gen: gateDelayJson,
  },
  {
    id: 'delay-vcd',
    mode: 'delay',
    ext: 'vcd',
    suffix: 'delay',
    mime: 'text/x-vcd',
    label: 'Waveform (.vcd)',
    gen: vcd,
  },
  {
    id: 'delay-svg',
    mode: 'delay',
    ext: 'svg',
    suffix: 'waveform',
    mime: 'image/svg+xml',
    label: 'Waveform image (.svg)',
    gen: (r, o) => [waveformSvg(r, o)],
  },
];

/** @param {string} id */
export function getExportFormat(id) {
  const f = EXPORT_FORMATS.find((x) => x.id === id);
  if (!f) throw new RangeError(`Unknown export format "${id}".`);
  return f;
}

/**
 * @param {import('../trueValueSim.js').TrueValueResult} result
 * @param {'txt'|'csv'|'json'} format
 */
export const formatTrueValue = (result, format) =>
  collect(getExportFormat(`tv-${format}`).gen(result));

/**
 * @param {import('../eventSim.js').GateDelayResult} result
 * @param {'txt'|'csv'|'json'|'vcd'|'svg'} format
 */
export const formatGateDelay = (result, format) =>
  collect(getExportFormat(`delay-${format}`).gen(result));
