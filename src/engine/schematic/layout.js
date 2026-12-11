// @ts-check
/**
 * Schematic layout: places a circuit's gates in columns by logic level and routes every net with
 * horizontal and vertical wire segments, like a hand-drawn schematic. Pure and deterministic.
 *
 * It is a layered ("Sugiyama") layout:
 * 1. Columns. Inputs go in column 0, each gate in the column of its level, outputs in the last
 *    column. A net that skips columns gets a pass-through point in every column it crosses, so
 *    no wire is drawn through a gate.
 * 2. Order within each column: barycentre sweeps; the order with the fewest crossings is kept.
 * 3. Heights: every pin is pulled level with the pins it connects to (weighted least squares that
 *    keeps the order and the spacing, solved one column at a time by isotonic regression).
 * 4. Routing between two columns: a net that changes height gets a vertical track. Tracks are
 *    ordered so that two nets never run along the same line (when the order cannot satisfy every
 *    net, one of them takes a dogleg), and nets that do not overlap share a track.
 *
 * Large circuits: the whole circuit is laid out up to `maxGates` gates; beyond that, the caller
 * asks for the fan-in cone of one net (`focus`), which is cut after as many levels as fit.
 */
import { KIND_PI } from '../circuit.js';
import { TYPE_NAMES } from '../logic.js';
import { gateSize, leadEnd, pinOffset } from './symbols.js';

export const SCHEMATIC_LIMITS = Object.freeze({ maxGates: 400, maxPassThroughs: 12000 });

/** Spacing in drawing units (one unit is one CSS pixel at 100 % zoom). */
export const SPACING = Object.freeze({
  termWidth: 24,
  termHeight: 16,
  /** Vertical gap between two gates or terminals in a column. */
  nodeGap: 18,
  /** Vertical gap next to a pass-through wire. */
  laneGap: 10,
  /** Room above a gate for its name. */
  labelSpace: 12,
  /** Distance between two vertical tracks. */
  track: 8,
  /** Shortest horizontal wire on either side of the tracks. */
  stub: 12,
  minChannel: 40,
  margin: 16,
  /** Estimated width of one label character (11 px monospace). */
  charWidth: 6.7,
  /** Two different nets closer than this would look joined. */
  near: 8,
  /** Gap between two nets sharing a track. */
  trackGap: 14,
});

const IN = 0; // input terminal: a PI, or a net cut off in a cone view
const GATE = 1;
const OUT = 2; // output terminal: a PO, or the net a cone view is built around
const PASS = 3; // pass-through point of a net that skips columns

/**
 * @typedef {import('../circuit.js').Circuit} Circuit
 * @typedef {{ net: number, type: string, x: number, y: number, w: number, h: number,
 *   pins: { net: number, x: number, y: number }[], out: { x: number, y: number } }} LaidGate
 * @typedef {{ net: number, x: number, y: number, cut: boolean }} LaidInput
 * @typedef {{ net: number, x: number, y: number, po: boolean }} LaidOutput
 * @typedef {{ root: number, seg: number[], dots: number[] }} LaidWire
 *   seg: x1 y1 x2 y2 per segment; dots: x y per junction
 * @typedef {{ tooLarge: false, width: number, height: number, focus: number,
 *   gates: LaidGate[], inputs: LaidInput[], outputs: LaidOutput[], wires: LaidWire[],
 *   columns: number, crossings: number, passThroughs: number, gateCount: number,
 *   coneGates: number, truncated: boolean }} SchematicLayout
 * @typedef {{ tooLarge: true, gateCount: number, maxGates: number }} SchematicTooLarge
 */

/**
 * @param {Circuit} circuit
 * @param {{ focus?: number, maxGates?: number, poNets?: ArrayLike<number> }} [options]
 *   focus: draw the fan-in cone of this net only (default -1: the whole circuit);
 *   poNets: nets drawn as outputs (default: the circuit's POs; a run passes its own list)
 * @returns {SchematicLayout|SchematicTooLarge}
 */
