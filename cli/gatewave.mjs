#!/usr/bin/env node
// GateWave command-line simulator: the same engine as the web app (spec §13).
//
//   npm run sim -- --circuit t.isc --stimulus t_pdf.vec --mode both --out outputs/t_pdf
//
// Without --out, the text reports are printed to standard output.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { fileURLToPath } from 'node:url';
import {
  buildReportPack,
  collect,
  describeCircuit,
  generateStimulus,
  getExportFormat,
  parseIsc,
  parseStimulus,
  simulateGateDelay,
  simulateTrueValue,
} from '../src/engine/index.js';

const HELP = `GateWave — true-value and gate-delay simulation of .isc circuits

Usage:
  npm run sim -- --circuit <file.isc> [inputs] [options]

Inputs (repeatable, at least one unless --stats):
  --stimulus <file>      input waveform (.vec/.txt)
  --patterns <file>      test patterns (same format)
  --generate <preset>    pdf | pdf-spaced | random[:N[:seed]] | exhaustive | walking-one | all-0 | all-1

Options:
  --mode <m>             tv | delay | both (default both)
  --out <dir>            write the report pack (every format, README, session) into <dir>
  --format <f>           with no --out: txt (default), csv, json, vcd or svg
  --delays <list>        delay overrides, e.g. NOT=1,AND=3,XOR=4
  --spacing <n>          row spacing for stimuli without a time column (default: critical delay + 1)
  --initial <s>          U (default) or steady (start from the steady state of the first vector)
  --no-branches          leave fanout branches out of the time trace
  --po <list>            extra nets to report as primary outputs, e.g. 9,12
  --max-events <n>       event limit (default 10000000)
  --max-trace-rows <n>   trace row limit (default 2000000)
  --stats                print circuit statistics
  --quiet                no progress or warnings on stderr
  -h, --help             show this help
`;

function fail(message, code = 2) {
  process.stderr.write(`gatewave: ${message}\n`);
  process.exit(code);
}

let args;
try {
  args = parseArgs({
    options: {
      circuit: { type: 'string' },
      stimulus: { type: 'string', multiple: true },
      patterns: { type: 'string', multiple: true },
      generate: { type: 'string', multiple: true },
      mode: { type: 'string', default: 'both' },
      out: { type: 'string' },
      format: { type: 'string', default: 'txt' },
      delays: { type: 'string' },
      spacing: { type: 'string' },
      initial: { type: 'string', default: 'U' },
      'no-branches': { type: 'boolean', default: false },
      po: { type: 'string' },
      'max-events': { type: 'string' },
      'max-trace-rows': { type: 'string' },
      'created-at': { type: 'string' },
      stats: { type: 'boolean', default: false },
      quiet: { type: 'boolean', default: false },
      help: { type: 'boolean', short: 'h', default: false },
    },
    allowPositionals: false,
  }).values;
} catch (e) {
  fail(`${e.message}\n\n${HELP}`);
}
if (args.help) {
  process.stdout.write(HELP);
  process.exit(0);
}
if (!args.circuit) fail(`--circuit is required.\n\n${HELP}`);
if (!['tv', 'delay', 'both'].includes(args.mode)) fail('--mode must be tv, delay or both.');
if (!['U', 'steady'].includes(args.initial)) fail('--initial must be U or steady.');

const say = (msg) => {
  if (!args.quiet) process.stderr.write(`${msg}\n`);
};
const printDiagnostics = (file, diagnostics) => {
  for (const d of diagnostics) {
    if (d.severity === 'error' || !args.quiet) {
      process.stderr.write(
        `${file}${d.line ? `:${d.line}` : ''}: ${d.severity} ${d.code}: ${d.message}\n`,
      );
    }
  }
};
const read = (file) => {
  try {
    return readFileSync(file, 'latin1');
  } catch (e) {
    return fail(`cannot read ${file}: ${e.message}`);
  }
};

