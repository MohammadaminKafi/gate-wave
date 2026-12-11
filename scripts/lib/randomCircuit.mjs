// Random acyclic circuits and stimuli as .isc / stimulus text (course dialect).
// Shared by the property tests, the benchmark and scripts/gen-circuit.mjs.
import { mulberry32 } from '../../src/engine/generators.js';

const TYPES = ['NOT', 'BUF', 'AND', 'NAND', 'OR', 'NOR', 'XOR', 'XNOR'];
const KEYWORD = {
  NOT: 'inv',
  BUF: 'buff',
  AND: 'and',
  NAND: 'nand',
  OR: 'or',
  NOR: 'nor',
  XOR: 'xor',
  XNOR: 'xnor',
};

/**
 * @param {{ seed: number, pis?: number, gates?: number, maxFanin?: number, window?: number,
 *           shuffle?: boolean, name?: string, types?: string[] }} o
 *   window: a gate only reads the last `window` nodes (keeps big circuits deep and narrow)
 * @returns {{ text: string, pis: string[] }}
 */
export function randomCircuitText({
  seed,
  pis = 4,
  gates = 12,
  maxFanin = 4,
  window = Infinity,
  shuffle = true,
  name = 'random',
  types = TYPES,
}) {
  const rnd = mulberry32(seed);
  const total = pis + gates;
  // Distinct addresses in random order, so display order differs from creation order.
  const addrs = Array.from({ length: total }, (_, i) => i + 1);
  if (shuffle) {
    for (let i = total - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      [addrs[i], addrs[j]] = [addrs[j], addrs[i]];
    }
  }
  const nodes = [];
  for (let i = 0; i < pis; i++) nodes.push({ addr: addrs[i], type: 'PI', fanin: [] });
  for (let g = 0; g < gates; g++) {
    const type = types[Math.floor(rnd() * types.length)];
    const k = type === 'NOT' || type === 'BUF' ? 1 : 1 + Math.floor(rnd() * maxFanin);
    const avail = pis + g;
    const lo = Number.isFinite(window) ? Math.max(0, avail - window) : 0;
    const fanin = [];
    for (let j = 0; j < k; j++) {
      // Mostly recent nodes, sometimes a primary input: deep but well-connected circuits.
      const src = rnd() < 0.15 ? Math.floor(rnd() * pis) : lo + Math.floor(rnd() * (avail - lo));
      fanin.push(nodes[src].addr);
    }
    nodes.push({ addr: addrs[pis + g], type, fanin });
  }
  const order = nodes.map((_, i) => i);
  if (shuffle) {
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
  }
  const lines = [`*  Circuit: ${name}`, `*  random acyclic circuit, seed ${seed}`];
  for (const i of order) {
    const n = nodes[i];
    if (n.type === 'PI') {
      lines.push(`${n.addr} ${n.addr}gat inpt 1 0`);
      continue;
    }
    lines.push(`${n.addr} ${n.addr}gat ${KEYWORD[n.type]} ${n.fanin.length} 0`);
    for (let j = 0; j < n.fanin.length; j += 8) lines.push(` ${n.fanin.slice(j, j + 8).join(' ')}`);
  }
  return { text: `${lines.join('\n')}\n`, pis: nodes.slice(0, pis).map((n) => String(n.addr)) };
}

/**
 * @param {number} seed @param {string[]} pis
 * @param {{ rows?: number, timed?: boolean, uz?: number, maxGap?: number, dropPis?: boolean, permute?: boolean }} o
 */
export function randomStimulusText(
  seed,
  pis,
  { rows = 6, timed = true, uz = 0.1, maxGap = 6, dropPis = false, permute = true } = {},
) {
  const rnd = mulberry32(seed);
  let ids = [...pis];
  if (permute) {
    for (let i = ids.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      [ids[i], ids[j]] = [ids[j], ids[i]];
    }
  }
  if (dropPis && ids.length > 1 && rnd() < 0.5) ids = ids.slice(0, ids.length - 1);
  const lines = [`Input: ${ids.join(' ')}${timed ? ' time' : ''}`];
  let t = Math.floor(rnd() * 3);
  for (let r = 0; r < rows; r++) {
    let v = '';
    for (let k = 0; k < ids.length; k++) {
      const x = rnd();
      v += x < uz / 2 ? 'U' : x < uz ? 'Z' : rnd() < 0.5 ? '0' : '1';
    }
    lines.push(timed ? `${v} ${t}` : v);
    t += 1 + Math.floor(rnd() * maxGap);
  }
  return `${lines.join('\n')}\n`;
}
