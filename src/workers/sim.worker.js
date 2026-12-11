// Module worker hosting the simulation engine (spec §7). All logic lives in simHost.js.
import { createSimHost } from './simHost.js';

const host = createSimHost();

self.onmessage = (event) => {
  host.handle(event.data, (reply, transfer) => self.postMessage(reply, transfer ?? []));
};
