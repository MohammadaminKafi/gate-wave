// @ts-check
/** Waveform image of a gate-delay run (used by the report pack, the CLI and SVG downloads). */
import { endTime } from '../eventSim.js';
import { buildNetIndex, sampleWaveform } from '../traceQuery.js';
import { KIND_PI } from '../circuit.js';
import { buildScene, LAYOUT, LIGHT_PALETTE } from './scene.js';
import { sceneToSvg } from './svg.js';

/** Nets shown by default: PIs, then POs (spec §8.3). @param {import('../eventSim.js').GateDelayResult} r */
export function defaultWaveNets(r) {
  const c = r.circuit;
  const out = [...c.piNets];
  for (const n of r.config.poNets) if (!out.includes(n)) out.push(n);
  return out;
}

/**
 * Scene rows for a list of nets over [t0, t1] (downsampled to the plot width).
 * @param {import('../eventSim.js').GateDelayResult} r @param {number[]} nets
 * @param {number} t0 @param {number} t1 @param {number} pixels
 * @param {import('../traceQuery.js').NetIndex} [index]
 */
export function waveRows(r, nets, t0, t1, pixels, index) {
  const c = r.circuit;
  const seg = sampleWaveform(r, index ?? buildNetIndex(r), nets, t0, t1, pixels);
  return nets.map((n, i) => ({
    label: c.names[n],
    sublabel: c.kind[n] === KIND_PI ? 'PI' : r.config.isPO[n] ? 'PO' : '',
    start: seg.start.subarray(seg.offsets[i], seg.offsets[i + 1]),
    end: seg.end.subarray(seg.offsets[i], seg.offsets[i + 1]),
    value: seg.value.subarray(seg.offsets[i], seg.offsets[i + 1]),
  }));
}

/**
 * @param {import('../eventSim.js').GateDelayResult} r
 * @param {{ nets?: number[], width?: number, t0?: number, t1?: number, palette?: typeof LIGHT_PALETTE }} [opts]
 */
export function waveformSvg(r, { nets, width = 1000, t0 = 0, t1, palette = LIGHT_PALETTE } = {}) {
  const list = nets ?? defaultWaveNets(r);
  const end = t1 ?? endTime(r);
  const pixels = width - LAYOUT.labelWidth - LAYOUT.padRight;
  const scene = buildScene({
    rows: waveRows(r, list, t0, end, pixels),
    t0,
    t1: end,
    width,
    markers: [...r.rowTimes],
    palette,
    title: `${r.circuit.name} / ${r.stimulus.name} (gate delay, transport)`,
  });
  return sceneToSvg(scene);
}
