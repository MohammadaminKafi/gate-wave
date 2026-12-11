import { useMemo, useState } from 'react';
import {
  Button,
  Label,
  NumberField,
  SearchField,
  Skeleton,
  Switch,
  Table,
  TableLayout,
  Virtualizer,
} from '@heroui/react';
import { getSimSession } from '../../workers/simClient.js';
import { useSettings } from '../../state/settings.js';
import { exportResult } from '../../state/actions.js';
import { useAsync } from '../../hooks/useAsync.js';
import { ValueBadge, ValueChange } from '../common/ValueBadge.jsx';
import { Empty } from '../common/Empty.jsx';
import { IconDownload } from '../common/icons.jsx';
import Pager from './Pager.jsx';
import { searchNets } from './netSearch.js';

const GROUP_PAGE = 100;
const KIND_TAG = ['PI', '', 'branch'];

function Toggle({ label, isSelected, onChange }) {
  return (
    <Switch isSelected={isSelected} onChange={onChange} size="sm">
      <Switch.Content>
        <Switch.Control>
          <Switch.Thumb />
        </Switch.Control>
        <Label className="text-sm">{label}</Label>
      </Switch.Content>
    </Switch>
  );
}

function TimeField({ label, value, onChange }) {
  return (
    <NumberField
      value={value ?? NaN}
      onChange={(v) => onChange(Number.isFinite(v) ? v : null)}
      minValue={0}
      className="w-28"
      formatOptions={{ useGrouping: false }}
    >
      <Label className="text-xs">{label}</Label>
      <NumberField.Group>
        <NumberField.Input />
      </NumberField.Group>
    </NumberField>
  );
}

function NetCell({ net, table }) {
  const kind = table?.kind[net];
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className="font-mono">{table?.names[net] ?? net}</span>
      {kind !== 1 && <span className="text-xs text-muted">{KIND_TAG[kind]}</span>}
      {table?.isPO[net] ? <span className="text-xs font-medium text-accent">PO</span> : null}
    </span>
  );
}

function FlatRows({ runKey, filter, filterKey, table, pageSize }) {
  const [page, setPage] = useState({ key: filterKey, n: 0 });
  const [highlight, setHighlight] = useState(null);
  const [goto, setGoto] = useState(null);
  const n = page.key === filterKey ? page.n : 0;
  const { data, stale } = useAsync(`${runKey}:trace:${filterKey}:${n}:${pageSize}`, () =>
    getSimSession().request('getRows', {
      runKey,
      view: 'trace',
      start: n * pageSize,
      count: pageSize,
      filter,
    }),
  );
  const rows = useMemo(() => {
    if (!data) return [];
    return Array.from(data.time, (t, i) => ({
      id: data.start + i,
      time: t,
      net: data.net[i],
      old: data.old[i],
      new: data.new[i],
    }));
  }, [data]);

  const jump = async () => {
    if (goto == null) return;
    const { index } = await getSimSession().request('locate', { runKey, filter, time: goto });
    setPage({ key: filterKey, n: Math.floor(index / pageSize) });
    setHighlight(index);
  };

  if (!data) return <Skeleton className="h-96 rounded-xl" />;
  if (data.total === 0) {
    return <Empty title="No changes match these filters" />;
  }
  return (
    <div className={`flex flex-col gap-2 ${stale ? 'opacity-70' : ''}`}>
      <Virtualizer layout={TableLayout} layoutOptions={{ rowHeight: 34, headingHeight: 36 }}>
        <Table>
          <Table.ScrollContainer>
            <Table.Content
              aria-label="Time trace"
              className="h-[min(60vh,560px)] min-w-[420px] overflow-auto"
            >
              <Table.Header className="h-full w-full">
                <Table.Column id="row" minWidth={70}>
                  #
                </Table.Column>
                <Table.Column id="time" isRowHeader minWidth={90}>
                  Time
                </Table.Column>
                <Table.Column id="net" minWidth={140}>
                  Net
                </Table.Column>
                <Table.Column id="change" minWidth={140}>
                  Old → new
                </Table.Column>
              </Table.Header>
              <Table.Body items={rows}>
                {(r) => (
                  <Table.Row
                    id={r.id}
                    className={r.id === highlight ? 'bg-accent-soft' : undefined}
                  >
                    <Table.Cell className="text-muted tabular">{r.id + 1}</Table.Cell>
                    <Table.Cell className="font-mono tabular">{r.time}</Table.Cell>
                    <Table.Cell>
                      <NetCell net={r.net} table={table} />
                    </Table.Cell>
                    <Table.Cell>
                      <ValueChange from={r.old} to={r.new} />
                    </Table.Cell>
                  </Table.Row>
                )}
              </Table.Body>
            </Table.Content>
          </Table.ScrollContainer>
        </Table>
      </Virtualizer>
      <Pager
        page={n}
        pageSize={pageSize}
        total={data.total}
        onPage={(p) => setPage({ key: filterKey, n: p })}
        unit="changes"
        extra={
          data.total !== data.totalUnfiltered
            ? ` (filtered from ${data.totalUnfiltered.toLocaleString('en')})`
            : ''
        }
      />
      <form
        className="flex items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          jump();
        }}
      >
        <TimeField label="Go to time" value={goto} onChange={setGoto} />
        <Button type="submit" size="sm" variant="secondary" isDisabled={goto == null}>
          Go
        </Button>
      </form>
    </div>
  );
}

