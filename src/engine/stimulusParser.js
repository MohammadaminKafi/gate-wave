// @ts-check
/**
 * Stimulus files: input waveform and test patterns share one format (spec §6.4).
 *
 *   Input: 3 1 5 2 4   time
 *   10110              0
 *   01001              1
 */
import { parseValueChar } from './logic.js';
import { DiagnosticCollector } from './diagnostics.js';
import { KIND_PI, resolveNet } from './circuit.js';

/** Largest accepted stimulus time (gate-delay units). */
export const MAX_TIME = 2 ** 31 - 1;

const INPUT_PREFIX = /^inputs?:/i;
const UINT = /^\d+$/;
const VALUE_TOKEN = /^[01uUxXzZ]+$/;

/**
 * @typedef {object} Stimulus
 * @property {string} name
 * @property {'waveform'|'patterns'} kind
 * @property {string[]} ids          header identifiers as written
 * @property {Int32Array} nets       PI net index of each header identifier
 * @property {number} rowCount
 * @property {Uint8Array} values     rowCount × ids.length, header order
 * @property {Int32Array|null} times row times, or null when the file has no time column
 * @property {Int32Array} missing    PI nets absent from the header (held at U)
 * @property {Int32Array} rowLines   source line of each row
 */

/**
 * @param {string} text
 * @param {import('./circuit.js').Circuit} circuit
 * @param {{ kind?: 'waveform'|'patterns', name?: string }} [options]
 * @returns {{ stimulus: Stimulus|null, diagnostics: import('./diagnostics.js').Diagnostic[] }}
 */
