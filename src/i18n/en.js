/**
 * Every user-facing UI string (English). Components read `t`; nothing user-visible is written
 * inline in components. Messages that include values are small functions.
 *
 * Not here on purpose: the engine's diagnostic *messages* (they are produced by the engine and
 * shared with the command-line tool and the text reports) and the exact report file formats.
 * The UI shows each diagnostic's title and hint from `t.diagnostics` by its code.
 *
 * Help text uses a small markup: **bold**, `code`, [label](#/route or https://…) and [[keys]].
 */

const num = (n) => Number(n).toLocaleString('en');
/** "1 gate", "2 gates" */
const count = (n, one, many = `${one}s`) => `${num(n)} ${n === 1 ? one : many}`;

/**
 * Messages of the simulation worker layer. A separate export, so the worker bundle imports only
 * these and not every page's text; the same object is `t.worker`.
 */
export const workerText = {
  stopped: (msg) => `The simulation worker stopped: ${msg || 'unknown error'}.`,
  unreadable: 'The simulation worker sent a message that could not be read.',
  notRunning: 'The simulation worker is not running.',
  cancelled: 'Cancelled.',
  runCancelled: 'Simulation cancelled.',
  replaced: 'Replaced by a newer run.',
  done: 'Done.',
  error: 'Error',
  circuitErrors: 'The circuit has errors.',
  stimulusErrors: 'The stimulus has errors.',
  circuitMissing: (key) => `Circuit ${key} is not loaded in this worker.`,
  stimulusMissing: (key) => `Stimulus ${key} is not loaded in this worker.`,
  runGone: 'These results are no longer in memory; run again.',
  noDelay: 'This run has no gate-delay results.',
  noTrueValue: 'This run has no true-value results.',
  unknownView: (view) => `Unknown view "${view}".`,
  noSuchNet: (net) => `There is no net ${net}.`,
};

