// @ts-check
/**
 * Circuit model (spec §6.2): nets in display order, fanout branches, CSR connectivity,
 * topological order, levels and statistics.
 *
 * Net index = display order: PIs and gates by ascending address, each stem followed directly by
 * its branches `<address>_<k>`. A gate is identified by the index of its output net.
 */
import { DEFAULT_DELAYS, GATE_TYPE_NAMES, T_BRANCH, T_PI, TYPE_CODE, TYPE_NAMES } from './logic.js';

export const KIND_PI = 0;
export const KIND_GATE = 1;
export const KIND_BRANCH = 2;
export const KIND_NAMES = ['PI', 'GATE', 'BRANCH'];

/**
 * @typedef {import('./iscParser.js').RawNode} RawNode
 * @typedef {import('./diagnostics.js').DiagnosticCollector} DiagnosticCollector
 */

/**
 * Builds the circuit model from validated raw nodes. Adds ISC-E05 (loop) and the W-codes.
 * @param {{ nodes: RawNode[], byAddress: Map<number, RawNode>, fromRoot: Map<RawNode, RawNode>,
 *           name: string, fileName: string, header: Record<string, {value:number, line:number}> }} input
 * @param {DiagnosticCollector} dc
 */
export function buildCircuit({ nodes, byAddress, fromRoot, name, fileName, header }, dc) {
  const roots = nodes.filter((n) => n.type !== 'FROM');
  const gates = roots.filter((n) => n.type !== 'PI');
  const froms = nodes.filter((n) => n.type === 'FROM');

  // ---- pins in scan order (gates in file order, pins left to right) -----------------------
  /** @type {Map<RawNode, number>} */
  const pinCount = new Map(roots.map((r) => [r, 0]));
  /** @type {{ gate: RawNode, root: RawNode, via: RawNode|null }[]} */
  const pins = [];
  const usedFrom = new Set();
  for (const g of gates) {
    for (const a of g.fanin) {
      const node = /** @type {RawNode} */ (byAddress.get(a));
      const via = node.type === 'FROM' ? node : null;
      const root = via ? /** @type {RawNode} */ (fromRoot.get(via)) : node;
      pins.push({ gate: g, root, via });
      pinCount.set(root, /** @type {number} */ (pinCount.get(root)) + 1);
      if (via) usedFrom.add(via);
    }
  }
  /** Unused `from` branches act as PO taps (ISC-W05). */
  /** @type {Map<RawNode, RawNode[]>} */
  const taps = new Map();
  for (const f of froms) {
    if (usedFrom.has(f)) continue;
    const root = /** @type {RawNode} */ (fromRoot.get(f));
    if (!taps.has(root)) taps.set(root, []);
    /** @type {RawNode[]} */ (taps.get(root)).push(f);
    dc.add(
      'ISC-W05',
      f.line,
      `Branch ${f.address} (${f.name}) of ${root.address} feeds no gate; it is treated as a primary output.`,
    );
  }
  /** @param {RawNode} r */
  const fanoutOf = (r) => /** @type {number} */ (pinCount.get(r)) + (taps.get(r)?.length ?? 0);

  // ---- net indices -------------------------------------------------------------------------
  const sortedRoots = [...roots].sort((a, b) => a.address - b.address);
  /** @type {Map<RawNode, number>} */
  const rootNet = new Map();
  let N = 0;
  for (const r of sortedRoots) {
    rootNet.set(r, N);
    N += 1 + (fanoutOf(r) >= 2 ? fanoutOf(r) : 0);
  }

  const kind = new Uint8Array(N);
  const type = new Uint8Array(N);
  const address = new Int32Array(N);
  const stemOf = new Int32Array(N);
  const branchCount = new Int32Array(N);
  const branchK = new Int32Array(N);
  const line = new Int32Array(N);
  const faults = new Uint8Array(N);
  const fanoutCount = new Int32Array(N);
  /** @type {string[]} */
  const names = new Array(N);
  /** @type {string[][]} */
  const aliases = Array.from({ length: N }, () => []);
  /** @type {Map<string, number>} */
  const addressToNet = new Map();
  /** @type {Map<string, number>} */
  const nameToNet = new Map();
  /** @param {string} key @param {number} net */
  const addName = (key, net) => {
    const k = key.toLowerCase();
    if (!nameToNet.has(k)) nameToNet.set(k, net);
  };

  for (const r of sortedRoots) {
    const n = /** @type {number} */ (rootNet.get(r));
    const fo = fanoutOf(r);
    kind[n] = r.type === 'PI' ? KIND_PI : KIND_GATE;
    type[n] = TYPE_CODE[/** @type {string} */ (r.type)];
    address[n] = r.address;
    stemOf[n] = n;
    line[n] = r.line;
    faults[n] = r.faults;
    fanoutCount[n] = fo;
    names[n] = String(r.address);
    aliases[n].push(r.name);
    addressToNet.set(String(r.address), n);
    addName(r.name, n);
    if (fo >= 2) {
      branchCount[n] = fo;
      for (let k = 1; k <= fo; k++) {
        const b = n + k;
        kind[b] = KIND_BRANCH;
        type[b] = T_BRANCH;
        address[b] = r.address;
        stemOf[b] = n;
        branchK[b] = k;
        fanoutCount[b] = 1;
        names[b] = `${r.address}_${k}`;
        addName(names[b], b);
      }
    }
  }

  // ---- pin → net (branch numbering, spec §6.2) ------------------------------------------
  /** @type {Map<RawNode, number>} */
  const nextK = new Map();
  /** @param {RawNode} from @param {number} net */
  const aliasFrom = (from, net) => {
    if (!aliases[net].includes(String(from.address)))
      aliases[net].push(String(from.address), from.name);
    if (!addressToNet.has(String(from.address))) addressToNet.set(String(from.address), net);
    addName(from.name, net);
    faults[net] |= from.faults;
    if (kind[net] === KIND_BRANCH && !line[net]) line[net] = from.line;
  };
  const pinNet = new Int32Array(pins.length);
  pins.forEach((p, i) => {
    const r = /** @type {number} */ (rootNet.get(p.root));
    if (fanoutOf(p.root) >= 2) {
      const k = (nextK.get(p.root) ?? 0) + 1;
      nextK.set(p.root, k);
      pinNet[i] = r + k;
      if (!p.via) line[r + k] = p.gate.line;
    } else {
      pinNet[i] = r;
    }
    if (p.via) aliasFrom(p.via, pinNet[i]);
  });
  for (const [root, list] of taps) {
    const r = /** @type {number} */ (rootNet.get(root));
    list.forEach((f, i) => {
      const net = fanoutOf(root) >= 2 ? r + /** @type {number} */ (pinCount.get(root)) + 1 + i : r;
      aliasFrom(f, net);
    });
  }

  // ---- CSR fanin (gate net → pin nets) and fanout (net → reading gates) ----------------------
  const faninStart = new Int32Array(N + 1);
  const faninNet = new Int32Array(pins.length);
  {
    /** @type {Map<RawNode, number[]>} */
    const byGate = new Map();
    pins.forEach((p, i) => {
      if (!byGate.has(p.gate)) byGate.set(p.gate, []);
      /** @type {number[]} */ (byGate.get(p.gate)).push(pinNet[i]);
    });
    // Fill in display order using a net → raw node lookup.
    /** @type {(RawNode|null)[]} */
    const rawOfNet = new Array(N).fill(null);
    for (const r of sortedRoots) rawOfNet[/** @type {number} */ (rootNet.get(r))] = r;
    let pos = 0;
    for (let n = 0; n < N; n++) {
      faninStart[n] = pos;
      const raw = rawOfNet[n];
      if (raw && kind[n] === KIND_GATE) {
        for (const net of /** @type {number[]} */ (byGate.get(raw) ?? [])) faninNet[pos++] = net;
      }
    }
    faninStart[N] = pos;
  }
  const fanoutStart = new Int32Array(N + 1);
  const fanoutGate = new Int32Array(pins.length);
  for (let i = 0; i < faninNet.length; i++) fanoutStart[faninNet[i] + 1]++;
  for (let n = 0; n < N; n++) fanoutStart[n + 1] += fanoutStart[n];
  {
    const fill = fanoutStart.slice(0, N);
    for (let g = 0; g < N; g++) {
      for (let i = faninStart[g]; i < faninStart[g + 1]; i++) fanoutGate[fill[faninNet[i]]++] = g;
    }
  }

  // ---- topological order (Kahn) and levels -------------------------------------------------
  const gateNets = [];
  const piNets = [];
  for (let n = 0; n < N; n++) {
    if (kind[n] === KIND_GATE) gateNets.push(n);
    else if (kind[n] === KIND_PI) piNets.push(n);
  }
  const indeg = new Int32Array(N);
  for (const g of gateNets) {
    for (let i = faninStart[g]; i < faninStart[g + 1]; i++) {
      if (kind[stemOf[faninNet[i]]] === KIND_GATE) indeg[g]++;
    }
  }
  const topo = new Int32Array(gateNets.length);
  let head = 0;
  let tail = 0;
  for (const g of gateNets) if (indeg[g] === 0) topo[tail++] = g;
  while (head < tail) {
    const g = topo[head++];
    for (let m = g; m <= g + branchCount[g]; m++) {
      for (let j = fanoutStart[m]; j < fanoutStart[m + 1]; j++) {
        const h = fanoutGate[j];
        if (--indeg[h] === 0) topo[tail++] = h;
      }
    }
  }
  if (tail < gateNets.length) {
    const cycle = findCycle(gateNets, indeg, { faninStart, faninNet, stemOf, kind });
    const lineOf = (/** @type {number} */ n) => line[n];
    dc.add(
      'ISC-E05',
      lineOf(cycle[0]),
      `Combinational loop through nets ${cycle.map((n) => names[n]).join(' → ')} → ${names[cycle[0]]}.`,
      { cycle: cycle.map((n) => names[n]) },
    );
    return null;
  }

  const level = new Int32Array(N);
  for (let i = 0; i < topo.length; i++) {
    const g = topo[i];
    let lv = 0;
    for (let j = faninStart[g]; j < faninStart[g + 1]; j++) {
      const l = level[stemOf[faninNet[j]]];
      if (l > lv) lv = l;
    }
    level[g] = lv + 1;
  }
  for (let n = 0; n < N; n++) if (kind[n] === KIND_BRANCH) level[n] = level[stemOf[n]];

  // ---- primary outputs ----------------------------------------------------------------------
  const isPO = new Uint8Array(N);
  for (const r of sortedRoots) {
    const n = /** @type {number} */ (rootNet.get(r));
    const pc = /** @type {number} */ (pinCount.get(r));
    const tc = taps.get(r)?.length ?? 0;
    if (pc + tc === 0 || (pc === 0 && tc === 1)) isPO[n] = 1;
    if (pc + tc >= 2) for (let i = 0; i < tc; i++) isPO[n + pc + 1 + i] = 1;
    if (r.type === 'PI' && pc === 0) {
      dc.add(
        'ISC-W04',
        r.line,
        `Primary input ${r.address} feeds no gate; it is also reported as a primary output.`,
      );
    }
  }
  const poNets = [];
  for (let n = 0; n < N; n++) if (isPO[n]) poNets.push(n);

  // ---- statistics ---------------------------------------------------------------------------
  /** @type {Record<string, number>} */
  const gateTypes = {};
  for (const t of GATE_TYPE_NAMES) {
    const c = gateNets.filter((g) => TYPE_NAMES[type[g]] === t).length;
    if (c) gateTypes[t] = c;
  }
  let maxFanin = 0;
  for (const g of gateNets) maxFanin = Math.max(maxFanin, faninStart[g + 1] - faninStart[g]);
  let maxFanout = 0;
  let totalFanout = 0;
  let stems = 0;
  let branches = 0;
  for (const r of sortedRoots) {
    const fo = fanoutOf(r);
    totalFanout += fo;
    maxFanout = Math.max(maxFanout, fo);
    if (fo >= 2) {
      stems++;
      branches += fo;
    }
  }
  const depth = gateNets.reduce((d, g) => Math.max(d, level[g]), 0);
  const pinTotal = faninNet.length;
  const stats = {
    pis: piNets.length,
    pos: poNets.length,
    gates: gateNets.length,
    gateTypes,
    stems,
    branches,
    nets: N,
    pins: pinTotal,
    maxFanin,
    avgFanin: gateNets.length ? pinTotal / gateNets.length : 0,
    maxFanout,
    avgFanout: sortedRoots.length ? totalFanout / sortedRoots.length : 0,
    depth,
    criticalDelay: 0,
    nodeLines: nodes.length,
    interior: gateNets.filter((g) => !isPO[g]).length,
    fromLines: nodes.length - sortedRoots.length,
  };

  // ---- count columns (W01/W02): the column order is decided once per file -----------------
  let scoreCourse = 0;
  let scoreIscas = 0;
  for (const g of gates) {
    if (g.counts.length < 2) continue;
    if (g.counts[0] === g.fanin.length) scoreCourse++;
    if (g.counts[1] === g.fanin.length) scoreIscas++;
  }
  const hasFrom = nodes.length !== sortedRoots.length;
  const order =
    scoreCourse > scoreIscas
      ? 'course'
      : scoreIscas > scoreCourse
        ? 'iscas'
        : hasFrom
          ? 'iscas'
          : 'course';
  const faninCol = order === 'course' ? 0 : 1;
  const fanoutCol = 1 - faninCol;
  for (const r of roots) {
    if (r.type !== 'PI' && r.counts.length > faninCol && r.counts[faninCol] !== r.fanin.length) {
      dc.add(
        'ISC-W02',
        r.line,
        `Fanin column of ${r.address} says ${r.counts[faninCol]}, its fanin list has ${r.fanin.length}.`,
      );
    }
    if (r.counts.length > fanoutCol && r.counts[fanoutCol] !== fanoutOf(r)) {
      dc.add(
        'ISC-W01',
        r.line,
        `Fanout column of ${r.address} says ${r.counts[fanoutCol]}, the connections give ${fanoutOf(r)}.`,
        { net: String(r.address), written: r.counts[fanoutCol], derived: fanoutOf(r) },
      );
    }
  }

  // ---- header statistics (W03) --------------------------------------------------------------
  const derivedHeader = {
    lines: stats.nodeLines,
    pi: stats.pis,
    po: stats.pos,
    interior: stats.interior,
    stems: stats.stems,
    branches: stats.branches,
    maxFanin: stats.maxFanin,
    maxFanout: stats.maxFanout,
  };
  const labels = {
    lines: 'total number of lines',
    pi: 'primary inputs',
    po: 'primary outputs',
    interior: 'interior gate outputs',
    stems: 'fanout stems',
    branches: 'fanout branches',
    maxFanin: 'max fanin',
    maxFanout: 'max fanout',
  };
  for (const [key, derived] of Object.entries(derivedHeader)) {
    const h = header[key];
    if (h && h.value !== derived) {
      dc.add(
        'ISC-W03',
        h.line,
        `Header says ${/** @type {Record<string,string>} */ (labels)[key]} = ${h.value}; the connections give ${derived}.`,
        { field: key, written: h.value, derived },
      );
    }
  }

  const circuit = {
    name,
    fileName,
    dialect: hasFrom || order === 'iscas' ? 'iscas85' : 'course',
    countOrder: order === 'course' ? 'fanin-fanout' : 'fanout-fanin',
    netCount: N,
    kind,
    type,
    address,
    stemOf,
    branchCount,
    branchK,
    level,
    line,
    faults,
    fanoutCount,
    names,
    aliases,
    faninStart,
    faninNet,
    fanoutStart,
    fanoutGate,
    topo,
    piNets: Int32Array.from(piNets),
    gateNets: Int32Array.from(gateNets),
    poNets: Int32Array.from(poNets),
    isPO,
    addressToNet,
    nameToNet,
    stats,
    header: Object.fromEntries(Object.entries(header).map(([k, v]) => [k, v.value])),
  };
  stats.criticalDelay = computeTiming(circuit, DEFAULT_DELAYS).criticalDelay;
  return circuit;
}

