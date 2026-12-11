/**
 * Promise API over the simulation worker (spec §7).
 *
 * WorkerClient wraps one worker: request/response correlation, progress callbacks, crash and
 * cancel handling. SimSession owns the "active" worker (parsed inputs and the displayed results)
 * and runs each simulation in a fresh "runner" worker: on success the runner becomes the active
 * worker; Cancel terminates only the runner, so the previous results stay available.
 */
import { createSimWorker } from '#platform/workerFactory.js';
import { createInlineWorker } from './inlineWorker.js';
import { ERR, SimError } from './protocol.js';
import { workerText as W } from '../i18n/en.js';

let workerFactory = createSimWorker;
let forceInline = false;

/** Tests (and the main-thread fallback) can replace the worker factory. */
export function setWorkerFactory(factory) {
  workerFactory = factory;
}

export class WorkerClient {
  /** @param {() => Worker} create @param {{ onCrash?: (e: SimError) => void }} [opts] */
  constructor(create, { onCrash } = {}) {
    this.worker = create();
    this.inline = !!this.worker.inline;
    this.pending = new Map();
    this.seq = 0;
    this.dead = false;
    /** False until the worker has answered once: a crash before that means it cannot start. */
    this.replied = false;
    this.onCrash = onCrash;
    this.worker.onmessage = (e) => this.#onMessage(e.data);
    this.worker.onerror = (e) => {
      e?.preventDefault?.();
      this.#crash(new SimError(ERR.CRASH, W.stopped(e?.message)));
    };
    this.worker.onmessageerror = () => this.#crash(new SimError(ERR.CRASH, W.unreadable));
  }

  /**
   * @param {string} type @param {object} payload
   * @param {{ onProgress?: (p: object) => void, transfer?: Transferable[] }} [opts]
   */
  request(type, payload, { onProgress, transfer } = {}) {
    if (this.dead) return Promise.reject(new SimError(ERR.CRASH, W.notRunning));
    const id = ++this.seq;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject, onProgress });
      try {
        this.worker.postMessage({ id, type, payload }, transfer ?? []);
      } catch (e) {
        this.pending.delete(id);
        reject(new SimError(ERR.BAD_REQUEST, e instanceof Error ? e.message : String(e)));
      }
    });
  }

  /** Stops the worker immediately and rejects every pending request with `code`. */
  terminate(code = ERR.CANCELLED, message = W.cancelled) {
    if (this.dead) return;
    this.dead = true;
    try {
      this.worker.terminate();
    } catch {
      /* already gone */
    }
    this.#rejectAll(new SimError(code, message));
  }

  #onMessage(msg) {
    this.replied = true;
    const entry = msg && this.pending.get(msg.id);
    if (!entry) return;
    if (msg.type === 'progress') {
      entry.onProgress?.(msg.payload);
      return;
    }
    this.pending.delete(msg.id);
    if (msg.type === 'result') entry.resolve(msg.payload);
    else
      entry.reject(
        new SimError(
          msg.payload?.code ?? ERR.ENGINE,
          msg.payload?.message ?? W.error,
          msg.payload?.diagnostics,
        ),
      );
  }

  #crash(error) {
    if (this.dead) return;
    this.dead = true;
    if (!this.replied && !this.inline) {
      // The worker never started (e.g. module workers blocked on file://): use the main thread.
      error.startup = true;
      forceInline = true;
    }
    try {
      this.worker.terminate();
    } catch {
      /* ignore */
    }
    this.#rejectAll(error);
    this.onCrash?.(error);
  }

  #rejectAll(error) {
    for (const { reject } of this.pending.values()) reject(error);
    this.pending.clear();
  }
}

/** Creates a worker, falling back to the main thread when module workers are unavailable. */
function spawn(onCrash) {
  if (!forceInline) {
    try {
      return new WorkerClient(workerFactory, { onCrash });
    } catch {
      forceInline = true;
    }
  }
  return new WorkerClient(createInlineWorker, { onCrash });
}

/** Runs `fn` again once if the worker it used could not start (the retry runs on the main thread). */
async function retryOnStartupFailure(fn) {
  try {
    return await fn();
  } catch (e) {
    if (e?.code === ERR.CRASH && e.startup) return fn();
    throw e;
  }
}

/**
 * @typedef {{ key: string, rev: number, text: string, name: string, kind?: string }} SlotInput
 */
export class SimSession {
  constructor() {
    /** @type {WorkerClient|null} */
    this.active = null;
    /** @type {WorkerClient|null} */
    this.runner = null;
    this.generation = 0;
    /** Keys (circuit/stimulus) parsed in the active worker, mapped to the slot revision. */
    this.registered = new Map();
    this.listeners = new Set();
    this.crashes = [];
  }

