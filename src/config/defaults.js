/** Default settings (spec §11); engine defaults are re-exported from the engine. */
import { DEFAULT_DELAYS } from '../engine/logic.js';
import { DEFAULT_LIMITS } from '../engine/runConfig.js';

export { DEFAULT_DELAYS, DEFAULT_LIMITS };

export const ROWS_PER_PAGE_OPTIONS = [100, 250, 500, 1000];

export const DEFAULT_SETTINGS = Object.freeze({
  delays: { ...DEFAULT_DELAYS },
  /** null = automatic (critical delay + 1) */
  autoSpacing: null,
  initialState: 'U',
  includeBranchesInTrace: true,
  maxEvents: DEFAULT_LIMITS.maxEvents,
  maxTraceRows: DEFAULT_LIMITS.maxTraceRows,
  rowsPerPage: 500,
});

export const GATE_DELAY_KEYS = ['NOT', 'BUF', 'AND', 'NAND', 'OR', 'NOR', 'XOR', 'XNOR'];
