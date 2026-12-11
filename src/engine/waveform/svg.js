// @ts-check
/** Serialises a waveform scene to a standalone SVG document (deterministic). */

const r2 = (/** @type {number} */ n) => String(Math.round(n * 100) / 100);
const esc = (/** @type {string} */ s) =>
  String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

/** @param {ReturnType<typeof import('./scene.js').buildScene>} scene */
export function sceneToSvg(scene) {
  const hatches = new Map();
  const out = [];
  for (const p of scene.primitives) {
    if (p.kind === 'rect' && p.hatch && !hatches.has(p.hatch))
      hatches.set(p.hatch, `h${hatches.size}`);
  }
  out.push(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${r2(scene.width)}" height="${r2(scene.height)}" viewBox="0 0 ${r2(scene.width)} ${r2(scene.height)}" font-family="system-ui, sans-serif">`,
  );
  if (hatches.size) {
    out.push('<defs>');
    for (const [color, id] of hatches) {
      out.push(
        `<pattern id="${id}" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="6" stroke="${esc(color)}" stroke-width="1.5"/></pattern>`,
      );
    }
    out.push('</defs>');
  }
  for (const p of scene.primitives) {
    if (p.kind === 'line') {
      const dash = p.dash ? ` stroke-dasharray="${p.dash.join(' ')}"` : '';
      out.push(
        `<line x1="${r2(p.x1)}" y1="${r2(p.y1)}" x2="${r2(p.x2)}" y2="${r2(p.y2)}" stroke="${esc(p.stroke)}" stroke-width="${p.width ?? 1}"${dash}/>`,
      );
    } else if (p.kind === 'rect') {
      const fill = p.hatch ? `url(#${hatches.get(p.hatch)})` : esc(p.fill);
      const stroke = p.stroke ? ` stroke="${esc(p.stroke)}"` : '';
      out.push(
        `<rect x="${r2(p.x)}" y="${r2(p.y)}" width="${r2(p.w)}" height="${r2(p.h)}" fill="${fill}"${stroke}/>`,
      );
    } else {
      const anchor = p.anchor && p.anchor !== 'start' ? ` text-anchor="${p.anchor}"` : '';
      const font = p.mono ? ' font-family="ui-monospace, Menlo, Consolas, monospace"' : '';
      const weight = p.weight ? ` font-weight="${p.weight}"` : '';
      out.push(
        `<text x="${r2(p.x)}" y="${r2(p.y)}" font-size="${p.size}" fill="${esc(p.fill)}"${anchor}${font}${weight}>${esc(p.text)}</text>`,
      );
    }
  }
  out.push('</svg>');
  return `${out.join('\n')}\n`;
}
