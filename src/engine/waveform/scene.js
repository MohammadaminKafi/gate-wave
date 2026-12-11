// @ts-check
/**
 * Pure waveform scene: rows of segments → drawing primitives (lines, rects, text).
 * The canvas viewer and the SVG exporter draw the same scene, so screen and file agree.
 *
 * Value styling (spec §8.3): 0 and 1 are low and high lines, U is a hatched band, Z is a
 * dashed mid-line; spans where several changes fall in one pixel are drawn as a solid band.
 */
import { DENSE } from '../traceQuery.js';

/** Fixed palette for exported images (theme-independent, so exports are deterministic). */
export const LIGHT_PALETTE = Object.freeze({
  background: '#ffffff',
  text: '#1f2937',
  muted: '#6b7280',
  grid: '#e5e7eb',
  axis: '#9ca3af',
  v0: '#2563eb',
  v1: '#15803d',
  vu: '#b45309',
  vz: '#7e22ce',
  dense: '#6b7280',
  marker: '#94a3b8',
  cursor: '#dc2626',
  rowAlt: '#f8fafc',
});

export const DARK_PALETTE = Object.freeze({
  background: '#0f1115',
  text: '#e5e7eb',
  muted: '#9ca3af',
  grid: '#262a33',
  axis: '#4b5563',
  v0: '#60a5fa',
  v1: '#4ade80',
  vu: '#fbbf24',
  vz: '#c084fc',
  dense: '#9ca3af',
  marker: '#64748b',
  cursor: '#f87171',
  rowAlt: '#151820',
});

export const LAYOUT = Object.freeze({
  labelWidth: 88,
  rowHeight: 30,
  axisHeight: 26,
  padRight: 12,
  levelInset: 7,
  font: 12,
});

/**
 * @typedef {{ kind: 'line', x1: number, y1: number, x2: number, y2: number, stroke: string,
 *             width?: number, dash?: number[] }
 *   | { kind: 'rect', x: number, y: number, w: number, h: number, fill: string,
 *       stroke?: string, hatch?: string }
 *   | { kind: 'text', x: number, y: number, text: string, fill: string, size: number,
 *       anchor?: 'start'|'middle'|'end', mono?: boolean, weight?: number }} Primitive
 * @typedef {{ label: string, sublabel?: string, start: ArrayLike<number>, end: ArrayLike<number>,
 *             value: ArrayLike<number> }} SceneRow
 */

/** "Nice" tick step (1, 2, 5 × 10^k) so ticks are at least `minPx` apart. */
/** @param {number} span @param {number} px @param {number} minPx */
export function tickStep(span, px, minPx = 70) {
  const raw = (span / Math.max(1, px)) * minPx;
  const p = 10 ** Math.floor(Math.log10(Math.max(raw, 1e-9)));
  for (const m of [1, 2, 5, 10]) if (m * p >= raw) return Math.max(1, m * p);
  return Math.max(1, 10 * p);
}

/**
 * @param {{ rows: SceneRow[], t0: number, t1: number, width: number,
 *           markers?: number[], cursor?: number|null, palette?: typeof LIGHT_PALETTE,
 *           title?: string }} p
 */
