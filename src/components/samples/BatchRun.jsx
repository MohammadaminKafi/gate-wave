import { useState } from 'react';
import { Link as RouterLink } from 'react-router';
import { Button, Card, Chip, ProgressBar, Table, toast } from '@heroui/react';
import { getSimSession } from '../../workers/simClient.js';
import { downloadFile } from '../../services/files.js';
import { IconDownload, IconPlay } from '../common/icons.jsx';

const COUNT = 32;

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
      if (bad) toast.danger(`${bad} circuit(s) failed the consistency check`);
      else toast.success(`All ${res.rows.filter((r) => r.ok).length} circuits passed`);
    } catch (e) {
      setState({ running: false, progress: null, rows: null });
      toast.danger('Batch run failed', { description: e.message });
    }
  };

  return (
    <Card>
      <Card.Header className="flex-row flex-wrap items-start justify-between gap-2">
        <div>
          <Card.Title>Run all samples</Card.Title>
          <Card.Description>
            Each circuit gets {COUNT} random vectors seeded by its name (spaced so every vector
            settles), true value and gate delay, and the check that the final state equals the true
            value of the last vector.
          </Card.Description>
        </div>
        <div className="flex gap-2">
          {state.rows && (
            <Button
              size="sm"
              variant="secondary"
              onPress={() => downloadFile(toCsv(state.rows), 'gatewave_batch.csv', 'text/csv')}
            >
              <IconDownload /> CSV
            </Button>
          )}
          <Button size="sm" onPress={run} isPending={state.running} isDisabled={ready.length === 0}>
            <IconPlay /> Run all ({ready.length})
          </Button>
        </div>
      </Card.Header>
      <Card.Content>
        {state.running && (
          <ProgressBar
            aria-label="Batch progress"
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
              <Table.Content aria-label="Batch results" className="min-w-[760px]">
                <Table.Header>
                  <Table.Column isRowHeader id="name">
                    Circuit
                  </Table.Column>
                  <Table.Column id="size">PI / PO / gates</Table.Column>
                  <Table.Column id="events">Events</Table.Column>
                  <Table.Column id="changes">Changes</Table.Column>
                  <Table.Column id="settle">Settled at</Table.Column>
                  <Table.Column id="check">Final = true value</Table.Column>
                  <Table.Column id="time">Time</Table.Column>
                  <Table.Column id="open">Open</Table.Column>
                </Table.Header>
                <Table.Body items={state.rows.map((r) => ({ ...r, id: r.name }))}>
                  {(r) => (
                    <Table.Row id={r.id}>
                      <Table.Cell className="font-mono">{r.name}</Table.Cell>
                      <Table.Cell className="tabular">
                        {r.ok ? `${r.pis} / ${r.pos} / ${r.gates}` : '–'}
                      </Table.Cell>
                      <Table.Cell className="tabular">
                        {r.ok ? r.events.toLocaleString('en') : '–'}
                      </Table.Cell>
                      <Table.Cell className="tabular">
                        {r.ok ? r.changes.toLocaleString('en') : '–'}
                      </Table.Cell>
                      <Table.Cell className="tabular">
                        {r.ok ? `t=${Math.max(0, r.settleTime)}` : '–'}
                      </Table.Cell>
                      <Table.Cell>
                        {!r.ok ? (
                          <Chip size="sm" color="danger" variant="soft">
                            parse error
                          </Chip>
                        ) : r.consistent ? (
                          <Chip size="sm" color="success" variant="soft">
                            ✓ yes
                          </Chip>
                        ) : (
                          <Chip size="sm" color="danger" variant="soft">
                            ✗ no
                          </Chip>
                        )}
                      </Table.Cell>
                      <Table.Cell className="tabular">
                        {r.ok ? `${r.wallMs.toFixed(1)} ms` : '–'}
                      </Table.Cell>
                      <Table.Cell>
                        <RouterLink
                          className="text-accent underline"
                          to={`/simulate?sample=${encodeURIComponent(r.name.replace(/\.isc$/, ''))}&stimulus=random:${COUNT}&mode=both&run=1`}
                        >
                          Open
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