function GroupedRows({ runKey, filter, filterKey, table }) {
  const [page, setPage] = useState({ key: filterKey, n: 0 });
  const n = page.key === filterKey ? page.n : 0;
  const { data, stale } = useAsync(`${runKey}:groups:${filterKey}:${n}`, () =>
    getSimSession().request('getRows', {
      runKey,
      view: 'traceGroups',
      start: n * GROUP_PAGE,
      count: GROUP_PAGE,
      filter,
    }),
  );
  if (!data) return <Skeleton className="h-96 rounded-xl" />;
  const groups = Array.from(data.time, (t, i) => ({
    id: data.start + i,
    time: t,
    from: data.offsets[i],
    to: data.offsets[i + 1],
    more: data.truncated[i],
  }));
  return (
    <div className={`flex flex-col gap-2 ${stale ? 'opacity-70' : ''}`}>
      <Table>
        <Table.ScrollContainer>
          <Table.Content aria-label="Time trace grouped by time" className="min-w-[420px]">
            <Table.Header>
              <Table.Column id="time" isRowHeader minWidth={80}>
                Time
              </Table.Column>
              <Table.Column id="changes">Changes (net: old → new)</Table.Column>
            </Table.Header>
            <Table.Body items={groups}>
              {(g) => (
                <Table.Row id={g.id}>
                  <Table.Cell className="align-top font-mono tabular">{g.time}</Table.Cell>
                  <Table.Cell>
                    <span className="flex flex-wrap gap-x-3 gap-y-1">
                      {Array.from({ length: g.to - g.from }, (_, k) => {
                        const i = g.from + k;
                        return (
                          <span key={i} className="inline-flex items-center gap-1">
                            <span className="font-mono text-sm">{table?.names[data.net[i]]}:</span>
                            <ValueBadge value={data.old[i]} />
                            <span aria-hidden="true">→</span>
                            <ValueBadge value={data.new[i]} />
                          </span>
                        );
                      })}
                      {g.more > 0 && <span className="text-xs text-muted">…and {g.more} more</span>}
                    </span>
                  </Table.Cell>
                </Table.Row>
              )}
            </Table.Body>
          </Table.Content>
        </Table.ScrollContainer>
      </Table>
      <Pager
        page={n}
        pageSize={GROUP_PAGE}
        total={data.total}
        onPage={(p) => setPage({ key: filterKey, n: p })}
        unit="time steps"
      />
    </div>
  );
}

export default function TraceTable({ result, netTable }) {
  const pageSize = useSettings((s) => s.rowsPerPage);
  const [hideBranches, setHideBranches] = useState(false);
  const [poOnly, setPoOnly] = useState(false);
  const [grouped, setGrouped] = useState(false);
  const [query, setQuery] = useState('');
  const [t0, setT0] = useState(null);
  const [t1, setT1] = useState(null);
  const nets = useMemo(() => searchNets(netTable, query), [netTable, query]);
  const filter = useMemo(
    () => ({ hideBranches, poOnly, nets, t0, t1 }),
    [hideBranches, poOnly, nets, t0, t1],
  );
  const filterKey = JSON.stringify([hideBranches, poOnly, query.trim().toLowerCase(), t0, t1]);
  const active = hideBranches || poOnly || nets || t0 != null || t1 != null;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-end gap-x-4 gap-y-3">
        <Toggle label="Hide branches" isSelected={hideBranches} onChange={setHideBranches} />
        <Toggle label="POs only" isSelected={poOnly} onChange={setPoOnly} />
        <Toggle label="Group by time" isSelected={grouped} onChange={setGrouped} />
        <SearchField value={query} onChange={setQuery} className="w-44">
          <Label className="text-xs">Net</Label>
          <SearchField.Group>
            <SearchField.SearchIcon />
            <SearchField.Input placeholder="name or alias" />
            <SearchField.ClearButton />
          </SearchField.Group>
        </SearchField>
        <TimeField label="From t" value={t0} onChange={setT0} />
        <TimeField label="To t" value={t1} onChange={setT1} />
        <Button
          size="sm"
          variant="ghost"
          className="ms-auto"
          onPress={() => exportResult('delay-csv', { filter: active ? filter : null })}
        >
          <IconDownload /> {active ? 'Export filtered CSV' : 'Export CSV'}
        </Button>
      </div>
      {nets && nets.length === 0 ? (
        <Empty title={`No net matches “${query}”`} />
      ) : grouped ? (
        <GroupedRows
          runKey={result.runKey}
          filter={filter}
          filterKey={filterKey}
          table={netTable}
        />
      ) : (
        <FlatRows
          runKey={result.runKey}
          filter={filter}
          filterKey={filterKey}
          table={netTable}
          pageSize={pageSize}
        />
      )}
    </div>
  );
}
