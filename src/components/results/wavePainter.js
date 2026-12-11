/**
 * Paints a waveform scene (src/engine/waveform/scene.js) on a 2D canvas. The SVG export draws
 * the same primitives, so the screen and exported images agree.
 */

const MONO = 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
const SANS = 'system-ui, -apple-system, "Segoe UI", sans-serif';

const patterns = new Map();
/** Diagonal hatch pattern for U spans (cached per colour and pixel ratio). */
function hatch(ctx, color, dpr) {
  const key = `${color}@${dpr}`;
  if (!patterns.has(key)) {
    const size = Math.round(6 * dpr);
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const g = c.getContext('2d');
    g.strokeStyle = color;
    g.lineWidth = 1.5 * dpr;
    g.beginPath();
    g.moveTo(0, size);
    g.lineTo(size, 0);
    g.moveTo(-size / 2, size / 2);
    g.lineTo(size / 2, -size / 2);
    g.moveTo(size / 2, size * 1.5);
    g.lineTo(size * 1.5, size / 2);
    g.stroke();
    patterns.set(key, ctx.createPattern(c, 'repeat'));
  }
  return patterns.get(key);
}

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {{ width: number, height: number, primitives: any[] }} scene
 * @param {number} dpr device pixel ratio
 */
export function paintScene(ctx, scene, dpr) {
  ctx.save();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, scene.width, scene.height);
  for (const p of scene.primitives) {
    if (p.kind === 'line') {
      ctx.beginPath();
      ctx.strokeStyle = p.stroke;
      ctx.lineWidth = p.width ?? 1;
      ctx.setLineDash(p.dash ?? []);
      // Half-pixel offset keeps 1px lines crisp.
      const off = (p.width ?? 1) % 2 === 1 ? 0.5 : 0;
      ctx.moveTo(Math.round(p.x1) + off, Math.round(p.y1) + off);
      ctx.lineTo(Math.round(p.x2) + off, Math.round(p.y2) + off);
      ctx.stroke();
    } else if (p.kind === 'rect') {
      ctx.setLineDash([]);
      if (p.hatch) {
        ctx.fillStyle = hatch(ctx, p.hatch, dpr);
        ctx.save();
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.fillRect(p.x * dpr, p.y * dpr, p.w * dpr, p.h * dpr);
        ctx.restore();
      } else if (p.fill !== 'none') {
        ctx.fillStyle = p.fill;
        ctx.fillRect(p.x, p.y, p.w, p.h);
      }
      if (p.stroke) {
        ctx.strokeStyle = p.stroke;
        ctx.lineWidth = 1;
        ctx.strokeRect(
          Math.round(p.x) + 0.5,
          Math.round(p.y) + 0.5,
          Math.max(0, Math.round(p.w) - 1),
          Math.round(p.h) - 1,
        );
      }
    } else if (p.kind === 'text') {
      ctx.fillStyle = p.fill;
      ctx.font = `${p.weight ?? 400} ${p.size}px ${p.mono ? MONO : SANS}`;
      ctx.textAlign = p.anchor === 'middle' ? 'center' : p.anchor === 'end' ? 'right' : 'left';
      ctx.textBaseline = 'alphabetic';
      ctx.fillText(p.text, p.x, p.y);
    }
  }
  ctx.restore();
}

/**
 * Canvas colours from the current theme. CSS variables are resolved through a hidden probe so
 * oklch() and color-mix() values become colours the canvas accepts.
 */
export function readThemePalette() {
  const probe = document.createElement('span');
  probe.style.display = 'none';
  document.body.appendChild(probe);
  const read = (v, fallback) => {
    probe.style.color = '';
    probe.style.color = `var(${v}, ${fallback})`;
    return getComputedStyle(probe).color || fallback;
  };
  const palette = {
    background: read('--surface', '#ffffff'),
    text: read('--foreground', '#1f2937'),
    muted: read('--muted', '#6b7280'),
    grid: read('--separator', '#e5e7eb'),
    axis: read('--border', '#9ca3af'),
    v0: read('--gw-v0', '#2563eb'),
    v1: read('--gw-v1', '#15803d'),
    vu: read('--gw-vu', '#b45309'),
    vz: read('--gw-vz', '#7e22ce'),
    dense: read('--muted', '#6b7280'),
    marker: read('--border', '#94a3b8'),
    cursor: read('--danger', '#dc2626'),
    rowAlt: read('--surface-secondary', '#f8fafc'),
  };
  probe.remove();
  return palette;
}
