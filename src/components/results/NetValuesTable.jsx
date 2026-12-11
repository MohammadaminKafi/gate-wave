import { useEffect, useMemo, useRef, useState } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import { Button, Label, SearchField, ToggleButton, ToggleButtonGroup } from '@heroui/react';
import { getSimSession } from '../../workers/simClient.js';
import { exportResult, runSimulation } from '../../state/actions.js';
import { useSim } from '../../state/store.js';
import { Empty } from '../common/Empty.jsx';
import { IconDownload, IconSwap } from '../common/icons.jsx';
import { searchNets } from './netSearch.js';

const BLOCK = 64;
const ROW_H = 28;
const COL_W = 46;
const HEAD_H = 34;
const KEYS = ['v0', 'v1', 'vu', 'vz'];

/** Nets shown in the matrix, in display order, filtered by kind and search. */
function useVisibleNets(table, kinds, query) {
  return useMemo(() => {
    if (!table) return [];
    const matched = searchNets(table, query);
    const allow = matched ? new Set(matched) : null;
    const out = [];
    for (let n = 0; n < table.names.length; n++) {
      if (allow && !allow.has(n)) continue;
      const k = table.kind[n];
      const po = table.isPO[n] === 1;
      const ok =
        (k === 0 && kinds.has('pi')) ||
        (po && kinds.has('po')) ||
        (k === 1 && !po && kinds.has('internal')) ||
        (k === 2 && !po && kinds.has('branch'));
      if (ok) out.push(n);
    }
    return out;
  }, [table, kinds, query]);
}

/**
 * Two-dimensional windowed grid over vectors × nets. Values arrive in 64 × 64 blocks.
 */
