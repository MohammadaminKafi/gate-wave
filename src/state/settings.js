/** Settings drawer state, saved in localStorage between visits (spec §11). */
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import {
  DEFAULT_DELAYS,
  DEFAULT_SETTINGS,
  GATE_DELAY_KEYS,
  ROWS_PER_PAGE_OPTIONS,
} from '../config/defaults.js';
import { LOCAL_STORAGE_KEYS } from '../config/storage.js';

const int = (v, min, max) => Number.isInteger(v) && v >= min && v <= max;

/** Keeps only valid values from stored or imported settings. */
export function sanitizeSettings(raw) {
  const out = {};
  if (!raw || typeof raw !== 'object') return out;
  if (raw.delays && typeof raw.delays === 'object') {
    const delays = { ...DEFAULT_DELAYS };
    for (const k of GATE_DELAY_KEYS)
      if (int(raw.delays[k], 1, 1_000_000)) delays[k] = raw.delays[k];
    out.delays = delays;
  }
  if (raw.autoSpacing === null || int(raw.autoSpacing, 1, 1_000_000_000))
    out.autoSpacing = raw.autoSpacing;
  if (raw.initialState === 'U' || raw.initialState === 'steady')
    out.initialState = raw.initialState;
  if (typeof raw.includeBranchesInTrace === 'boolean')
    out.includeBranchesInTrace = raw.includeBranchesInTrace;
  if (int(raw.maxEvents, 1000, 1_000_000_000)) out.maxEvents = raw.maxEvents;
  if (int(raw.maxTraceRows, 1000, 200_000_000)) out.maxTraceRows = raw.maxTraceRows;
  if (ROWS_PER_PAGE_OPTIONS.includes(raw.rowsPerPage)) out.rowsPerPage = raw.rowsPerPage;
  return out;
}

const PERSISTED = Object.keys(DEFAULT_SETTINGS);

export const useSettings = create(
  persist(
    (set) => ({
      ...DEFAULT_SETTINGS,
      delays: { ...DEFAULT_DELAYS },
      update: (patch) => set(sanitizeSettings(patch)),
      setDelay: (type, value) =>
        set((s) => (int(value, 1, 1_000_000) ? { delays: { ...s.delays, [type]: value } } : {})),
      resetDelays: () => set({ delays: { ...DEFAULT_DELAYS } }),
      resetAll: () => set({ ...DEFAULT_SETTINGS, delays: { ...DEFAULT_DELAYS } }),
    }),
    {
      name: LOCAL_STORAGE_KEYS.settings,
      version: 1,
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => Object.fromEntries(PERSISTED.map((k) => [k, s[k]])),
      merge: (persisted, current) => ({ ...current, ...sanitizeSettings(persisted) }),
    },
  ),
);

/** Engine run options from the settings (PO overrides are added by the caller). */
export function runOptionsFrom(s) {
  return {
    delays: { ...s.delays },
    autoSpacing: s.autoSpacing,
    initialState: s.initialState,
    includeBranchesInTrace: s.includeBranchesInTrace,
    maxEvents: s.maxEvents,
    maxTraceRows: s.maxTraceRows,
  };
}

/** Settings stored in session files (simulation settings only, not view preferences). */
export function sessionSettingsFrom(s, poOverrides = []) {
  return { ...runOptionsFrom(s), poOverrides: [...poOverrides] };
}