export const t = {
  appName: 'GateWave',
  worker: workerText,
  tagline: 'True-value and event-driven gate-delay simulation of .isc circuits, in your browser.',

  nav: {
    home: 'Home',
    simulate: 'Simulator',
    samples: 'Samples',
    help: 'Help',
    menu: 'Open menu',
    closeMenu: 'Close menu',
    repo: 'Source code on GitHub',
    skip: 'Skip to content',
    main: 'Main navigation',
  },
  theme: { label: 'Theme', light: 'Light theme', dark: 'Dark theme', system: 'System theme' },
  footer: {
    course: 'Course',
    author: 'Author',
    version: 'Version',
    commit: 'commit',
    repo: 'Repository',
    courseRepo: 'Course benchmark files',
    privacy: 'Files never leave your browser.',
  },
  errors: {
    title: 'Something went wrong',
    notFoundTitle: 'Page not found',
    notFoundBody: 'There is no page at this address.',
    goHome: 'Go to the home page',
    reload: 'Reload',
    clearData: 'Clear local data and reload',
    clearDataHint: 'Removes saved settings, the last session and recent files from this browser.',
    details: 'Details',
  },
  common: {
    loading: 'Loading…',
    cancel: 'Cancel',
    close: 'Close',
    apply: 'Apply',
    download: 'Download',
    dash: '–',
    separator: ' · ',
  },

  /** Logic values: titles for the 0 / 1 / U / Z badges. */
  values: {
    titles: ['logic 0', 'logic 1', 'unknown (U)', 'high impedance (Z)'],
    to: 'to',
    several: 'several',
  },
  /** Where a loaded sample came from (both kinds ship with the app). */
  origin: {
    short: { course: 'Course sample', bundled: 'Extra circuit' },
    long: { course: 'Course sample', bundled: 'Extra test circuit' },
  },

  landing: {
    titleStart: 'Gate',
    titleEnd: 'Wave',
    lead: 'A structural logic simulator for .isc combinational circuits: true-value and event-driven gate-delay simulation, entirely in your browser.',
    tryT: 'Try circuit t now',
    openSimulator: 'Open simulator',
    browseSamples: 'Browse samples',
    heroAria: 'Animated timing diagram of a few nets',
    featuresTitle: 'What it does',
    features: [
      [
        'True-value simulation',
        'Zero-delay evaluation of every vector, with every net and output reported.',
      ],
      [
        'Event-driven gate delays',
        'Transport delays, a time-ordered event queue and simultaneous changes handled correctly.',
      ],
      [
        'Four-valued logic',
        '0, 1, U and Z interpreted like an HDL, for every gate type and any number of inputs.',
      ],
      [
        'Runs in your browser',
        'Parsing and simulation run in Web Workers. No server; your files never leave the page.',
      ],
      [
        'Import and export',
        'Drop or paste files; export TXT, CSV, JSON, VCD, SVG, sessions and a report pack.',
      ],
      ['Course samples', 'The course benchmark circuits ship with the app: open one in a click.'],
    ],
    howTitle: 'How it works',
    steps: [
      ['Load a circuit', 'Drop a .isc file, paste it, or pick one of the course samples.'],
      [
        'Load or generate a stimulus',
        'Use your waveform or test patterns, or generate the PDF example, random, exhaustive or walking-one vectors.',
      ],
      [
        'Run and export',
        'Read the outputs, the time trace and the waveforms; download any of them or a full report pack.',
      ],
    ],
    courseAria: 'Course',
    byline: (author) => `Author: ${author}`,
  },

  simulator: {
    title: 'Simulator',
    subtitle: 'True-value and gate-delay simulation of a .isc circuit.',
    shortcuts: 'Shortcuts',
    slots: {
      circuit: { title: 'Circuit', description: '.isc file: course format or ISCAS-85.' },
      waveform: {
        title: 'Input waveform',
        description: 'Vectors with change times, e.g. Input: 3 1 5 2 4 time.',
      },
      patterns: { title: 'Test patterns', description: 'Same format; true value by default.' },
    },
  },

  slot: {
    noFile: 'No file',
    checking: 'Checking…',
    waiting: 'Waiting for a valid circuit',
    error: 'Error',
    errors: (n) => count(n, 'error'),
    warnings: (n) => count(n, 'warning'),
    notes: (n) => count(n, 'note'),
    validWarnings: (n) => `Valid · ${count(n, 'warning')}`,
    valid: 'Valid',
    dropAria: (title) => `${title}: drop a file`,
    dropHere: 'Drop a file here, or',
    browse: 'Browse…',
    loadSample: 'Load sample',
    samplesMenu: 'Samples',
    courseRepo: 'Course repository',
    extrasHeader: 'Extra test circuits (not from the course)',
    generate: 'Generate…',
    edit: 'Edit',
    paste: 'Paste',
    url: 'URL',
    download: (name) => `Download ${name}`,
    clear: (title) => `Clear ${title}`,
    urlTitle: (title) => `Load the ${title.toLowerCase()} from a URL`,
    circuitSummary: (s) =>
      `${s.pis} PI · ${s.pos} PO · ${count(s.gates, 'gate')} · ${count(s.stems, 'stem')} / ${count(s.branches, 'branch', 'branches')}`,
    vectors: (n) => count(n, 'vector'),
    times: (a, b) => `times ${a}…${b}`,
    noTimeColumn: 'no time column',
    piOrder: 'PI order',
    missing: (list) => `missing ${list} (held at U)`,
    couldNotLoad: (name) => `Could not load ${name}`,
  },

  url: {
    label: 'File address',
    placeholder: 'https://raw.githubusercontent.com/…/t.isc',
    description: 'The server must allow other sites to read the file (GitHub and jsDelivr do).',
    load: 'Load',
    timeout: 'The server did not answer within 15 seconds.',
    unreachable:
      'The file could not be fetched. The server may be unreachable, or it does not allow other sites to read the file (CORS). Download it and drop it here instead.',
    http: (status) => `The server answered HTTP ${status}.`,
  },

  editor: {
    titles: { circuit: 'Circuit source', waveform: 'Input waveform', patterns: 'Test patterns' },
    defaultNames: {
      circuit: 'pasted.isc',
      waveform: 'pasted_waveform.vec',
      patterns: 'pasted_patterns.vec',
    },
    fileName: 'File name',
    textAria: (title) => `${title} text`,
    placeholderCircuit: '    1     1gat inpt    1   0\n…',
    placeholderStimulus: 'Input: 3 1 5 2 4 time\n10110 0\n01001 1',
    diagnosticsNote: 'Diagnostics of the last applied version; select one to jump to its line.',
    footer: (lines, mod) => `${count(lines, 'line')} · ${mod}+Enter applies`,
  },

  generator: {
    title: (slot) => `Generate ${slot === 'patterns' ? 'test patterns' : 'an input waveform'}`,
    preset: 'Preset',
    presets: {
      pdf: 'PDF example (circuit t)',
      'pdf-spaced': 'PDF example, spaced (t, times 0 and 10)',
      random: 'Seeded random',
      exhaustive: 'Exhaustive (up to 12 inputs)',
      'walking-one': 'Walking one',
      'all-0': 'All 0',
      'all-1': 'All 1',
    },
    vectors: 'Vectors',
    seed: 'Seed',
    seedHint: 'Same seed, same vectors.',
    tooWide: (n) => `This circuit has ${n} inputs; exhaustive is limited to 12.`,
    timeColumn: 'Add a time column',
    timeColumnHint: 'Off: rows are spaced automatically at run time.',
    spacing: 'Spacing Δ',
    spacingHint: (auto) => `Critical delay + 1 = ${auto} lets every vector settle.`,
    generate: 'Generate',
    failed: 'Could not generate the stimulus',
    needCircuit: 'Load a valid circuit first.',
  },

  overview: {
    title: (name) => `Circuit ${name}`,
    schematic: 'Schematic',
    iscas: 'ISCAS-85 format',
    course: 'Course format',
    inputs: 'Inputs',
    outputs: 'Outputs',
    gates: 'Gates',
    stemsBranches: 'Stems / branches',
    depth: 'Depth',
    criticalDelay: 'Critical delay',
    gateTypes: 'Gate types',
    typeLabel: (type) => (type === 'NOT' ? 'INV/NOT' : type),
    maxFanin: (n) => `max fanin ${n}`,
    maxFanout: (n) => `max fanout ${n}`,
    primaryOutputs: 'Primary outputs',
    marked: '(marked)',
    unmark: (n) => `Unmark ${n} as primary output`,
    markLabel: 'Net to mark as a primary output',
    markPlaceholder: 'Mark a net as PO, e.g. 9',
    mark: 'Mark as PO',
    noNet: (q, c) => `No net "${q}" in ${c}.`,
    alreadyPo: (n) => `${n} is already a primary output.`,
  },

  run: {
    region: 'Run',
    stimulus: 'Stimulus',
    stimulusAria: 'Stimulus source',
    waveform: 'Input waveform',
    patterns: 'Test patterns',
    mode: 'Mode',
    modeAria: 'Simulation mode',
    tv: 'True value',
    delay: 'Gate delay',
    both: 'Both',
    settings: 'Settings',
    settingsAria: 'Simulation settings',
    run: 'Run',
    cancel: 'Cancel',
    cancelKey: 'Esc',
    progressAria: 'Simulation progress',
    starting: 'Starting…',
    progressTv: (done, total) => `True value: ${num(done)} / ${num(total)} vectors`,
    progressDelay: (p) =>
      `t = ${num(p.simTime)} · ${num(p.eventsProcessed)} events · queue ${num(p.queueSize)} · ${num(p.traceRows)} trace rows`,
    modeNames: { tv: 'true value', delay: 'gate delay', both: 'true value + gate delay' },
  },

  blockers: {
    running: 'A simulation is running.',
    noCircuit: 'Load a circuit first.',
    checkingCircuit: 'Checking the circuit…',
    circuitErrors: 'The circuit has errors (see its diagnostics).',
    noStimulus: (source) =>
      `Load or generate ${source === 'patterns' ? 'test patterns' : 'an input waveform'}.`,
    checkingStimulus: 'Checking the stimulus…',
    stimulusErrors: (source) =>
      `The ${source === 'patterns' ? 'test patterns have' : 'input waveform has'} errors.`,
  },

  settings: {
    title: 'Settings',
    aria: 'Simulation settings',
    delays: 'Gate delays',
    resetDelays: 'Reset to course defaults',
    delayLabel: (k) => (k === 'NOT' ? 'NOT / INV' : k === 'BUF' ? 'BUF / BUFF' : k),
    delaysNote:
      'Whole numbers of at least 1. PIs and branches (wires) have delay 0. Non-default values are shown on the results and recorded in every export.',
    run: 'Gate-delay run',
    autoSpacing: 'Automatic row spacing',
    autoSpacingHint: (critical) =>
      `Rows without a time are applied every critical delay + 1${critical != null ? ` = ${critical + 1}` : ''} units.`,
    spacing: 'Spacing Δ',
    initialState: 'Initial state',
    initialU: 'Every net at U (default)',
    initialUText: 'Every net at U',
    initialSteady: 'Steady state of the first vector',
    branches: 'Include branches in the trace',
    branchesHint: 'A branch always equals its stem; hiding them shortens long traces.',
    maxEvents: 'Event limit',
    maxEventsHint: 'The run stops with partial results when it is reached.',
    maxTraceRows: 'Trace row limit',
    display: 'Display',
    rowsPerPage: 'Rows per page',
    theme: 'Theme',
    data: 'Data',
    resetAll: 'Reset all settings',
    clearData: 'Clear all local data…',
    clearTitle: 'Clear all local data?',
    clearBody:
      'This removes saved settings, the last session and recent files from this browser. Files you downloaded are not affected.',
    clearConfirm: 'Clear data',
    cleared: 'Local data cleared',
  },

  session: {
    open: 'Open…',
    save: 'Save session',
    recent: 'Recent',
    recentAria: 'Recent files',
    recentHeader: 'Recently loaded (this browser)',
    noRecent: 'No recent files yet',
    recentDetail: (kind, size, date) => `${kind} · ${size} · ${date}`,
    restoreTitle: 'Restore your last session?',
    restore: 'Restore',
    openFailed: 'Could not open the session',
    restored: (name) => `Session ${name} restored`,
    skipped: (name) => `Skipped ${name}`,
    skippedHint: 'GateWave could not tell where this file belongs.',
    rerouted: (name, kind) =>
      `${name} looks like ${kind === 'circuit' ? 'a circuit' : 'a stimulus'}`,
    reroutedHint: (slot) => `Loaded into the ${slot} slot.`,
    largeFile: (name, size) => `${name} is ${size}`,
    largeFileHint: 'Large files can take a while to parse and simulate.',
    deepLinkFailed: 'Could not open the link',
    unknownPreset: (spec) => `Unknown stimulus preset "${spec}".`,
  },

  results: {
    region: 'Results',
    heading: (circuit, stimulus) => `Results: ${circuit} · ${stimulus}`,
    noResults: 'No results yet',
    noResultsBody:
      'Load a circuit and a stimulus, choose a mode and press Run. Results appear here: PO values, every net, the time trace and waveforms.',
    tabsAria: 'Result views',
    tabs: {
      summary: 'Summary',
      nets: 'Net values',
      trace: 'Time trace',
      waves: 'Waveforms',
      schematic: 'Schematic',
      diagnostics: 'Diagnostics & log',
    },
    goneTitle: 'These results are no longer in memory',
    goneBody: 'The simulation worker was restarted. Run again to see the details.',
    runAgain: 'Run again',
    staleTitle: 'Inputs or settings changed since this run',
    staleBody: 'The results below are from the previous inputs.',
    rerun: 'Re-run',
    customDelays: 'Custom gate delays',
    noDelayRun: 'No gate-delay results in this run',
    noDelayRunBody: 'The last run used true-value mode only.',
    runWithDelay: 'Run with gate delay',
    wavesNeedDelay: 'Waveforms need a gate-delay run',
    noTvRun: 'No true-value results in this run',
    noTvRunBody: 'The last run used gate-delay mode only.',
    runBoth: 'Run true value and gate delay',
  },

  summary: {
    consistent: 'Final state = true value of the last vector ✓',
    inconsistent: 'Final state differs from the true value of the last vector',
    consistencyBody: (n) =>
      `The gate-delay run ended in the same state as a zero-delay evaluation of vector ${n} (spec invariant AT-11).`,
    delayTitle: 'Gate delay (transport)',
    capped: (at, by) =>
      `Stopped at t=${at}: ${by === 'maxEvents' ? 'event' : 'trace row'} limit reached. Results are partial.`,
    noChange: 'No value changed.',
    settled: (at, changes) => `Settled at t=${at} after ${num(changes)} changes.`,
    autoSpaced: (spacing) => ` Rows had no time column and were applied every ${spacing} units.`,
    finalOutputs: 'Final primary outputs',
    eventsProcessed: 'Events processed',
    maxQueue: 'Max queue size',
    traceRows: 'Trace rows',
    wallClock: 'Wall-clock time',
    ms: (n) => `${n.toFixed(1)} ms`,
    settleAria: 'Settle report per vector (gate delay)',
    vector: 'Vector',
    appliedAt: 'Applied at',
    time: 'Time',
    input: 'Input',
    lastChange: 'Last change',
    status: 'Status',
    states: ['settled', 'did not settle before the next input', 'incomplete (run stopped)'],
    poVector: (n) => `PO vector (${n} outputs)`,
    endOfWindow:
      'PO columns show the outputs at the end of each vector’s window, just before the next vector is applied.',
    tvTitle: 'True value',
    tvBody: 'Primary outputs of each vector, evaluated with zero delay.',
    tvAria: 'Primary outputs per vector (true value)',
    vectorsUnit: 'vectors',
  },

  trace: {
    aria: 'Time trace',
    groupedAria: 'Time trace grouped by time',
    hideBranches: 'Hide branches',
    poOnly: 'POs only',
    groupByTime: 'Group by time',
    net: 'Net',
    netPlaceholder: 'name or alias',
    from: 'From t',
    to: 'To t',
    exportFiltered: 'Export filtered CSV',
    exportAll: 'Export CSV',
    noMatch: 'No changes match these filters',
    noNet: (q) => `No net matches “${q}”`,
    rowNumber: '#',
    time: 'Time',
    change: 'Old → new',
    changes: 'Changes (net: old → new)',
    more: (n) => `…and ${num(n)} more`,
    unit: 'changes',
    stepsUnit: 'time steps',
    filteredFrom: (n) => ` (filtered from ${num(n)})`,
    goTo: 'Go to time',
    go: 'Go',
    kindTags: ['PI', '', 'branch'],
    po: 'PO',
  },

  nets: {
    kindsAria: 'Net kinds',
    kinds: { pi: 'PIs', po: 'POs', internal: 'Internal', branch: 'Branches' },
    transpose: 'Transpose',
    size: (nets, vectors) => `${num(nets)} nets × ${num(vectors)} vectors`,
    exportCsv: 'Export CSV',
    noMatch: 'No nets match these filters',
    ariaRows: 'Net values: vectors by net',
    ariaTransposed: 'Net values: nets by vector',
    cornerRows: 'Vector \\ net',
    cornerTransposed: 'Net \\ vector',
    vectorLabel: (k) => `v${k}`,
    kindPI: 'PI',
    kindPO: 'PO',
    kindBranch: 'branch',
  },

  waves: {
    zoomAria: 'Zoom',
    zoomIn: 'Zoom in',
    zoomInTip: 'Zoom in (+)',
    zoomOut: 'Zoom out',
    zoomOutTip: 'Zoom out (−)',
    fit: 'Fit to view',
    fitTip: 'Fit (0)',
    range: (a, b) => `t = ${a} … ${b}`,
    addLabel: 'Net to add',
    addPlaceholder: 'Add a net, e.g. 8',
    add: 'Add',
    noNet: (q) => `No net "${q}".`,
    alreadyShown: (n) => `${n} is already shown.`,
    tooMany: (n) => `At most ${n} nets.`,
    defaults: 'PIs + POs',
    all: 'All nets',
    image: 'Image',
    imageAria: 'Export image',
    svg: 'SVG (current view)',
    png: 'PNG (current view, current theme)',
    canvasAria: (nets, a, b) =>
      `Timing diagram of ${nets} nets from t=${a} to t=${b}. The time trace tab lists the same changes as text.`,
    help: 'Drag to pan · Ctrl/⌘ + wheel or pinch to zoom (plain wheel once the diagram is focused) · Shift + wheel pans · click to pin the cursor · double-click fits.',
    showTrace: 'Show the time trace',
    cursor: (time) => `Cursor t = ${time}`,
    pinned: 'pinned',
    unpin: 'Unpin cursor',
    remove: (n) => `Remove ${n} from the diagram`,
    title: (circuit, stimulus) => `${circuit} / ${stimulus} (gate delay, transport)`,
    sublabels: { PI: 'PI', PO: 'PO', branch: 'br' },
    showInSchematic: 'Show the circuit at this time',
  },

  schematic: {
    // toolbar
    source: 'Values from',
    sourceDelay: 'Gate delay (time)',
    sourceTv: 'True value (vector)',
    viewAs: 'View',
    viewDiagram: 'Diagram',
    viewGates: 'Gates table',
    show: 'Show',
    whole: 'Whole circuit',
    wholeTooLarge: 'Whole circuit (too large)',
    coneOf: (net) => `Fan-in cone of ${net}`,
    coneNetLabel: 'Net whose fan-in cone to show',
    coneNetPlaceholder: 'Cone of net…',
    coneGo: 'Show',
    noNet: (q) => `No net "${q}".`,
    exportSvg: 'SVG',
    exportTitle: (circuit, focus) =>
      focus ? `${circuit}: fan-in cone of ${focus}` : `${circuit}: schematic`,
    captionTime: (time) => `values at t = ${time} (gate delay)`,
    captionVector: (k, vector) => `values for vector ${k}, inputs ${vector} (true value)`,
    // time and vector controls
    timeControls: 'Time',
    timeLabel: 'Time',
    toStart: 'Go to time 0',
    toStartTip: 'Time 0',
    prevChange: 'Previous change',
    prevChangeTip: 'Previous time with a change',
    nextChange: 'Next change',
    nextChangeTip: 'Next time with a change',
    toEnd: 'Go to the end',
    toEndTip: 'End of the run',
    play: 'Play',
    pause: 'Pause',
    playTip: 'Step through the changes',
    playVectorsTip: 'Step through the vectors',
    pauseTip: 'Pause',
    ofEnd: (end) => `of ${end}`,
    atTime: (time, count) =>
      count === 0
        ? `t = ${time}: no change at this time.`
        : `t = ${time}: ${count} ${count === 1 ? 'net changes' : 'nets change'} (highlighted).`,
    vectorInEffect: (k, n, time) => `Vector ${k} of ${n}, applied at t = ${time}:`,
    beforeFirstVector: 'Before the first vector.',
    vectorControls: 'Vector',
    vectorLabel: 'Vector number',
    prevVector: 'Previous vector',
    prevVectorTip: 'Previous vector',
    nextVector: 'Next vector',
    nextVectorTip: 'Next vector',
    ofVectors: (n) => `of ${n}`,
    inputsAre: 'Inputs',
    vectorTime: (time) => `(t = ${time})`,
    capped: (time) =>
      `The run stopped at t = ${time} (a limit was reached); later values are not known.`,
    // diagram
    diagramAria: (circuit, gates, focus) =>
      `Schematic of ${circuit}${focus ? `, fan-in cone of ${focus}` : ''}: ${gates} gates. The gates table lists every gate with its input and output values.`,
    zoomAria: 'Zoom',
    zoomIn: 'Zoom in',
    zoomInTip: 'Zoom in (+)',
    zoomOut: 'Zoom out',
    zoomOutTip: 'Zoom out (−)',
    fit: 'Fit to view',
    fitTip: 'Fit (0)',
    zoomPercent: (n) => `${n}%`,
    wireTitle: (net, value, changed) =>
      `Net ${net}${value ? ` = ${value}` : ''}${changed ? ' (changed at this time)' : ''}`,
    gateTitle: (name, type, pins, out) =>
      `Gate ${name} (${type})` +
      (out
        ? `: ${pins.map(([n, v]) => `${n} = ${v}`).join(', ')} → ${out}`
        : `, inputs ${pins.map(([n]) => n).join(', ')}`),
    inputTitle: (net, value, cut) =>
      `${cut ? 'Net' : 'Primary input'} ${net}${value ? ` = ${value}` : ''}${cut ? ' (drawn as an input: its gates are outside this view)' : ''}`,
    outputTitle: (net, value, po) =>
      `${po ? 'Primary output' : 'Net'} ${net}${value ? ` = ${value}` : ''}`,
    legend: ['0', '1 (thicker)', 'U (dashed)', 'Z (dotted)'],
    legendChanged: 'changed at this time',
    legendJunction: 'connection',
    legendCut:
      'Dashed terminal: a net cut off in a cone view, or a net shown as an output that is not a PO.',
    layoutFailed: 'The schematic could not be drawn',
    tooLargeTitle: (n) => `${n} gates are too many to draw at once`,
    tooLargeBody: (max) =>
      `The diagram shows up to ${max} gates. Pick an output under Show to draw its fan-in cone, or use the gates table, which lists every gate.`,
    tooLargeBodyStructure: (max) =>
      `The diagram shows up to ${max} gates. Pick an output under Show to draw its fan-in cone.`,
    truncated: (shown, total) =>
      `This cone has ${total} gates; the ${shown} nearest the output are drawn. Nets entering from the gates left out are drawn as dashed inputs.`,
    // details
    detailsRegion: 'Selected gate or net',
    selectHint:
      'Click a gate, wire or terminal in the diagram (or a gate in the table) to see its inputs, output and connections.',
    gateHeading: (name, type, level) => `Gate ${name} · ${type} · level ${level}`,
    netHeading: (name) => `Net ${name}`,
    isOutput: 'primary output',
    isInput: 'primary input',
    colPin: 'Pin',
    colNet: 'Net',
    colValue: 'Value',
    inputPin: (k) => `Input ${k}`,
    outputPin: 'Output',
    pinNumber: (k) => `(input ${k})`,
    readBy: 'Feeds:',
    onlyOutput: 'only the primary output',
    nothing: 'nothing',
    drivenBy: 'Driven by:',
    primaryInput: 'a primary input',
    branches: 'Branches:',
    showCone: 'Show its fan-in cone',
    // gates table
    searchGates: 'Find a gate',
    searchPlaceholder: 'Name or address',
    changedOnly: 'Only outputs that change at this time',
    gatesShown: (n, total) => (n === total ? `${total} gates` : `${n} of ${total} gates`),
    gatesAria: 'Gates with their input and output values',
    colGate: 'Gate',
    colType: 'Type',
    colLevel: 'Level',
    colInputs: 'Inputs',
    colOutput: 'Output',
    poTag: 'PO',
    noGates: 'No gate matches.',
    // dialog from the circuit card
    modalTitle: (name) => `Schematic of ${name}`,
    modalHint:
      'The circuit’s structure. Run a simulation and open the Schematic tab to see the values at any time.',
  },

  diagnosticsPanel: {
    slotLabels: { circuit: 'Circuit', waveform: 'Input waveform', patterns: 'Test patterns' },
    title: (label, name) => `${label}: ${name}`,
    selectHint: 'Select an entry to open the editor at that line.',
    none: 'No parser or run diagnostics.',
    lastRun: 'Last run',
    log: 'Log',
    logHint: 'Parsing, runs and timings in this session.',
    nothing: 'Nothing yet.',
    line: (n) => `line ${n}`,
  },

  exports: {
    button: 'Export',
    aria: 'Export',
    tvHeader: 'True value',
    delayHeader: 'Gate delay',
    inputsHeader: 'Inputs',
    /** Each export: [button label, file type, tooltip]. */
    formats: {
      'tv-txt': ['Report', 'TXT', 'True-value report: every net for every vector.'],
      'tv-csv': ['Matrix', 'CSV', 'True-value matrix: nets × vectors, PIs and POs marked.'],
      'tv-json': ['Data', 'JSON', 'True-value results, machine-readable.'],
      'delay-txt': ['Report', 'TXT', 'Gate-delay report: trace, final state and settling.'],
      'delay-csv': ['Trace', 'CSV', 'Time trace: time, net, old and new value.'],
      'delay-json': ['Data', 'JSON', 'Gate-delay results with the trace and settings.'],
      'delay-vcd': ['Waves', 'VCD', 'Value Change Dump: opens in GTKWave or Surfer.'],
      'delay-svg': ['Image', 'SVG', 'Waveform image of the PIs and POs over the whole run.'],
      stimulus: ['Stimulus', 'VEC', 'The stimulus used, including a generated one.'],
      session: ['Session', 'JSON', 'Inputs and settings, to open again later.'],
      pack: [
        'Report pack',
        'ZIP',
        'Every export for every loaded stimulus, with the inputs and a README.',
      ],
    },
    packHint: 'Everything above, for every loaded stimulus.',
    failed: 'Export failed',
    packNeeds: 'The report pack needs a valid circuit and at least one valid stimulus.',
    packBuilding: 'Building the report pack…',
    packDone: 'Report pack downloaded',
    packFiles: (n) => count(n, 'file'),
    packFailed: 'Report pack failed',
  },

  pager: {
    range: (first, last, total, unit) => `${num(first)}–${num(last)} of ${num(total)} ${unit}`,
    previous: 'Previous page',
    next: 'Next page',
    page: 'Page',
    pageAria: (pages) => `Page (1 to ${num(pages)})`,
    of: (pages) => `/ ${num(pages)}`,
    rowsUnit: 'rows',
  },

  toasts: {
    finished: 'Simulation finished',
    finishedBody: (circuit, stimulus) => `${circuit} · ${stimulus}`,
    capped: 'The run stopped at a limit',
    cancelled: 'Simulation cancelled',
    failed: 'Simulation failed',
    workerStopped: 'The simulation worker stopped',
    workerRestarted: 'A new worker was started. Run again to see results.',
    workerRepeated: 'It keeps failing; reload the page.',
  },

  log: {
    circuitOk: (name, s) => `Circuit ${name}: ${s.pis} PI, ${s.pos} PO, ${count(s.gates, 'gate')}.`,
    circuitErrors: (name, n) => `Circuit ${name}: ${count(n, 'error')}.`,
    runStarted: (circuit, stimulus, mode) => `Run started: ${circuit} with ${stimulus} (${mode}).`,
    runFinished: (seconds, vectors, d) =>
      `Run finished in ${seconds} s: ${count(vectors, 'vector')}${
        d
          ? `, ${num(d.changes)} changes, ${num(d.stats.eventsProcessed)} events, ${
              d.status === 'capped'
                ? `stopped at t=${d.stoppedAt}`
                : `settled at t=${Math.max(0, d.settleTime)}`
            }`
          : ''
      }.`,
    runCancelled: 'Run cancelled.',
    runFailed: (msg) => `Run failed: ${msg}`,
    exported: (name) => `Exported ${name}.`,
    pack: (name, n) => `Report pack ${name}: ${count(n, 'file')}.`,
    workerStopped: (msg) => `The simulation worker stopped: ${msg}`,
  },

  shortcuts: {
    title: 'Keyboard shortcuts',
    rows: [
      [['mod', 'Enter'], 'Run the simulation'],
      [['Esc'], 'Cancel a running simulation'],
      [['mod', 'O'], 'Open a circuit file'],
      [['?'], 'Show this list'],
      [['mod', 'Enter'], 'Apply (in the source editor)'],
    ],
    commandTitle: 'Command',
    controlTitle: 'Control',
  },

  samples: {
    title: 'Samples',
    notFound: (file) => `No sample named ${file} in the course repository.`,
    intro: 'The benchmark circuits of the course repository',
    introEnd: ', shipped with GateWave.',
    introCopied: (date) => `, copied on ${date} and shipped with GateWave.`,
    search: 'Search',
    searchPlaceholder: 'file name',
    sortBy: 'Sort by',
    sorts: { name: 'Name', size: 'Size', gates: 'Gates', pis: 'Inputs' },
    statsFailed: (msg) => `Could not compute the statistics: ${msg}`,
    statsUnavailable: 'Statistics unavailable.',
    courseAria: 'Course benchmark circuits',
    noMatch: (q) => `No sample matches “${q}”.`,
    extrasTitle: 'Extra test circuits',
    extrasBody:
      'Bundled with GateWave, **not** from the course repository: they cover features the course files do not use.',
    card: {
      pi: 'PI',
      po: 'PO',
      gates: 'Gates',
      depth: 'Depth',
      critical: 'Crit.',
      typeLabel: (type) => (type === 'NOT' ? 'INV' : type),
      stemsBranches: (stems, branches) => `${stems} stems / ${branches} branches`,
      warnings: (n) => count(n, 'warning'),
      errorsHint: (n) => `${count(n, 'error')}: open it in the simulator to see the diagnostics.`,
      open: 'Open in simulator',
      openAria: (name) => `Open in simulator: ${name}`,
      preview: 'Preview',
      download: (name) => `Download ${name}`,
      github: 'GitHub',
    },
  },

  extras: {
    c17: [
      'c17 (ISCAS-85)',
      'Classic ISCAS-85 format: NAND gates and explicit "from" fanout branches.',
    ],
    full_adder: ['Full adder', 'One-bit full adder with XOR and XNOR gates.'],
    wide_gates: ['Wide gates', 'Gates with three and four inputs, and every supported gate type.'],
    broken: [
      'Broken file',
      'Deliberately broken: shows how GateWave reports problems with line numbers.',
    ],
  },

  batch: {
    title: 'Run all samples',
    description: (n) =>
      `Each circuit gets ${n} random vectors seeded by its name (spaced so every vector settles), true value and gate delay, and the check that the final state equals the true value of the last vector.`,
    csv: 'CSV',
    run: (n) => `Run all (${n})`,
    progressAria: 'Batch progress',
    aria: 'Batch results',
    columns: {
      circuit: 'Circuit',
      size: 'PI / PO / gates',
      events: 'Events',
      changes: 'Changes',
      settled: 'Settled at',
      check: 'Final = true value',
      time: 'Time',
      open: 'Open',
    },
    parseError: 'parse error',
    yes: '✓ yes',
    no: '✗ no',
    settledAt: (time) => `t=${time}`,
    failedCheck: (n) => `${count(n, 'circuit')} failed the consistency check`,
    allPassed: (n) => `All ${count(n, 'circuit')} passed`,
    failed: 'Batch run failed',
  },

  /**
   * The guided tour (src/tour/steps.js). Step texts use the help markup; {mod} is the platform
   * modifier key. A step's `task` is the hands-on part, checked live.
   */
  tour: {
    start: 'Take the tour',
    startHint: 'A hands-on walk through every page, about five minutes.',
    dialog: 'Guided tour',
    stepOf: (i, n) => `Step ${i} of ${n}`,
    back: 'Back',
    next: 'Next',
    skip: 'Skip',
    finish: 'Finish',
    begin: 'Start the tour',
    notNow: 'Not now',
    end: 'End tour',
    yourTurn: 'Your turn',
    doIt: 'Do it for me',
    done: 'Done',
    preparing: 'Getting this step ready…',
    prepareFailed: (msg) => `This step could not be prepared: ${msg}`,
    elsewhere: (page) => `This step is on the ${page} page.`,
    goThere: (page) => `Go to ${page}`,
    pages: { '/simulate': 'Simulator', '/samples': 'Samples', '/help': 'Help' },
    setAside:
      'Your current inputs and settings are set aside while the tour runs; you can restore them when it ends.',
    restore: 'Restore my work',
    restoreTitle: 'Restore what you had before the tour?',
    restoreBody: 'The tour loaded circuit t with the default settings.',
    restored: 'Your inputs and settings are back',
    chapters: {
      welcome: 'Welcome',
      inputs: 'Simulator · inputs',
      run: 'Simulator · run',
      results: 'Simulator · results',
      experiment: 'Experiment',
      samples: 'Samples',
      help: 'Help',
    },
    steps: {
      welcome: {
        title: 'Welcome to GateWave',
        body: 'This tour visits every page and lets you try each feature on the course circuit **t**: load it, simulate it, read the results, then change a gate delay and see what happens. Each step has a small task; do it yourself or press **Do it for me**.',
      },
      circuit: {
        title: 'Load a circuit',
        body: 'Every simulation starts from a circuit in the `.isc` format. Drop a file on this card, browse, paste text, give a URL, or pick one of the course samples.',
        task: 'Press **Load sample** and choose `t.isc`.',
      },
      overview: {
        title: 'The circuit at a glance',
        body: 'GateWave parsed and checked **t**: 5 primary inputs, 2 primary outputs and 8 gates. The critical delay is the slowest path from an input to an output with the current gate delays. **Schematic** draws the whole circuit, and you can mark any net as an extra primary output.',
      },
      stimulus: {
        title: 'Add a stimulus',
        body: 'A stimulus is a list of input vectors. An **input waveform** gives each vector the time it is applied; **test patterns** use the same format and run in true-value mode. Both can be loaded like a circuit, or generated.',
        task: 'In **Input waveform**, press **Generate…**, keep the preset **PDF example (circuit t)** and press **Generate**.',
      },
      run: {
        title: 'Run the simulation',
        body: '**True value** evaluates each vector with zero delay. **Gate delay** replays every event in time, with the delay of each gate type. **Both** runs the two and checks them against each other.',
        task: 'Keep **Both** and press **Run** (or [[{mod}+Enter]]).',
      },
      summary: {
        title: 'Read the summary',
        body: 'The gate-delay run settled at **t = 5 after 31 changes**, and its final state equals the true value of the last vector ✓. The card lists the final primary outputs (11 = 0, 13 = 0), the run statistics and a settle report for each vector.',
      },
      nets: {
        title: 'Net values',
        body: 'The true-value table: one row per vector, one column per net. Filter it by net kind, or transpose it.',
        task: 'Open the **Net values** tab.',
      },
      trace: {
        title: 'Time trace',
        body: 'Every value change of the gate-delay run in time order: which net changed, and from what to what. Filter by net or time, hide the fanout branches, or group the changes by time.',
        task: 'Open **Time trace** and switch on **POs only**: just the changes of outputs 11 and 13 remain.',
      },
      waves: {
        title: 'Waveforms',
        body: 'The same changes as a timing diagram. Drag to pan, [[{mod}]] + wheel to zoom, and add any net by name.',
        task: 'Open **Waveforms** and click inside the diagram to pin a cursor: the read-out below gives each net’s value at that time.',
      },
      schematic: {
        title: 'Schematic',
        body: 'The gates and their connections, with the value on every wire at a chosen time. Nets that change at that moment are highlighted; **Play** steps through every change.',
        task: 'Open **Schematic** and set the time to **3**.',
      },
      gate: {
        title: 'Inspect a gate',
        body: 'At t = 3, gate 8 has just switched to 1. Select a gate to see its type, the value on each input, its output, and the gates that read it.',
        task: 'Click a gate in the diagram, for example **8**.',
      },
      export: {
        title: 'Export the results',
        body: 'Download the results as text reports, CSV, JSON, a VCD file for waveform viewers or an SVG image, as well as the stimulus and the whole session. **Report pack** zips everything, for every loaded stimulus.',
        task: 'Open **Export** and look at the choices.',
      },
      settings: {
        title: 'Change a gate delay',
        body: 'Settings hold the delay of each gate type, the initial state and the run limits. Try making the AND gates slower.',
        task: 'Press **Settings**, set **AND** to **3**, then close the drawer.',
      },
      rerun: {
        title: 'Run it again',
        body: 'The results are now marked as stale: they were computed with the old delays. With AND = 3 the critical delay grows from 7 to 8, and the circuit settles at **t = 6** instead of 5.',
        task: 'Press **Re-run** in the banner, or **Run**.',
      },
      reset: {
        title: 'Back to the defaults',
        body: 'Changed delays stay saved in this browser, and results computed with non-default delays say so, on the page and in every export.',
        task: 'Open **Settings** and press **Reset to course defaults**.',
      },
      samples: {
        title: 'Samples',
        body: 'The seven benchmark circuits of the course ship with GateWave. Each card shows the size and gate types of a circuit; open it in the simulator, preview its source or download it. Further down, extra test circuits cover the ISCAS-85 format and every gate type.',
      },
      batch: {
        title: 'Run all samples',
        body: 'Simulates every course circuit with 32 random vectors in both modes, and checks that each run ends in the true value of its last vector.',
        task: 'Press **Run all**.',
      },
      help: {
        title: 'Help',
        body: 'The file formats, both simulation algorithms with a worked example, every setting and every diagnostic. Each topic has a link you can share. In the simulator, [[?]] lists the keyboard shortcuts.',
      },
      end: {
        title: 'That’s the tour',
        body: 'You loaded a circuit, simulated it, explored the results and changed a gate delay. You can take the tour again from Help at any time.',
      },
    },
  },

  help: {
    title: 'Help',
    subtitle: 'How GateWave reads circuits and stimuli, and how both simulators work.',
    topics: 'Help topics',
    sectionLink: 'Link to this section',
    tableCaption: (type) => `${type}: rows are input a, columns input b`,
    traceCaption: (a, b, changes, settle) =>
      `Times ${a} and ${b}: ${changes} changes, settled at t = ${settle}`,
    codeHead: ['Code', 'Severity', 'Meaning'],
    traceHead: ['Time', 'Changes (net: old → new)'],
    schematicAria:
      'Schematic of circuit t: inputs 1 to 5 on the left, gates 6 to 13 in columns by level, outputs 11 and 13 on the right, each wire labelled with its value.',
    schematicCaption:
      'Circuit t after the PDF example settles (inputs 01001 for 3 1 5 2 4): both outputs are 0. Junction dots mark the fanout stems 2, 3 and 8.',
    keysHead: ['Keys', 'Action'],
    /**
     * Sections: `title` and `blocks`. A block is a paragraph string, or { h }, { list }, { ol },
     * { code }, { table: { head, rows } }, { dl: [[term, text]] } or { widget } for computed
     * content. Placeholders {mod}, {version}, {commit} are filled in when rendered.
     */
    sections: [
      {
        id: 'quick-start',
        title: 'Quick start',
        blocks: [
          {
            ol: [
              'Open the [Simulator](#/simulate) and load a circuit: drop a `.isc` file, paste it, give a URL, or pick a course sample.',
              'Load or generate an input waveform (or test patterns). The PDF example for circuit t is one click away.',
              'Choose **True value**, **Gate delay** or **Both** and press Run ([[{mod}+Enter]]).',
              'Explore the Summary, Net values, Time trace, Waveforms and Schematic tabs, then export what you need.',
            ],
          },
          'Shortcut: [run circuit t with both course stimuli](#/simulate?sample=t&stimulus=pdf&patterns=pdf-spaced&mode=both&run=1). Everything runs in your browser; files never leave it.',
          'New here? **Take the tour** at the top of this page: it walks through every page with small hands-on tasks.',
        ],
      },
      {
        id: 'isc-format',
        title: 'The .isc circuit format',
        blocks: [
          'A node line is `<address> <name> <type> <counts…> [>sa0 >sa1]`. A gate’s fanin addresses are on the integer-only line(s) that follow it. Lines whose first non-blank character is `*` are comments; a header line `Circuit: name` names the circuit.',
          { widget: 'isc-example' },
          'Type keywords (any case): `inpt/input`, `inv/not`, `buff/buf`, `and`, `nand`, `or`, `nor`, `xor`, `xnor`, and in classic ISCAS-85 files `from` for an explicit fanout branch (`8 8fan from 3gat`). Gates may have any number of inputs; nodes may appear in any order.',
          { h: 'Quirks of the course files' },
          {
            list: [
              'CRLF line endings and no final newline: both are accepted.',
              'The fanout count column is unreliable (for example in t, nets 1, 4 and 5 say 0 but each feeds a gate). GateWave derives fanout from the fanin lists and reports the difference as warning ISC-W01.',
              'Header statistics can disagree with the connections (b1 claims 4 POs; the connections give 3). They are reported as ISC-W03 and otherwise ignored.',
              'The count columns are `fanin fanout` in the course files and `fanout fanin` in ISCAS-85; GateWave detects the order per file and never uses the counts to read fanins.',
              'Fault annotations (`>sa0 >sa1`) are kept for Phase 2 and ignored by the simulators.',
            ],
          },
          { h: 'Diagnostics' },
          { widget: 'diagnostics:ISC' },
        ],
      },
      {
        id: 'stimulus-format',
        title: 'Stimulus files (waveform and test patterns)',
        blocks: [
          'Both files share one format: a header listing the primary inputs, then one vector per line.',
          { code: 'Input: 3 1 5 2 4   time\n10110              0\n01001              1' },
          {
            list: [
              '`Input:` and `time` are optional. Identifiers are addresses (`3`) or names (`3gat`).',
              'The k-th value goes to the k-th identifier **of the header**, not to the k-th input of the circuit.',
              'A vector is a run of values (`10110`) or values separated by spaces (`1 0 1 1 0`). Values: 0, 1, U or X (unknown), Z (high impedance).',
              'Times are strictly increasing integers in gate-delay units; either every row has one or none does.',
              'Without times, gate-delay simulation applies row k at k · Δ with Δ = critical delay + 1, so each vector settles (adjustable in Settings).',
              'Inputs missing from the header stay U (warning). Lines starting with # or // are comments.',
            ],
          },
          { widget: 'diagnostics:STM' },
        ],
      },
      {
        id: 'logic',
        title: 'Logic values and truth tables',
        blocks: [
          { widget: 'values-intro' },
          {
            list: [
              'AND: any 0 gives 0; otherwise any U/Z gives U; otherwise 1. NAND is NOT(AND).',
              'OR: any 1 gives 1; otherwise any U/Z gives U; otherwise 0. NOR is NOT(OR).',
              'XOR: any U/Z gives U; otherwise the parity of the 1s. XNOR is NOT(XOR).',
              'NOT and BUF map U and Z to U.',
            ],
          },
          { widget: 'truth-tables' },
        ],
      },
      {
        id: 'delays',
        title: 'Gate delays',
        blocks: [
          'Default delays (course table), editable in Settings; exports record non-default values.',
          { widget: 'delays' },
          'The critical delay is the longest input-to-output path with these delays (7 for t: 4 → 7 → 8 → 10 → 11 = 1 + 2 + 2 + 2).',
        ],
      },
      {
        id: 'true-value',
        title: 'True-value algorithm',
        blocks: [
          'Each vector is evaluated on its own with zero delay. Gates are put in topological order once (Kahn’s algorithm; levels from the inputs), then for every row:',
          {
            code: 'every net ← U\napply the row’s values to the PIs (and copy them to their branches)\nfor each gate g in topological order:\n    out(g) ← eval(type(g), its input pins)\n    copy out(g) to the branches of out(g)\nreport every net and the PO vector',
          },
          'Cost: rows × (nets + pins). Very large results are recomputed on demand instead of being stored.',
        ],
      },
      {
        id: 'event-driven',
        title: 'Event-driven gate-delay algorithm',
        blocks: [
          'A change is an event `(time, seq, net, value)` in a binary min-heap ordered by time, then by the insertion counter `seq` (deterministic ties). Each stimulus row becomes PI events at its time. Then, per time step:',
          {
            code: 'pop every event at time t\nphase 1: apply all of them (record each real change, copy to branches),\n         collecting the gates that read a changed net\nphase 2: evaluate each collected gate once on the new values and\n         schedule its output at t + delay(gate)',
          },
          {
            list: [
              '**Transport delay**: a scheduled event is never cancelled, so pulses shorter than a gate delay still propagate.',
              '**Simultaneous changes**: every change at time t is applied before any gate is evaluated, so the result does not depend on event order.',
              'Events that cannot change a net are skipped; this never changes the trace.',
              'A vector **did not settle** when changes it caused are still pending when the next vector arrives.',
            ],
          },
          { h: 'Worked example: circuit t' },
          'With the PDF times (0 and 1) the first vector never settles; the outputs go from U straight to 0.',
          { widget: 'trace:0,1' },
          'Spaced at 0 and 10, the first vector settles at t = 7 (the critical delay) and the second at t = 14. At t = 11 nets 6 and 7, both inputs of OR gate 8, switch together; two-phase handling gives no event on net 8 (an event-by-event simulator could show a zero-width glitch there).',
          { widget: 'trace:0,10' },
        ],
      },
      {
        id: 'branches',
        title: 'Fanout branch naming',
        blocks: [
          'A net that drives two or more gate pins is a **stem**; each pin gets its own branch net named `<stem>_<k>`. Gates are scanned in file order and each gate’s pins left to right; every pin fed by a stem takes the stem’s next k. In t: 2_1 → gate 10, 2_2 → 12, 3_1 → 6, 3_2 → 9, 8_1 → 10, 8_2 → 13.',
          'Branches are zero-delay wires that always equal their stem; they follow their stem in every report and can be hidden in the trace. ISCAS-85 `from` branches are renamed the same way and keep their address and name as aliases (search finds either).',
        ],
      },
      {
        id: 'schematic',
        title: 'Schematic view',
        blocks: [
          'The **Schematic** results tab draws the circuit as gates and wires: primary inputs on the left, each gate in the column of its level, primary outputs on the right. Every wire takes the colour of the value it carries (1 is also thicker, U dashed, Z dotted), and every gate input and output is labelled with its value.',
          { widget: 'schematic-t' },
          {
            list: [
              '**Gate delay**: choose a time with the slider or the time field, step to the previous or next time at which something changes, or press Play. Nets that change at the shown time are highlighted.',
              '**True value**: step through the vectors.',
              'Click a gate, wire or terminal to see its inputs, output and connections. The **Gates table** lists the same values for every gate and works for circuits of any size.',
              'Drag to pan; Ctrl/⌘ + wheel, pinch or [[+]] [[−]] zoom; [[0]] fits. Circuits with more than 400 gates are drawn one fan-in cone at a time (choose an output under **Show**). **SVG** saves the drawing with its values.',
            ],
          },
          'Before any run, the **Schematic** button on the circuit card shows the structure alone. In the Waveforms tab, pin the cursor and choose **Show the circuit at this time** to open the schematic at that time.',
        ],
      },
      {
        id: 'import-export',
        title: 'Import and export formats',
        blocks: [
          'Import by upload, drag-and-drop (several files at once go to the right slots), paste, URL, a course sample or a session file (`*.gatewave.json`).',
          {
            table: {
              head: ['Export', 'Format', 'Content'],
              rows: [
                ['True-value report', '.txt', 'every net for every vector'],
                ['True-value matrix', '.csv', 'nets × vectors, PI and PO marked'],
                ['Time trace', '.txt / .csv', 'time, net, old value, new value'],
                [
                  'Waveform',
                  '.vcd',
                  'Value Change Dump (U as x, Z as z); opens in GTKWave or Surfer',
                ],
                ['Waveform image', '.svg / .png', 'the current waveform view'],
                ['Full results', '.json', 'machine-readable results with the settings used'],
                ['Session', '.gatewave.json', 'inputs and settings'],
                [
                  'Report pack',
                  '.zip',
                  'all of the above for every loaded stimulus, plus a README',
                ],
              ],
            },
          },
          'File names follow `<circuit>_<stimulus>_<mode>_<YYYYMMDD-HHmm>.<ext>`. The same inputs and settings give byte-identical files. The command-line tool (`npm run sim`) writes the same report pack.',
        ],
      },
      {
        id: 'settings',
        title: 'Settings',
        blocks: [
          {
            list: [
              'Delay table (whole numbers ≥ 1), with Reset to course defaults.',
              'Automatic spacing Δ for rows without times (default: critical delay + 1).',
              'Initial state: every net U (default), or the steady state of the first vector.',
              'Include branches in the trace; event and trace-row limits (a run that hits one stops with partial results).',
              'Rows per page and theme. Settings are kept in this browser; Clear all local data removes everything.',
            ],
          },
        ],
      },
      {
        id: 'shortcuts',
        title: 'Keyboard shortcuts',
        blocks: [
          {
            table: {
              head: ['Keys', 'Action'],
              rows: [
                ['[[{mod}+Enter]]', 'Run'],
                ['[[Esc]]', 'Cancel a running simulation'],
                ['[[{mod}+O]]', 'Open a circuit file'],
                ['[[?]]', 'Show the shortcuts'],
                ['[[+ − 0 ← →]]', 'Zoom, fit and pan the focused waveform'],
                ['[[+ − 0 ← → ↑ ↓]]', 'Zoom, fit and pan the focused schematic'],
              ],
            },
          },
        ],
      },
      {
        id: 'faq',
        title: 'Troubleshooting and FAQ',
        blocks: [
          {
            dl: [
              [
                'Why are there warnings for the course files?',
                'Their fanout columns and header statistics disagree with the connections. The warnings are informational.',
              ],
              [
                'The first vector of the PDF example “did not settle”.',
                'Its inputs change again at t = 1, before the circuit settles (critical delay 7). Space the vectors further apart.',
              ],
              [
                'Opening index.html from a folder shows nothing.',
                'Browsers block module scripts and workers on file://. Run `npm run preview`, use the CLI, or use the single-file build.',
              ],
              [
                'Copy buttons are missing.',
                'The clipboard needs HTTPS or localhost; on http://<ip> download the file instead.',
              ],
            ],
          },
        ],
      },
      {
        id: 'about',
        title: 'About and credits',
        blocks: [
          'GateWave {version} (commit `{commit}`) — {course} {phase}, {instructor}, {semester}. Author: {author}.',
          'Benchmark circuits: [course repository]({courseRepo}) (MCNC .isc format). Built with React, HeroUI, Vite and Web Workers. Source: [{repoLabel}]({repo}).',
        ],
      },
    ],
    valuesIntro:
      'Four values: {v0} {v1} {vu} (unknown) {vz} (high impedance). Every net starts at U. At a gate input Z reads as U, as in Verilog gate primitives and IEEE 1164; gates never output Z.',
    delaysTable: {
      head: ['Gate', 'Delay'],
      rows: [
        ['NOT / INV', 'NOT'],
        ['BUF, AND, NAND, OR, NOR', 'AND'],
        ['XOR, XNOR', 'XOR'],
        ['PI, fanout branch (wire)', null],
      ],
    },
  },

  /** Diagnostic titles and hints by code (the engine supplies the specific message). */
  diagnostics: {
    'ISC-E01': [
      'Unknown gate type',
      'Known types: inpt/input, inv/not, buff/buf, and, nand, or, nor, xor, xnor, from.',
    ],
    'ISC-E02': [
      'Undefined reference',
      'Every fanin address (and every "from" stem) must be defined somewhere in the file.',
    ],
    'ISC-E03': ['Duplicate address', 'Each node line needs a unique address in the first column.'],
    'ISC-E04': [
      'Bad gate fanin',
      'A gate needs at least one fanin; NOT and BUF need exactly one. Fanins go on the integer-only line(s) after the gate.',
    ],
    'ISC-E05': [
      'Combinational loop',
      'GateWave simulates combinational circuits only; break the cycle listed in the message.',
    ],
    'ISC-E06': [
      'Empty circuit',
      'The file needs node lines and at least one primary input (inpt).',
    ],
    'ISC-E07': [
      'Malformed line',
      'A node line is "<address> <name> <type> <counts…> [>sa0 >sa1]"; fanins are integer-only lines after a gate.',
    ],
    'ISC-W01': [
      'Fanout column differs',
      'GateWave derives fanout from the fanin lists; the count column is ignored.',
    ],
    'ISC-W02': [
      'Fanin count differs',
      'GateWave uses the fanin list that follows the gate; the count column is ignored.',
    ],
    'ISC-W03': [
      'Header statistic differs',
      'Header comments are informational; GateWave uses the connections.',
    ],
    'ISC-W04': [
      'Unused primary input',
      'A PI that feeds nothing has zero fanout, so it is also reported as a primary output.',
    ],
    'ISC-W05': [
      'Unused fanout branch',
      'A "from" branch that feeds no gate is treated as a primary output tap.',
    ],
    'STM-E01': [
      'Unknown identifier',
      'Header identifiers must be primary inputs, written as an address (3) or a name (3gat).',
    ],
    'STM-E02': ['Duplicate identifier', 'Each primary input may appear only once in the header.'],
    'STM-E03': [
      'Vector length mismatch',
      'Each row needs exactly one value per header identifier, then an optional time.',
    ],
    'STM-E04': ['Invalid value', 'Values are 0, 1, U (or X) and Z.'],
    'STM-E05': [
      'Time not increasing',
      'Row times must be strictly increasing non-negative integers.',
    ],
    'STM-E06': ['Mixed timed and untimed rows', 'Either every row has a time or none does.'],
    'STM-E07': [
      'Missing header',
      'The first line lists the primary inputs, e.g. "Input: 3 1 5 2 4 time".',
    ],
    'STM-E08': [
      'Invalid time',
      'A time is a non-negative integer in gate-delay units (below 2^31).',
    ],
    'STM-E09': ['No vectors', 'Add at least one row of input values after the header.'],
    'STM-W01': [
      'Primary input not in header',
      'Inputs missing from the header are held at U for the whole run.',
    ],
    'STM-W02': [
      'No time column',
      'Gate-delay simulation spaces the rows automatically (critical delay + 1, adjustable in Settings).',
    ],
    'RUN-E01': ['Invalid delay', 'Gate delays are whole numbers of at least 1.'],
    'RUN-E02': ['Time overflow', 'Stimulus times plus the critical delay must stay below 2^31.'],
    'RUN-W01': [
      'Event limit reached',
      'The run stopped early; results are partial. Raise the limit in Settings.',
    ],
    'RUN-W02': [
      'Trace limit reached',
      'The run stopped early; results are partial. Raise the limit or hide branches in Settings.',
    ],
    'RUN-W03': [
      'Net matrix computed on demand',
      'The full nets × vectors matrix is too large to keep; rows are recomputed when viewed.',
    ],
    'RUN-W04': [
      'Unknown PO override',
      'A net marked as primary output does not exist in this circuit and was ignored.',
    ],
  },
  severity: { error: 'error', warning: 'warning', info: 'info' },
};
