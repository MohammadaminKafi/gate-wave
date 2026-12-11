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
import { t } from '../../i18n/en.js';

const WaveformViewer = lazy(() => import('./WaveformViewer.jsx'));
const SchematicTab = lazy(() => import('../schematic/SchematicTab.jsx'));

const R = t.results;
const TABS = ['summary', 'nets', 'trace', 'waves', 'schematic', 'diagnostics'].map((id) => [
  id,
  R.tabs[id],
]);

/** True when the results no longer match the settings (its own subscriptions: see Banners). */
function useStale() {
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
  return useSim((s) => isResultStale(s, settings));
}

// Banners subscribe to the settings themselves, so changing one re-renders the banners but not
// the open results tab.
function Banners({ result }) {
  const stale = useStale();
  const o = result.summary.options;
  return (
    <div className="flex flex-col gap-2">
      {!result.available && (
        <Alert status="danger">
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Title>{R.goneTitle}</Alert.Title>
            <Alert.Description>{R.goneBody}</Alert.Description>
          </Alert.Content>
          <Button size="sm" onPress={() => runSimulation()}>
            {R.runAgain}
          </Button>
        </Alert>
      )}
      {stale && result.available && (
        <Alert status="warning">
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Title>{R.staleTitle}</Alert.Title>
            <Alert.Description>{R.staleBody}</Alert.Description>
          </Alert.Content>
          <Button size="sm" variant="secondary" onPress={() => runSimulation()}>
            {R.rerun}
          </Button>
        </Alert>
      )}
      {result.summary.delay && o.nonDefaultDelays && (
        <Alert status="accent">
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Title>{R.customDelays}</Alert.Title>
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
  const setTab = (k) => useSim.setState({ tab: String(k) });

  if (!result) {
    return (
      <section aria-label={R.region} className="rounded-2xl border border-dashed border-separator">
        {running ? (
          <div className="space-y-3 p-6">
            <Skeleton className="h-6 w-1/3 rounded-lg" />
            <Skeleton className="h-40 w-full rounded-xl" />
          </div>
        ) : (
          <Empty title={R.noResults} icon={<IconWave className="size-8 text-muted" />}>
            {R.noResultsBody}
          </Empty>
        )}
      </section>
    );
  }
  const { summary } = result;
  return (
    <section aria-label={R.region} data-tour="results" className="flex min-w-0 flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-lg font-semibold">
          {R.heading(summary.circuitName, summary.stimulusName)}
        </h2>
        <span className="text-sm text-muted">{t.run.modeNames[summary.mode]}</span>
        <div className="ms-auto" data-tour="export">
          <ExportMenu result={result} />
        </div>
      </div>
      <Banners result={result} />
      {result.available && (
        <Tabs selectedKey={tab} onSelectionChange={setTab} className="min-w-0">
          <Tabs.ListContainer className="overflow-x-auto">
            <Tabs.List aria-label={R.tabsAria}>
              {TABS.map(([id, label], i) => (
                <Tabs.Tab key={id} id={id} className="whitespace-nowrap">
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
                title={R.noDelayRun}
                action={
                  <Button onPress={() => (useSim.setState({ mode: 'both' }), runSimulation())}>
                    {R.runWithDelay}
                  </Button>
                }
              >
                {R.noDelayRunBody}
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
                title={R.wavesNeedDelay}
                action={
                  <Button onPress={() => (useSim.setState({ mode: 'both' }), runSimulation())}>
                    {R.runWithDelay}
                  </Button>
                }
              />
            )}
          </Tabs.Panel>
          <Tabs.Panel id="schematic" className="pt-4">
            <Suspense fallback={<Skeleton className="h-96 rounded-xl" />}>
              <SchematicTab key={result.runKey} result={result} netTable={netTable} />
            </Suspense>
          </Tabs.Panel>
          <Tabs.Panel id="diagnostics" className="pt-4">
            <DiagnosticsPanel />
          </Tabs.Panel>
        </Tabs>
      )}
    </section>
  );
}
