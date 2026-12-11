// @ts-check
/**
 * Diagnostics shared by the parsers and simulators (spec §6.1, §6.4).
 * Errors block simulation; warnings and info do not. Every diagnostic has a code, severity,
 * line (1-based, or null), message and hint.
 */

/** @typedef {'error'|'warning'|'info'} Severity */
/** @typedef {{ code: string, severity: Severity, line: number|null, message: string, hint: string, [k: string]: unknown }} Diagnostic */

/** @type {Record<string, { severity: Severity, title: string, hint: string }>} */
export const DIAGNOSTIC_CODES = {
  'ISC-E01': {
    severity: 'error',
    title: 'Unknown gate type',
    hint: 'Known types: inpt/input, inv/not, buff/buf, and, nand, or, nor, xor, xnor, from.',
  },
  'ISC-E02': {
    severity: 'error',
    title: 'Undefined reference',
    hint: 'Every fanin address (and every "from" stem) must be defined somewhere in the file.',
  },
  'ISC-E03': {
    severity: 'error',
    title: 'Duplicate address',
    hint: 'Each node line needs a unique address in the first column.',
  },
  'ISC-E04': {
    severity: 'error',
    title: 'Bad gate fanin',
    hint: 'A gate needs at least one fanin; NOT and BUF need exactly one. Fanins go on the integer-only line(s) after the gate.',
  },
  'ISC-E05': {
    severity: 'error',
    title: 'Combinational loop',
    hint: 'GateWave simulates combinational circuits only; break the cycle listed in the message.',
  },
  'ISC-E06': {
    severity: 'error',
    title: 'Empty circuit',
    hint: 'The file needs node lines and at least one primary input (inpt).',
  },
  'ISC-E07': {
    severity: 'error',
    title: 'Malformed line',
    hint: 'A node line is "<address> <name> <type> <counts…> [>sa0 >sa1]"; fanins are integer-only lines after a gate.',
  },
  'ISC-W01': {
    severity: 'warning',
    title: 'Fanout column differs',
    hint: 'GateWave derives fanout from the fanin lists; the count column is ignored.',
  },
  'ISC-W02': {
    severity: 'warning',
    title: 'Fanin count differs',
    hint: 'GateWave uses the fanin list that follows the gate; the count column is ignored.',
  },
  'ISC-W03': {
    severity: 'warning',
    title: 'Header statistic differs',
    hint: 'Header comments are informational; GateWave uses the connections.',
  },
  'ISC-W04': {
    severity: 'warning',
    title: 'Unused primary input',
    hint: 'A PI that feeds nothing has zero fanout, so it is also reported as a primary output.',
  },
  'ISC-W05': {
    severity: 'warning',
    title: 'Unused fanout branch',
    hint: 'A "from" branch that feeds no gate is treated as a primary output tap.',
  },
  'STM-E01': {
    severity: 'error',
    title: 'Unknown identifier',
    hint: 'Header identifiers must be primary inputs, written as an address (3) or a name (3gat).',
  },
  'STM-E02': {
    severity: 'error',
    title: 'Duplicate identifier',
    hint: 'Each primary input may appear only once in the header.',
  },
  'STM-E03': {
    severity: 'error',
    title: 'Vector length mismatch',
    hint: 'Each row needs exactly one value per header identifier, then an optional time.',
  },
  'STM-E04': {
    severity: 'error',
    title: 'Invalid value',
    hint: 'Values are 0, 1, U (or X) and Z.',
  },
  'STM-E05': {
    severity: 'error',
    title: 'Time not increasing',
    hint: 'Row times must be strictly increasing non-negative integers.',
  },
  'STM-E06': {
    severity: 'error',
    title: 'Mixed timed and untimed rows',
    hint: 'Either every row has a time or none does.',
  },
  'STM-E07': {
    severity: 'error',
    title: 'Missing header',
    hint: 'The first line lists the primary inputs, e.g. "Input: 3 1 5 2 4 time".',
  },
  'STM-E08': {
    severity: 'error',
    title: 'Invalid time',
    hint: 'A time is a non-negative integer in gate-delay units (below 2^31).',
  },
  'STM-E09': {
    severity: 'error',
    title: 'No vectors',
    hint: 'Add at least one row of input values after the header.',
  },
  'STM-W01': {
    severity: 'warning',
    title: 'Primary input not in header',
    hint: 'Inputs missing from the header are held at U for the whole run.',
  },
  'STM-W02': {
    severity: 'warning',
    title: 'No time column',
    hint: 'Gate-delay simulation spaces the rows automatically (critical delay + 1, adjustable in Settings).',
  },
  'RUN-E01': {
    severity: 'error',
    title: 'Invalid delay',
    hint: 'Gate delays are whole numbers of at least 1.',
  },
  'RUN-E02': {
    severity: 'error',
    title: 'Time overflow',
    hint: 'Stimulus times plus the critical delay must stay below 2^31.',
  },
  'RUN-W01': {
    severity: 'warning',
    title: 'Event limit reached',
    hint: 'The run stopped early; results are partial. Raise the limit in Settings.',
  },
  'RUN-W02': {
    severity: 'warning',
    title: 'Trace limit reached',
    hint: 'The run stopped early; results are partial. Raise the limit or hide branches in Settings.',
  },
  'RUN-W03': {
    severity: 'info',
    title: 'Net matrix computed on demand',
    hint: 'The full nets × vectors matrix is too large to keep; rows are recomputed when viewed.',
  },
  'RUN-W04': {
    severity: 'warning',
    title: 'Unknown PO override',
    hint: 'A net marked as primary output does not exist in this circuit and was ignored.',
  },
};

