/** Simulator state: the three input slots, the run and the displayed results. */
import { create } from 'zustand';
import { t } from '../i18n/en.js';

/** @typedef {'circuit'|'waveform'|'patterns'} SlotId */
/** @typedef {'empty'|'loading'|'waiting'|'parsing'|'valid'|'warnings'|'invalid'} SlotStatus */

export const SLOT_IDS = ['circuit', 'waveform', 'patterns'];

/** @param {SlotId} id */
export const emptySlot = (id) => ({
  id,
  /** @type {SlotStatus} */
  status: 'empty',
  name: '',
  /** Provenance label, e.g. github:ProjectFiles/t.isc, upload:t.isc, generated:pdf */
  source: null,
  text: '',
  size: 0,
  rev: 0,
  summary: null,
  info: null,
  diagnostics: [],
  error: null,
  /** Where a bundled circuit came from: course (course sample) | bundled (extra circuit) */
  origin: null,
});

export const useSim = create(() => ({
  slots: {
    circuit: emptySlot('circuit'),
    waveform: emptySlot('waveform'),
    patterns: emptySlot('patterns'),
  },
  /** Net names/kinds of the loaded circuit, for search and pickers. */
  netTable: null,
  /** Critical delay, auto spacing and POs for the current settings. */
  circuitStats: null,
  poOverrides: [],
  /** Which stimulus slot a run uses. */
  stimulusSource: 'waveform',
  mode: 'both',
  run: { status: 'idle', progress: null, error: null, startedAt: 0 },
  /** { runKey, summary, generation, inputsKey, optionsKey, available, finishedAt } */
  result: null,
  tab: 'summary',
  /** "Show in schematic" request: { runKey, source, time?, row?, nonce } or null */
  inspect: null,
  /** Source editor modal: { slot, line } or null */
  editor: null,
  log: [],
}));

/** Why Run is unavailable (shown next to the button), or null. */
export function runBlocker(s) {
  const c = s.slots.circuit;
  const source = s.stimulusSource;
  const st = s.slots[source];
  const B = t.blockers;
  if (s.run.status === 'running') return B.running;
  if (c.status === 'empty') return B.noCircuit;
  if (c.status === 'loading' || c.status === 'parsing') return B.checkingCircuit;
  if (c.status === 'invalid') return B.circuitErrors;
  if (st.status === 'empty') return B.noStimulus(source);
  if (st.status === 'loading' || st.status === 'parsing' || st.status === 'waiting')
    return B.checkingStimulus;
  if (st.status === 'invalid') return B.stimulusErrors(source);
  return null;
}

/** Identity of the inputs a result was computed from. */
export const inputsKeyOf = (s) =>
  `${s.slots.circuit.rev}|${s.stimulusSource}|${s.slots[s.stimulusSource].rev}`;
