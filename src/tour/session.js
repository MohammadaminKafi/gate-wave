/**
 * The tour works on circuit t with the default settings (its texts quote results that depend on
 * them). What the user had before is set aside when the tour starts and can be restored after.
 */
import { applySession, currentSession } from '../state/actions.js';
import { useSettings } from '../state/settings.js';
import { useSim } from '../state/store.js';
import { loadLastSession } from '../services/storage.js';
import { DEFAULT_DELAYS } from '../config/defaults.js';

/** Run settings the tour assumes. */
export const TOUR_SETTINGS = Object.freeze({
  delays: { ...DEFAULT_DELAYS },
  autoSpacing: null,
  initialState: 'U',
  includeBranchesInTrace: true,
});

const hasInputs = (s) => !!(s?.circuit || s?.waveform || s?.patterns);

/** True when restoring `saved` would change something compared with the tour's own setup. */
function worthRestoring(saved) {
  if (!saved) return false;
  if (hasInputs(saved)) return true;
  const s = saved.settings ?? {};
  return (
    JSON.stringify({ ...DEFAULT_DELAYS, ...s.delays }) !== JSON.stringify(TOUR_SETTINGS.delays) ||
    (s.autoSpacing ?? null) !== TOUR_SETTINGS.autoSpacing ||
    s.initialState !== TOUR_SETTINGS.initialState ||
    s.includeBranchesInTrace !== TOUR_SETTINGS.includeBranchesInTrace ||
    (s.poOverrides?.length ?? 0) > 0
  );
}

/** @type {Promise<object|null>} */
let saved = Promise.resolve(null);
let changed = false;

/**
 * Sets aside the current inputs and settings. When the simulator is empty, the inputs are the
 * last session saved in this browser (the tour's own inputs would replace it).
 * @returns {Promise<boolean>} whether there is anything worth restoring later
 */
export function setAside() {
  changed = false;
  saved = (async () => {
    const now = currentSession();
    if (hasInputs(now)) return now;
    const last = await loadLastSession().catch(() => null);
    if (!hasInputs(last)) return now;
    return {
      ...now,
      circuit: last.circuit ?? null,
      waveform: last.waveform ?? null,
      patterns: last.patterns ?? null,
      settings: { ...now.settings, poOverrides: last.settings?.poOverrides ?? [] },
    };
  })();
  return saved.then(worthRestoring);
}

/** Switches to the tour's settings (once the tour starts using the simulator). */
export function applyTourSetup() {
  if (changed) return;
  changed = true;
  useSettings.getState().update(TOUR_SETTINGS);
  useSim.setState({ poOverrides: [], stimulusSource: 'waveform', mode: 'both' });
}

/** Whether the tour changed anything that the user may want back. */
export async function canRestore() {
  return changed && worthRestoring(await saved);
}

/** Puts back the inputs and settings set aside by setAside(). */
export async function restoreSetAside() {
  const s = await saved;
  if (!s) return;
  if (hasInputs(s)) {
    await applySession(s, { source: 'session' });
  } else {
    useSettings.getState().update(s.settings ?? {});
    useSim.setState({ poOverrides: [...(s.settings?.poOverrides ?? [])] });
  }
  changed = false;
}
