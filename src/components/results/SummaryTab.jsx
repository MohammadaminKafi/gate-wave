import { useState } from 'react';
import { Alert, Card, Chip, Skeleton, Table } from '@heroui/react';
import { getSimSession } from '../../workers/simClient.js';
import { useAsync } from '../../hooks/useAsync.js';
import { ValueBadge } from '../common/ValueBadge.jsx';
import Pager from './Pager.jsx';

const PAGE = 100;
/** Above this many POs the tables show one compact "PO vector" column instead of a column each. */
const PO_COLUMNS_MAX = 16;
const chars = (values) => Array.from(values, (v) => '01UZ'[v]).join('');
const STATUS = ['settled', 'did not settle before the next input', 'incomplete (run stopped)'];
const fmt = (n) => Number(n).toLocaleString('en');

function PoHeader({ names }) {
  if (names.length > PO_COLUMNS_MAX) {
    return [
      <Table.Column key="po-vector" id="po-vector">
        PO vector ({names.length} outputs)
      </Table.Column>,
    ];
  }
  return names.map((n) => (
    <Table.Column key={`po-${n}`} id={`po-${n}`} minWidth={48}>
      <span className="font-mono">{n}</span>
    </Table.Column>
  ));
}

/** One badge per PO, or a single compact string when there are many POs. */
function PoCells({ id, values, names }) {
  if (names.length > PO_COLUMNS_MAX) {
    return [
      <Table.Cell
        key={`${id}-po`}
        className="max-w-[40ch] overflow-x-auto font-mono whitespace-nowrap"
      >
        {chars(values)}
      </Table.Cell>,
    ];
  }
  return values.map((v, j) => (
    <Table.Cell key={`${id}-${names[j]}`}>
      <ValueBadge value={v} />
    </Table.Cell>
  ));
}

function TrueValueTable({ result, poNames }) {
  const [page, setPage] = useState(0);
  const { runKey, summary } = result;
  const { data } = useAsync(`${runKey}:po:${page}`, () =>
    getSimSession().request('getRows', { runKey, view: 'po', start: page * PAGE, count: PAGE }),
  );
  const P = poNames.length;
  if (!data) return <Skeleton className="h-32 rounded-xl" />;
  const rows = data.inputs.map((input, i) => ({
    id: data.start + i,
    input,
    time: data.times ? data.times[i] : null,
    po: Array.from(data.values.subarray(i * P, (i + 1) * P)),
  }));
  return (
    <div className="flex flex-col gap-2">
      <Table>
        <Table.ScrollContainer>
          <Table.Content aria-label="Primary outputs per vector (true value)" className="min-w-max">
            <Table.Header>
              <Table.Column isRowHeader id="vector">
                Vector
              </Table.Column>
              <Table.Column id="time">Time</Table.Column>
              <Table.Column id="input">Input</Table.Column>
              {PoHeader({ names: poNames })}
            </Table.Header>
            <Table.Body items={rows}>
              {(r) => (
                <Table.Row id={r.id}>
                  <Table.Cell>{r.id + 1}</Table.Cell>
                  <Table.Cell className="tabular">{r.time ?? '–'}</Table.Cell>
                  <Table.Cell className="font-mono">{r.input}</Table.Cell>
                  {PoCells({ id: r.id, values: r.po, names: poNames })}
                </Table.Row>
              )}
            </Table.Body>
          </Table.Content>
        </Table.ScrollContainer>
      </Table>
      {summary.rowCount > PAGE && (
        <Pager
          page={page}
          pageSize={PAGE}
          total={summary.rowCount}
          onPage={setPage}
          unit="vectors"
        />
      )}
    </div>
  );
}

function SettleTable({ result, poNames }) {
  const [page, setPage] = useState(0);
  const { runKey, summary } = result;
  const { data } = useAsync(`${runKey}:settle:${page}`, () =>
    getSimSession().request('getRows', { runKey, view: 'settle', start: page * PAGE, count: PAGE }),
  );
  const P = poNames.length;
  if (!data) return <Skeleton className="h-32 rounded-xl" />;
  const rows = data.inputs.map((input, i) => ({
    id: data.start + i,
    input,
    time: data.times[i],
    last: data.lastChange[i],
    state: data.state[i],
    po: Array.from(data.values.subarray(i * P, (i + 1) * P)),
  }));
  return (
    <div className="flex flex-col gap-2">
      <Table>
        <Table.ScrollContainer>
          <Table.Content aria-label="Settle report per vector (gate delay)" className="min-w-max">
            <Table.Header>
              <Table.Column isRowHeader id="vector">
                Vector
              </Table.Column>
              <Table.Column id="time">Applied at</Table.Column>
              <Table.Column id="input">Input</Table.Column>
              <Table.Column id="last">Last change</Table.Column>
              <Table.Column id="status">Status</Table.Column>
              {PoHeader({ names: poNames })}
            </Table.Header>
            <Table.Body items={rows}>
              {(r) => (
                <Table.Row id={r.id}>
                  <Table.Cell>{r.id + 1}</Table.Cell>
                  <Table.Cell className="tabular">{r.time}</Table.Cell>
                  <Table.Cell className="font-mono">{r.input}</Table.Cell>
                  <Table.Cell className="tabular">{r.last < 0 ? '–' : r.last}</Table.Cell>
                  <Table.Cell>
                    <Chip size="sm" variant="soft" color={r.state === 0 ? 'success' : 'warning'}>
                      {STATUS[r.state]}
                    </Chip>
                  </Table.Cell>
                  {PoCells({ id: r.id, values: r.po, names: poNames })}
                </Table.Row>
              )}
            </Table.Body>
          </Table.Content>
        </Table.ScrollContainer>
      </Table>
      <p className="text-xs text-muted">
        PO columns show the outputs at the end of each vector&apos;s window, just before the next
        vector is applied.
      </p>
      {summary.rowCount > PAGE && (
        <Pager
          page={page}
          pageSize={PAGE}
          total={summary.rowCount}
          onPage={setPage}
          unit="vectors"
        />
      )}
    </div>
  );
}

