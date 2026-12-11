import { memo, useEffect, useRef, useState } from 'react';
import { Button, Tooltip } from '@heroui/react';
import { TYPE_CODE, VALUE_CHARS } from '../../engine/logic.js';
import { gateShape } from '../../engine/schematic/symbols.js';
import { terminalPath, wirePath } from '../../engine/schematic/svg.js';
import { SPACING } from '../../engine/schematic/layout.js';
import { FAR_ZOOM, fitView, zoomAt } from './model.js';
import { IconFit, IconZoomIn, IconZoomOut } from '../common/icons.jsx';
import { t } from '../../i18n/en.js';

const S = t.schematic;
const r2 = (n) => Math.round(n * 100) / 100;
const flag = (on) => (on ? '' : undefined);

/** "g12" (gate) or "n5" (net) → selection. */
function parseSel(s) {
  if (!s) return null;
  return { kind: s[0] === 'g' ? 'gate' : 'net', net: Number(s.slice(1)) };
}

/** The drawing itself. Memoised: panning and zooming do not re-render it. */
export const SchematicDrawing = memo(function SchematicDrawing({
  layout,
  names,
  stemOf,
  values,
  changed,
  selected,
}) {
  const ch = (n) => (values ? (VALUE_CHARS[values[n]] ?? '?') : null);
  const v = (n) => (values ? values[n] : undefined);
  // Nets to outline: the selected net, or the wires of the selected gate.
  const outlined = new Set();
  if (selected?.kind === 'net') outlined.add(selected.net);
  if (selected?.kind === 'gate') {
    outlined.add(selected.net);
    const g = layout.gates.find((x) => x.net === selected.net);
    if (g) for (const p of g.pins) outlined.add(stemOf[p.net]);
  }
  return (
    <>
      <g aria-hidden="true">
        {layout.wires.map((w) =>
          outlined.has(w.root) ? (
            <path key={`s${w.root}`} className="gw-sch-selected" d={wirePath(w.seg)} />
          ) : null,
        )}
        {changed &&
          layout.wires.map((w) =>
            changed.has(w.root) ? (
              <path key={`h${w.root}`} className="gw-sch-halo" d={wirePath(w.seg)} />
            ) : null,
          )}
      </g>
      <g>
        {layout.wires.map((w) => {
          const d = wirePath(w.seg);
          const dots = [];
          for (let i = 0; i < w.dots.length; i += 2)
            dots.push(
              <circle key={i} className="gw-sch-dot" cx={w.dots[i]} cy={w.dots[i + 1]} r={3} />,
            );
          return (
            <g key={w.root} className="gw-sch-net" data-v={v(w.root)} data-sel={`n${w.root}`}>
              <title>{S.wireTitle(names[w.root], ch(w.root), !!changed?.has(w.root))}</title>
              <path className="gw-sch-wire" d={d} />
              {dots}
              <path className="gw-sch-hit" d={d} />
            </g>
          );
        })}
      </g>
      <g>
        {layout.gates.map((g) => {
          const shape = gateShape(TYPE_CODE[g.type], g.pins.length, g.x, g.y);
          const isSel = selected?.kind === 'gate' && selected.net === g.net;
          return (
            <g
              key={g.net}
              className="gw-sch-gate"
              data-sel={`g${g.net}`}
              data-selected={flag(isSel)}
            >
              <title>
                {S.gateTitle(
                  names[g.net],
                  g.type,
                  g.pins.map((p) => [names[p.net], ch(p.net)]),
                  ch(g.net),
                )}
              </title>
              <path className="gw-sch-body" d={shape.body} />
              {shape.back && <path className="gw-sch-back" d={shape.back} />}
              {shape.bubble && (
                <circle
                  className="gw-sch-body"
                  cx={r2(shape.bubble.cx)}
                  cy={r2(shape.bubble.cy)}
                  r={shape.bubble.r}
                />
              )}
              <text className="gw-sch-name" x={r2(g.x + g.w / 2)} y={g.y - 3}>
                {names[g.net]}
              </text>
              {values &&
                g.pins.map((p, i) => (
                  <text key={i} className="gw-sch-val" data-v={v(p.net)} x={p.x + 2} y={p.y - 3}>
                    {ch(p.net)}
                  </text>
                ))}
              {values && (
                <text
                  className="gw-sch-val"
                  data-v={v(g.net)}
                  x={g.out.x - 2}
                  y={g.out.y - 4}
                  textAnchor="end"
                >
                  {ch(g.net)}
                </text>
              )}
            </g>
          );
        })}
      </g>
      <g>
        {layout.inputs.map((p) => (
          <g
            key={`i${p.net}`}
            className="gw-sch-gate"
            data-sel={`n${p.net}`}
            data-selected={flag(selected?.kind === 'net' && selected.net === p.net)}
          >
            <title>{S.inputTitle(names[p.net], ch(p.net), p.cut)}</title>
            <path className="gw-sch-term" data-cut={flag(p.cut)} d={terminalPath(p.x, p.y)} />
            {values && (
              <text
                className="gw-sch-termval"
                data-v={v(p.net)}
                x={p.x + SPACING.termWidth / 2 - 3}
                y={p.y + 3.5}
              >
                {ch(p.net)}
              </text>
            )}
            <text className="gw-sch-label" x={p.x - 4} y={p.y + 4} textAnchor="end">
              {names[p.net]}
            </text>
          </g>
        ))}
        {layout.outputs.map((p) => (
          <g
            key={`o${p.net}`}
            className="gw-sch-gate"
            data-sel={`n${stemOf[p.net]}`}
            data-selected={flag(selected?.kind === 'net' && selected.net === stemOf[p.net])}
          >
            <title>{S.outputTitle(names[p.net], ch(p.net), p.po)}</title>
            <path className="gw-sch-term" data-cut={flag(!p.po)} d={terminalPath(p.x, p.y)} />
            {values && (
              <text
                className="gw-sch-termval"
                data-v={v(p.net)}
                x={p.x + SPACING.termWidth / 2 - 3}
                y={p.y + 3.5}
              >
                {ch(p.net)}
              </text>
            )}
            <text className="gw-sch-label" x={p.x + SPACING.termWidth + 4} y={p.y + 4}>
              {names[p.net]}
            </text>
          </g>
        ))}
      </g>
    </>
  );
});

