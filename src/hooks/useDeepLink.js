import { useEffect } from 'react';
import { useSearchParams } from 'react-router';
import { toast } from '@heroui/react';
import { useSim } from '../state/store.js';
import { generateIntoSlot, loadIntoSlot, runSimulation } from '../state/actions.js';
import { loadSampleByName } from '../services/samples.js';
import { findExtra } from '../config/extraCircuits.js';
import { SAMPLE_SOURCE } from '../config/samples.js';
import { t } from '../i18n/en.js';

const MODES = ['tv', 'delay', 'both'];
const TABS = ['summary', 'nets', 'trace', 'waves', 'schematic', 'diagnostics'];
const PRESETS = ['pdf', 'pdf-spaced', 'random', 'exhaustive', 'walking-one', 'all-0', 'all-1'];

/** "random:32:seed" → generator options. @param {string} spec */
export function parsePresetSpec(spec) {
  const [preset, count, seed] = spec.split(':');
  if (!PRESETS.includes(preset)) return null;
  return {
    preset,
    count: count ? Math.max(1, Number(count) || 16) : 16,
    seed: seed || undefined,
    spacing: null,
  };
}

let lastApplied = null;

async function apply(params) {
  const sample = params.get('sample');
  const stimulus = params.get('stimulus');
  const patterns = params.get('patterns');
  const mode = params.get('mode');
  const source = params.get('source');
  const tab = params.get('tab');
  if (sample) {
    const extra = sample.startsWith('extra:') ? findExtra(sample.slice(6)) : null;
    if (extra) {
      await loadIntoSlot('circuit', {
        text: extra.text,
        name: extra.name,
        source: `extra:${extra.id}`,
        origin: 'bundled',
      });
    } else {
      const res = await loadSampleByName(sample);
      await loadIntoSlot('circuit', {
        text: res.text,
        name: res.name,
        source: `github:${SAMPLE_SOURCE.path}/${res.name}`,
        origin: res.origin,
      });
    }
  }
  for (const [slot, spec] of [
    ['waveform', stimulus],
    ['patterns', patterns],
  ]) {
    if (!spec) continue;
    const opts = parsePresetSpec(spec);
    if (!opts) throw new Error(t.session.unknownPreset(spec));
    await generateIntoSlot(slot, opts);
  }
  const patch = {};
  if (MODES.includes(mode)) patch.mode = mode;
  if (source === 'waveform' || source === 'patterns') patch.stimulusSource = source;
  else if (patterns && !stimulus) patch.stimulusSource = 'patterns';
  else if (stimulus) patch.stimulusSource = 'waveform';
  if (TABS.includes(tab)) patch.tab = tab;
  useSim.setState(patch);
  if (params.get('run') === '1') {
    await runSimulation();
    // Schematic at a time (gate delay) or vector (true value, counted from 1).
    const r = useSim.getState().result;
    const time = params.get('time');
    const vector = params.get('vector');
    if (r && time != null && /^\d+$/.test(time))
      useSim.setState({
        inspect: { runKey: r.runKey, source: 'delay', time: Number(time), nonce: Date.now() },
      });
    else if (r && vector != null && /^[1-9]\d*$/.test(vector))
      useSim.setState({
        inspect: { runKey: r.runKey, source: 'tv', row: Number(vector) - 1, nonce: Date.now() },
      });
  }
}

/**
 * Deep links (spec §8.1), applied once per distinct query string:
 * #/simulate?sample=t&stimulus=pdf&patterns=pdf-spaced&mode=both&run=1&tab=trace
 * sample: course file name or extra:<id>; stimulus/patterns: preset[:count[:seed]];
 * time (gate delay) or vector (true value, from 1): what the schematic tab shows after the run.
 */
export function useDeepLink() {
  const [params] = useSearchParams();
  const query = params.toString();
  useEffect(() => {
    if (!query || query === lastApplied) return;
    lastApplied = query;
    apply(new URLSearchParams(query)).catch((e) => {
      toast.danger(t.session.deepLinkFailed, { description: e.message });
    });
  }, [query]);
}