function MatrixGrid({ runKey, nets, vectorCount, table, transposed }) {
  const parentRef = useRef(null);
  const pending = useRef(new Set());
  // Loaded blocks ("vb:nb") and vector labels per vector block; replaced immutably.
  const [loaded, setLoaded] = useState(() => ({ blocks: new Map(), info: new Map() }));

  const rowCount = transposed ? nets.length : vectorCount;
  const colCount = transposed ? vectorCount : nets.length;
  const rowHeaderW = transposed ? 120 : 150;

  // The React Compiler is not used, so TanStack Virtual's unmemoizable API is fine here.
  // eslint-disable-next-line react-hooks/incompatible-library
  const rowV = useVirtualizer({
    count: rowCount,
    getScrollElement: () => parentRef.current,
    estimateSize: () => ROW_H,
    overscan: 10,
  });
  const colV = useVirtualizer({
    horizontal: true,
    count: colCount,
    getScrollElement: () => parentRef.current,
    estimateSize: () => COL_W,
    overscan: 6,
  });
  const vRows = rowV.getVirtualItems();
  const vCols = colV.getVirtualItems();

  // Fetch the blocks that cover the visible window.
  const r0 = vRows[0]?.index ?? 0;
  const r1 = vRows.at(-1)?.index ?? -1;
  const c0 = vCols[0]?.index ?? 0;
  const c1 = vCols.at(-1)?.index ?? -1;
  useEffect(() => {
    const [v0, v1, n0, n1] = transposed ? [c0, c1, r0, r1] : [r0, r1, c0, c1];
    if (v1 < 0 || n1 < 0) return;
    for (let vb = Math.floor(v0 / BLOCK); vb <= Math.floor(v1 / BLOCK); vb++) {
      for (let nb = Math.floor(n0 / BLOCK); nb <= Math.floor(n1 / BLOCK); nb++) {
        const key = `${vb}:${nb}`;
        if (loaded.blocks.has(key) || pending.current.has(key)) continue;
        pending.current.add(key);
        getSimSession()
          .request('getRows', {
            runKey,
            view: 'tv',
            start: vb * BLOCK,
            count: BLOCK,
            nets: nets.slice(nb * BLOCK, nb * BLOCK + BLOCK),
          })
          .then((block) =>
            setLoaded((prev) => ({
              blocks: new Map(prev.blocks).set(key, block),
              info: prev.info.has(vb)
                ? prev.info
                : new Map(prev.info).set(vb, { inputs: block.inputs, times: block.times }),
            })),
          )
          .catch(() => {})
          .finally(() => pending.current.delete(key));
      }
    }
  }, [runKey, nets, transposed, r0, r1, c0, c1, loaded]);

  const valueAt = (v, j) => {
    const vb = Math.floor(v / BLOCK);
    const nb = Math.floor(j / BLOCK);
    const block = loaded.blocks.get(`${vb}:${nb}`);
    if (!block) return -1;
    return block.values[(v - vb * BLOCK) * block.width + (j - nb * BLOCK)];
  };
  const vectorLabel = (v) => {
    const info = loaded.info.get(Math.floor(v / BLOCK));
    const i = v % BLOCK;
    return {
      title: `v${v + 1}`,
      time: info?.times ? info.times[i] : null,
      input: info?.inputs[i] ?? '',
    };
  };
  const netLabel = (j) => table.names[nets[j]];
  const netKind = (j) => {
    const n = nets[j];
    return table.kind[n] === 0
      ? 'PI'
      : table.isPO[n]
        ? 'PO'
        : table.kind[n] === 2
          ? 'branch'
          : table.types[n];
  };

  const cell = (rowIdx, colIdx) => {
    const [v, j] = transposed ? [colIdx, rowIdx] : [rowIdx, colIdx];
    const x = valueAt(v, j);
    if (x < 0) return <span className="text-muted">·</span>;
    return (
      <span
        className="grid h-5 w-7 place-items-center rounded font-mono text-xs font-semibold"
        style={{ color: `var(--gw-${KEYS[x]})`, backgroundColor: `var(--gw-${KEYS[x]}-soft)` }}
      >
        {'01UZ'[x]}
      </span>
    );
  };

  return (
    <div
      ref={parentRef}
      role="table"
      aria-label={transposed ? 'Net values: nets by vector' : 'Net values: vectors by net'}
      aria-rowcount={rowCount + 1}
      aria-colcount={colCount + 1}
      tabIndex={0}
      className="relative h-[min(60vh,560px)] overflow-auto rounded-xl border border-separator outline-none focus-visible:ring-2 focus-visible:ring-focus"
    >
      <div
        style={{
          width: rowHeaderW + colV.getTotalSize(),
          height: HEAD_H + rowV.getTotalSize(),
          position: 'relative',
        }}
      >
        {/* Column headers */}
        <div
          role="row"
          aria-rowindex={1}
          className="sticky top-0 z-20 bg-surface-secondary"
          style={{ height: HEAD_H, width: '100%' }}
        >
          <div
            role="columnheader"
            className="sticky start-0 z-30 flex h-full items-center border-e border-b border-separator bg-surface-secondary px-2 text-xs font-medium text-muted"
            style={{ width: rowHeaderW }}
          >
            {transposed ? 'Net \\ vector' : 'Vector \\ net'}
          </div>
          {vCols.map((c) => {
            const label = transposed ? vectorLabel(c.index) : null;
            return (
              <div
                key={c.key}
                role="columnheader"
                aria-colindex={c.index + 2}
                className="absolute top-0 flex h-full flex-col items-center justify-center border-b border-separator text-xs"
                style={{ left: rowHeaderW + c.start, width: c.size }}
                title={
                  transposed
                    ? `${label.title}${label.time != null ? ` @${label.time}` : ''} ${label.input}`
                    : `${netLabel(c.index)} (${netKind(c.index)})`
                }
              >
                {transposed ? (
                  <>
                    <span className="font-medium">{label.title}</span>
                    {label.time != null && (
                      <span className="text-[10px] text-muted">@{label.time}</span>
                    )}
                  </>
                ) : (
                  <>
                    <span className="max-w-full truncate font-mono font-medium">
                      {netLabel(c.index)}
                    </span>
                    <span className="text-[10px] text-muted">{netKind(c.index)}</span>
                  </>
                )}
              </div>
            );
          })}
        </div>
        {/* Rows */}
        {vRows.map((r) => {
          const label = transposed ? null : vectorLabel(r.index);
          return (
            <div
              key={r.key}
              role="row"
              aria-rowindex={r.index + 2}
              className={`absolute start-0 ${r.index % 2 ? 'bg-surface-secondary/40' : ''}`}
              style={{ top: HEAD_H + r.start, height: r.size, width: '100%' }}
            >
              <div
                role="rowheader"
                className="sticky start-0 z-10 flex h-full items-center gap-2 border-e border-separator bg-surface px-2 text-xs"
                style={{ width: rowHeaderW }}
              >
                {transposed ? (
                  <>
                    <span className="font-mono font-medium">{netLabel(r.index)}</span>
                    <span className="text-muted">{netKind(r.index)}</span>
                  </>
                ) : (
                  <>
                    <span className="font-medium">{label.title}</span>
                    {label.time != null && (
                      <span className="text-muted tabular">@{label.time}</span>
                    )}
                    <span className="truncate font-mono text-muted" title={label.input}>
                      {label.input}
                    </span>
                  </>
                )}
              </div>
              {vCols.map((c) => (
                <div
                  key={c.key}
                  role="cell"
                  aria-colindex={c.index + 2}
                  className="absolute top-0 grid h-full place-items-center"
                  style={{ left: rowHeaderW + c.start, width: c.size }}
                >
                  {cell(r.index, c.index)}
                </div>
              ))}
            </div>
          );
        })}
      </div>
    </div>
  );
}