export function layoutSchematic(circuit, options = {}) {
  const c = circuit;
  const N = c.netCount;
  const S = SPACING;
  const maxGates = Math.max(1, options.maxGates ?? SCHEMATIC_LIMITS.maxGates);
  const focus = options.focus ?? -1;
  const poNets = Array.from(options.poNets ?? c.poNets);
  const poSet = new Set(poNets);

  // ---- 1. gates, columns and terminals -----------------------------------------------------
  /** @type {number[]} */
  let gates;
  let coneGates = c.gateNets.length;
  if (focus < 0) {
    if (c.gateNets.length > maxGates)
      return { tooLarge: true, gateCount: c.gateNets.length, maxGates };
    gates = Array.from(c.topo);
  } else {
    if (!(focus < N)) throw new RangeError(`There is no net ${focus}.`);
    const cone = faninCone(c, focus, maxGates);
    gates = cone.gates;
    coneGates = cone.total;
  }
  const drawn = new Uint8Array(N);
  for (const g of gates) drawn[g] = 1;

  const column = new Int32Array(N);
  let lastGateColumn = 0;
  for (const g of gates) {
    let k = 0;
    for (let i = c.faninStart[g]; i < c.faninStart[g + 1]; i++) {
      const r = c.stemOf[c.faninNet[i]];
      if (drawn[r] && column[r] > k) k = column[r];
    }
    column[g] = k + 1;
    if (k + 1 > lastGateColumn) lastGateColumn = k + 1;
  }

  /** @type {number[]} */
  const inputs = [];
  const isInput = new Uint8Array(N);
  /** @param {number} r */
  const addInput = (r) => {
    if (isInput[r]) return;
    isInput[r] = 1;
    column[r] = 0;
    inputs.push(r);
  };
  if (focus < 0) for (const p of c.piNets) addInput(p);
  for (const g of gates) {
    for (let i = c.faninStart[g]; i < c.faninStart[g + 1]; i++) {
      const r = c.stemOf[c.faninNet[i]];
      if (!drawn[r]) addInput(r);
    }
  }
  if (focus >= 0 && !drawn[c.stemOf[focus]]) addInput(c.stemOf[focus]);
  inputs.sort((a, b) => a - b);

  const outColumn = lastGateColumn + 1;
  const outputs =
    focus < 0 ? poNets.filter((p) => drawn[c.stemOf[p]] || isInput[c.stemOf[p]]) : [focus];

  // ---- nodes and edges between neighbouring columns -----------------------------------------
  /** @type {number[]} */ const kind = [];
  /** @type {number[]} */ const net = [];
  /** @type {number[]} */ const col = [];
  /** @type {number[]} */ const width = [];
  /** @type {number[]} */ const height = [];
  /** @type {number[]} */ const pins = [];
  /** @param {number} k @param {number} n @param {number} cl @param {number} w @param {number} h @param {number} p */
  const addNode = (k, n, cl, w, h, p) => {
    kind.push(k);
    net.push(n);
    col.push(cl);
    width.push(w);
    height.push(h);
    pins.push(p);
    return kind.length - 1;
  };
  const source = new Int32Array(N).fill(-1);
  for (const r of inputs) source[r] = addNode(IN, r, 0, S.termWidth, S.termHeight, 0);
  for (const g of gates) {
    const fanin = c.faninStart[g + 1] - c.faninStart[g];
    const { w, h } = gateSize(c.type[g], fanin);
    source[g] = addNode(GATE, g, column[g], w, h, fanin);
  }
  const outNode = outputs.map((p) => addNode(OUT, p, outColumn, S.termWidth, S.termHeight, 1));

  /** @type {Map<number, { node: number, pin: number }[]>} */
  const sinks = new Map();
  /** @param {number} r @param {number} node @param {number} pin */
  const addSink = (r, node, pin) => {
    let list = sinks.get(r);
    if (!list) sinks.set(r, (list = []));
    list.push({ node, pin });
  };
  for (const g of gates) {
    for (let i = c.faninStart[g], p = 0; i < c.faninStart[g + 1]; i++, p++)
      addSink(c.stemOf[c.faninNet[i]], source[g], p);
  }
  outputs.forEach((p, i) => addSink(c.stemOf[p], outNode[i], 0));

  /** @type {number[]} */ const eFrom = [];
  /** @type {number[]} */ const eTo = [];
  /** @type {number[]} */ const ePin = [];
  let passThroughs = 0;
  for (const r of [...inputs, ...gates]) {
    const list = sinks.get(r);
    if (!list) continue;
    const a = column[r];
    let b = a + 1;
    for (const s of list) b = Math.max(b, col[s.node]);
    const chain = [source[r]];
    for (let k = a + 1; k < b; k++) {
      const v = addNode(PASS, r, k, 0, 0, 1);
      eFrom.push(chain[chain.length - 1]);
      eTo.push(v);
      ePin.push(0);
      chain.push(v);
      passThroughs++;
    }
    for (const s of list) {
      eFrom.push(chain[col[s.node] - 1 - a]);
      eTo.push(s.node);
      ePin.push(s.pin);
    }
  }
  if (focus < 0 && passThroughs > SCHEMATIC_LIMITS.maxPassThroughs)
    return { tooLarge: true, gateCount: c.gateNets.length, maxGates };

  const V = kind.length;
  const C = outColumn + 1;
  /** @type {number[][]} */
  const columns = Array.from({ length: C }, () => []);
  for (let v = 0; v < V; v++) columns[col[v]].push(v);
  /** @type {number[][]} */ const inEdges = Array.from({ length: V }, () => []);
  /** @type {number[][]} */ const outEdges = Array.from({ length: V }, () => []);
  /** @type {number[][]} */ const channelEdges = Array.from({ length: C - 1 }, () => []);
  for (let e = 0; e < eFrom.length; e++) {
    outEdges[eFrom[e]].push(e);
    inEdges[eTo[e]].push(e);
    channelEdges[col[eFrom[e]]].push(e);
  }

  // ---- 2. order within columns --------------------------------------------------------------
  const pos = new Float64Array(V);
  const placeIndex = () => columns.forEach((list) => list.forEach((v, i) => (pos[v] = i)));
  placeIndex();
  /** Where along a node a connection sits, as a fraction of its slot. */
  const frac = (/** @type {number} */ v, /** @type {number} */ pin) =>
    pins[v] > 1 ? (pin + 0.5) / pins[v] : 0.5;
  const bary = new Float64Array(V);
  /** @param {number} k @param {boolean} fromLeft */
  const reorder = (k, fromLeft) => {
    const list = columns[k];
    for (const v of list) {
      let s = 0;
      let n = 0;
      if (fromLeft) {
        for (const e of inEdges[v]) {
          s += pos[eFrom[e]] + 0.5;
          n++;
        }
      } else {
        for (const e of outEdges[v]) {
          s += pos[eTo[e]] + frac(eTo[e], ePin[e]);
          n++;
        }
      }
      bary[v] = n ? s / n : pos[v] + 0.5;
    }
    list.sort((x, y) => bary[x] - bary[y] || pos[x] - pos[y]);
    list.forEach((v, i) => (pos[v] = i));
  };
  const crossings = () => {
    let total = 0;
    for (const list of channelEdges) {
      if (list.length < 2) continue;
      const pairs = list.map((e) => [pos[eFrom[e]], pos[eTo[e]] + frac(eTo[e], ePin[e])]);
      pairs.sort((p, q) => p[0] - q[0] || p[1] - q[1]);
      total += countInversions(pairs.map((p) => p[1]));
    }
    return total;
  };
  for (let k = 1; k < C; k++) reorder(k, true);
  let best = crossings();
  let bestOrder = columns.map((list) => list.slice());
  for (let it = 0, stale = 0; it < 24 && stale < 4 && best > 0; it++) {
    if (it % 2 === 0) for (let k = C - 2; k >= 0; k--) reorder(k, false);
    else for (let k = 1; k < C; k++) reorder(k, true);
    const x = crossings();
    if (x < best) {
      best = x;
      bestOrder = columns.map((list) => list.slice());
      stale = 0;
    } else stale++;
  }
  bestOrder.forEach((list, k) => (columns[k] = list));
  placeIndex();

  // ---- 3. heights -------------------------------------------------------------------------------
  const yc = new Float64Array(V); // centre of each node
  /** Height of a gate's input pin relative to its centre. */
  const pinDy = (/** @type {number} */ v, /** @type {number} */ pin) =>
    kind[v] === GATE ? pinOffset(height[v], pins[v], pin) - height[v] / 2 : 0;
  /** Smallest distance between the centres of a node and the next one below it. */
  const gap = (/** @type {number} */ a, /** @type {number} */ b) =>
    height[a] / 2 +
    height[b] / 2 +
    (kind[a] === PASS || kind[b] === PASS ? S.laneGap : S.nodeGap) +
    (kind[b] === GATE ? S.labelSpace : 0);
  for (const list of columns) {
    let y = 0;
    list.forEach((v, i) => {
      y = i === 0 ? height[v] / 2 + (kind[v] === GATE ? S.labelSpace : 0) : y + gap(list[i - 1], v);
      yc[v] = y;
    });
  }
  /** @param {number} k @param {boolean} fromLeft */
  const align = (k, fromLeft) => {
    const list = columns[k];
    const m = list.length;
    if (!m) return;
    const target = new Float64Array(m);
    const weight = new Float64Array(m);
    list.forEach((v, i) => {
      let s = 0;
      let n = 0;
      if (fromLeft) {
        for (const e of inEdges[v]) {
          s += yc[eFrom[e]] - pinDy(v, ePin[e]);
          n++;
        }
      } else {
        for (const e of outEdges[v]) {
          s += yc[eTo[e]] + pinDy(eTo[e], ePin[e]);
          n++;
        }
      }
      if (n) {
        target[i] = s / n;
        weight[i] = n * (kind[v] === PASS ? 4 : 1);
      } else {
        target[i] = yc[v];
        weight[i] = 0.05;
      }
    });
    const offset = new Float64Array(m);
    for (let i = 1; i < m; i++) offset[i] = offset[i - 1] + gap(list[i - 1], list[i]);
    const z = isotonic(
      Array.from(target, (t, i) => t - offset[i]),
      weight,
    );
    list.forEach((v, i) => (yc[v] = z[i] + offset[i]));
  };
  for (let round = 0; round < 10; round++) {
    for (let k = 1; k < C; k++) align(k, true);
    for (let k = C - 2; k >= 0; k--) align(k, false);
  }
  for (let k = 1; k < C; k++) align(k, true);
  for (let v = 0; v < V; v++) yc[v] = Math.round(yc[v]);

  /** Height of the connection point of an edge's target. */
  const yIn = (/** @type {number} */ v, /** @type {number} */ pin) => yc[v] + pinDy(v, pin);

  // ---- 4. routing between columns -------------------------------------------------------------
  const plans = channelEdges.map((list) => {
    /** @type {Map<number, number[]>} */
    const bySource = new Map();
    for (const e of list) {
      let l = bySource.get(eFrom[e]);
      if (!l) bySource.set(eFrom[e], (l = []));
      l.push(e);
    }
    /** @type {ChannelNet[]} */
    const items = [...bySource].map(([u, es]) => {
      const yl = yc[u];
      const yr = es.map((e) => yIn(eTo[e], ePin[e]));
      return {
        root: net[u],
        yl,
        yr,
        lo: Math.min(yl, ...yr),
        hi: Math.max(yl, ...yr),
        straight: yr.length === 1 && yr[0] === yl,
        track: -1,
        dog: null,
      };
    });
    return routeChannel(items, S);
  });

  // ---- coordinates ----------------------------------------------------------------------------
  let minY = Infinity;
  let maxY = -Infinity;
  for (let v = 0; v < V; v++) {
    minY = Math.min(minY, yc[v] - height[v] / 2 - (kind[v] === GATE ? S.labelSpace : 0));
    maxY = Math.max(maxY, yc[v] + height[v] / 2);
  }
  for (const p of plans) {
    for (const it of p.items) {
      if (it.dog) {
        minY = Math.min(minY, it.dog.y);
        maxY = Math.max(maxY, it.dog.y);
      }
    }
  }
  const dy = S.margin - minY;
  const colWidth = columns.map((list) => list.reduce((w, v) => Math.max(w, width[v]), 0));
  const chanWidth = plans.map((p) =>
    Math.max(S.minChannel, 2 * S.stub + Math.max(0, p.tracks - 1) * S.track),
  );
  const labelChars = (/** @type {number[]} */ list) =>
    list.reduce((n, x) => Math.max(n, c.names[x].length), 0);
  const X = new Float64Array(C);
  X[0] = Math.round(S.margin + labelChars(inputs) * S.charWidth + 6);
  for (let k = 1; k < C; k++) X[k] = X[k - 1] + colWidth[k - 1] + chanWidth[k - 1];
  const totalWidth = Math.round(
    X[C - 1] + colWidth[C - 1] + 6 + labelChars(outputs) * S.charWidth + S.margin,
  );
  const totalHeight = Math.round(maxY + dy + S.margin);

  // ---- geometry -------------------------------------------------------------------------------
  /** @type {Map<number, LaidWire>} */
  const wires = new Map();
  /** @param {number} r */
  const wire = (r) => {
    let w = wires.get(r);
    if (!w) wires.set(r, (w = { root: r, seg: [], dots: [] }));
    return w;
  };
  /** @param {number} r @param {number} x1 @param {number} y1 @param {number} x2 @param {number} y2 */
  const line = (r, x1, y1, x2, y2) => {
    if (x1 !== x2 || y1 !== y2) wire(r).seg.push(x1, y1 + dy, x2, y2 + dy);
  };
  /** Junction dots where three or more wire pieces of a net meet on a track. */
  const dots = (/** @type {number} */ r, /** @type {number} */ x, /** @type {number[]} */ ends) => {
    const lo = Math.min(...ends);
    const hi = Math.max(...ends);
    /** @type {Map<number, number>} */
    const count = new Map();
    for (const y of ends) count.set(y, (count.get(y) ?? 0) + 1);
    for (const [y, n] of count) {
      if (n + (y > lo ? 1 : 0) + (y < hi ? 1 : 0) >= 3) wire(r).dots.push(x, y + dy);
    }
  };

  for (let v = 0; v < V; v++) {
    const k = col[v];
    const x = X[k];
    if (kind[v] === GATE) {
      const g = net[v];
      const top = yc[v] - height[v] / 2;
      for (let p = 0; p < pins[v]; p++) {
        const y = yIn(v, p);
        const r = c.stemOf[c.faninNet[c.faninStart[g] + p]];
        line(r, x, y, x + leadEnd(c.type[g], height[v], y - top), y);
      }
      line(g, x + gateSize(c.type[g], pins[v]).outX, yc[v], x + colWidth[k], yc[v]);
    } else if (kind[v] === PASS) {
      line(net[v], x, yc[v], x + colWidth[k], yc[v]);
    } else if (kind[v] === IN) {
      line(net[v], x + width[v], yc[v], x + colWidth[k], yc[v]);
    }
  }
  plans.forEach((plan, k) => {
    const x0 = X[k] + colWidth[k];
    const x1 = X[k + 1];
    const used = 2 * S.stub + Math.max(0, plan.tracks - 1) * S.track;
    const trackX = (/** @type {number} */ t) =>
      Math.round(x0 + (x1 - x0 - used) / 2 + S.stub + t * S.track);
    for (const it of plan.items) {
      const r = it.root;
      if (it.straight) {
        line(r, x0, it.yl, x1, it.yl);
      } else if (it.dog) {
        const xa = trackX(it.dog.left);
        const xb = trackX(it.dog.right);
        const yj = it.dog.y;
        line(r, x0, it.yl, xa, it.yl);
        line(r, xa, it.yl, xa, yj);
        line(r, xa, yj, xb, yj);
        line(r, xb, Math.min(yj, ...it.yr), xb, Math.max(yj, ...it.yr));
        for (const y of it.yr) line(r, xb, y, x1, y);
        dots(r, xb, [yj, ...it.yr]);
      } else {
        const x = trackX(it.track);
        line(r, x0, it.yl, x, it.yl);
        line(r, x, it.lo, x, it.hi);
        for (const y of it.yr) line(r, x, y, x1, y);
        dots(r, x, [it.yl, ...it.yr]);
      }
    }
  });

  return {
    tooLarge: false,
    width: totalWidth,
    height: totalHeight,
    focus,
    gates: gates.map((g) => {
      const v = source[g];
      const x = X[col[v]];
      return {
        net: g,
        type: TYPE_NAMES[c.type[g]],
        x,
        y: yc[v] - height[v] / 2 + dy,
        w: width[v],
        h: height[v],
        pins: Array.from({ length: pins[v] }, (_, p) => ({
          net: c.faninNet[c.faninStart[g] + p],
          x,
          y: yIn(v, p) + dy,
        })),
        out: { x: x + width[v], y: yc[v] + dy },
      };
    }),
    inputs: inputs.map((r) => ({
      net: r,
      x: X[0],
      y: yc[source[r]] + dy,
      cut: c.kind[r] !== KIND_PI,
    })),
    outputs: outputs.map((p, i) => ({
      net: p,
      x: X[outColumn],
      y: yc[outNode[i]] + dy,
      po: poSet.has(p),
    })),
    wires: [...wires.values()].sort((a, b) => a.root - b.root),
    columns: C,
    crossings: best,
    passThroughs,
    gateCount: c.gateNets.length,
    coneGates,
    truncated: gates.length < coneGates,
  };
}