export function parseStimulus(text, circuit, { kind = 'waveform', name = 'stimulus.vec' } = {}) {
  const dc = new DiagnosticCollector();
  const lines = String(text ?? '')
    .replace(/\r\n?/g, '\n')
    .split('\n');

  /** @type {{ tokens: string[], line: number }[]} */
  const content = [];
  for (let i = 0; i < lines.length; i++) {
    const s = lines[i].trim();
    if (!s || s.startsWith('#') || s.startsWith('//')) continue;
    content.push({ tokens: s.split(/\s+/), line: i + 1 });
  }
  if (content.length === 0) {
    dc.add(
      'STM-E07',
      null,
      'The file is empty: it needs a header line listing the primary inputs.',
    );
    return { stimulus: null, diagnostics: dc.list() };
  }

  // ---- header -------------------------------------------------------------------------------
  const head = content[0];
  let ids = [...head.tokens];
  let marked = false;
  if (INPUT_PREFIX.test(ids[0])) {
    marked = true;
    const rest = ids[0].replace(INPUT_PREFIX, '');
    ids = rest ? [rest, ...ids.slice(1)] : ids.slice(1);
  }
  let timeColumn = false;
  if (ids.length && ids[ids.length - 1].toLowerCase() === 'time') {
    marked = true;
    timeColumn = true;
    ids = ids.slice(0, -1);
  }
  if (ids.length === 0) {
    dc.add('STM-E07', head.line, 'The header lists no primary inputs.');
    return { stimulus: null, diagnostics: dc.list() };
  }
  const resolved = ids.map((id) => resolveNet(circuit, id));
  if (!marked && resolved.some((n) => n < 0) && looksLikeRow(head.tokens)) {
    dc.add(
      'STM-E07',
      head.line,
      'The first line looks like a vector, not a header. Start with a line such as "Input: 3 1 5 2 4 time".',
    );
    return { stimulus: null, diagnostics: dc.list() };
  }
  const nets = new Int32Array(ids.length);
  const seen = new Map();
  ids.forEach((id, k) => {
    const n = resolved[k];
    if (n < 0) {
      dc.add('STM-E01', head.line, `"${id}" is not a net of circuit ${circuit.name}.`, { id });
    } else if (circuit.kind[n] !== KIND_PI) {
      dc.add('STM-E01', head.line, `"${id}" (net ${circuit.names[n]}) is not a primary input.`, {
        id,
      });
    } else if (seen.has(n)) {
      dc.add(
        'STM-E02',
        head.line,
        `"${id}" repeats primary input ${circuit.names[n]} (already "${seen.get(n)}").`,
        { id },
      );
    } else {
      seen.set(n, id);
    }
    nets[k] = n;
  });

  // ---- rows ---------------------------------------------------------------------------------
  const H = ids.length;
  const rows = content.slice(1);
  const values = new Uint8Array(rows.length * H);
  const times = new Int32Array(rows.length);
  const rowLines = new Int32Array(rows.length);
  let timed = 0;
  let untimed = 0;
  let firstTimed = -1;
  let firstUntimed = -1;
  let prevTime = -1;
  rows.forEach(({ tokens, line }, r) => {
    rowLines[r] = line;
    /** @type {string[]} */
    let vector;
    /** @type {string[]} */
    let rest;
    if (tokens[0].length === H && VALUE_TOKEN.test(tokens[0]) && (H > 1 || tokens.length <= 2)) {
      vector = [...tokens[0]];
      rest = tokens.slice(1);
    } else {
      vector = tokens.slice(0, H);
      rest = tokens.slice(H);
    }
    if (vector.length !== H || vector.some((v) => v.length !== 1) || rest.length > 1) {
      const got = tokens[0].length > 1 && tokens.length <= 2 ? tokens[0].length : tokens.length;
      dc.add('STM-E03', line, `Expected ${H} values (one per header identifier), got ${got}.`);
      return;
    }
    for (let k = 0; k < H; k++) {
      const v = parseValueChar(vector[k]);
      if (v < 0) {
        dc.add('STM-E04', line, `"${vector[k]}" is not a value (use 0, 1, U/X or Z).`);
        return;
      }
      values[r * H + k] = v;
    }
    if (rest.length === 1) {
      const tok = rest[0];
      if (!UINT.test(tok) || Number(tok) > MAX_TIME) {
        dc.add(
          'STM-E08',
          line,
          `"${tok}" is not a valid time (a non-negative integer below 2^31).`,
        );
        return;
      }
      const t = Number(tok);
      if (t <= prevTime) {
        dc.add('STM-E05', line, `Time ${t} is not after the previous row's time ${prevTime}.`);
      }
      prevTime = Math.max(prevTime, t);
      times[r] = t;
      timed++;
      if (firstTimed < 0) firstTimed = line;
    } else {
      untimed++;
      if (firstUntimed < 0) firstUntimed = line;
    }
  });

  if (rows.length === 0) dc.add('STM-E09', head.line, 'The header is not followed by any vectors.');
  if (timed > 0 && untimed > 0) {
    dc.add(
      'STM-E06',
      Math.max(firstTimed, firstUntimed),
      `${timed} row(s) have a time and ${untimed} do not; either every row has a time or none does.`,
    );
  }
  const missing = [...circuit.piNets].filter((n) => !seen.has(n));
  if (missing.length && !dc.hasErrors()) {
    dc.add(
      'STM-W01',
      head.line,
      `Primary input${missing.length > 1 ? 's' : ''} ${missing.map((n) => circuit.names[n]).join(', ')} ${missing.length > 1 ? 'are' : 'is'} not in the header and stay${missing.length > 1 ? '' : 's'} at U.`,
      { missing: missing.map((n) => circuit.names[n]) },
    );
  }
  if (rows.length > 0 && timed === 0 && !dc.hasErrors()) {
    const d = dc.add(
      'STM-W02',
      head.line,
      timeColumn
        ? 'The header announces a time column but no row has a time; rows are spaced automatically.'
        : 'No time column; gate-delay simulation spaces the rows automatically.',
    );
    // Untimed test patterns are the normal case: report it as information only.
    if (kind === 'patterns') d.severity = 'info';
  }

  if (dc.hasErrors()) return { stimulus: null, diagnostics: dc.list() };
  return {
    stimulus: {
      name,
      kind,
      ids,
      nets,
      rowCount: rows.length,
      values,
      times: timed > 0 ? times : null,
      missing: Int32Array.from(missing),
      rowLines,
    },
    diagnostics: dc.list(),
  };
}

/** True when every token is made of value characters or digits (a data row, not a header). */
/** @param {string[]} tokens */
function looksLikeRow(tokens) {
  return tokens.every((t) => VALUE_TOKEN.test(t) || UINT.test(t));
}

/**
 * Formats the stimulus row k as written in header order ("10110").
 * @param {Stimulus} s @param {number} r
 */
export function rowVectorString(s, r) {
  let out = '';
  const H = s.ids.length;
  for (let k = 0; k < H; k++) out += '01UZ'[s.values[r * H + k]];
  return out;
}

/**
 * Serialises a stimulus back to text (used for downloads and the report pack).
 * @param {Stimulus} s @param {import('./circuit.js').Circuit} circuit
 */
export function stimulusToText(s, circuit) {
  const ids = [...s.nets].map((n) => circuit.names[n]);
  const lines = [`Input: ${ids.join(' ')}${s.times ? ' time' : ''}`];
  for (let r = 0; r < s.rowCount; r++) {
    lines.push(s.times ? `${rowVectorString(s, r)} ${s.times[r]}` : rowVectorString(s, r));
  }
  return `${lines.join('\n')}\n`;
}
