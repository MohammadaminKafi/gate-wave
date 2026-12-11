import { useState } from 'react';
import { Link as RouterLink } from 'react-router';
import { Button, Card, Chip, ProgressBar, Table, toast } from '@heroui/react';
import { getSimSession } from '../../workers/simClient.js';
import { downloadFile } from '../../services/files.js';
import { IconDownload, IconPlay } from '../common/icons.jsx';
import { t } from '../../i18n/en.js';

const COUNT = 32;
const B = t.batch;
const DASH = t.common.dash;

/** CSV export of the batch table (a data format: its header is not translated). */
function toCsv(rows) {
  const head =
    'circuit,ok,pis,pos,gates,vectors,events,changes,settle_time,critical_delay,unsettled_vectors,final_equals_true_value,wall_ms';
  const lines = rows.map((r) =>
    r.ok
      ? [
          r.name,
          'yes',
          r.pis,
          r.pos,
          r.gates,
          r.vectors,
          r.events,
          r.changes,
          r.settleTime,
          r.criticalDelay,
          r.unsettled,
          r.consistent ? 'yes' : 'no',
          r.wallMs.toFixed(1),
        ].join(',')
      : [r.name, 'no', '', '', '', '', '', '', '', '', '', '', ''].join(','),
  );
  return `${[head, ...lines].join('\n')}\n`;
}

/**
 * "Run all samples" (spec §4 Could): every loaded sample with 32 random vectors seeded by its
 * name, true value and gate delay, in a separate worker so the page stays responsive.
 */
export default function BatchRun({ files }) {
  const [state, setState] = useState({ running: false, progress: null, rows: null });
  const ready = files.filter((f) => f.text);

  const run = async () => {
    setState({ running: true, progress: { done: 0, total: ready.length }, rows: null });
    try {
      const res = await getSimSession().withDisposableWorker((client) =>
        client.request(
          'batch',
          { items: ready.map((f) => ({ name: f.name, text: f.text })), count: COUNT },
          { onProgress: (p) => setState((s) => ({ ...s, progress: p })) },
        ),
      );
      setState({ running: false, progress: null, rows: res.rows });
      const bad = res.rows.filter((r) => r.ok && !r.consistent).length;
      if (bad) toast.danger(B.failedCheck(bad));
      else toast.success(B.allPassed(res.rows.filter((r) => r.ok).length));
    } catch (e) {
      setState({ running: false, progress: null, rows: null });
      toast.danger(B.failed, { description: e.message });
    }
  };

  return (
    <Card data-tour="batch-run" data-done={state.rows ? '' : undefined}>
      <Card.Header className="flex-row flex-wrap items-start justify-between gap-2">
        <div>
          <Card.Title>{B.title}</Card.Title>
          <Card.Description>{B.description(COUNT)}</Card.Description>
        </div>
        <div className="flex gap-2">
          {state.rows && (
            <Button
              size="sm"
              variant="secondary"
              onPress={() => downloadFile(toCsv(state.rows), 'gatewave_batch.csv', 'text/csv')}
            >
              <IconDownload /> {B.csv}
            </Button>
          )}
          <Button
            size="sm"
            onPress={run}
            isPending={state.running}
            isDisabled={ready.length === 0}
            data-tour="batch-run-button"
          >
            <IconPlay /> {B.run(ready.length)}
          </Button>
        </div>
      </Card.Header>
      <Card.Content>
        {state.running && (
          <ProgressBar
            aria-label={B.progressAria}
            value={state.progress?.done ?? 0}
            maxValue={state.progress?.total ?? ready.length}
            size="sm"
          >
            <ProgressBar.Track>
              <ProgressBar.Fill />
            </ProgressBar.Track>
          </ProgressBar>
        )}
        {state.rows && (
          <Table>
            <Table.ScrollContainer>
              <Table.Content aria-label={B.aria} className="min-w-[760px]">
                <Table.Header>
                  <Table.Column isRowHeader id="name">
                    {B.columns.circuit}
                  </Table.Column>
                  <Table.Column id="size">{B.columns.size}</Table.Column>
                  <Table.Column id="events">{B.columns.events}</Table.Column>
                  <Table.Column id="changes">{B.columns.changes}</Table.Column>
                  <Table.Column id="settle">{B.columns.settled}</Table.Column>
                  <Table.Column id="check">{B.columns.check}</Table.Column>
                  <Table.Column id="time">{B.columns.time}</Table.Column>
                  <Table.Column id="open">{B.columns.open}</Table.Column>
                </Table.Header>
                <Table.Body items={state.rows.map((r) => ({ ...r, id: r.name }))}>
                  {(r) => (
                    <Table.Row id={r.id}>
                      <Table.Cell className="font-mono">{r.name}</Table.Cell>
                      <Table.Cell className="tabular">
                        {r.ok ? `${r.pis} / ${r.pos} / ${r.gates}` : DASH}
                      </Table.Cell>
                      <Table.Cell className="tabular">
                        {r.ok ? r.events.toLocaleString('en') : DASH}
                      </Table.Cell>
                      <Table.Cell className="tabular">
                        {r.ok ? r.changes.toLocaleString('en') : DASH}
                      </Table.Cell>
                      <Table.Cell className="tabular">
                        {r.ok ? B.settledAt(Math.max(0, r.settleTime)) : DASH}
                      </Table.Cell>
                      <Table.Cell>
                        {!r.ok ? (
                          <Chip size="sm" color="danger" variant="soft">
                            {B.parseError}
                          </Chip>
                        ) : r.consistent ? (
                          <Chip size="sm" color="success" variant="soft">
                            {B.yes}
                          </Chip>
                        ) : (
                          <Chip size="sm" color="danger" variant="soft">
                            {B.no}
                          </Chip>
                        )}
                      </Table.Cell>
                      <Table.Cell className="tabular">
                        {r.ok ? t.summary.ms(r.wallMs) : DASH}
                      </Table.Cell>
                      <Table.Cell>
                        <RouterLink
                          className="text-accent underline"
                          to={`/simulate?sample=${encodeURIComponent(r.name.replace(/\.isc$/, ''))}&stimulus=random:${COUNT}&mode=both&run=1`}
                        >
                          {B.columns.open}
                        </RouterLink>
                      </Table.Cell>
                    </Table.Row>
                  )}
                </Table.Body>
              </Table.Content>
            </Table.ScrollContainer>
          </Table>
        )}
      </Card.Content>
    </Card>
  );
}
