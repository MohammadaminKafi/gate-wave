/**
 * Simulator actions: they update the stores and talk to the worker session. Each async step
 * re-checks slot revisions, so a slow reply never overwrites newer input.
 */
import { toast } from '@heroui/react';
import { emptySlot, inputsKeyOf, runBlocker, useSim } from './store.js';
import { runOptionsFrom, sanitizeSettings, sessionSettingsFrom, useSettings } from './settings.js';
import { getSimSession } from '../workers/simClient.js';
import { ERR } from '../workers/protocol.js';
import { addRecentFile, saveLastSession } from '../services/storage.js';
import { downloadFile, formatBytes, LARGE_FILE_BYTES, uid } from '../services/files.js';
import { downloadName, safeName } from '../engine/formatters/common.js';
import { buildSession } from '../engine/formatters/session.js';
import { APP } from '../config/course.js';

const get = () => useSim.getState();
const set = (patch) => useSim.setState(patch);
const setSlot = (id, patch) =>
  useSim.setState((s) => ({ slots: { ...s.slots, [id]: { ...s.slots[id], ...patch } } }));
const isOk = (slot) => slot.status === 'valid' || slot.status === 'warnings';
const statusFrom = (ok, diagnostics) =>
  !ok ? 'invalid' : diagnostics.some((d) => d.severity === 'warning') ? 'warnings' : 'valid';

export const circuitInput = (slot) => ({
  key: `circuit:${slot.rev}`,
  rev: slot.rev,
  text: slot.text,
  name: slot.name,
});
export const stimulusInput = (slotId, slot, circuitRev) => ({
  key: `${slotId}:${slot.rev}:c${circuitRev}`,
  rev: slot.rev,
  text: slot.text,
  name: slot.name,
  kind: slotId === 'patterns' ? 'patterns' : 'waveform',
});

export function addLog(level, message) {
  const entry = { id: uid('log'), level, message, at: Date.now() };
  useSim.setState((s) => ({ log: [...s.log.slice(-499), entry] }));
}

/** Loads text into a slot and parses it. */
export async function loadIntoSlot(slotId, { text, name, source = null, origin = null }) {
  if (text.length > LARGE_FILE_BYTES) {
    toast.warning(`${name} is ${formatBytes(text.length)}`, {
      description: 'Large files can take a while to parse and simulate.',
    });
  }
  const rev = get().slots[slotId].rev + 1;
  setSlot(slotId, {
    ...emptySlot(slotId),
    rev,
    name,
    text,
    source,
    origin,
    size: text.length,
    status: 'parsing',
  });
  if (source && !source.startsWith('generated') && !source.startsWith('session')) {
    addRecentFile({
      name,
      kind: slotId === 'circuit' ? 'circuit' : 'stimulus',
      text,
      source,
    }).catch(() => {});
  }
  if (slotId === 'circuit') await parseCircuitSlot();
  else await parseStimulusSlot(slotId);
  persistSessionSoon();
}

export function clearSlot(slotId) {
  setSlot(slotId, { ...emptySlot(slotId), rev: get().slots[slotId].rev + 1 });
  if (slotId === 'circuit') {
    set({ netTable: null, circuitStats: null });
    for (const id of ['waveform', 'patterns']) {
      if (get().slots[id].text) setSlot(id, { status: 'waiting', summary: null, diagnostics: [] });
    }
  }
  persistSessionSoon();
}

