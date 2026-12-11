// @ts-check
/**
 * Report pack (spec §10, AT-14): every export for every loaded stimulus, plus the inputs, the
 * session and a README. The worker zips the result; the CLI writes it to a folder. Entry names
 * and contents carry no dates, so the same inputs give the same files.
 */
import { simulateTrueValue } from '../trueValueSim.js';
import { simulateGateDelay } from '../eventSim.js';
import { collect, delaysLine, describeCircuit, plural, runBase, safeName } from './common.js';
import { EXPORT_FORMATS } from './index.js';
import { buildSession } from './session.js';

/**
 * @param {{
 *   circuit: import('../circuit.js').Circuit, circuitText: string, circuitFile?: string,
 *   stimuli: { name: string, text: string, kind: 'waveform'|'patterns',
 *              stimulus: import('../stimulusParser.js').Stimulus }[],
 *   options?: Record<string, any>, mode?: 'tv'|'delay'|'both', createdAt?: string|null,
 *   appVersion?: string, sessionSettings?: Record<string, unknown>,
 *   sources?: { circuit?: string|null, waveform?: string|null, patterns?: string|null },
 * }} p
 * @returns {{ files: { path: string, content: string }[], runs: object[] }}
 */
export function buildReportPack({
  circuit,
  circuitText,
  circuitFile,
  stimuli,
  options = {},
  mode = 'both',
  createdAt = null,
  appVersion = '',
  sessionSettings,
  sources = {},
}) {
  const files = [];
  const runs = [];
  const cFile = `${safeName(circuitFile ?? circuit.name)}.isc`;
  files.push({ path: `inputs/${cFile}`, content: circuitText });
  const used = new Set();
  const list = [];
  for (const st of stimuli) {
    let base = runBase(circuit.name, st.name);
    while (used.has(base)) base += '_2';
    used.add(base);
    const vecName = `${safeName(st.name)}.vec`;
    files.push({ path: `inputs/${vecName}`, content: st.text });
    const folder = base;
    const entries = [];
    const tv = mode !== 'delay' ? simulateTrueValue(circuit, st.stimulus, options) : null;
    const gd = mode !== 'tv' ? simulateGateDelay(circuit, st.stimulus, options) : null;
    for (const f of EXPORT_FORMATS) {
      const result = f.mode === 'tv' ? tv : gd;
      if (!result) continue;
      const path = `${folder}/${base}_${f.suffix}.${f.ext}`;
      files.push({ path, content: collect(f.gen(result)) });
      entries.push({ path, label: f.label });
    }
    list.push({ st, base, vecName, entries, tv, gd });
    runs.push({
      stimulus: st.name,
      base,
      vectors: st.stimulus.rowCount,
      changes: gd ? gd.trace.length : null,
      settleTime: gd ? gd.settleTime : null,
      status: gd ? gd.status : null,
    });
  }

  const settings = sessionSettings ?? {
    delays: options.delays,
    poOverrides: options.poOverrides ?? [],
    includeBranchesInTrace: options.includeBranchesInTrace !== false,
    initialState: options.initialState ?? 'U',
  };
  files.push({
    path: 'session.gatewave.json',
    content: buildSession({
      createdAt,
      circuit: { name: cFile, source: sources.circuit ?? null, text: circuitText },
      waveform: findInput(stimuli, 'waveform', sources.waveform),
      patterns: findInput(stimuli, 'patterns', sources.patterns),
      settings,
    }),
  });

  const anyGd = list.find((x) => x.gd)?.gd;
  const config = anyGd?.config ?? list.find((x) => x.tv)?.tv?.config;
  const readme = [
    'GateWave report pack',
    '====================',
    '',
    `Circuit  : ${circuit.name} (inputs/${cFile}) - ${describeCircuit(circuit)}`,
    `Stimuli  : ${list.map((x) => `${x.st.name} (${plural(x.st.stimulus.rowCount, 'vector')})`).join(', ')}`,
    `Mode     : ${mode === 'both' ? 'true value first, then gate delay' : mode === 'tv' ? 'true value' : 'gate delay'}`,
    ...(config && mode !== 'tv'
      ? [
          `Delays   : ${delaysLine(config.delays, config.nonDefaultDelays)}  (transport delay model)`,
          `Start    : ${config.initialState === 'steady' ? 'steady state of the first vector' : 'every net at U'}`,
        ]
      : []),
    '',
    'Files',
    '-----',
    `inputs/${cFile}`.padEnd(44) + 'the circuit',
    ...list.map(
      (x) =>
        `inputs/${x.vecName}`.padEnd(44) +
        `${x.st.kind === 'patterns' ? 'test patterns' : 'input waveform'}`,
    ),
    ...list.flatMap((x) => x.entries.map((e) => e.path.padEnd(44) + e.label)),
    'session.gatewave.json'.padEnd(44) +
      'inputs and settings; open it in GateWave to restore the session',
    '',
    'Summary',
    '-------',
    ...list.map((x) => {
      const parts = [];
      if (x.tv) parts.push(`true value of ${plural(x.st.stimulus.rowCount, 'vector')}`);
      if (x.gd) {
        parts.push(
          x.gd.status === 'capped'
            ? `gate delay stopped at t=${x.gd.stoppedAt} (limit reached)`
            : `gate delay settled at t=${Math.max(0, x.gd.settleTime)} after ${plural(x.gd.trace.length, 'change')}`,
        );
      }
      return `${x.st.name}: ${parts.join('; ')}`;
    }),
    '',
    'Reproduce with the command-line tool (from the GateWave folder):',
    `  npm run sim -- --circuit inputs/${cFile} ${list
      .map((x) => `--${x.st.kind === 'patterns' ? 'patterns' : 'stimulus'} inputs/${x.vecName}`)
      .join(' ')} --mode ${mode} --out <folder>`,
    '',
    `Generated by GateWave${appVersion ? ` ${appVersion}` : ''}.`,
    '',
  ];
  files.unshift({ path: 'README.txt', content: readme.join('\n') });
  return { files, runs };
}

/** @param {{ name: string, text: string, kind: string }[]} stimuli @param {string} kind @param {string|null|undefined} source */
function findInput(stimuli, kind, source) {
  const s = stimuli.find((x) => x.kind === kind);
  return s ? { name: s.name, source: source ?? null, text: s.text } : null;
}
