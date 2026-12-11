// @ts-check
/**
 * Stimulus generators (spec §8.3, §9): PDF example for `t`, seeded random, exhaustive,
 * walking-one, all-0 and all-1. Output is stimulus text, parsed back with parseStimulus so a
 * generated stimulus behaves exactly like a loaded one.
 */
import { parseStimulus } from './stimulusParser.js';

export const MAX_EXHAUSTIVE_PIS = 12;

/** @type {{ id: string, label: string, needsCount?: boolean }[]} */
export const STIMULUS_PRESETS = [
  { id: 'pdf', label: 'PDF example (circuit t)' },
  { id: 'pdf-spaced', label: 'PDF example, spaced (t; times 0 and 10)' },
  { id: 'random', label: 'Seeded random', needsCount: true },
  { id: 'exhaustive', label: `Exhaustive (up to ${MAX_EXHAUSTIVE_PIS} inputs)` },
  { id: 'walking-one', label: 'Walking one' },
  { id: 'all-0', label: 'All 0' },
  { id: 'all-1', label: 'All 1' },
];

/** The PDF's PI order for circuit t (spec Appendix A). */
const PDF_ORDER = ['3', '1', '5', '2', '4'];
const PDF_ROWS = ['10110', '01001'];

/** FNV-1a hash of a string → 32-bit seed. @param {string} s */
export function hashSeed(s) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** Small deterministic PRNG (mulberry32). @param {number} seed */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** True when the circuit has exactly the PIs 1–5 of the course circuit t. @param {import('./circuit.js').Circuit} c */
export function supportsPdfPreset(c) {
  const pis = [...c.piNets].map((n) => c.names[n]).sort();
  return pis.join(',') === '1,2,3,4,5';
}

/**
 * @param {import('./circuit.js').Circuit} circuit
 * @param {{ preset: string, count?: number, seed?: string|number, spacing?: number|null }} options
 *   spacing: time step between rows (≥ 1), or null for untimed rows (auto-spaced at run time)
 * @returns {{ name: string, text: string, stimulus: import('./stimulusParser.js').Stimulus|null,
 *             diagnostics: import('./diagnostics.js').Diagnostic[] }}
 */
export function generateStimulus(circuit, { preset, count = 16, seed, spacing = null }) {
  const pis = [...circuit.piNets].map((n) => circuit.names[n]);
  const n = pis.length;
  /** @type {string[]} */
  let ids = pis;
  /** @type {string[]} */
  let rows = [];
  /** @type {number[]|null} */
  let times = null;
  let name = `${circuit.name}_${preset}`;

  switch (preset) {
    case 'pdf':
    case 'pdf-spaced':
      if (!supportsPdfPreset(circuit)) {
        throw new RangeError('The PDF example needs the course circuit t (primary inputs 1–5).');
      }
      ids = PDF_ORDER;
      rows = PDF_ROWS;
      times = preset === 'pdf' ? [0, 1] : [0, 10];
      name = preset === 'pdf' ? `${circuit.name}_pdf` : `${circuit.name}_spaced`;
      break;
    case 'random': {
      const rows_ = Math.max(1, Math.min(1_000_000, Math.floor(count)));
      const rnd = mulberry32(
        typeof seed === 'number' ? seed : hashSeed(String(seed ?? circuit.name)),
      );
      for (let r = 0; r < rows_; r++) {
        let s = '';
        for (let k = 0; k < n; k++) s += rnd() < 0.5 ? '0' : '1';
        rows.push(s);
      }
      name = `${circuit.name}_random${rows_}`;
      break;
    }
    case 'exhaustive': {
      if (n > MAX_EXHAUSTIVE_PIS) {
        throw new RangeError(
          `Exhaustive stimuli are limited to ${MAX_EXHAUSTIVE_PIS} primary inputs (this circuit has ${n}).`,
        );
      }
      for (let v = 0; v < 2 ** n; v++) rows.push(v.toString(2).padStart(n, '0'));
      break;
    }
    case 'walking-one':
      for (let k = 0; k < n; k++) rows.push('0'.repeat(k) + '1' + '0'.repeat(n - k - 1));
      break;
    case 'all-0':
      rows = ['0'.repeat(n)];
      break;
    case 'all-1':
      rows = ['1'.repeat(n)];
      break;
    default:
      throw new RangeError(`Unknown stimulus preset "${preset}".`);
  }

  if (!times && spacing != null) {
    const step = Math.max(1, Math.floor(spacing));
    times = rows.map((_, r) => r * step);
  }
  const header = `Input: ${ids.join(' ')}${times ? ' time' : ''}`;
  const body = rows.map((r, i) => (times ? `${r} ${times[i]}` : r));
  const text = `${[header, ...body].join('\n')}\n`;
  const fileName = `${name}.vec`;
  const { stimulus, diagnostics } = parseStimulus(text, circuit, { name: fileName });
  return { name: fileName, text, stimulus, diagnostics };
}
