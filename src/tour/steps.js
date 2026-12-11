/**
 * The guided tour, step by step. A step names the page it runs on, the element it highlights
 * (`data-tour` attribute), and optionally a hands-on task: `done()` is checked live, `doIt()`
 * does it for the user. `prepare()` makes sure what the step shows exists (for instance a result
 * after the user skipped the Run step); it must be idempotent. Texts: t.tour.steps[id].
 */
import { useSim } from '../state/store.js';
import { useTour } from '../state/tour.js';
import { useSettings } from '../state/settings.js';
import { generateIntoSlot, isResultStale, loadIntoSlot, runSimulation } from '../state/actions.js';
import { findSample, sampleSource } from '../services/samples.js';
import { parsePresetSpec } from '../hooks/useDeepLink.js';
import { DEFAULT_DELAYS } from '../config/defaults.js';
import { applyTourSetup } from './session.js';

const CIRCUIT = 't';
const STIMULUS = 't_pdf.vec';
/** Time the schematic steps look at: gate 8 has just switched there. */
const INSPECT_TIME = 3;
const SLOW_AND = 3;

const sim = () => useSim.getState();
/** A preparation still running when the tour ends must not touch the restored work. */
class TourEnded extends Error {}
const stillTouring = () => {
  if (!useTour.getState().active) throw new TourEnded('The tour has ended.');
};
const q = (selector) => document.querySelector(selector);
const isOk = (slot) => slot.status === 'valid' || slot.status === 'warnings';

/** Resolves with fn()'s first truthy value; rejects after `timeout` ms. */
export function waitFor(fn, timeout = 8000) {
  return new Promise((resolve, reject) => {
    const started = Date.now();
    const poll = () => {
      let value;
      try {
        value = fn();
      } catch {
        value = null;
      }
      if (value) resolve(value);
      else if (Date.now() - started > timeout) reject(new Error('timed out'));
      else setTimeout(poll, 50);
    };
    poll();
  });
}

/** A click as the canvas and the schematic see it (they select on pointerdown + pointerup). */
function tap(el, fx = 0.5, fy = 0.5) {
  const r = el.getBoundingClientRect();
  const init = {
    bubbles: true,
    cancelable: true,
    composed: true,
    pointerId: 1,
    pointerType: 'mouse',
    isPrimary: true,
    button: 0,
    buttons: 1,
    clientX: r.left + r.width * fx,
    clientY: r.top + r.height * fy,
  };
  el.dispatchEvent(new PointerEvent('pointerdown', init));
  el.dispatchEvent(new PointerEvent('pointerup', { ...init, buttons: 0 }));
}

// What each step needs ---------------------------------------------------------------------

const hasCircuit = () => {
  const c = sim().slots.circuit;
  return isOk(c) && c.summary?.name === CIRCUIT;
};

const hasStimulus = () => {
  const w = sim().slots.waveform;
  return hasCircuit() && isOk(w) && w.name === STIMULUS;
};

/** The current result is a "both" run of t with the PDF waveform. */
const tourResult = ({ fresh }) => {
  const s = sim();
  const r = s.result;
  return (
    !!r?.available &&
    r.summary.circuitName === CIRCUIT &&
    r.summary.stimulusName === STIMULUS &&
    !!r.summary.delay &&
    !!r.summary.tv &&
    (!fresh || !isResultStale(s, useSettings.getState()))
  );
};

async function needCircuit() {
  stillTouring();
  applyTourSetup();
  if (hasCircuit()) return;
  const sample = findSample(CIRCUIT);
  await loadIntoSlot('circuit', {
    text: sample.text,
    name: sample.name,
    source: sampleSource(sample.name),
    origin: 'course',
  });
}

async function needStimulus() {
  await needCircuit();
  stillTouring();
  if (!hasStimulus()) await generateIntoSlot('waveform', parsePresetSpec('pdf'));
  if (sim().stimulusSource !== 'waveform') useSim.setState({ stimulusSource: 'waveform' });
}

async function run() {
  await waitFor(() => sim().run.status !== 'running', 60_000);
  stillTouring();
  useSim.setState({ mode: 'both', stimulusSource: 'waveform' });
  await runSimulation();
}

/** A result to look at; with `fresh`, one that matches the current settings. */
async function needResult({ fresh = true } = {}) {
  await needStimulus();
  await waitFor(() => sim().run.status !== 'running', 60_000);
  if (!tourResult({ fresh })) await run();
}

async function showTab(tab) {
  await needResult();
  stillTouring();
  useSim.setState({ tab });
}

/** The schematic tab at INSPECT_TIME (the tab reads the moment from `inspect`). */
async function showSchematicAt(time) {
  await needResult();
  stillTouring();
  const s = sim();
  const i = s.inspect;
  if (
    s.tab === 'schematic' &&
    i?.runKey === s.result.runKey &&
    i.source === 'delay' &&
    i.time === time
  )
    return;
  useSim.setState({
    tab: 'schematic',
    inspect: { runKey: s.result.runKey, source: 'delay', time, nonce: Date.now() },
  });
}

const delays = () => useSettings.getState().delays;
const defaultDelays = () => Object.entries(DEFAULT_DELAYS).every(([k, v]) => delays()[k] === v);

// The steps ----------------------------------------------------------------------------------