/**
 * @param {string} code
 * @param {number|null} line
 * @param {string} message
 * @param {Record<string, unknown>} [extra]
 * @returns {Diagnostic}
 */
export function makeDiagnostic(code, line, message, extra = {}) {
  const def = DIAGNOSTIC_CODES[code];
  if (!def) throw new Error(`unknown diagnostic code ${code}`);
  return { code, severity: def.severity, line, message, hint: def.hint, ...extra };
}

/** Collects diagnostics, capping each code so a garbage file cannot flood the UI. */
export class DiagnosticCollector {
  /** @param {number} [capPerCode] */
  constructor(capPerCode = 200) {
    this.capPerCode = capPerCode;
    /** @type {Diagnostic[]} */
    this.items = [];
    /** @type {Map<string, number>} */
    this.counts = new Map();
    this.errorCount = 0;
  }

  /**
   * @param {string} code
   * @param {number|null} line
   * @param {string} message
   * @param {Record<string, unknown>} [extra]
   */
  add(code, line, message, extra) {
    const n = (this.counts.get(code) ?? 0) + 1;
    this.counts.set(code, n);
    const d = makeDiagnostic(code, line, message, extra);
    if (d.severity === 'error') this.errorCount++;
    if (n <= this.capPerCode) this.items.push(d);
    return d;
  }

  hasErrors() {
    return this.errorCount > 0;
  }

  /** Final list, sorted by line, with one summary entry per capped code. */
  list() {
    const out = [...this.items];
    for (const [code, n] of this.counts) {
      if (n > this.capPerCode) {
        out.push(
          makeDiagnostic(
            code,
            null,
            `…and ${n - this.capPerCode} more ${code} diagnostics (not listed).`,
            { suppressed: n - this.capPerCode },
          ),
        );
      }
    }
    return out.sort((a, b) => (a.line ?? Infinity) - (b.line ?? Infinity));
  }
}

/** @param {Diagnostic[]} list */
export const hasErrors = (list) => list.some((d) => d.severity === 'error');

/** An Error carrying engine diagnostics (thrown for invalid run options). */
export class EngineError extends Error {
  /**
   * @param {string} message
   * @param {Diagnostic[]} diagnostics
   */
  constructor(message, diagnostics) {
    super(message);
    this.name = 'EngineError';
    this.code = diagnostics[0]?.code ?? 'ENGINE';
    this.diagnostics = diagnostics;
  }
}
