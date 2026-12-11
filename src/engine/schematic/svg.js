// @ts-check
/**
 * Schematic as a standalone SVG document (deterministic: the same layout and values always give
 * the same bytes). The in-app viewer draws the same geometry with the same helpers.
 */
import { TYPE_CODE, VALUE_CHARS } from '../logic.js';
import { LIGHT_PALETTE } from '../waveform/scene.js';
import { gateShape } from './symbols.js';
import { SPACING } from './layout.js';

const r2 = (/** @type {number} */ n) => String(Math.round(n * 100) / 100);
const esc = (/** @type {string} */ s) =>
  String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

/** SVG path data of a wire: one move-to / line-to pair per segment. @param {number[]} seg */
export function wirePath(seg) {
  let d = '';
  for (let i = 0; i < seg.length; i += 4)
    d += `M${r2(seg[i])} ${r2(seg[i + 1])}L${r2(seg[i + 2])} ${r2(seg[i + 3])}`;
  return d;
}

/** Stroke look of a wire carrying a value: 1 is drawn thicker, U dashed, Z dotted. */
export const WIRE_STYLE = Object.freeze([
  { width: 1.5, dash: null },
  { width: 2.5, dash: null },
  { width: 1.5, dash: '5 3' },
  { width: 1.5, dash: '1.5 3' },
]);

/** Points of an input terminal (arrow pointing right) or an output terminal. */
export function terminalPath(/** @type {number} */ x, /** @type {number} */ y) {
  const w = SPACING.termWidth;
  const h = SPACING.termHeight / 2;
  return `M${r2(x)} ${r2(y - h)}H${r2(x + w - h)}L${r2(x + w)} ${r2(y)}L${r2(x + w - h)} ${r2(y + h)}H${r2(x)}Z`;
}

/**
 * @param {import('./layout.js').SchematicLayout} layout
 * @param {{ names: ArrayLike<string>, stemOf: ArrayLike<number>, values?: ArrayLike<number>|null,
 *   changed?: Iterable<number>|null, palette?: typeof LIGHT_PALETTE, title?: string,
 *   caption?: string }} options
 *   values: one value per net (0, 1, U, Z as 0–3); without it the wires are drawn plain.
 *   changed: nets whose value changed at the shown time; their wires get a halo.
 */