/**
 * Gates of the fan-in cone of `focus`, nearest first, keeping whole levels while they fit.
 * @param {Circuit} c @param {number} focus @param {number} maxGates
 */
function faninCone(c, focus, maxGates) {
  const root = c.stemOf[focus];
  const seen = new Uint8Array(c.netCount);
  /** @type {number[][]} */
  const levels = [];
  let frontier = c.kind[root] === KIND_PI ? [] : [root];
  for (const g of frontier) seen[g] = 1;
  while (frontier.length) {
    levels.push(frontier);
    /** @type {number[]} */
    const next = [];
    for (const g of frontier) {
      for (let i = c.faninStart[g]; i < c.faninStart[g + 1]; i++) {
        const r = c.stemOf[c.faninNet[i]];
        if (c.kind[r] !== KIND_PI && !seen[r]) {
          seen[r] = 1;
          next.push(r);
        }
      }
    }
    frontier = next;
  }
  const keep = new Uint8Array(c.netCount);
  let count = 0;
  for (const level of levels) {
    if (count > 0 && count + level.length > maxGates) break;
    for (const g of level) keep[g] = 1;
    count += level.length;
  }
  return {
    gates: Array.from(c.topo).filter((g) => keep[g]),
    total: levels.reduce((n, l) => n + l.length, 0),
  };
}