  /** Subscribe to 'crash' and 'generation' events. */
  on(listener) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  #emit(type, detail) {
    for (const l of this.listeners) l({ type, ...detail });
  }

  #activeClient() {
    if (!this.active || this.active.dead) {
      this.active = spawn((error) => this.#onActiveCrash(error));
      this.registered.clear();
    }
    return this.active;
  }

  #onActiveCrash(error) {
    this.active = null;
    this.registered.clear();
    // A worker that could not start is replaced silently by the main-thread fallback.
    if (error.startup) return;
    this.crashes = [...this.crashes.filter((t) => Date.now() - t < 10_000), Date.now()];
    this.generation++;
    this.#emit('crash', { error, generation: this.generation, repeated: this.crashes.length >= 3 });
  }

  get usesInlineFallback() {
    return forceInline;
  }

  /** Parses a circuit in the active worker. @param {SlotInput} input */
  parseCircuit(input) {
    return retryOnStartupFailure(() => this.#parseCircuitOnce(input));
  }

  async #parseCircuitOnce(input) {
    const client = this.#activeClient();
    const res = await client.request('parseCircuit', {
      key: input.key,
      text: input.text,
      fileName: input.name,
    });
    if (res.ok) this.registered.set(input.key, input.rev);
    else this.registered.delete(input.key);
    return res;
  }

  /** @param {SlotInput} input @param {SlotInput} circuit */
  parseStimulus(input, circuit) {
    return retryOnStartupFailure(() => this.#parseStimulusOnce(input, circuit));
  }

  async #parseStimulusOnce(input, circuit) {
    await this.ensureCircuit(circuit);
    const res = await this.#activeClient().request('parseStimulus', {
      key: input.key,
      circuitKey: circuit.key,
      text: input.text,
      kind: input.kind,
      name: input.name,
    });
    if (res.ok) this.registered.set(input.key, input.rev);
    else this.registered.delete(input.key);
    return res;
  }

  /** Re-parses the circuit in the active worker if it is not there (after a crash or a run). */
  async ensureCircuit(circuit) {
    if (this.registered.get(circuit.key) === circuit.rev && this.active && !this.active.dead)
      return;
    const res = await this.parseCircuit(circuit);
    if (!res.ok) throw new SimError(ERR.UNKNOWN_CIRCUIT, W.circuitErrors);
  }

  generate(circuit, opts) {
    return retryOnStartupFailure(async () => {
      await this.ensureCircuit(circuit);
      return this.#activeClient().request('generateStimulus', { circuitKey: circuit.key, ...opts });
    });
  }

  circuitStats(circuit, delays, poOverrides) {
    return retryOnStartupFailure(async () => {
      await this.ensureCircuit(circuit);
      return this.#activeClient().request('circuitStats', {
        circuitKey: circuit.key,
        delays,
        poOverrides,
      });
    });
  }

  /** Schematic layout of a loaded circuit, without running it (see simHost getSchematic). */
  schematic(circuit, opts) {
    return retryOnStartupFailure(async () => {
      await this.ensureCircuit(circuit);
      return this.#activeClient().request('getSchematic', { circuitKey: circuit.key, ...opts });
    });
  }

  /** Requests against the active worker's results (rows, waveforms, exports). */
  request(type, payload, opts) {
    return retryOnStartupFailure(() => this.#activeClient().request(type, payload, opts));
  }

  get running() {
    return !!this.runner && !this.runner.dead;
  }

  /**
   * Runs a simulation in a fresh worker; on success that worker becomes the active one.
   * @param {{ circuit: SlotInput, stimulus: SlotInput, runKey: string, mode: string, options: object }} p
   * @param {(p: object) => void} [onProgress]
   */
  startRun(params, onProgress) {
    return retryOnStartupFailure(() => this.#startRunOnce(params, onProgress));
  }

  async #startRunOnce({ circuit, stimulus, runKey, mode, options }, onProgress) {
    this.cancelRun();
    const runner = spawn(() => {});
    this.runner = runner;
    try {
      const c = await runner.request('parseCircuit', {
        key: circuit.key,
        text: circuit.text,
        fileName: circuit.name,
      });
      if (!c.ok) throw new SimError(ERR.UNKNOWN_CIRCUIT, W.circuitErrors, c.diagnostics);
      const s = await runner.request('parseStimulus', {
        key: stimulus.key,
        circuitKey: circuit.key,
        text: stimulus.text,
        kind: stimulus.kind,
        name: stimulus.name,
      });
      if (!s.ok) throw new SimError(ERR.UNKNOWN_STIMULUS, W.stimulusErrors, s.diagnostics);
      const summary = await runner.request(
        'run',
        { key: runKey, circuitKey: circuit.key, stimulusKey: stimulus.key, mode, options },
        { onProgress },
      );
      // Promote the runner: it now holds the parsed inputs and the new results.
      const old = this.active;
      this.active = runner;
      this.runner = null;
      runner.onCrash = (error) => this.#onActiveCrash(error);
      this.registered = new Map([
        [circuit.key, circuit.rev],
        [stimulus.key, stimulus.rev],
      ]);
      this.generation++;
      old?.terminate(ERR.REPLACED, W.replaced);
      this.#emit('generation', { generation: this.generation });
      return { summary, generation: this.generation };
    } catch (e) {
      if (this.runner === runner) this.runner = null;
      runner.terminate(ERR.CANCELLED);
      throw e;
    }
  }

  /** Stops the running simulation (if any). Returns true when something was cancelled. */
  cancelRun() {
    if (!this.runner || this.runner.dead) return false;
    this.runner.terminate(ERR.CANCELLED, W.runCancelled);
    this.runner = null;
    return true;
  }

  /**
   * Runs a heavy one-off job (report pack, batch) in its own disposable worker.
   * @param {(client: WorkerClient) => Promise<any>} job
   */
  withDisposableWorker(job) {
    return retryOnStartupFailure(async () => {
      const client = spawn(() => {});
      try {
        return await job(client);
      } finally {
        client.terminate(ERR.REPLACED, W.done);
      }
    });
  }
}

let session = null;
/** Lazily created singleton (the landing page never starts a worker). */
export function getSimSession() {
  session ??= new SimSession();
  return session;
}
