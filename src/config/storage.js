/** Names of everything GateWave stores in the browser (used by "Clear all local data"). */
export const LOCAL_STORAGE_KEYS = {
  settings: 'gatewave:settings',
  lastRoute: 'gatewave:last-route',
  theme: 'heroui-theme',
};

/** idb-keyval can only create one object store per database, hence one database each. */
export const IDB = {
  session: { db: 'gatewave-session', store: 'keyval' },
  recent: { db: 'gatewave-recent', store: 'keyval' },
  // Sample cache of earlier versions: no longer written, still removed.
  samples: { db: 'gatewave-samples', store: 'keyval' },
};

/** Removes every GateWave key and database. Resolves even when storage is unavailable. */
export async function clearAllLocalData() {
  try {
    for (const key of Object.values(LOCAL_STORAGE_KEYS)) localStorage.removeItem(key);
  } catch {
    /* storage disabled */
  }
  if (typeof indexedDB === 'undefined') return;
  await Promise.all(
    Object.values(IDB).map(
      ({ db }) =>
        new Promise((resolve) => {
          try {
            const req = indexedDB.deleteDatabase(db);
            req.onsuccess = req.onerror = req.onblocked = () => resolve();
          } catch {
            resolve();
          }
        }),
    ),
  );
}
