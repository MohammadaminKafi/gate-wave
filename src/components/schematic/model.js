/** Helpers for the schematic views (pure, no React). */
import { SCHEMATIC_LIMITS } from '../../engine/schematic/layout.js';

export const MIN_ZOOM = 0.05;
export const MAX_ZOOM = 4;
/** Below this zoom the names and pin values are hidden (they would be unreadable). */
export const FAR_ZOOM = 0.45;

const clampZoom = (k) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, k));

/** View transform (screen = k · drawing + (x, y)) that fits a w × h drawing into a bw × bh box. */
export function fitView(w, h, bw, bh, pad = 12) {
  const k = clampZoom(Math.min((bw - 2 * pad) / w, (bh - 2 * pad) / h, 1.25));
  return { k, x: (bw - w * k) / 2, y: Math.max(pad, (bh - h * k) / 2) };
}

/** The view zoomed by `factor` around the screen point (px, py). */
export function zoomAt(view, factor, px, py) {
  const k = clampZoom(view.k * factor);
  const f = k / view.k;
  return { k, x: px - (px - view.x) * f, y: py - (py - view.y) * f };
}

/** Number of gates in a net table. */
export function gateCountOf(table) {
  let n = 0;
  for (let i = 0; i < table.kind.length; i++) if (table.kind[i] === 1) n++;
  return n;
}

/** Input nets of gate g, in pin order. */
export function gateInputs(table, g) {
  const out = [];
  for (let i = table.faninStart[g]; i < table.faninStart[g + 1]; i++) out.push(table.faninNet[i]);
  return out;
}

/** For every root net, the gate pins it drives as [gate, pin] pairs. */
export function readersOf(table) {
  const N = table.names.length;
  const lists = Array.from({ length: N }, () => []);
  for (let g = 0; g < N; g++) {
    if (table.kind[g] !== 1) continue;
    for (let i = table.faninStart[g], p = 0; i < table.faninStart[g + 1]; i++, p++)
      lists[table.stemOf[table.faninNet[i]]].push([g, p]);
  }
  return lists;
}

/** Gates ordered by level, then by display order. */
export function gatesByLevel(table) {
  const out = [];
  for (let n = 0; n < table.names.length; n++) if (table.kind[n] === 1) out.push(n);
  return out.sort((a, b) => table.level[a] - table.level[b] || a - b);
}

/** The net whose name or alias equals the query (case-insensitive), or -1. */
export function findNet(table, query) {
  const q = query.trim().toLowerCase();
  if (!q) return -1;
  const i = table.names.findIndex((n) => n.toLowerCase() === q);
  return i >= 0 ? i : table.aliases.findIndex((a) => a.some((x) => x.toLowerCase() === q));
}

/** What to draw first: the whole circuit, or the first output's fan-in cone when it is too big. */
export function initialFocus(table, poNets) {
  return gateCountOf(table) > SCHEMATIC_LIMITS.maxGates && poNets.length ? poNets[0] : -1;
}
