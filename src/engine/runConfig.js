// @ts-check
/**
 * Run options shared by both simulators (spec §6.8): delay table, PO overrides, initial state,
 * trace options, limits and automatic row spacing.
 */
import { DEFAULT_DELAYS } from './logic.js';
import { computeTiming, resolveNet } from './circuit.js';
import { EngineError, makeDiagnostic } from './diagnostics.js';
import { MAX_TIME } from './stimulusParser.js';

export const DEFAULT_LIMITS = Object.freeze({
  maxEvents: 10_000_000,
  maxTraceRows: 2_000_000,
  /** Largest nets × vectors true-value matrix kept in memory; larger ones are recomputed. */
  maxTvCells: 64_000_000,
});

export const DEFAULT_RUN_OPTIONS = Object.freeze({
  delays: DEFAULT_DELAYS,
  poOverrides: [],
  initialState: /** @type {'U'|'steady'} */ ('U'),
  includeBranchesInTrace: true,
  autoSpacing: /** @type {number|null} */ (null),
  ...DEFAULT_LIMITS,
});

const DELAY_ALIASES = /** @type {Record<string, string>} */ ({ INV: 'NOT', BUFF: 'BUF' });

/**
 * Normalises a delay table: accepts NOT/INV, BUF/BUFF, …; every value must be an integer ≥ 1.
 * @param {Record<string, unknown>} [table]
 * @returns {{ delays: Record<string, number>, diagnostics: import('./diagnostics.js').Diagnostic[] }}
 */
export function normalizeDelays(table = {}) {
  /** @type {Record<string, number>} */
  const delays = { ...DEFAULT_DELAYS };
  const diagnostics = [];
  for (const [rawKey, value] of Object.entries(table ?? {})) {
    const upper = rawKey.toUpperCase();
    const key = DELAY_ALIASES[upper] ?? upper;
    if (!(key in DEFAULT_DELAYS)) continue;
    const v = Number(value);
    if (!Number.isInteger(v) || v < 1 || v > 1_000_000) {
      diagnostics.push(
        makeDiagnostic(
          'RUN-E01',
          null,
          `Delay of ${key} must be a whole number from 1 to 1000000 (got ${String(value)}).`,
        ),
      );
      continue;
    }
    delays[key] = v;
  }
  return { delays, diagnostics };
}

/** @param {Record<string, number>} delays */
export const isDefaultDelays = (delays) =>
  Object.entries(DEFAULT_DELAYS).every(([k, v]) => delays[k] === v);

/**
 * @typedef {ReturnType<typeof resolveRunConfig>} RunConfig
 */

/**
 * @param {import('./circuit.js').Circuit} circuit
 * @param {Partial<typeof DEFAULT_RUN_OPTIONS> & { forced?: Int8Array|null, internal?: object }} [options]
 */
export function resolveRunConfig(circuit, options = {}) {
  const { delays, diagnostics: delayDiagnostics } = normalizeDelays(options.delays);
  if (delayDiagnostics.length) throw new EngineError(delayDiagnostics[0].message, delayDiagnostics);
  const diagnostics = [];
  const { delayByNet, criticalDelay } = computeTiming(circuit, delays);

  const isPO = circuit.isPO.slice();
  const poOverrides = [...(options.poOverrides ?? [])].map(String);
  const unknown = [];
  for (const id of poOverrides) {
    const n = resolveNet(circuit, id);
    if (n < 0) unknown.push(id);
    else isPO[n] = 1;
  }
  if (unknown.length) {
    diagnostics.push(
      makeDiagnostic(
        'RUN-W04',
        null,
        `PO override${unknown.length > 1 ? 's' : ''} ${unknown.join(', ')} not found in ${circuit.name}; ignored.`,
      ),
    );
  }
  const poNets = [];
  for (let n = 0; n < circuit.netCount; n++) if (isPO[n]) poNets.push(n);

  const spacing = options.autoSpacing;
  const autoSpacing =
    spacing != null && Number.isInteger(Number(spacing)) && Number(spacing) >= 1
      ? Number(spacing)
      : criticalDelay + 1;

  return {
    delays,
    nonDefaultDelays: !isDefaultDelays(delays),
    delayByNet,
    criticalDelay,
    isPO,
    poNets: Int32Array.from(poNets),
    poOverrides,
    autoSpacing,
    autoSpacingIsDefault: autoSpacing === criticalDelay + 1,
    initialState: options.initialState === 'steady' ? 'steady' : 'U',
    includeBranchesInTrace: options.includeBranchesInTrace !== false,
    maxEvents: positiveInt(options.maxEvents, DEFAULT_LIMITS.maxEvents),
    maxTraceRows: positiveInt(options.maxTraceRows, DEFAULT_LIMITS.maxTraceRows),
    maxTvCells: positiveInt(options.maxTvCells, DEFAULT_LIMITS.maxTvCells),
    forced: options.forced ?? null,
    diagnostics,
  };
}

/** @param {unknown} v @param {number} fallback */
function positiveInt(v, fallback) {
  const n = Number(v);
  return Number.isFinite(n) && n >= 1 ? Math.floor(n) : fallback;
}

/**
 * Times at which each stimulus row is applied: the file's times, or k · Δ when the file has
 * no time column (Δ = critical delay + 1 unless overridden).
 * @param {import('./stimulusParser.js').Stimulus} stimulus @param {RunConfig} config
 */
export function resolveRowTimes(stimulus, config) {
  const autoSpaced = stimulus.times == null;
  const times = autoSpaced
    ? Int32Array.from({ length: stimulus.rowCount }, (_, k) => k * config.autoSpacing)
    : stimulus.times;
  const last = stimulus.rowCount ? Number(times[stimulus.rowCount - 1]) : 0;
  const lastAuto = autoSpaced ? (stimulus.rowCount - 1) * config.autoSpacing : last;
  if (lastAuto + config.criticalDelay + 1 > MAX_TIME) {
    const d = makeDiagnostic(
      'RUN-E02',
      null,
      `The last row would be applied at t=${lastAuto}; with the critical delay ${config.criticalDelay} this exceeds 2^31.`,
    );
    throw new EngineError(d.message, [d]);
  }
  return { times: /** @type {Int32Array} */ (times), autoSpaced };
}

/** Monotonic clock used only for progress throttling and wall-clock statistics. */
export const defaultClock = () =>
  typeof globalThis.performance?.now === 'function' ? globalThis.performance.now() : Date.now();
