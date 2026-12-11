import { lazy, Suspense } from 'react';
import { Alert, Button, Skeleton, Tabs } from '@heroui/react';
import { useShallow } from 'zustand/shallow';
import { useSim } from '../../state/store.js';
import { useSettings } from '../../state/settings.js';
import { isResultStale, runSimulation } from '../../state/actions.js';
import { delaysLine } from '../../engine/formatters/common.js';
import { Empty } from '../common/Empty.jsx';
import { IconWave } from '../common/icons.jsx';
import SummaryTab from './SummaryTab.jsx';
import TraceTable from './TraceTable.jsx';
import NetValuesTable from './NetValuesTable.jsx';
import DiagnosticsPanel from './DiagnosticsPanel.jsx';
import ExportMenu from './ExportMenu.jsx';

const WaveformViewer = lazy(() => import('./WaveformViewer.jsx'));

const TABS = [
  ['summary', 'Summary'],
  ['nets', 'Net values'],
  ['trace', 'Time trace'],
  ['waves', 'Waveforms'],
  ['diagnostics', 'Diagnostics & log'],
];

function Banners({ result, stale }) {
  const o = result.summary.options;
  return (
    <div className="flex flex-col gap-2">
      {!result.available && (
        <Alert status="danger">
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Title>These results are no longer in memory</Alert.Title>
            <Alert.Description>
              The simulation worker was restarted. Run again to see the details.
            </Alert.Description>
          </Alert.Content>
          <Button size="sm" onPress={() => runSimulation()}>
            Run again
          </Button>
        </Alert>
      )}
      {stale && result.available && (
        <Alert status="warning">
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Title>Inputs or settings changed since this run</Alert.Title>
            <Alert.Description>The results below are from the previous inputs.</Alert.Description>
          </Alert.Content>
          <Button size="sm" variant="secondary" onPress={() => runSimulation()}>
            Re-run
          </Button>
        </Alert>
      )}
      {result.summary.delay && o.nonDefaultDelays && (
        <Alert status="accent">
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Title>Custom gate delays</Alert.Title>
            <Alert.Description className="font-mono text-xs">
              {delaysLine(o.delays, true)}
            </Alert.Description>
          </Alert.Content>
        </Alert>
      )}
    </div>
  );
}

export default function ResultsPanel() {
  const { result, tab, netTable, running } = useSim(
    useShallow((s) => ({
      result: s.result,
      tab: s.tab,
      netTable: s.netTable,
      running: s.run.status === 'running',
    })),
  );
  // Select raw fields: a selector that copies objects would never compare equal (render loop).
  const settings = useSettings(
    useShallow((s) => ({
      delays: s.delays,
      autoSpacing: s.autoSpacing,
      initialState: s.initialState,
      includeBranchesInTrace: s.includeBranchesInTrace,
      maxEvents: s.maxEvents,
      maxTraceRows: s.maxTraceRows,
    })),
  );
  const stale = useSim((s) => isResultStale(s, settings));
  const setTab = (k) => useSim.setState({ tab: String(k) });

  if (!result) {
    return (
      <section aria-label="Results" className="rounded-2xl border border-dashed border-separator">
        {running ? (
          <div className="space-y-3 p-6">
            <Skeleton className="h-6 w-1/3 rounded-lg" />
            <Skeleton className="h-40 w-full rounded-xl" />
          </div>
        ) : (
          <Empty title="No results yet" icon={<IconWave className="size-8 text-muted" />}>
            Load a circuit and a stimulus, choose a mode and press Run. Results appear here: PO
            values, every net, the time trace and waveforms.
          </Empty>
        )}
      </section>
    );
  }
  const { summary } = result;
  return (
    <section aria-label="Results" className="flex min-w-0 flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-lg font-semibold">
          Results: {summary.circuitName} · {summary.stimulusName}
        </h2>
        <span className="text-sm text-muted">
          {summary.mode === 'both'
            ? 'true value + gate delay'
            : summary.mode === 'tv'
              ? 'true value'
              : 'gate delay'}
        </span>
        <div className="ms-auto">
          <ExportMenu result={result} />
        </div>
      </div>
      <Banners result={result} stale={stale} />
      {result.available && (
        <Tabs selectedKey={tab} onSelectionChange={setTab} className="min-w-0">
          <Tabs.ListContainer className="overflow-x-auto">
            <Tabs.List aria-label="Result views">
              {TABS.map(([id, label], i) => (
                <Tabs.Tab key={id} id={id}>
                  {i > 0 && <Tabs.Separator />}
                  {label}
                  <Tabs.Indicator />
                </Tabs.Tab>
              ))}
            </Tabs.List>
          </Tabs.ListContainer>
          <Tabs.Panel id="summary" className="pt-4">
            <SummaryTab result={result} netTable={netTable} />
          </Tabs.Panel>
          <Tabs.Panel id="nets" className="pt-4">
            <NetValuesTable result={result} netTable={netTable} />
          </Tabs.Panel>
          <Tabs.Panel id="trace" className="pt-4">
            {summary.delay ? (
              <TraceTable result={result} netTable={netTable} />
            ) : (
              <Empty
                title="No gate-delay results in this run"
                action={
                  <Button onPress={() => (useSim.setState({ mode: 'both' }), runSimulation())}>
                    Run with gate delay
                  </Button>
                }
              >
                The last run used true-value mode only.
              </Empty>
            )}
          </Tabs.Panel>
          <Tabs.Panel id="waves" className="pt-4">
            {summary.delay ? (
              <Suspense fallback={<Skeleton className="h-80 rounded-xl" />}>
                <WaveformViewer result={result} netTable={netTable} />
              </Suspense>
            ) : (
              <Empty
                title="Waveforms need a gate-delay run"
                action={
                  <Button onPress={() => (useSim.setState({ mode: 'both' }), runSimulation())}>
                    Run with gate delay
                  </Button>
                }
              />
            )}
          </Tabs.Panel>
          <Tabs.Panel id="diagnostics" className="pt-4">
            <DiagnosticsPanel />
          </Tabs.Panel>
        </Tabs>
      )}
    </section>
  );
}