/**
 * @typedef {{ root: number, yl: number, yr: number[], lo: number, hi: number,
 *   straight: boolean, track: number, dog: { left: number, right: number, y: number }|null }} ChannelNet
 */

/**
 * Assigns vertical tracks in one channel. Net A must lie left of net B when A's source is level
 * with one of B's targets: otherwise A's wire into the channel and B's wire out of it would run
 * along the same line. When those rules form a cycle, one net of the cycle takes a dogleg: in on
 * the leftmost track, across at a free height, out on the rightmost track.
 * @param {ChannelNet[]} items @param {typeof SPACING} S
 */
function routeChannel(items, S) {
  const routed = items.filter((it) => !it.straight);
  const n = routed.length;
  /** @type {Set<number>[]} */
  const succ = routed.map(() => new Set());
  /** @type {[number, number][]} */
  const ends = [];
  routed.forEach((it, i) => it.yr.forEach((y) => ends.push([y, i])));
  ends.sort((a, b) => a[0] - b[0]);
  routed.forEach((it, i) => {
    let lo = 0;
    let hi = ends.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (ends[mid][0] <= it.yl - S.near) lo = mid + 1;
      else hi = mid;
    }
    for (let j = lo; j < ends.length && ends[j][0] < it.yl + S.near; j++)
      if (ends[j][1] !== i) succ[i].add(ends[j][1]);
  });
  /** @type {number[][]} */
  const pred = routed.map(() => []);
  succ.forEach((set, i) => set.forEach((j) => pred[j].push(i)));

  const dog = breakCycles(n, succ, pred, (i) => routed[i].root);

  // Track order: a topological order of the rules; among free choices, nets heading down go
  // left of nets heading up, and within each group the order that avoids crossings.
  const key = (/** @type {number} */ i) => {
    const it = routed[i];
    const mean = it.yr.reduce((a, b) => a + b, 0) / it.yr.length;
    return mean >= it.yl ? -it.yl - 1e6 : it.yl;
  };
  const indeg = new Int32Array(n);
  for (let i = 0; i < n; i++) if (!dog[i]) for (const j of succ[i]) if (!dog[j]) indeg[j]++;
  /** @type {number[]} */
  const ready = [];
  for (let i = 0; i < n; i++) if (!dog[i] && indeg[i] === 0) ready.push(i);
  /** @type {number[]} */
  const order = [];
  while (ready.length) {
    ready.sort((a, b) => key(a) - key(b) || routed[a].root - routed[b].root);
    const i = /** @type {number} */ (ready.shift());
    order.push(i);
    for (const j of succ[i]) if (!dog[j] && --indeg[j] === 0) ready.push(j);
  }

  /** @type {[number, number][][]} */
  const tracks = [];
  const trackOf = new Int32Array(n).fill(-1);
  for (const i of order) {
    const it = routed[i];
    let t = 0;
    for (const p of pred[i]) if (!dog[p]) t = Math.max(t, trackOf[p] + 1);
    while (
      t < tracks.length &&
      tracks[t].some(([a, b]) => a <= it.hi + S.trackGap && it.lo <= b + S.trackGap)
    )
      t++;
    if (t === tracks.length) tracks.push([]);
    tracks[t].push([it.lo, it.hi]);
    trackOf[i] = t;
  }

  const doglegs = routed.map((_, i) => i).filter((i) => dog[i]);
  const D = doglegs.length;
  const T = tracks.length;
  order.forEach((i) => (routed[i].track = D + trackOf[i]));
  if (D) {
    const blocked = [];
    for (const it of items) blocked.push(it.yl, ...it.yr);
    blocked.sort((a, b) => a - b);
    doglegs.forEach((i, d) => {
      const it = routed[i];
      const target = (it.yl + it.yr.reduce((a, b) => a + b, 0) / it.yr.length) / 2;
      const y = freeHeight(blocked, target, S.near);
      blocked.push(y);
      blocked.sort((a, b) => a - b);
      it.dog = { left: d, right: D + T + d, y };
    });
  }
  return { items, tracks: D + T + D };
}

