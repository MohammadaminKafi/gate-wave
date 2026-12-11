// @ts-check
/** Helpers shared by the export formatters. Every formatter is deterministic (spec §12). */
import { DELAY_GROUPS, valueChar } from '../logic.js';
import { describeCircuit, plural } from '../circuit.js';
import { rowVectorString } from '../stimulusParser.js';

export { valueChar, describeCircuit, plural, rowVectorString };

/** Collects a chunk generator into one string. @param {Iterable<string>} chunks */
export function collect(chunks) {
  let out = '';
  for (const c of chunks) out += c;
  return out;
}

/** "name=value" items wrapped ten per line (spec §10 example). */
/** @param {string[]} items @param {string} firstPrefix @param {string} nextPrefix @param {number} [perLine] */
export function wrapItems(items, firstPrefix, nextPrefix, perLine = 10) {
  const lines = [];
  for (let i = 0; i < items.length; i += perLine) {
    lines.push((i === 0 ? firstPrefix : nextPrefix) + items.slice(i, i + perLine).join('  '));
  }
  if (lines.length === 0) lines.push(firstPrefix.trimEnd());
  return lines;
}

/**
 * The "delays" line: groups stay together while their members agree.
 * @param {Record<string, number>} delays @param {boolean} nonDefault
 */
export function delaysLine(delays, nonDefault) {
  const parts = [];
  for (const g of DELAY_GROUPS) {
    const vals = g.members.map((m) => delays[m]);
    if (vals.every((v) => v === vals[0])) parts.push(`${g.label}=${vals[0]}`);
    else for (const m of g.members) parts.push(`${m === 'NOT' ? 'NOT/INV' : m}=${delays[m]}`);
  }
  return `${parts.join('  ')}${nonDefault ? '  (non-default)' : ''}`;
}

/** Letters, digits, "_", "-" and "." only (spec §10 file names). @param {string} s */
export const safeName = (s) =>
  String(s)
    .replace(/\.[^.]*$/, '')
    .replace(/[^A-Za-z0-9_.-]+/g, '_')
    .replace(/^_+|_+$/g, '') || 'file';

/** Stimulus base name without a leading "<circuit>_" (t + t_pdf.vec → pdf). @param {string} circuitName @param {string} stimulusName */
export function stimulusSlug(circuitName, stimulusName) {
  const c = safeName(circuitName);
  const s = safeName(stimulusName);
  return s.startsWith(`${c}_`) && s.length > c.length + 1 ? s.slice(c.length + 1) : s;
}

/** "t_pdf" style base for files of one circuit/stimulus pair. @param {string} circuitName @param {string} stimulusName */
export const runBase = (circuitName, stimulusName) =>
  `${safeName(circuitName)}_${stimulusSlug(circuitName, stimulusName)}`;

/** Spec §10 download name: <circuit>_<stimulus>_<mode>_<YYYYMMDD-HHmm>.<ext> (local time). */
/** @param {{ circuit: string, stimulus?: string|null, mode: string, ext: string, date?: Date|null }} p */
export function downloadName({ circuit, stimulus, mode, ext, date = null }) {
  const parts = [safeName(circuit)];
  if (stimulus) parts.push(stimulusSlug(circuit, stimulus));
  parts.push(mode);
  if (date) {
    const p2 = (/** @type {number} */ n) => String(n).padStart(2, '0');
    parts.push(
      `${date.getFullYear()}${p2(date.getMonth() + 1)}${p2(date.getDate())}-${p2(date.getHours())}${p2(date.getMinutes())}`,
    );
  }
  return `${parts.join('_')}.${ext}`;
}

/** CSV field quoting (RFC 4180). @param {string|number} v */
export function csvField(v) {
  const s = String(v);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** Lines describing non-default run options (shared by text reports). @param {import('../runConfig.js').RunConfig} config @param {import('../circuit.js').Circuit} c @param {import('../stimulusParser.js').Stimulus} s */
export function optionLines(config, c, s, { delayMode = false } = {}) {
  const lines = [];
  if (s.missing.length) {
    lines.push(`missing  : ${[...s.missing].map((n) => c.names[n]).join(' ')}  (held at U)`);
  }
  const added = [...config.poNets].filter((n) => !c.isPO[n]).map((n) => c.names[n]);
  if (added.length) lines.push(`extra PO : ${added.join(' ')}`);
  if (config.forced) {
    const items = [];
    for (let n = 0; n < c.netCount; n++)
      if (config.forced[n] >= 0) items.push(`${c.names[n]}=${valueChar(config.forced[n])}`);
    if (items.length) lines.push(`forced   : ${items.join(' ')}`);
  }
  if (delayMode && config.initialState === 'steady')
    lines.push('start    : steady state of vector 1');
  if (delayMode && !config.includeBranchesInTrace) {
    lines.push('trace    : branches omitted (a branch always equals its stem)');
  }
  return lines;
}

/** @param {number} n @param {number} width */
export const pad = (n, width) => String(n).padEnd(width);
