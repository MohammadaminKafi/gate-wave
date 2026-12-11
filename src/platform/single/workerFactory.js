// Single-file build: the worker is inlined (Blob URL), so index.html works from file://.
import SimWorker from '../../workers/sim.worker.js?worker&inline';

export function createSimWorker() {
  return new SimWorker({ name: 'gatewave-sim' });
}