function FinalPOs({ result, poNames }) {
  const { runKey, summary } = result;
  const { data } = useAsync(`${runKey}:final`, () =>
    getSimSession().request('getRows', { runKey, view: 'final' }),
  );
  if (!data) return <Skeleton className="h-8 w-48 rounded-lg" />;
  if (poNames.length > 64) {
    return (
      <p className="max-h-40 overflow-auto rounded-lg border border-separator p-2 font-mono text-xs leading-6">
        {summary.poNets.map((n, j) => `${poNames[j]}=${'01UZ'[data.values[n]]}`).join('  ')}
      </p>
    );
  }
  return (
    <div className="flex flex-wrap gap-3">
      {summary.poNets.map((n, j) => (
        <span
          key={n}
          className="inline-flex items-center gap-1.5 rounded-lg border border-separator px-2 py-1"
        >
          <span className="font-mono text-sm">{poNames[j]}</span>
          <ValueBadge value={data.values[n]} />
        </span>
      ))}
    </div>
  );
}

export default function SummaryTab({ result, netTable }) {
  const { summary } = result;
  const poNames = summary.poNets.map((n) => netTable?.names[n] ?? String(n));
  const d = summary.delay;
  return (
    <div className="flex flex-col gap-4">
      {summary.consistent != null && (
        <Alert status={summary.consistent ? 'success' : 'danger'}>
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Title>
              {summary.consistent
                ? 'Final state = true value of the last vector ✓'
                : 'Final state differs from the true value of the last vector'}
            </Alert.Title>
            <Alert.Description>
              The gate-delay run ended in the same state as a zero-delay evaluation of vector{' '}
              {summary.rowCount} (spec invariant AT-11).
            </Alert.Description>
          </Alert.Content>
        </Alert>
      )}
      {d && (
        <Card>
          <Card.Header>
            <Card.Title>Gate delay (transport)</Card.Title>
            <Card.Description>
              {d.status === 'capped'
                ? `Stopped at t=${d.stoppedAt}: ${d.stoppedBy === 'maxEvents' ? 'event' : 'trace row'} limit reached. Results are partial.`
                : d.settleTime < 0
                  ? 'No value changed.'
                  : `Settled at t=${d.settleTime} after ${fmt(d.changes)} changes.`}
              {d.autoSpaced &&
                ` Rows had no time column and were applied every ${summary.options.autoSpacing} units.`}
            </Card.Description>
          </Card.Header>
          <Card.Content className="gap-4">
            <div>
              <p className="mb-2 text-sm font-medium">Final primary outputs</p>
              <FinalPOs result={result} poNames={poNames} />
            </div>
            <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
              <div>
                <dt className="text-xs text-muted">Events processed</dt>
                <dd className="tabular">{fmt(d.stats.eventsProcessed)}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted">Max queue size</dt>
                <dd className="tabular">{fmt(d.stats.maxQueueSize)}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted">Trace rows</dt>
                <dd className="tabular">{fmt(d.changes)}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted">Wall-clock time</dt>
                <dd className="tabular">
                  {d.stats.wallMs != null ? `${d.stats.wallMs.toFixed(1)} ms` : '–'}
                </dd>
              </div>
            </dl>
            <SettleTable result={result} poNames={poNames} />
          </Card.Content>
        </Card>
      )}
      {summary.tv && (
        <Card>
          <Card.Header>
            <Card.Title>True value</Card.Title>
            <Card.Description>
              Primary outputs of each vector, evaluated with zero delay.
            </Card.Description>
          </Card.Header>
          <Card.Content>
            <TrueValueTable result={result} poNames={poNames} />
          </Card.Content>
        </Card>
      )}
    </div>
  );
}