/**
 * Marks nets to take a dogleg until the "left of" rules have no cycle: peel off nets that start
 * or end a chain of rules; what is left lies on a cycle, and the net there with the most rules
 * takes a dogleg.
 * @param {number} n @param {Set<number>[]} succ @param {number[][]} pred
 * @param {(i: number) => number} tieBreak
 */
function breakCycles(n, succ, pred, tieBreak) {
  const dog = new Uint8Array(n);
  for (;;) {
    const alive = new Uint8Array(n);
    const indeg = new Int32Array(n);
    const outdeg = new Int32Array(n);
    for (let i = 0; i < n; i++) alive[i] = dog[i] ? 0 : 1;
    for (let i = 0; i < n; i++) {
      if (!alive[i]) continue;
      for (const j of succ[i]) {
        if (alive[j]) {
          outdeg[i]++;
          indeg[j]++;
        }
      }
    }
    const stack = [];
    for (let i = 0; i < n; i++) if (alive[i] && (indeg[i] === 0 || outdeg[i] === 0)) stack.push(i);
    while (stack.length) {
      const i = /** @type {number} */ (stack.pop());
      if (!alive[i]) continue;
      alive[i] = 0;
      for (const j of succ[i]) if (alive[j] && --indeg[j] === 0) stack.push(j);
      for (const j of pred[i]) if (alive[j] && --outdeg[j] === 0) stack.push(j);
    }
    let pick = -1;
    let most = -1;
    for (let i = 0; i < n; i++) {
      if (!alive[i]) continue;
      const d = indeg[i] + outdeg[i];
      if (d > most || (d === most && tieBreak(i) < tieBreak(pick))) {
        most = d;
        pick = i;
      }
    }
    if (pick < 0) return dog;
    dog[pick] = 1;
  }
}

