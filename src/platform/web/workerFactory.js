// Normal build: the worker is a separate module file. The `new URL(...)` must stay literal inside
// `new Worker(...)` so Vite can find and bundle it.
export function createSimWorker() {
  return new Worker(new URL('../../workers/sim.worker.js', import.meta.url), {
    type: 'module',
    name: 'gatewave-sim',
  });
}