/**
 * @typedef {object} TourStep
 * @property {string} id            key of t.tour.steps
 * @property {string} chapter       key of t.tour.chapters
 * @property {string} [page]        route the step runs on
 * @property {string} [target]      data-tour value of the highlighted element
 * @property {() => Promise<void>|void} [prepare]
 * @property {() => boolean} [done] the task is done (steps with a task)
 * @property {() => Promise<void>|void} [doIt]
 */

/** @type {TourStep[]} */
export const STEPS = [
  { id: 'welcome', chapter: 'welcome' },
  {
    id: 'circuit',
    chapter: 'inputs',
    page: '/simulate',
    target: 'slot-circuit',
    prepare: applyTourSetup,
    done: hasCircuit,
    doIt: needCircuit,
  },
  {
    id: 'overview',
    chapter: 'inputs',
    page: '/simulate',
    target: 'circuit-card',
    prepare: needCircuit,
  },
  {
    id: 'stimulus',
    chapter: 'inputs',
    page: '/simulate',
    target: 'slot-waveform',
    prepare: needCircuit,
    done: hasStimulus,
    doIt: needStimulus,
  },
  {
    id: 'run',
    chapter: 'run',
    page: '/simulate',
    target: 'run-toolbar',
    prepare: needStimulus,
    done: () => tourResult({ fresh: true }),
    doIt: run,
  },
  {
    id: 'summary',
    chapter: 'results',
    page: '/simulate',
    target: 'summary',
    prepare: () => showTab('summary'),
  },
  {
    id: 'nets',
    chapter: 'results',
    page: '/simulate',
    target: 'results',
    prepare: needResult,
    done: () => sim().tab === 'nets',
    doIt: () => showTab('nets'),
  },
  {
    id: 'trace',
    chapter: 'results',
    page: '/simulate',
    target: 'results',
    prepare: needResult,
    done: () => sim().tab === 'trace' && !!q('[data-tour="trace-po-only"] input:checked'),
    doIt: async () => {
      await showTab('trace');
      const input = await waitFor(() => q('[data-tour="trace-po-only"] input'));
      if (!input.checked) input.click();
    },
  },
  {
    id: 'waves',
    chapter: 'results',
    page: '/simulate',
    target: 'results',
    prepare: needResult,
    done: () => sim().tab === 'waves' && !!q('[data-tour="wave-readout"][data-pinned]'),
    doIt: async () => {
      await showTab('waves');
      const canvas = await waitFor(() => {
        const c = q('[data-tour="results"] canvas');
        return c && c.width > 0 ? c : null;
      });
      tap(canvas, 0.7, 0.3);
    },
  },
  {
    id: 'schematic',
    chapter: 'results',
    page: '/simulate',
    target: 'results',
    prepare: needResult,
    done: () => {
      const s = sim();
      return (
        s.tab === 'schematic' && s.inspect?.source === 'delay' && s.inspect.time === INSPECT_TIME
      );
    },
    doIt: () => showSchematicAt(INSPECT_TIME),
  },
  {
    id: 'gate',
    chapter: 'results',
    page: '/simulate',
    target: 'results',
    prepare: () => showSchematicAt(INSPECT_TIME),
    done: () => !!q('[data-tour="results"] [data-sel^="g"][data-selected]'),
    doIt: async () => {
      const net = sim().netTable?.names.indexOf('8') ?? -1;
      const gate = await waitFor(
        () =>
          q(`[data-tour="results"] [data-sel="g${net}"]`) ??
          q('[data-tour="results"] [data-sel^="g"]'),
      );
      tap(gate);
    },
  },
  {
    id: 'export',
    chapter: 'results',
    page: '/simulate',
    target: 'export',
    prepare: () => needResult({ fresh: false }),
    done: () => !!q('[data-tour="export-panel"]'),
    doIt: () => q('[data-tour="export"] button')?.click(),
  },
  {
    id: 'settings',
    chapter: 'experiment',
    page: '/simulate',
    target: 'settings-button',
    prepare: () => needResult({ fresh: false }),
    done: () => delays().AND === SLOW_AND,
    doIt: () => useSettings.getState().setDelay('AND', SLOW_AND),
  },
  {
    id: 'rerun',
    chapter: 'experiment',
    page: '/simulate',
    target: 'results',
    prepare: async () => {
      await needResult({ fresh: false });
      stillTouring();
      if (delays().AND !== SLOW_AND) useSettings.getState().setDelay('AND', SLOW_AND);
      useSim.setState({ tab: 'summary' });
    },
    done: () => tourResult({ fresh: true }) && sim().result.summary.options.delays.AND === SLOW_AND,
    doIt: run,
  },
  {
    id: 'reset',
    chapter: 'experiment',
    page: '/simulate',
    target: 'settings-button',
    done: defaultDelays,
    doIt: () => useSettings.getState().resetDelays(),
  },
  { id: 'samples', chapter: 'samples', page: '/samples', target: 'samples-grid' },
  {
    id: 'batch',
    chapter: 'samples',
    page: '/samples',
    target: 'batch-run',
    done: () => !!q('[data-tour="batch-run"][data-done]'),
    doIt: () => q('[data-tour="batch-run-button"]')?.click(),
  },
  { id: 'help', chapter: 'help', page: '/help', target: 'help-topics' },
  { id: 'end', chapter: 'help' },
];