async function parseCircuitSlot() {
  const slot = get().slots.circuit;
  const rev = slot.rev;
  if (!slot.text) return;
  try {
    const res = await getSimSession().parseCircuit(circuitInput(slot));
    if (get().slots.circuit.rev !== rev) return;
    setSlot('circuit', {
      status: statusFrom(res.ok, res.diagnostics),
      summary: res.summary,
      info: res.info,
      diagnostics: res.diagnostics,
      error: null,
    });
    const names = new Set(res.netTable?.names ?? []);
    set({
      netTable: res.netTable,
      poOverrides: get().poOverrides.filter((n) => names.has(n)),
      circuitStats: null,
    });
    const errors = res.diagnostics.filter((d) => d.severity === 'error').length;
    addLog(
      res.ok ? 'info' : 'error',
      res.ok
        ? `Circuit ${slot.name}: ${res.summary.stats.pis} PI, ${res.summary.stats.pos} PO, ${res.summary.stats.gates} gates.`
        : `Circuit ${slot.name}: ${errors} error(s).`,
    );
    if (res.ok) refreshCircuitStats();
  } catch (e) {
    if (get().slots.circuit.rev === rev)
      setSlot('circuit', { status: 'invalid', error: e.message });
  }
  await Promise.all(
    ['waveform', 'patterns'].filter((id) => get().slots[id].text).map(parseStimulusSlot),
  );
}

async function parseStimulusSlot(slotId) {
  const { slots } = get();
  const slot = slots[slotId];
  const c = slots.circuit;
  if (!slot.text) return;
  if (!isOk(c)) {
    setSlot(slotId, {
      status: c.status === 'parsing' ? 'parsing' : 'waiting',
      summary: null,
      diagnostics: [],
    });
    return;
  }
  const rev = slot.rev;
  const crev = c.rev;
  setSlot(slotId, { status: 'parsing' });
  try {
    const res = await getSimSession().parseStimulus(
      stimulusInput(slotId, slot, crev),
      circuitInput(c),
    );
    if (get().slots[slotId].rev !== rev || get().slots.circuit.rev !== crev) return;
    setSlot(slotId, {
      status: statusFrom(res.ok, res.diagnostics),
      summary: res.summary,
      diagnostics: res.diagnostics,
      error: null,
    });
  } catch (e) {
    if (get().slots[slotId].rev === rev) setSlot(slotId, { status: 'invalid', error: e.message });
  }
}

/** Critical delay and auto spacing for the current delay table and PO overrides. */
export async function refreshCircuitStats() {
  const c = get().slots.circuit;
  if (!isOk(c)) return;
  const { delays } = useSettings.getState();
  try {
    const stats = await getSimSession().circuitStats(circuitInput(c), delays, get().poOverrides);
    if (get().slots.circuit.rev === c.rev) set({ circuitStats: stats });
  } catch {
    /* the circuit changed meanwhile */
  }
}

export async function generateIntoSlot(slotId, { preset, count, seed, spacing }) {
  const c = get().slots.circuit;
  if (!isOk(c)) {
    toast.warning('Load a valid circuit first.');
    return false;
  }
  try {
    const g = await getSimSession().generate(circuitInput(c), { preset, count, seed, spacing });
    await loadIntoSlot(slotId, { text: g.text, name: g.name, source: `generated:${preset}` });
    return true;
  } catch (e) {
    toast.danger('Could not generate the stimulus', { description: e.message });
    return false;
  }
}

export function setPoOverride(name, on) {
  const list = get().poOverrides.filter((n) => n !== name);
  if (on) list.push(name);
  set({ poOverrides: list });
  refreshCircuitStats();
  persistSessionSoon();
}

export const optionsKeyOf = (s, settings) =>
  JSON.stringify({ ...runOptionsFrom(settings), poOverrides: s.poOverrides, mode: s.mode });

/** True when the displayed results no longer match the inputs or settings. */
export function isResultStale(s, settings) {
  return (
    !!s.result &&
    (s.result.inputsKey !== inputsKeyOf(s) || s.result.optionsKey !== optionsKeyOf(s, settings))
  );
}