/**
 * The height nearest `target` that keeps `clearance` from every blocked height.
 * @param {number[]} blocked sorted ascending @param {number} target @param {number} clearance
 */
function freeHeight(blocked, target, clearance) {
  let best = target;
  let bestDist = Infinity;
  const consider = (/** @type {number} */ a, /** @type {number} */ b) => {
    const lo = a + clearance;
    const hi = b - clearance;
    if (lo > hi) return;
    const y = Math.min(hi, Math.max(lo, target));
    if (Math.abs(y - target) < bestDist) {
      bestDist = Math.abs(y - target);
      best = y;
    }
  };
  if (!blocked.length) return Math.round(target);
  consider(-Infinity, blocked[0]);
  for (let i = 0; i + 1 < blocked.length; i++) consider(blocked[i], blocked[i + 1]);
  consider(blocked[blocked.length - 1], Infinity);
  return Math.round(best);
}

/**
 * Least-squares non-decreasing fit (pool adjacent violators).
 * @param {ArrayLike<number>} values @param {ArrayLike<number>} weights
 */
function isotonic(values, weights) {
  const n = values.length;
  const val = new Float64Array(n);
  const wt = new Float64Array(n);
  const len = new Int32Array(n);
  let b = 0;
  for (let i = 0; i < n; i++) {
    let v = values[i];
    let w = weights[i];
    let l = 1;
    while (b > 0 && val[b - 1] > v) {
      b--;
      v = (val[b] * wt[b] + v * w) / (wt[b] + w);
      w += wt[b];
      l += len[b];
    }
    val[b] = v;
    wt[b] = w;
    len[b] = l;
    b++;
  }
  const out = new Float64Array(n);
  for (let i = 0, k = 0; k < b; k++) for (let j = 0; j < len[k]; j++) out[i++] = val[k];
  return out;
}

/** Number of pairs i < j with a[i] > a[j] (bottom-up merge sort). @param {ArrayLike<number>} a */
export function countInversions(a) {
  let arr = Float64Array.from(a);
  let tmp = new Float64Array(arr.length);
  let inversions = 0;
  for (let size = 1; size < arr.length; size *= 2) {
    for (let lo = 0; lo < arr.length; lo += 2 * size) {
      const mid = Math.min(lo + size, arr.length);
      const hi = Math.min(lo + 2 * size, arr.length);
      let i = lo;
      let j = mid;
      let k = lo;
      while (i < mid && j < hi) {
        if (arr[i] <= arr[j]) tmp[k++] = arr[i++];
        else {
          tmp[k++] = arr[j++];
          inversions += mid - i;
        }
      }
      while (i < mid) tmp[k++] = arr[i++];
      while (j < hi) tmp[k++] = arr[j++];
    }
    [arr, tmp] = [tmp, arr];
  }
  return inversions;
}