/**
 * Walks back through unprocessed gates until one repeats.
 * @param {number[]} gateNets @param {Int32Array} indeg
 * @param {{ faninStart: Int32Array, faninNet: Int32Array, stemOf: Int32Array, kind: Uint8Array }} c
 */
function findCycle(gateNets, indeg, c) {
  const start = /** @type {number} */ (gateNets.find((g) => indeg[g] > 0));
  /** @type {Map<number, number>} */
  const seenAt = new Map();
  const path = [];
  let g = start;
  while (!seenAt.has(g)) {
    seenAt.set(g, path.length);
    path.push(g);
    let next = -1;
    for (let i = c.faninStart[g]; i < c.faninStart[g + 1]; i++) {
      const src = c.stemOf[c.faninNet[i]];
      if (c.kind[src] === KIND_GATE && indeg[src] > 0) {
        next = src;
        break;
      }
    }
    if (next < 0) break;
    g = next;
  }
  // The path walks against signal flow; report the cycle in signal-flow order.
  return path.slice(/** @type {number} */ (seenAt.get(g))).reverse();
}

/**
 * @typedef {ReturnType<typeof buildCircuit> & {}} Circuit
 */

/**
 * Per-gate delays and arrival times for a delay table.
 * @param {Circuit} circuit
 * @param {Record<string, number>} delays
 */