export function schematicToSvg(layout, options) {
  const { names, stemOf, values = null, palette = LIGHT_PALETTE, title, caption } = options;
  const changed = new Set(options.changed ?? []);
  const top = title || caption ? 24 : 0;
  const W = layout.width;
  const H = layout.height + top;
  const color = (/** @type {number} */ net) =>
    values
      ? ([palette.v0, palette.v1, palette.vu, palette.vz][values[net]] ?? palette.muted)
      : palette.muted;
  const out = [];
  out.push(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${r2(W)}" height="${r2(H)}" viewBox="0 0 ${r2(W)} ${r2(H)}" font-family="system-ui, sans-serif">`,
  );
  out.push(`<rect x="0" y="0" width="${r2(W)}" height="${r2(H)}" fill="${palette.background}"/>`);
  if (title || caption) {
    const text = [title, caption].filter(Boolean).join(' · ');
    out.push(
      `<text x="${SPACING.margin}" y="16" font-size="12" font-weight="600" fill="${palette.text}">${esc(text)}</text>`,
    );
  }
  out.push(`<g transform="translate(0 ${top})">`);

  // wires: halos first, then the wires, then the junction dots
  for (const w of layout.wires) {
    if (changed.has(w.root))
      out.push(
        `<path d="${wirePath(w.seg)}" fill="none" stroke="${palette.cursor}" stroke-opacity="0.35" stroke-width="7" stroke-linecap="round"/>`,
      );
  }
  for (const w of layout.wires) {
    const style = values ? (WIRE_STYLE[values[w.root]] ?? WIRE_STYLE[0]) : WIRE_STYLE[0];
    const dash = style.dash ? ` stroke-dasharray="${style.dash}"` : '';
    out.push(
      `<path d="${wirePath(w.seg)}" fill="none" stroke="${color(w.root)}" stroke-width="${style.width}" stroke-linecap="round"${dash}/>`,
    );
    for (let i = 0; i < w.dots.length; i += 2)
      out.push(
        `<circle cx="${r2(w.dots[i])}" cy="${r2(w.dots[i + 1])}" r="3" fill="${color(w.root)}"/>`,
      );
  }

  // gates
  for (const g of layout.gates) {
    const type = TYPE_CODE[/** @type {keyof typeof TYPE_CODE} */ (g.type)];
    const shape = gateShape(type, g.pins.length, g.x, g.y);
    out.push(
      `<path d="${shape.body}" fill="${palette.background}" stroke="${palette.text}" stroke-width="1.5"/>`,
    );
    if (shape.back)
      out.push(`<path d="${shape.back}" fill="none" stroke="${palette.text}" stroke-width="1.5"/>`);
    if (shape.bubble)
      out.push(
        `<circle cx="${r2(shape.bubble.cx)}" cy="${r2(shape.bubble.cy)}" r="${shape.bubble.r}" fill="${palette.background}" stroke="${palette.text}" stroke-width="1.5"/>`,
      );
    out.push(
      `<text x="${r2(g.x + g.w / 2)}" y="${r2(g.y - 3)}" font-size="11" text-anchor="middle" fill="${palette.text}" font-family="ui-monospace, Menlo, Consolas, monospace">${esc(names[g.net])}</text>`,
    );
    if (values) {
      g.pins.forEach((p) => {
        out.push(
          `<text x="${r2(p.x + 2)}" y="${r2(p.y - 3)}" font-size="9" fill="${color(stemOf[p.net])}" font-family="ui-monospace, Menlo, Consolas, monospace">${VALUE_CHARS[values[p.net]] ?? '?'}</text>`,
        );
      });
      out.push(
        `<text x="${r2(g.out.x - 2)}" y="${r2(g.out.y - 4)}" font-size="9" text-anchor="end" fill="${color(g.net)}" font-family="ui-monospace, Menlo, Consolas, monospace">${VALUE_CHARS[values[g.net]] ?? '?'}</text>`,
      );
    }
  }

  // terminals with their names (inputs on the left, outputs on the right)
  const term = (
    /** @type {number} */ x,
    /** @type {number} */ y,
    /** @type {number} */ net,
    /** @type {boolean} */ dashed,
  ) =>
    `<path d="${terminalPath(x, y)}" fill="${palette.background}" stroke="${palette.text}" stroke-width="1.2"${dashed ? ' stroke-dasharray="3 2"' : ''}/>` +
    (values
      ? `<text x="${r2(x + SPACING.termWidth / 2 - 3)}" y="${r2(y + 3.5)}" font-size="10" text-anchor="middle" font-weight="600" fill="${color(stemOf[net])}" font-family="ui-monospace, Menlo, Consolas, monospace">${VALUE_CHARS[values[net]] ?? '?'}</text>`
      : '');
  for (const t of layout.inputs) {
    out.push(term(t.x, t.y, t.net, t.cut));
    out.push(
      `<text x="${r2(t.x - 4)}" y="${r2(t.y + 4)}" font-size="11" text-anchor="end" fill="${palette.text}" font-family="ui-monospace, Menlo, Consolas, monospace">${esc(names[t.net])}</text>`,
    );
  }
  for (const t of layout.outputs) {
    out.push(term(t.x, t.y, t.net, !t.po));
    out.push(
      `<text x="${r2(t.x + SPACING.termWidth + 4)}" y="${r2(t.y + 4)}" font-size="11" fill="${palette.text}" font-family="ui-monospace, Menlo, Consolas, monospace">${esc(names[t.net])}</text>`,
    );
  }
  out.push('</g>');
  out.push('</svg>');
  return `${out.join('\n')}\n`;
}
