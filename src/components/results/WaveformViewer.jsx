import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Button,
  Chip,
  Dropdown,
  FieldError,
  Input,
  Label,
  TextField,
  Tooltip,
} from '@heroui/react';
import { getSimSession } from '../../workers/simClient.js';
import { useAsync } from '../../hooks/useAsync.js';
import { useDomTheme } from '../layout/theme.js';
import { buildScene, LAYOUT, LIGHT_PALETTE } from '../../engine/waveform/scene.js';
import { sceneToSvg } from '../../engine/waveform/svg.js';
import { downloadName } from '../../engine/formatters/common.js';
import { downloadFile } from '../../services/files.js';
import { useSim } from '../../state/store.js';
import { paintScene, readThemePalette } from './wavePainter.js';
import { t } from '../../i18n/en.js';
import { ValueBadge } from '../common/ValueBadge.jsx';
import {
  IconChevronDown,
  IconClose,
  IconDownload,
  IconFit,
  IconSchematic,
  IconZoomIn,
  IconZoomOut,
} from '../common/icons.jsx';

const MAX_NETS = 200;
const W = t.waves;
const MIN_SPAN = 2;

/** Value of segment row i at time t (-1 when outside, 4 = several changes in one pixel). */
function valueAt(seg, i, t) {
  for (let k = seg.offsets[i]; k < seg.offsets[i + 1]; k++) {
    if (t >= seg.start[k] && (t < seg.end[k] || k === seg.offsets[i + 1] - 1)) return seg.value[k];
  }
  return -1;
}

function findNet(table, query) {
  const q = query.trim().toLowerCase();
  if (!q) return -1;
  const i = table.names.findIndex((n) => n.toLowerCase() === q);
  return i >= 0 ? i : table.aliases.findIndex((a) => a.some((x) => x.toLowerCase() === q));
}