export function computeTiming(circuit, delays) {
  const N = circuit.netCount;
  const delayByNet = new Int32Array(N);
  const arrival = new Int32Array(N);
  for (const g of circuit.gateNets) delayByNet[g] = delays[TYPE_NAMES[circuit.type[g]]];
  let critical = 0;
  for (const g of circuit.topo) {
    let a = 0;
    for (let i = circuit.faninStart[g]; i < circuit.faninStart[g + 1]; i++) {
      const x = arrival[circuit.stemOf[circuit.faninNet[i]]];
      if (x > a) a = x;
    }
    arrival[g] = a + delayByNet[g];
    if (arrival[g] > critical) critical = arrival[g];
  }
  for (let n = 0; n < N; n++)
    if (circuit.kind[n] === KIND_BRANCH) arrival[n] = arrival[circuit.stemOf[n]];
  return { delayByNet, arrival, criticalDelay: critical };
}

/**
 * Resolves an identifier (address, display name, original name or alias) to a net index.
 * All-digit tokens are tried as an address first (spec: the address wins over a name).
 * @param {Circuit} circuit @param {string|number} id
 * @returns {number} net index or -1
 */
export function resolveNet(circuit, id) {
  const s = String(id).trim();
  if (/^\d+$/.test(s)) {
    const n = circuit.addressToNet.get(String(Number(s)));
    if (n !== undefined) return n;
  }
  return circuit.nameToNet.get(s.toLowerCase()) ?? -1;
}

/** "1 gate", "2 gates". @param {number} n @param {string} one @param {string} [many] */
export const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** One-line description, e.g. "5 PI, 2 PO, 8 gates, 3 stems / 6 branches". @param {Circuit} c */
export function describeCircuit(c) {
  const s = c.stats;
  return `${s.pis} PI, ${s.pos} PO, ${plural(s.gates, 'gate')}, ${plural(s.stems, 'stem')} / ${plural(s.branches, 'branch', 'branches')}`;
}

/** Gate type name of a net ('PI', 'AND', …, 'BRANCH'). @param {Circuit} c @param {number} n */
export const netTypeName = (c, n) => TYPE_NAMES[c.type[n]];

/** @param {Circuit} c @param {number} n */
export const isGateNet = (c, n) => c.type[n] !== T_PI && c.type[n] !== T_BRANCH;
