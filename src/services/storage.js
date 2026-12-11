/**
 * Browser persistence (spec §11): IndexedDB through idb-keyval (one database per store), with an
 * in-memory fallback when IndexedDB is unavailable (private windows, file://, quota errors).
 */
import { createStore, del, get, keys, set } from 'idb-keyval';
import { IDB } from '../config/storage.js';

/** @param {{ db: string, store: string }} def */
function makeStore(def) {
  let idb = null;
  let broken = typeof indexedDB === 'undefined';
  const memory = new Map();
  const store = () => (idb ??= createStore(def.db, def.store));
  const attempt = async (fn, fallback) => {
    if (!broken) {
      try {
        return await fn(store());
      } catch {
        broken = true;
      }
    }
    return fallback();
  };
  return {
    get: (key) =>
      attempt(
        (s) => get(key, s),
        () => memory.get(key),
      ),
    set: (key, value) =>
      attempt(
        (s) => set(key, value, s),
        () => void memory.set(key, value),
      ),
    del: (key) =>
      attempt(
        (s) => del(key, s),
        () => void memory.delete(key),
      ),
    keys: () =>
      attempt(
        (s) => keys(s),
        () => [...memory.keys()],
      ),
    get persistent() {
      return !broken;
    },
  };
}

export const sessionStore = makeStore(IDB.session);
export const recentStore = makeStore(IDB.recent);
export const sampleStore = makeStore(IDB.samples);

const LAST_SESSION = 'last';
const MAX_SESSION_TEXT = 5 * 1024 * 1024;

/** Saves the last session (inputs + settings, no results). Large inputs are skipped. */
export async function saveLastSession(session) {
  const size = ['circuit', 'waveform', 'patterns'].reduce(
    (n, k) => n + (session[k]?.text?.length ?? 0),
    0,
  );
  if (size > MAX_SESSION_TEXT) return false;
  await sessionStore.set(LAST_SESSION, session);
  return true;
}
export const loadLastSession = () => sessionStore.get(LAST_SESSION);
export const clearLastSession = () => sessionStore.del(LAST_SESSION);

const RECENT = 'files';
const MAX_RECENT = 10;
const MAX_RECENT_SIZE = 1024 * 1024;

/** Remembers up to 10 recently loaded files of at most 1 MB each (spec §11). */
export async function addRecentFile({ name, kind, text, source }) {
  if (!text || text.length > MAX_RECENT_SIZE) return;
  const list = ((await recentStore.get(RECENT)) ?? []).filter(
    (f) => !(f.name === name && f.kind === kind),
  );
  list.unshift({ name, kind, text, source: source ?? null, savedAt: Date.now() });
  await recentStore.set(RECENT, list.slice(0, MAX_RECENT));
}
export const listRecentFiles = async () => (await recentStore.get(RECENT)) ?? [];
