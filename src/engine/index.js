// @ts-check
/** GateWave engine: pure ES modules shared by the Web Worker, the Node CLI and the tests. */
export * from './logic.js';
export * from './diagnostics.js';
export { parseIsc } from './iscParser.js';
export {
  computeTiming,
  describeCircuit,
  KIND_BRANCH,
  KIND_GATE,
  KIND_NAMES,
  KIND_PI,
  plural,
  resolveNet,
} from './circuit.js';
export { parseStimulus, rowVectorString, stimulusToText, MAX_TIME } from './stimulusParser.js';
export {
  generateStimulus,
  hashSeed,
  mulberry32,
  MAX_EXHAUSTIVE_PIS,
  STIMULUS_PRESETS,
  supportsPdfPreset,
} from './generators.js';
export {
  DEFAULT_LIMITS,
  DEFAULT_RUN_OPTIONS,
  isDefaultDelays,
  normalizeDelays,
  resolveRowTimes,
  resolveRunConfig,
} from './runConfig.js';
export { evaluateVector, getTrueValueRow, simulateTrueValue } from './trueValueSim.js';
export { EventQueue } from './priorityQueue.js';
export {
  endTime,
  INCOMPLETE,
  SETTLE_STATE_NAMES,
  SETTLED,
  simulateGateDelay,
  UNSETTLED,
} from './eventSim.js';
export * from './traceQuery.js';
export {
  EXPORT_FORMATS,
  formatGateDelay,
  formatTrueValue,
  getExportFormat,
} from './formatters/index.js';
export { collect, downloadName, runBase, safeName, stimulusSlug } from './formatters/common.js';
export { buildSession, parseSession, SESSION_SCHEMA } from './formatters/session.js';
export { buildReportPack } from './formatters/reportPack.js';
export { buildScene, DARK_PALETTE, LAYOUT, LIGHT_PALETTE, tickStep } from './waveform/scene.js';
export { sceneToSvg } from './waveform/svg.js';
export { defaultWaveNets, waveformSvg, waveRows } from './waveform/export.js';
export {
  countInversions,
  layoutSchematic,
  SCHEMATIC_LIMITS,
  SPACING as SCHEMATIC_SPACING,
} from './schematic/layout.js';
export {
  gateShape,
  gateSize,
  isInverting,
  leadEnd,
  pinOffset,
  SYMBOL,
} from './schematic/symbols.js';
export { schematicToSvg, terminalPath, wirePath, WIRE_STYLE } from './schematic/svg.js';