export function buildScene({
  rows,
  t0,
  t1,
  width,
  markers = [],
  cursor = null,
  palette = LIGHT_PALETTE,
  title,
}) {
  const L = LAYOUT;
  const top = title ? 22 : 0;
  const height = top + L.axisHeight + rows.length * L.rowHeight + 6;
  const x0 = L.labelWidth;
  const plotW = Math.max(10, width - L.labelWidth - L.padRight);
  const span = Math.max(1e-9, t1 - t0);
  const X = (/** @type {number} */ t) => x0 + ((t - t0) / span) * plotW;
  /** @type {Primitive[]} */
  const prims = [];
  prims.push({ kind: 'rect', x: 0, y: 0, w: width, h: height, fill: palette.background });
  if (title) {
    prims.push({
      kind: 'text',
      x: 8,
      y: 15,
      text: title,
      fill: palette.text,
      size: L.font + 1,
      weight: 600,
    });
  }

  // Alternate row backgrounds.
  rows.forEach((_, i) => {
    if (i % 2) {
      prims.push({
        kind: 'rect',
        x: 0,
        y: top + L.axisHeight + i * L.rowHeight,
        w: width,
        h: L.rowHeight,
        fill: palette.rowAlt,
      });
    }
  });

  // Time axis, ticks and grid.
  const axisY = top + L.axisHeight - 6;
  const step = tickStep(span, plotW);
  const first = Math.ceil(t0 / step) * step;
  prims.push({ kind: 'line', x1: x0, y1: axisY, x2: x0 + plotW, y2: axisY, stroke: palette.axis });
  for (let t = first; t <= t1 + 1e-9; t += step) {
    const x = X(t);
    prims.push({ kind: 'line', x1: x, y1: axisY - 4, x2: x, y2: axisY, stroke: palette.axis });
    prims.push({ kind: 'line', x1: x, y1: axisY, x2: x, y2: height - 4, stroke: palette.grid });
    prims.push({
      kind: 'text',
      x,
      y: axisY - 7,
      text: String(Math.round(t * 1000) / 1000),
      fill: palette.muted,
      size: L.font - 1,
      anchor: 'middle',
      mono: true,
    });
  }

  // Stimulus markers.
  for (const m of markers) {
    if (m < t0 || m > t1) continue;
    const x = X(m);
    prims.push({
      kind: 'line',
      x1: x,
      y1: axisY,
      x2: x,
      y2: height - 4,
      stroke: palette.marker,
      dash: [3, 3],
    });
  }

  // Rows.
  rows.forEach((row, i) => {
    const yTop = top + L.axisHeight + i * L.rowHeight;
    const hi = yTop + L.levelInset;
    const lo = yTop + L.rowHeight - L.levelInset;
    const mid = (hi + lo) / 2;
    prims.push({
      kind: 'text',
      x: 8,
      y: mid + 4,
      text: row.label,
      fill: palette.text,
      size: L.font,
      mono: true,
    });
    if (row.sublabel) {
      prims.push({
        kind: 'text',
        x: x0 - 6,
        y: mid + 4,
        text: row.sublabel,
        fill: palette.muted,
        size: L.font - 2,
        anchor: 'end',
      });
    }
    let prevLevelLo = -1;
    let prevLevelHi = -1;
    for (let k = 0; k < row.value.length; k++) {
      const v = row.value[k];
      const xa = X(Math.max(t0, row.start[k]));
      const xb = X(Math.min(t1, row.end[k]));
      if (xb < xa) continue;
      // Vertical edge where the level changes.
      const levLo = v === 0 ? lo : v === 1 ? hi : v === 3 ? mid : hi;
      const levHi = v === 0 ? lo : v === 1 ? hi : v === 3 ? mid : lo;
      if (prevLevelLo >= 0 && (prevLevelLo !== levLo || prevLevelHi !== levHi)) {
        const ya = Math.min(prevLevelLo, prevLevelHi, levLo, levHi);
        const yb = Math.max(prevLevelLo, prevLevelHi, levLo, levHi);
        prims.push({
          kind: 'line',
          x1: xa,
          y1: ya,
          x2: xa,
          y2: yb,
          stroke: palette.text,
          width: 1,
        });
      }
      prevLevelLo = levLo;
      prevLevelHi = levHi;
      if (v === 0)
        prims.push({ kind: 'line', x1: xa, y1: lo, x2: xb, y2: lo, stroke: palette.v0, width: 2 });
      else if (v === 1)
        prims.push({ kind: 'line', x1: xa, y1: hi, x2: xb, y2: hi, stroke: palette.v1, width: 2 });
      else if (v === 3)
        prims.push({
          kind: 'line',
          x1: xa,
          y1: mid,
          x2: xb,
          y2: mid,
          stroke: palette.vz,
          width: 2,
          dash: [4, 3],
        });
      else if (v === DENSE)
        prims.push({
          kind: 'rect',
          x: xa,
          y: hi,
          w: Math.max(1, xb - xa),
          h: lo - hi,
          fill: palette.dense,
        });
      else
        prims.push({
          kind: 'rect',
          x: xa,
          y: hi,
          w: xb - xa,
          h: lo - hi,
          fill: 'none',
          stroke: palette.vu,
          hatch: palette.vu,
        });
    }
  });

  if (cursor != null && cursor >= t0 && cursor <= t1) {
    const x = X(cursor);
    prims.push({
      kind: 'line',
      x1: x,
      y1: top + 4,
      x2: x,
      y2: height - 2,
      stroke: palette.cursor,
      width: 1.5,
    });
  }
  return { width, height, plot: { x0, width: plotW, t0, t1 }, primitives: prims, palette };
}