const KIND_OPTIONS = [
  ['pi', 'PIs'],
  ['po', 'POs'],
  ['internal', 'Internal'],
  ['branch', 'Branches'],
];

export default function NetValuesTable({ result, netTable }) {
  const [kinds, setKinds] = useState(() => new Set(['pi', 'po', 'internal', 'branch']));
  const [query, setQuery] = useState('');
  const [transposed, setTransposed] = useState(false);
  const nets = useVisibleNets(netTable, kinds, query);
  const { summary } = result;

  if (!summary.tv) {
    return (
      <Empty
        title="No true-value results in this run"
        action={
          <Button
            onPress={() => {
              useSim.setState({ mode: 'both' });
              runSimulation();
            }}
          >
            Run true value and gate delay
          </Button>
        }
      >
        The last run used gate-delay mode only.
      </Empty>
    );
  }
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-end gap-3">
        <ToggleButtonGroup
          aria-label="Net kinds"
          selectionMode="multiple"
          size="sm"
          selectedKeys={kinds}
          onSelectionChange={(k) => setKinds(new Set([...k].map(String)))}
        >
          {KIND_OPTIONS.map(([id, label], i) => (
            <ToggleButton key={id} id={id}>
              {i > 0 && <ToggleButtonGroup.Separator />}
              {label}
            </ToggleButton>
          ))}
        </ToggleButtonGroup>
        <SearchField value={query} onChange={setQuery} className="w-44">
          <Label className="text-xs">Net</Label>
          <SearchField.Group>
            <SearchField.SearchIcon />
            <SearchField.Input placeholder="name or alias" />
            <SearchField.ClearButton />
          </SearchField.Group>
        </SearchField>
        <Button
          size="sm"
          variant="secondary"
          onPress={() => setTransposed((t) => !t)}
          aria-pressed={transposed}
        >
          <IconSwap /> Transpose
        </Button>
        <span className="text-sm text-muted tabular">
          {nets.length.toLocaleString('en')} nets × {summary.rowCount.toLocaleString('en')} vectors
        </span>
        <Button
          size="sm"
          variant="ghost"
          className="ms-auto"
          onPress={() => exportResult('tv-csv')}
        >
          <IconDownload /> Export CSV
        </Button>
      </div>
      {nets.length === 0 ? (
        <Empty title="No nets match these filters" />
      ) : (
        <MatrixGrid
          key={`${result.runKey}:${transposed}:${nets.length}:${query}:${[...kinds].sort().join()}`}
          runKey={result.runKey}
          nets={nets}
          vectorCount={summary.rowCount}
          table={netTable}
          transposed={transposed}
        />
      )}
    </div>
  );
}
