/**
 * Worker message protocol (spec §7). Every request is { id, type, payload }; every reply is
 * { id, type: 'progress' | 'result' | 'error', payload }.
 */
export const PROTOCOL_VERSION = 1;

export const ERR = Object.freeze({
  CANCELLED: 'E_CANCELLED',
  REPLACED: 'E_REPLACED',
  CRASH: 'E_WORKER_CRASH',
  TIMEOUT: 'E_TIMEOUT',
  BAD_REQUEST: 'E_BAD_REQUEST',
  UNKNOWN_CIRCUIT: 'E_UNKNOWN_CIRCUIT',
  UNKNOWN_STIMULUS: 'E_UNKNOWN_STIMULUS',
  UNKNOWN_RUN: 'E_UNKNOWN_RUN',
  ENGINE: 'E_ENGINE',
});

/** Error carrying a protocol code (and engine diagnostics when relevant). */
export class SimError extends Error {
  /** @param {string} code @param {string} message @param {object[]} [diagnostics] */
  constructor(code, message, diagnostics = []) {
    super(message);
    this.name = 'SimError';
    this.code = code;
    this.diagnostics = diagnostics;
  }
}

/** Result views served by `getRows`. */
export const VIEWS = ['trace', 'traceGroups', 'tv', 'po', 'settle', 'final', 'vectors'];
