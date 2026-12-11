import { afterEach, describe, expect, test } from 'vitest';
import { createSimHost } from '../../src/workers/simHost.js';
import { SimSession, WorkerClient, setWorkerFactory } from '../../src/workers/simClient.js';
import { fixture } from '../helpers.js';

/**
 * A fake Worker backed by the real host. `mode` = 'normal' | 'hang' (runs never answer) |
 * 'crash' (the next request fires an error event).
 */
class FakeWorker {
  static created = [];
  constructor(mode = 'normal') {
    this.mode = mode;
    this.host = createSimHost();
    this.terminated = false;
    this.onmessage = null;
    this.onerror = null;
    FakeWorker.created.push(this);
  }
  postMessage(msg) {
    setTimeout(() => {
      if (this.terminated) return;
      if (this.mode === 'crash') {
        this.onerror?.({ message: 'boom', preventDefault() {} });
        return;
      }
      if (this.mode === 'hang' && msg.type === 'run') {
        this.onmessage?.({
          data: { id: msg.id, type: 'progress', payload: { phase: 'gate-delay', simTime: 1 } },
        });
        return;
      }
      this.host.handle(structuredClone(msg), (reply) => {
        setTimeout(() => !this.terminated && this.onmessage?.({ data: structuredClone(reply) }), 0);
      });
    }, 0);
  }
  terminate() {
    this.terminated = true;
  }
}

const circuit = { key: 'c:1', rev: 1, text: fixture('course/t.isc'), name: 't.isc' };
const pdf = { key: 's:1', rev: 1, text: fixture('t_pdf.vec'), name: 't_pdf.vec', kind: 'waveform' };

afterEach(() => {
  FakeWorker.created = [];
  setWorkerFactory(() => new FakeWorker());
});

describe('WorkerClient', () => {
  test('correlates replies and forwards progress', async () => {
    const client = new WorkerClient(() => new FakeWorker());
    const hello = await client.request('hello', {});
    expect(hello.protocol).toBe(1);
    await client.request('parseCircuit', { key: 'c', text: circuit.text, fileName: 't.isc' });
    await client.request('parseStimulus', {
      key: 's',
      circuitKey: 'c',
      text: pdf.text,
      kind: 'waveform',
      name: 't_pdf.vec',
    });
    const [a, b] = await Promise.all([
      client.request('run', {
        key: 'r1',
        circuitKey: 'c',
        stimulusKey: 's',
        mode: 'delay',
        options: {},
      }),
      client.request('run', {
        key: 'r2',
        circuitKey: 'c',
        stimulusKey: 's',
        mode: 'tv',
        options: {},
      }),
    ]);
    expect(a.key).toBe('r1');
    expect(b.key).toBe('r2');
  });

  test('terminate rejects pending requests with the given code', async () => {
    const client = new WorkerClient(() => new FakeWorker('hang'));
    await client.request('parseCircuit', { key: 'c', text: circuit.text, fileName: 't.isc' });
    const p = client.request('run', { key: 'r', circuitKey: 'c', stimulusKey: 's', mode: 'delay' });
    client.terminate('E_CANCELLED');
    await expect(p).rejects.toMatchObject({ code: 'E_CANCELLED' });
    await expect(client.request('hello', {})).rejects.toMatchObject({ code: 'E_WORKER_CRASH' });
  });
});

describe('SimSession', () => {
  test('a successful run promotes its worker; results stay queryable', async () => {
    setWorkerFactory(() => new FakeWorker());
    const session = new SimSession();
    const parsed = await session.parseCircuit(circuit);
    expect(parsed.ok).toBe(true);
    const progress = [];
    const { summary, generation } = await session.startRun(
      { circuit, stimulus: pdf, runKey: 'run:1', mode: 'both', options: {} },
      (p) => progress.push(p),
    );
    expect(summary.delay.changes).toBe(31);
    expect(generation).toBe(1);
    const rows = await session.request('getRows', {
      runKey: 'run:1',
      view: 'trace',
      start: 0,
      count: 5,
    });
    expect(rows.total).toBe(31);
    // The previous active worker (used for parsing) was terminated.
    expect(FakeWorker.created[0].terminated).toBe(true);
  });

  test('cancel stops only the runner; the previous results survive', async () => {
    setWorkerFactory(() => new FakeWorker());
    const session = new SimSession();
    await session.startRun({ circuit, stimulus: pdf, runKey: 'run:1', mode: 'both', options: {} });
    setWorkerFactory(() => new FakeWorker('hang'));
    const progress = [];
    const pending = session.startRun(
      { circuit, stimulus: pdf, runKey: 'run:2', mode: 'both', options: {} },
      (p) => progress.push(p),
    );
    await new Promise((r) => setTimeout(r, 20));
    expect(session.running).toBe(true);
    expect(progress.length).toBe(1);
    expect(session.cancelRun()).toBe(true);
    await expect(pending).rejects.toMatchObject({ code: 'E_CANCELLED' });
    expect(session.running).toBe(false);
    const rows = await session.request('getRows', {
      runKey: 'run:1',
      view: 'trace',
      start: 0,
      count: 5,
    });
    expect(rows.total).toBe(31);
  });

  test('a crash of the active worker is reported and a fresh worker takes over', async () => {
    setWorkerFactory(() => new FakeWorker());
    const session = new SimSession();
    const events = [];
    session.on((e) => events.push(e.type));
    await session.startRun({ circuit, stimulus: pdf, runKey: 'run:1', mode: 'tv', options: {} });
    session.active.worker.mode = 'crash';
    await expect(session.request('getRows', { runKey: 'run:1', view: 'po' })).rejects.toMatchObject(
      { code: 'E_WORKER_CRASH' },
    );
    expect(events).toContain('crash');
    // Next request goes to a new worker, which no longer has the results.
    await expect(session.request('getRows', { runKey: 'run:1', view: 'po' })).rejects.toMatchObject(
      { code: 'E_UNKNOWN_RUN' },
    );
    const again = await session.parseCircuit(circuit);
    expect(again.ok).toBe(true);
  });
});

describe('startup failure', () => {
  test('a worker that cannot start is replaced by the main-thread fallback', async () => {
    class DeadWorker {
      postMessage() {
        setTimeout(() => this.onerror?.({ message: 'blocked', preventDefault() {} }), 0);
      }
      terminate() {}
    }
    setWorkerFactory(() => new DeadWorker());
    const session = new SimSession();
    const events = [];
    session.on((e) => events.push(e.type));
    const res = await session.parseCircuit(circuit);
    expect(res.ok).toBe(true);
    expect(session.usesInlineFallback).toBe(true);
    const { summary } = await session.startRun({
      circuit,
      stimulus: pdf,
      runKey: 'r',
      mode: 'both',
      options: {},
    });
    expect(summary.delay.changes).toBe(31);
    expect(events).not.toContain('crash');
  });
});