/**
 * Schematic with pan and zoom: drag (or arrow keys) to pan, Ctrl/⌘ + wheel, pinch or + / − to
 * zoom, 0 to fit; once focused the wheel pans. Clicking a gate, wire or terminal selects it.
 */
export default function SchematicDiagram({
  layout,
  names,
  stemOf,
  values = null,
  changed = null,
  selected = null,
  onSelect,
  label,
  className = '',
  /** Fixed height (CSS); by default the box is as tall as the fitted drawing, within limits. */
  height = null,
}) {
  const boxRef = useRef(null);
  const svgRef = useRef(null);
  const [box, setBox] = useState({ w: 0, h: 0 });
  // A view belongs to one layout: a new layout starts fitted.
  const [viewState, setViewState] = useState({ layout: null, view: null });
  // Without a fixed height the box takes the height of the drawing fitted to its width
  // (at most 125 %), between 15 rem and 70 % of the window.
  const autoHeight =
    height ??
    Math.round(
      Math.max(
        240,
        Math.min(
          box.w ? layout.height * Math.min(1.25, (box.w - 24) / layout.width) + 24 : 400,
          0.7 * (typeof window === 'undefined' ? 900 : window.innerHeight),
        ),
      ),
    );
  const fitted = box.w ? fitView(layout.width, layout.height, box.w, box.h) : { k: 1, x: 0, y: 0 };
  const view = viewState.layout === layout && viewState.view ? viewState.view : fitted;
  const setView = (next) => setViewState({ layout, view: next });
  // From the latest view: several wheel events can arrive before the next render.
  const updateView = (fn) =>
    setViewState((prev) => ({
      layout,
      view: fn(prev.layout === layout && prev.view ? prev.view : fitted),
    }));

  useEffect(() => {
    const el = boxRef.current;
    if (!el) return undefined;
    const ro = new ResizeObserver(([e]) =>
      setBox({ w: Math.floor(e.contentRect.width), h: Math.floor(e.contentRect.height) }),
    );
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const zoomBy = (f) => updateView((v) => zoomAt(v, f, box.w / 2, box.h / 2));
  const panBy = (dx, dy) => updateView((v) => ({ ...v, x: v.x + dx, y: v.y + dy }));
  const fit = () => setViewState({ layout: null, view: null });

  // Wheel: Ctrl/⌘ (and trackpad pinch) zooms around the pointer; once focused, the wheel pans.
  useEffect(() => {
    const el = svgRef.current;
    if (!el) return undefined;
    const onWheel = (e) => {
      const focused = document.activeElement === el;
      if (!(e.ctrlKey || e.metaKey || focused)) return;
      e.preventDefault();
      const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? box.h : 1;
      const r = el.getBoundingClientRect();
      if (e.ctrlKey || e.metaKey) {
        const f = Math.exp(-e.deltaY * unit * 0.002);
        updateView((v) => zoomAt(v, f, e.clientX - r.left, e.clientY - r.top));
      } else if (e.shiftKey) {
        panBy(-e.deltaY * unit, 0);
      } else {
        panBy(-e.deltaX * unit, -e.deltaY * unit);
      }
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  });

  // One pointer drags; two pinch (zoom around their midpoint, which the view then follows).
  const pointers = useRef(new Map());
  const gesture = useRef(null);
  const local = (x, y) => {
    const r = svgRef.current.getBoundingClientRect();
    return { x: x - r.left, y: y - r.top };
  };
  const onPointerDown = (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      /* the pointer is already gone */
    }
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      gesture.current = {
        pinch: true,
        dist: Math.max(8, Math.hypot(a.x - b.x, a.y - b.y)),
        mid: local((a.x + b.x) / 2, (a.y + b.y) / 2),
        view,
      };
    } else if (pointers.current.size === 1) {
      gesture.current = { x: e.clientX, y: e.clientY, view, moved: false, target: e.target };
    }
  };
  const onPointerMove = (e) => {
    if (!pointers.current.has(e.pointerId)) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const g = gesture.current;
    if (!g) return;
    if (g.pinch) {
      if (pointers.current.size !== 2) return;
      const [a, b] = [...pointers.current.values()];
      const m = local((a.x + b.x) / 2, (a.y + b.y) / 2);
      const z = zoomAt(
        g.view,
        Math.max(8, Math.hypot(a.x - b.x, a.y - b.y)) / g.dist,
        g.mid.x,
        g.mid.y,
      );
      setView({ ...z, x: z.x + m.x - g.mid.x, y: z.y + m.y - g.mid.y });
      return;
    }
    const dx = e.clientX - g.x;
    const dy = e.clientY - g.y;
    if (!g.moved && Math.hypot(dx, dy) < 4) return;
    g.moved = true;
    setView({ ...g.view, x: g.view.x + dx, y: g.view.y + dy });
  };
  const onPointerUp = (e) => {
    pointers.current.delete(e.pointerId);
    const g = gesture.current;
    if (g?.pinch || pointers.current.size === 0) gesture.current = null;
    if (g && !g.pinch && !g.moved && e.type === 'pointerup' && onSelect) {
      const hit = g.target instanceof Element ? g.target.closest('[data-sel]') : null;
      onSelect(parseSel(hit?.getAttribute('data-sel')));
    }
  };
  const onKeyDown = (e) => {
    const step = 60;
    const keys = {
      '+': () => zoomBy(1.25),
      '=': () => zoomBy(1.25),
      '-': () => zoomBy(0.8),
      0: fit,
      ArrowLeft: () => panBy(step, 0),
      ArrowRight: () => panBy(-step, 0),
      ArrowUp: () => panBy(0, step),
      ArrowDown: () => panBy(0, -step),
      Escape: () => onSelect?.(null),
    };
    if (keys[e.key] && !e.altKey && !e.ctrlKey && !e.metaKey) {
      e.preventDefault();
      keys[e.key]();
    }
  };

  const tools = [
    [S.zoomIn, S.zoomInTip, () => zoomBy(1.4), IconZoomIn],
    [S.zoomOut, S.zoomOutTip, () => zoomBy(1 / 1.4), IconZoomOut],
    [S.fit, S.fitTip, fit, IconFit],
  ];
  return (
    <div
      ref={boxRef}
      className={`relative overflow-hidden rounded-xl border border-separator bg-surface ${className}`}
      style={{ height: autoHeight }}
    >
      <svg
        ref={svgRef}
        className="gw-sch block size-full cursor-grab touch-none outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-inset active:cursor-grabbing"
        data-far={flag(view.k < FAR_ZOOM)}
        tabIndex={0}
        role="img"
        aria-label={label}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onKeyDown={onKeyDown}
        onDoubleClick={fit}
      >
        <g transform={`translate(${r2(view.x)} ${r2(view.y)}) scale(${r2(view.k * 1000) / 1000})`}>
          <SchematicDrawing
            layout={layout}
            names={names}
            stemOf={stemOf}
            values={values}
            changed={changed}
            selected={selected}
          />
        </g>
      </svg>
      <div
        className="absolute end-2 top-2 flex items-center gap-1 rounded-lg bg-surface/80 p-0.5"
        role="group"
        aria-label={S.zoomAria}
      >
        <span className="px-1 text-xs text-muted tabular" aria-live="off">
          {S.zoomPercent(Math.round(view.k * 100))}
        </span>
        {tools.map(([name, tip, onPress, Icon]) => (
          <Tooltip key={name} delay={400}>
            <Button size="sm" variant="secondary" isIconOnly aria-label={name} onPress={onPress}>
              <Icon />
            </Button>
            <Tooltip.Content>{tip}</Tooltip.Content>
          </Tooltip>
        ))}
      </div>
    </div>
  );
}