export async function runSimulation() {
  const s = get();
  const blocker = runBlocker(s);
  if (blocker) {
    toast.warning(blocker);
    return;
  }
  const settings = useSettings.getState();
  const slotId = s.stimulusSource;
  const circuit = s.slots.circuit;
  const stim = s.slots[slotId];
  const options = { ...runOptionsFrom(settings), poOverrides: [...s.poOverrides] };
  const runKey = uid('run');
  const inputsKey = inputsKeyOf(s);
  const optionsKey = optionsKeyOf(s, settings);
  const startedAt = performance.now();
  set({ run: { status: 'running', progress: null, error: null, startedAt } });
  addLog(
    'info',
    `Run started: ${circuit.name} with ${stim.name} (${s.mode === 'tv' ? 'true value' : s.mode === 'delay' ? 'gate delay' : 'true value + gate delay'}).`,
  );
  try {
    const { summary, generation } = await getSimSession().startRun(
      {
        circuit: circuitInput(circuit),
        stimulus: stimulusInput(slotId, stim, circuit.rev),
        runKey,
        mode: s.mode,
        options,
      },
      (progress) => set({ run: { ...get().run, progress } }),
    );
    const ms = performance.now() - startedAt;
    set({
      run: { status: 'done', progress: null, error: null, startedAt },
      result: {
        runKey,
        summary,
        generation,
        inputsKey,
        optionsKey,
        available: true,
        finishedAt: Date.now(),
      },
    });
    const d = summary.delay;
    addLog(
      d?.status === 'capped' ? 'warning' : 'info',
      `Run finished in ${(ms / 1000).toFixed(2)} s: ${summary.rowCount} vector(s)${d ? `, ${d.changes} changes, ${d.stats.eventsProcessed} events, ${d.status === 'capped' ? `stopped at t=${d.stoppedAt}` : `settled at t=${Math.max(0, d.settleTime)}`}` : ''}.`,
    );
    if (d?.status === 'capped')
      toast.warning('The run stopped at a limit', { description: d.diagnostics.at(-1)?.message });
    else
      toast.success('Simulation finished', {
        description: `${summary.circuitName} · ${summary.stimulusName}`,
      });
    if (
      get().tab === 'diagnostics' ||
      (get().tab === 'nets' && !summary.tv) ||
      (get().tab === 'trace' && !summary.delay)
    ) {
      set({ tab: 'summary' });
    }
  } catch (e) {
    if (e.code === ERR.CANCELLED) {
      set({ run: { status: 'cancelled', progress: null, error: null, startedAt } });
      addLog('warning', 'Run cancelled.');
      toast('Simulation cancelled');
      return;
    }
    set({ run: { status: 'error', progress: null, error: e.message, startedAt } });
    addLog('error', `Run failed: ${e.message}`);
    toast.danger('Simulation failed', { description: e.message });
  }
}

export function cancelSimulation() {
  return getSimSession().cancelRun();
}

/** Downloads one export of the current results. */
export async function exportResult(format, { filter = null } = {}) {
  const r = get().result;
  if (!r?.available) return;
  try {
    const res = await getSimSession().request('export', { runKey: r.runKey, format, filter });
    const name = downloadName({
      circuit: r.summary.circuitName,
      stimulus: r.summary.stimulusName,
      mode: filter ? `${res.suffix}_filtered` : res.suffix,
      ext: res.ext,
      date: new Date(),
    });
    downloadFile(res.bytes, name, res.mime);
    addLog('info', `Exported ${name}.`);
  } catch (e) {
    toast.danger('Export failed', { description: e.message });
  }
}

/** Current inputs and settings as a session object (schema v1). */
export function currentSession({ createdAt = new Date().toISOString() } = {}) {
  const s = get();
  const input = (slot) =>
    slot.text ? { name: slot.name, source: slot.source, text: slot.text } : null;
  return {
    createdAt,
    circuit: input(s.slots.circuit),
    waveform: input(s.slots.waveform),
    patterns: input(s.slots.patterns),
    settings: sessionSettingsFrom(useSettings.getState(), s.poOverrides),
  };
}

export function downloadSession() {
  const s = currentSession();
  const text = buildSession(s);
  const base = s.circuit ? safeName(s.circuit.name) : 'gatewave';
  downloadFile(text, `${base}.gatewave.json`, 'application/json');
}