// ---- circuit -------------------------------------------------------------------------------
const circuitText = read(args.circuit);
const { circuit, diagnostics: cDiag } = parseIsc(circuitText, { fileName: basename(args.circuit) });
printDiagnostics(args.circuit, cDiag);
if (!circuit) fail(`${args.circuit} has errors; nothing simulated.`, 1);
if (args.stats) {
  const s = circuit.stats;
  process.stdout.write(
    [
      `circuit        : ${circuit.name} (${circuit.dialect} dialect)`,
      `summary        : ${describeCircuit(circuit)}`,
      `gate types     : ${Object.entries(s.gateTypes)
        .map(([k, v]) => `${k} ${v}`)
        .join(', ')}`,
      `fanin          : max ${s.maxFanin}, average ${s.avgFanin.toFixed(2)}`,
      `fanout         : max ${s.maxFanout}, average ${s.avgFanout.toFixed(2)}`,
      `depth          : ${s.depth} levels`,
      `critical delay : ${s.criticalDelay} (default delays)`,
      `primary inputs : ${[...circuit.piNets].map((n) => circuit.names[n]).join(' ')}`,
      `primary outputs: ${[...circuit.poNets].map((n) => circuit.names[n]).join(' ')}`,
      '',
    ].join('\n'),
  );
}

// ---- options -------------------------------------------------------------------------------
const options = {
  initialState: args.initial,
  includeBranchesInTrace: !args['no-branches'],
  poOverrides: args.po
    ? args.po
        .split(',')
        .map((x) => x.trim())
        .filter(Boolean)
    : [],
};
if (args.delays) {
  options.delays = {};
  for (const part of args.delays.split(',')) {
    const [k, v] = part.split('=').map((x) => x.trim());
    if (!k || v === undefined) fail(`--delays: cannot read "${part}" (use TYPE=N).`);
    options.delays[k] = Number(v);
  }
}
if (args.spacing) options.autoSpacing = Number(args.spacing);
if (args['max-events']) options.maxEvents = Number(args['max-events']);
if (args['max-trace-rows']) options.maxTraceRows = Number(args['max-trace-rows']);

// ---- stimuli -------------------------------------------------------------------------------
const stimuli = [];
for (const [kind, files] of [
  ['waveform', args.stimulus ?? []],
  ['patterns', args.patterns ?? []],
]) {
  for (const file of files) {
    const text = read(file);
    const { stimulus, diagnostics } = parseStimulus(text, circuit, { kind, name: basename(file) });
    printDiagnostics(file, diagnostics);
    if (!stimulus) fail(`${file} has errors; nothing simulated.`, 1);
    stimuli.push({ name: basename(file), text, kind, stimulus });
  }
}
for (const spec of args.generate ?? []) {
  const [preset, count, seed] = spec.split(':');
  let generated;
  try {
    generated = generateStimulus(circuit, {
      preset,
      count: count ? Number(count) : 16,
      seed: seed ?? undefined,
    });
  } catch (e) {
    fail(e.message);
  }
  stimuli.push({
    name: generated.name,
    text: generated.text,
    kind: 'waveform',
    stimulus: generated.stimulus,
  });
}
if (stimuli.length === 0) {
  if (args.stats) process.exit(0);
  fail('give at least one --stimulus, --patterns or --generate.');
}

// ---- run -----------------------------------------------------------------------------------
try {
  if (args.out) {
    const pkg = JSON.parse(
      readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', 'package.json'), 'utf8'),
    );
    const { files, runs } = buildReportPack({
      circuit,
      circuitText,
      circuitFile: basename(args.circuit),
      stimuli,
      options,
      mode: args.mode,
      createdAt: args['created-at'] ?? null,
      appVersion: pkg.version,
    });
    const outDir = resolve(args.out);
    for (const f of files) {
      const path = join(outDir, f.path);
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(path, f.content, 'latin1');
    }
    for (const r of runs) {
      say(
        `${r.stimulus}: ${r.vectors} vector(s)${r.changes != null ? `, ${r.changes} changes, ${r.status === 'capped' ? 'stopped by a limit' : `settled at t=${Math.max(0, r.settleTime)}`}` : ''}`,
      );
    }
    say(`wrote ${files.length} files to ${outDir}`);
  } else {
    const fmt = args.format;
    for (const st of stimuli) {
      if (args.mode !== 'delay') {
        if (!['txt', 'csv', 'json'].includes(fmt) && args.mode === 'tv')
          fail(`--format ${fmt} needs gate-delay mode.`);
        if (['txt', 'csv', 'json'].includes(fmt)) {
          const r = simulateTrueValue(circuit, st.stimulus, options);
          process.stdout.write(collect(getExportFormat(`tv-${fmt}`).gen(r)));
        }
      }
      if (args.mode !== 'tv') {
        if (args.mode === 'both' && fmt === 'txt') process.stdout.write('\n');
        const r = simulateGateDelay(circuit, st.stimulus, options);
        printDiagnostics(st.name, r.diagnostics);
        process.stdout.write(collect(getExportFormat(`delay-${fmt}`).gen(r)));
      }
    }
  }
} catch (e) {
  fail(e.message, 1);
}
