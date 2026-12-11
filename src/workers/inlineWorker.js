/**
 * Fallback "worker" that runs the engine on the main thread with the same message interface.
 * Used only when the browser cannot start a module worker (e.g. some browsers on file://).
 * Long runs then block the page and cannot be cancelled.
 */
import { createSimHost } from './simHost.js';

export function createInlineWorker() {
  const host = createSimHost();
  const worker = {
    onmessage: null,
    onerror: null,
    onmessageerror: null,
    inline: true,
    terminated: false,
    postMessage(msg) {
      setTimeout(() => {
        if (worker.terminated) return;
        host.handle(structuredClone(msg), (reply) => {
          if (!worker.terminated) setTimeout(() => worker.onmessage?.({ data: reply }), 0);
        });
      }, 0);
    },
    terminate() {
      worker.terminated = true;
    },
    addEventListener() {},
    removeEventListener() {},
  };
  return worker;
}