/** Restores a parsed session: settings first, then the circuit, then the stimuli. */
export async function applySession(session, { source = 'session' } = {}) {
  const settings = sanitizeSettings(session.settings ?? {});
  if (Object.keys(settings).length) useSettings.getState().update(settings);
  const overrides = Array.isArray(session.settings?.poOverrides)
    ? session.settings.poOverrides.map(String)
    : [];
  set({ poOverrides: overrides, result: null });
  for (const id of ['circuit', 'waveform', 'patterns']) {
    const input = session[id];
    if (input?.text) {
      setSlot(id, {
        ...emptySlot(id),
        rev: get().slots[id].rev + 1,
        name: input.name,
        text: input.text,
        source: input.source ?? source,
        size: input.text.length,
        status: 'parsing',
      });
    } else {
      setSlot(id, { ...emptySlot(id), rev: get().slots[id].rev + 1 });
    }
  }
  if (get().slots.circuit.text) await parseCircuitSlot();
  if (session.patterns?.text && !session.waveform?.text) set({ stimulusSource: 'patterns' });
  persistSessionSoon();
}

let saveTimer = null;
/** Debounced save of the last session to IndexedDB (inputs and settings, no results). */
export function persistSessionSoon() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    const s = currentSession();
    if (s.circuit || s.waveform || s.patterns)
      saveLastSession({ ...s, app: 'gatewave', schema: 1 }).catch(() => {});
  }, 800);
}

/** Builds the report pack for every loaded stimulus (mode "both") and downloads it. */
export async function downloadReportPack() {
  const s = get();
  const c = s.slots.circuit;
  const stimuli = ['waveform', 'patterns'].filter((id) => isOk(s.slots[id]));
  if (!isOk(c) || stimuli.length === 0) {
    toast.warning('The report pack needs a valid circuit and at least one valid stimulus.');
    return;
  }
  const id = toast('Building the report pack…', { isLoading: true, timeout: 0 });
  try {
    const settings = useSettings.getState();
    const options = { ...runOptionsFrom(settings), poOverrides: [...s.poOverrides] };
    const res = await getSimSession().withDisposableWorker(async (client) => {
      const ci = circuitInput(c);
      await client.request('parseCircuit', { key: ci.key, text: ci.text, fileName: ci.name });
      const keys = [];
      for (const sid of stimuli) {
        const si = stimulusInput(sid, s.slots[sid], c.rev);
        await client.request('parseStimulus', {
          key: si.key,
          circuitKey: ci.key,
          text: si.text,
          kind: si.kind,
          name: si.name,
        });
        keys.push(si.key);
      }
      return client.request('reportPack', {
        circuitKey: ci.key,
        stimulusKeys: keys,
        options,
        mode: 'both',
        createdAt: new Date().toISOString(),
        appVersion: APP.version,
        sources: {
          circuit: c.source,
          waveform: s.slots.waveform.source,
          patterns: s.slots.patterns.source,
        },
      });
    });
    const name = downloadName({
      circuit: c.summary?.name ?? c.name,
      mode: 'report',
      ext: 'zip',
      date: new Date(),
    });
    downloadFile(res.bytes, name, 'application/zip');
    toast.update(id, 'Report pack downloaded', {
      variant: 'success',
      isLoading: false,
      timeout: 4000,
      description: `${res.files.length} files`,
    });
    addLog('info', `Report pack ${name}: ${res.files.length} files.`);
  } catch (e) {
    toast.update(id, 'Report pack failed', {
      variant: 'danger',
      isLoading: false,
      timeout: 6000,
      description: e.message,
    });
  }
}

/** Marks results unavailable when the worker that held them crashed. */
let crashWatch = false;
export function watchWorkerCrashes() {
  if (crashWatch) return;
  crashWatch = true;
  getSimSession().on((e) => {
    if (e.type !== 'crash') return;
    const r = get().result;
    if (r) set({ result: { ...r, available: false } });
    addLog('error', `The simulation worker stopped: ${e.error.message}`);
    toast.danger('The simulation worker stopped', {
      description: e.repeated
        ? 'It keeps failing; reload the page.'
        : 'A new worker was started. Run again to see results.',
    });
  });
}
