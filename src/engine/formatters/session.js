// @ts-check
/** Session files (`*.gatewave.json`, schema v1, spec §10): every input and setting. */

export const SESSION_SCHEMA = 1;

/**
 * @typedef {{ name: string, source?: string|null, text: string }} SessionInput
 * @typedef {{ app: 'gatewave', schema: number, createdAt: string|null,
 *             circuit: SessionInput|null, waveform: SessionInput|null, patterns: SessionInput|null,
 *             settings: Record<string, unknown>, results: unknown }} Session
 */

/**
 * @param {{ circuit?: SessionInput|null, waveform?: SessionInput|null, patterns?: SessionInput|null,
 *           settings?: Record<string, unknown>, results?: unknown, createdAt?: string|null }} p
 */
export function buildSession({
  circuit = null,
  waveform = null,
  patterns = null,
  settings = {},
  results = null,
  createdAt = null,
}) {
  const input = (/** @type {SessionInput|null} */ x) =>
    x ? { name: x.name, ...(x.source ? { source: x.source } : {}), text: x.text } : null;
  /** @type {Session} */
  const session = {
    app: 'gatewave',
    schema: SESSION_SCHEMA,
    createdAt,
    circuit: input(circuit),
    waveform: input(waveform),
    patterns: input(patterns),
    settings,
    results,
  };
  return `${JSON.stringify(session, null, 2)}\n`;
}

/**
 * Validates a session file. Unknown apps and newer schemas are rejected with a clear message;
 * older schemas would be migrated here.
 * @param {string} text
 * @returns {{ session: Session|null, error: string|null }}
 */
export function parseSession(text) {
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    return { session: null, error: 'This is not a GateWave session file (it is not valid JSON).' };
  }
  if (!data || typeof data !== 'object' || data.app !== 'gatewave') {
    return {
      session: null,
      error: 'This JSON file was not made by GateWave ("app" is not "gatewave").',
    };
  }
  const schema = Number(data.schema);
  if (!Number.isInteger(schema) || schema < 1) {
    return { session: null, error: 'The session file has no valid schema number.' };
  }
  if (schema > SESSION_SCHEMA) {
    return {
      session: null,
      error: `This session was saved by a newer GateWave (schema ${schema}); this version reads schema ${SESSION_SCHEMA}.`,
    };
  }
  const input = (/** @type {any} */ x, /** @type {string} */ what) => {
    if (x == null) return null;
    if (typeof x !== 'object' || typeof x.text !== 'string')
      throw new Error(`The ${what} entry has no text.`);
    return {
      name: typeof x.name === 'string' ? x.name : `${what}.txt`,
      source: typeof x.source === 'string' ? x.source : null,
      text: x.text,
    };
  };
  try {
    return {
      session: {
        app: 'gatewave',
        schema: SESSION_SCHEMA,
        createdAt: typeof data.createdAt === 'string' ? data.createdAt : null,
        circuit: input(data.circuit, 'circuit'),
        waveform: input(data.waveform, 'waveform'),
        patterns: input(data.patterns, 'patterns'),
        settings: data.settings && typeof data.settings === 'object' ? data.settings : {},
        results: data.results ?? null,
      },
      error: null,
    };
  } catch (e) {
    return { session: null, error: e instanceof Error ? e.message : String(e) };
  }
}
