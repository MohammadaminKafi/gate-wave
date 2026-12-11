import { useMemo, useRef, useState } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import { Label, SearchField, Switch } from '@heroui/react';
import { ValueBadge, ValueChange } from '../common/ValueBadge.jsx';
import { searchNets } from '../results/netSearch.js';
import { gateInputs, gatesByLevel } from './model.js';
import { t } from '../../i18n/en.js';

const S = t.schematic;
const ROW_H = 36;
const HEAD_H = 32;
const COLS = 'grid grid-cols-[minmax(5rem,1fr)_4.5rem_3.5rem_minmax(12rem,3fr)_6rem] gap-2';

/**
 * Every gate with the value on each input and on its output — the table form of the schematic,
 * for any circuit size and for keyboard and screen-reader users.
 */
export default function GateTable({ netTable, values, changedOld, poSet, selected, onSelect }) {
  const all = useMemo(() => gatesByLevel(netTable), [netTable]);
  const [query, setQuery] = useState('');
  const [changedOnly, setChangedOnly] = useState(false);
  const rows = useMemo(() => {
    const matched = searchNets(netTable, query);
    const allow = matched ? new Set(matched) : null;
    return all.filter(
      (g) => (!allow || allow.has(g)) && (!changedOnly || (changedOld && changedOld.has(g))),
    );
  }, [all, netTable, query, changedOnly, changedOld]);
  const parentRef = useRef(null);
  // The React Compiler is not used, so TanStack Virtual's unmemoizable API is fine here.
  // eslint-disable-next-line react-hooks/incompatible-library
  const virtual = useVirtualizer({
    count: rows.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => ROW_H,
    overscan: 12,
  });
  const value = (net) => {
    if (!values) return null;
    const old = changedOld?.get(netTable.stemOf[net]);
    return old != null ? (
      <ValueChange from={old} to={values[net]} />
    ) : (
      <ValueBadge value={values[net]} />
    );
  };

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-end gap-3">
        <SearchField value={query} onChange={setQuery} className="w-56">
          <Label className="text-xs text-muted">{S.searchGates}</Label>
          <SearchField.Group>
            <SearchField.SearchIcon />
            <SearchField.Input placeholder={S.searchPlaceholder} />
            <SearchField.ClearButton />
          </SearchField.Group>
        </SearchField>
        {values && changedOld && (
          <Switch isSelected={changedOnly} onChange={setChangedOnly}>
            <Switch.Content>
              <Switch.Control>
                <Switch.Thumb />
              </Switch.Control>
              <Label>{S.changedOnly}</Label>
            </Switch.Content>
          </Switch>
        )}
        <span className="ms-auto text-xs text-muted">{S.gatesShown(rows.length, all.length)}</span>
      </div>
      <div
        ref={parentRef}
        role="table"
        aria-label={S.gatesAria}
        aria-rowcount={rows.length + 1}
        tabIndex={0}
        className="relative h-[min(60vh,560px)] overflow-auto rounded-xl border border-separator outline-none focus-visible:ring-2 focus-visible:ring-focus"
      >
        <div style={{ height: HEAD_H + virtual.getTotalSize(), position: 'relative' }}>
          <div
            role="row"
            aria-rowindex={1}
            className={`${COLS} sticky top-0 z-10 items-center border-b border-separator bg-surface-secondary px-3 text-xs font-medium text-muted`}
            style={{ height: HEAD_H }}
          >
            <span role="columnheader">{S.colGate}</span>
            <span role="columnheader">{S.colType}</span>
            <span role="columnheader">{S.colLevel}</span>
            <span role="columnheader">{S.colInputs}</span>
            <span role="columnheader">{S.colOutput}</span>
          </div>
          {virtual.getVirtualItems().map((r) => {
            const g = rows[r.index];
            const isSel = selected?.kind === 'gate' && selected.net === g;
            return (
              <div
                key={g}
                role="row"
                aria-rowindex={r.index + 2}
                className={`${COLS} absolute start-0 w-full items-center px-3 text-sm ${
                  isSel ? 'bg-accent/10' : r.index % 2 ? 'bg-surface-secondary/40' : ''
                }`}
                style={{ top: HEAD_H + r.start, height: r.size }}
              >
                <span role="rowheader" className="truncate">
                  <button
                    type="button"
                    className="font-mono text-accent underline-offset-2 hover:underline"
                    onClick={() => onSelect({ kind: 'gate', net: g })}
                  >
                    {netTable.names[g]}
                  </button>
                  {poSet.has(g) && <span className="ms-1 text-xs text-muted">{S.poTag}</span>}
                </span>
                <span role="cell">{netTable.types[g]}</span>
                <span role="cell" className="tabular">
                  {netTable.level[g]}
                </span>
                <span
                  role="cell"
                  className="flex flex-wrap items-center gap-x-3 gap-y-0.5 overflow-hidden"
                >
                  {gateInputs(netTable, g).map((n, i) => (
                    <span key={i} className="inline-flex items-center gap-1">
                      <span className="font-mono text-xs text-muted">{netTable.names[n]}</span>
                      {value(n)}
                    </span>
                  ))}
                </span>
                <span role="cell">{value(g)}</span>
              </div>
            );
          })}
        </div>
        {rows.length === 0 && (
          <p className="absolute inset-x-0 top-16 text-center text-sm text-muted">{S.noGates}</p>
        )}
      </div>
    </div>
  );
}
