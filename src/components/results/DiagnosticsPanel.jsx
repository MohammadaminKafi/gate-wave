import { Card } from '@heroui/react';
import { useShallow } from 'zustand/shallow';
import { useSim } from '../../state/store.js';
import { DiagnosticList } from '../common/DiagnosticList.jsx';
import { IconError, IconInfo, IconWarning } from '../common/icons.jsx';

const SLOT_LABEL = { circuit: 'Circuit', waveform: 'Input waveform', patterns: 'Test patterns' };
const LOG_ICON = { error: IconError, warning: IconWarning, info: IconInfo };
const LOG_COLOR = { error: 'text-danger', warning: 'text-warning', info: 'text-muted' };

export default function DiagnosticsPanel() {
  const { slots, result, log } = useSim(
    useShallow((s) => ({ slots: s.slots, result: s.result, log: s.log })),
  );
  const runDiagnostics = [
    ...(result?.summary.tv?.diagnostics ?? []),
    ...(result?.summary.delay?.diagnostics ?? []),
  ];
  const sections = Object.keys(SLOT_LABEL)
    .map((id) => ({ id, slot: slots[id] }))
    .filter(({ slot }) => slot.diagnostics.length || slot.error);

  return (
    <div className="flex flex-col gap-4">
      {sections.length === 0 && runDiagnostics.length === 0 && (
        <p className="text-sm text-muted">No parser or run diagnostics.</p>
      )}
      {sections.map(({ id, slot }) => (
        <Card key={id}>
          <Card.Header>
            <Card.Title>
              {SLOT_LABEL[id]}: {slot.name}
            </Card.Title>
            <Card.Description>Select an entry to open the editor at that line.</Card.Description>
          </Card.Header>
          <Card.Content>
            {slot.error && <p className="text-sm text-danger">{slot.error}</p>}
            <DiagnosticList
              diagnostics={slot.diagnostics}
              onSelect={(d) => useSim.setState({ editor: { slot: id, line: d.line } })}
            />
          </Card.Content>
        </Card>
      ))}
      {runDiagnostics.length > 0 && (
        <Card>
          <Card.Header>
            <Card.Title>Last run</Card.Title>
          </Card.Header>
          <Card.Content>
            <DiagnosticList diagnostics={runDiagnostics} />
          </Card.Content>
        </Card>
      )}
      <Card>
        <Card.Header>
          <Card.Title>Log</Card.Title>
          <Card.Description>Parsing, runs and timings in this session.</Card.Description>
        </Card.Header>
        <Card.Content>
          {log.length === 0 ? (
            <p className="text-sm text-muted">Nothing yet.</p>
          ) : (
            <ol className="max-h-80 overflow-auto font-mono text-xs" aria-live="polite">
              {[...log].reverse().map((e) => {
                const Icon = LOG_ICON[e.level] ?? IconInfo;
                return (
                  <li
                    key={e.id}
                    className="flex gap-2 border-b border-separator py-1 last:border-0"
                  >
                    <Icon
                      className={`mt-0.5 size-3.5 shrink-0 ${LOG_COLOR[e.level]}`}
                      aria-label={e.level}
                      role="img"
                    />
                    <time className="shrink-0 text-muted" dateTime={new Date(e.at).toISOString()}>
                      {new Date(e.at).toLocaleTimeString()}
                    </time>
                    <span>{e.message}</span>
                  </li>
                );
              })}
            </ol>
          )}
        </Card.Content>
      </Card>
    </div>
  );
}