export default function WaveformViewer({ result, netTable }) {
  const { runKey, summary } = result;
  const end = summary.delay.endTime;
  const defaultNets = useMemo(() => {
    const out = [];
    for (let n = 0; n < netTable.names.length; n++) if (netTable.kind[n] === 0) out.push(n);
    for (const n of summary.poNets) if (!out.includes(n)) out.push(n);
    return out;
  }, [netTable, summary.poNets]);
  const [nets, setNets] = useState(defaultNets);
  const [view, setView] = useState({ t0: 0, t1: end });
  const [width, setWidth] = useState(900);
  const [cursor, setCursor] = useState(null); // { t, pinned }
  const [query, setQuery] = useState('');
  const [addError, setAddError] = useState(null);
  const wrapRef = useRef(null);
  const canvasRef = useRef(null);
  const drag = useRef(null);
  const domTheme = useDomTheme();
  // Canvas colours follow the theme applied to <html>.
  const palette = useMemo(() => (domTheme, readThemePalette()), [domTheme]);

  // Track the available width.
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return undefined;
    const ro = new ResizeObserver(([e]) =>
      setWidth(Math.max(320, Math.floor(e.contentRect.width))),
    );
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const plotW = width - LAYOUT.labelWidth - LAYOUT.padRight;
  const key = `${runKey}:${nets.join(',')}:${view.t0.toFixed(4)}:${view.t1.toFixed(4)}:${plotW}`;
  const { data: seg } = useAsync(nets.length ? key : null, () =>
    getSimSession().request('getWaveform', {
      runKey,
      nets,
      t0: view.t0,
      t1: view.t1,
      pixels: plotW,
    }),
  );

  const scene = useMemo(() => {
    if (!seg || !palette || seg.offsets.length !== nets.length + 1) return null;
    const rows = nets.map((n, i) => ({
      label: netTable.names[n],
      sublabel:
        netTable.kind[n] === 0
          ? W.sublabels.PI
          : summary.poNets.includes(n)
            ? W.sublabels.PO
            : netTable.kind[n] === 2
              ? W.sublabels.branch
              : '',
      start: seg.start.subarray(seg.offsets[i], seg.offsets[i + 1]),
      end: seg.end.subarray(seg.offsets[i], seg.offsets[i + 1]),
      value: seg.value.subarray(seg.offsets[i], seg.offsets[i + 1]),
    }));
    return buildScene({
      rows,
      t0: view.t0,
      t1: view.t1,
      width,
      markers: seg.rowTimes,
      cursor: cursor?.t ?? null,
      palette,
    });
  }, [seg, palette, nets, netTable, summary.poNets, view, width, cursor]);

  // Paint.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !scene) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(scene.width * dpr);
    canvas.height = Math.round(scene.height * dpr);
    canvas.style.width = `${scene.width}px`;
    canvas.style.height = `${scene.height}px`;
    paintScene(canvas.getContext('2d'), scene, dpr);
  }, [scene]);

  const timeAtX = (x) => view.t0 + ((x - LAYOUT.labelWidth) / plotW) * (view.t1 - view.t0);
  const clampView = (t0, t1) => {
    const span = Math.min(Math.max(t1 - t0, MIN_SPAN), Math.max(end * 1.5, MIN_SPAN * 2));
    const a = Math.max(-span * 0.05, Math.min(t0, end + span * 0.05 - span));
    return { t0: a, t1: a + span };
  };

  const zoom = (factor, aroundT = (view.t0 + view.t1) / 2) => {
    const span = (view.t1 - view.t0) * factor;
    const ratio = (aroundT - view.t0) / (view.t1 - view.t0);
    setView(clampView(aroundT - ratio * span, aroundT + (1 - ratio) * span));
  };
  const pan = (dt) => setView(clampView(view.t0 + dt, view.t1 + dt));
  const fit = () => setView({ t0: 0, t1: end });

  // Wheel: zoom with Ctrl/⌘ (and trackpad pinch) or when the viewer has focus; Shift pans.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const onWheel = (e) => {
      const focused = document.activeElement === canvas;
      if (!(e.ctrlKey || e.metaKey || focused || e.shiftKey)) return;
      e.preventDefault();
      const rect = canvas.getBoundingClientRect();
      const t = timeAtX(e.clientX - rect.left);
      if (e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) {
        pan(((e.shiftKey ? e.deltaY : e.deltaX) / plotW) * (view.t1 - view.t0));
      } else {
        zoom(Math.exp(e.deltaY * 0.002), t);
      }
    };
    canvas.addEventListener('wheel', onWheel, { passive: false });
    return () => canvas.removeEventListener('wheel', onWheel);
  });

  // Active pointers: one drags (pan), two pinch (zoom around their midpoint).
  const pointers = useRef(new Map());
  const pinch = useRef(null);
  const onPointerDown = (e) => {
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      /* pointer already gone */
    }
    pointers.current.set(e.pointerId, e.clientX);
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      const rect = e.currentTarget.getBoundingClientRect();
      pinch.current = {
        dist: Math.max(8, Math.abs(a - b)),
        mid: timeAtX((a + b) / 2 - rect.left),
        view,
      };
      drag.current = null;
      return;
    }
    drag.current = { x: e.clientX, view, moved: false };
  };
  const endPointer = (e) => {
    pointers.current.delete(e.pointerId);
    if (pointers.current.size < 2) pinch.current = null;
  };
  const onPointerMove = (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    if (pointers.current.has(e.pointerId)) pointers.current.set(e.pointerId, e.clientX);
    if (pinch.current && pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      const p = pinch.current;
      const factor = p.dist / Math.max(8, Math.abs(a - b));
      const span = (p.view.t1 - p.view.t0) * factor;
      const ratio = (p.mid - p.view.t0) / (p.view.t1 - p.view.t0);
      setView(clampView(p.mid - ratio * span, p.mid + (1 - ratio) * span));
      return;
    }
    if (drag.current) {
      const dx = e.clientX - drag.current.x;
      if (Math.abs(dx) > 3) drag.current.moved = true;
      const v = drag.current.view;
      const dt = (-dx / plotW) * (v.t1 - v.t0);
      setView(clampView(v.t0 + dt, v.t1 + dt));
      return;
    }
    if (!cursor?.pinned && x >= LAYOUT.labelWidth) setCursor({ t: timeAtX(x), pinned: false });
  };
  const onPointerUp = (e) => {
    const wasPinch = !!pinch.current;
    endPointer(e);
    const d = drag.current;
    drag.current = null;
    if (wasPinch) return;
    if (d && !d.moved) {
      const rect = e.currentTarget.getBoundingClientRect();
      const x = e.clientX - rect.left;
      if (x >= LAYOUT.labelWidth) setCursor({ t: timeAtX(x), pinned: true });
    }
  };
  const onKeyDown = (e) => {
    const span = view.t1 - view.t0;
    const keys = {
      ArrowLeft: () => pan(-span * 0.1),
      ArrowRight: () => pan(span * 0.1),
      '+': () => zoom(0.8),
      '=': () => zoom(0.8),
      '-': () => zoom(1.25),
      0: fit,
      Home: () => setView(clampView(0, span)),
      End: () => setView(clampView(end - span, end)),
    };
    if (keys[e.key]) {
      e.preventDefault();
      keys[e.key]();
    }
  };

  const addNet = () => {
    const n = findNet(netTable, query);
    if (n < 0) return setAddError(W.noNet(query));
    if (nets.includes(n)) return setAddError(W.alreadyShown(netTable.names[n]));
    if (nets.length >= MAX_NETS) return setAddError(W.tooMany(MAX_NETS));
    setNets([...nets, n]);
    setQuery('');
    setAddError(null);
  };

  const exportSvg = () => {
    if (!seg) return;
    const rows = nets.map((n, i) => ({
      label: netTable.names[n],
      sublabel:
        netTable.kind[n] === 0 ? W.sublabels.PI : summary.poNets.includes(n) ? W.sublabels.PO : '',
      start: seg.start.subarray(seg.offsets[i], seg.offsets[i + 1]),
      end: seg.end.subarray(seg.offsets[i], seg.offsets[i + 1]),
      value: seg.value.subarray(seg.offsets[i], seg.offsets[i + 1]),
    }));
    const svg = sceneToSvg(
      buildScene({
        rows,
        t0: view.t0,
        t1: view.t1,
        width,
        markers: seg.rowTimes,
        palette: LIGHT_PALETTE,
        title: W.title(summary.circuitName, summary.stimulusName),
      }),
    );
    downloadFile(
      svg,
      downloadName({
        circuit: summary.circuitName,
        stimulus: summary.stimulusName,
        mode: 'waveform',
        ext: 'svg',
        date: new Date(),
      }),
      'image/svg+xml',
    );
  };
  const exportPng = () => {
    canvasRef.current?.toBlob((blob) => {
      if (blob) {
        downloadFile(
          blob,
          downloadName({
            circuit: summary.circuitName,
            stimulus: summary.stimulusName,
            mode: 'waveform',
            ext: 'png',
            date: new Date(),
          }),
          'image/png',
        );
      }
    }, 'image/png');
  };

  const readout = cursor && seg && seg.offsets.length === nets.length + 1;
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-1" role="group" aria-label={W.zoomAria}>
          <Tooltip delay={400}>
            <Button
              size="sm"
              variant="secondary"
              isIconOnly
              aria-label={W.zoomIn}
              onPress={() => zoom(0.5)}
            >
              <IconZoomIn />
            </Button>
            <Tooltip.Content>{W.zoomInTip}</Tooltip.Content>
          </Tooltip>
          <Tooltip delay={400}>
            <Button
              size="sm"
              variant="secondary"
              isIconOnly
              aria-label={W.zoomOut}
              onPress={() => zoom(2)}
            >
              <IconZoomOut />
            </Button>
            <Tooltip.Content>{W.zoomOutTip}</Tooltip.Content>
          </Tooltip>
          <Tooltip delay={400}>
            <Button size="sm" variant="secondary" isIconOnly aria-label={W.fit} onPress={fit}>
              <IconFit />
            </Button>
            <Tooltip.Content>{W.fitTip}</Tooltip.Content>
          </Tooltip>
        </div>
        <span className="text-xs text-muted tabular">
          {W.range(view.t0.toFixed(1), view.t1.toFixed(1))}
        </span>
        <form
          className="flex items-start gap-1"
          onSubmit={(e) => {
            e.preventDefault();
            addNet();
          }}
        >
          <TextField
            value={query}
            onChange={(v) => (setQuery(v), setAddError(null))}
            isInvalid={!!addError}
            className="w-36"
          >
            <Label className="sr-only">{W.addLabel}</Label>
            <Input placeholder={W.addPlaceholder} className="h-8" />
            <FieldError>{addError}</FieldError>
          </TextField>
          <Button type="submit" size="sm" variant="secondary" isDisabled={!query.trim()}>
            {W.add}
          </Button>
        </form>
        <Button size="sm" variant="ghost" onPress={() => setNets(defaultNets)}>
          {W.defaults}
        </Button>
        {netTable.names.length <= MAX_NETS && (
          <Button
            size="sm"
            variant="ghost"
            onPress={() => setNets(netTable.names.map((_, i) => i))}
          >
            {W.all}
          </Button>
        )}
        <Dropdown>
          <Button size="sm" variant="secondary" className="ms-auto">
            <IconDownload /> {W.image} <IconChevronDown />
          </Button>
          <Dropdown.Popover placement="bottom end">
            <Dropdown.Menu
              aria-label={W.imageAria}
              onAction={(k) => (k === 'svg' ? exportSvg() : exportPng())}
            >
              <Dropdown.Item id="svg" textValue={W.svg}>
                <Label>{W.svg}</Label>
              </Dropdown.Item>
              <Dropdown.Item id="png" textValue={W.png}>
                <Label>{W.png}</Label>
              </Dropdown.Item>
            </Dropdown.Menu>
          </Dropdown.Popover>
        </Dropdown>
      </div>

      <div
        ref={wrapRef}
        className="max-h-[65vh] overflow-auto rounded-xl border border-separator bg-surface"
      >
        <canvas
          ref={canvasRef}
          tabIndex={0}
          role="img"
          aria-label={W.canvasAria(nets.length, view.t0.toFixed(0), view.t1.toFixed(0))}
          className="block cursor-crosshair touch-none outline-none focus-visible:ring-2 focus-visible:ring-focus"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={(e) => {
            endPointer(e);
            drag.current = null;
          }}
          onPointerLeave={() => !cursor?.pinned && setCursor(null)}
          onKeyDown={onKeyDown}
          onDoubleClick={fit}
        />
      </div>
      <p className="text-xs text-muted">
        {W.help}{' '}
        <button
          type="button"
          className="underline"
          onClick={() => useSim.setState({ tab: 'trace' })}
        >
          {W.showTrace}
        </button>
      </p>

      {readout && (
        <div
          className="rounded-xl border border-separator p-3"
          aria-live="polite"
          data-tour="wave-readout"
          data-pinned={cursor.pinned ? '' : undefined}
        >
          <div className="mb-2 flex items-center gap-2 text-sm">
            <span className="font-medium">{W.cursor(cursor.t.toFixed(2))}</span>
            {cursor.pinned && (
              <Chip size="sm" variant="soft">
                {W.pinned}
                <button
                  type="button"
                  aria-label={W.unpin}
                  className="ms-1"
                  onClick={() => setCursor(null)}
                >
                  <IconClose className="size-3" />
                </button>
              </Chip>
            )}
            {cursor.pinned && (
              <Button
                size="sm"
                variant="ghost"
                className="ms-auto"
                onPress={() =>
                  useSim.setState({
                    tab: 'schematic',
                    inspect: {
                      runKey,
                      source: 'delay',
                      time: Math.max(0, Math.min(end, Math.round(cursor.t))),
                      nonce: Date.now(),
                    },
                  })
                }
              >
                <IconSchematic /> {W.showInSchematic}
              </Button>
            )}
          </div>
          <div className="flex flex-wrap gap-x-4 gap-y-2">
            {nets.map((n, i) => {
              const v = valueAt(seg, i, cursor.t);
              return (
                <span key={n} className="inline-flex items-center gap-1.5 text-sm">
                  <span className="font-mono">{netTable.names[n]}</span>
                  {v === 4 ? (
                    <span className="text-xs text-muted">{t.values.several}</span>
                  ) : v >= 0 ? (
                    <ValueBadge value={v} />
                  ) : (
                    t.common.dash
                  )}
                  <button
                    type="button"
                    className="text-muted hover:text-foreground"
                    aria-label={W.remove(netTable.names[n])}
                    onClick={() => setNets(nets.filter((x) => x !== n))}
                  >
                    <IconClose className="size-3" />
                  </button>
                </span>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
