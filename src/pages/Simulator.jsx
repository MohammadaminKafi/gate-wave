import { useEffect, useRef } from 'react';
import { Button } from '@heroui/react';
import FileSlot from '../components/inputs/FileSlot.jsx';
import SourceEditorModal from '../components/inputs/SourceEditorModal.jsx';
import StimulusGenerator from '../components/inputs/StimulusGenerator.jsx';
import CircuitOverview from '../components/simulator/CircuitOverview.jsx';
import RunToolbar from '../components/simulator/RunToolbar.jsx';
import SettingsDrawer from '../components/simulator/SettingsDrawer.jsx';
import ResultsPanel from '../components/results/ResultsPanel.jsx';
import ShortcutSheet from '../components/common/ShortcutSheet.jsx';
import SessionMenu from '../components/simulator/SessionMenu.jsx';
import { IconKeyboard } from '../components/common/icons.jsx';
import { useShortcuts } from '../hooks/useShortcuts.js';
import { useDeepLink } from '../hooks/useDeepLink.js';
import { useSettings } from '../state/settings.js';
import { useSim } from '../state/store.js';
import { setGeneratorSlot, setSettingsOpen, setShortcutsOpen, useUi } from '../state/ui.js';
import {
  cancelSimulation,
  refreshCircuitStats,
  runSimulation,
  watchWorkerCrashes,
} from '../state/actions.js';
import { importFiles } from '../state/importFiles.js';
import { useSessionRestore } from '../hooks/useSessionRestore.js';
import { t } from '../i18n/en.js';

// Overlays read their open state from the UI store, so opening one does not re-render the page.
function Settings() {
  const open = useUi((s) => s.settingsOpen);
  return <SettingsDrawer isOpen={open} onOpenChange={setSettingsOpen} />;
}

function Shortcuts() {
  const open = useUi((s) => s.shortcutsOpen);
  return <ShortcutSheet isOpen={open} onOpenChange={setShortcutsOpen} />;
}

function Generator() {
  const slot = useUi((s) => s.generatorSlot);
  return (
    <StimulusGenerator
      slotId={slot}
      isOpen={!!slot}
      onOpenChange={(open) => !open && setGeneratorSlot(null)}
    />
  );
}

const openSettings = () => setSettingsOpen(true);
const openWaveformGenerator = () => setGeneratorSlot('waveform');
const openPatternsGenerator = () => setGeneratorSlot('patterns');

export default function Simulator() {
  const fileInput = useRef(null);

  useEffect(() => watchWorkerCrashes(), []);
  // Leaving the page closes its overlays.
  useEffect(
    () => () => useUi.setState({ settingsOpen: false, shortcutsOpen: false, generatorSlot: null }),
    [],
  );
  // Circuit statistics depend on the delays and the PO overrides. Subscriptions, not selectors:
  // the page itself does not re-render when a setting changes.
  useEffect(() => {
    refreshCircuitStats();
    const offSettings = useSettings.subscribe(
      (s, prev) => s.delays !== prev.delays && refreshCircuitStats(),
    );
    const offSim = useSim.subscribe(
      (s, prev) => s.poOverrides !== prev.poOverrides && refreshCircuitStats(),
    );
    return () => {
      offSettings();
      offSim();
    };
  }, []);
  useDeepLink();
  useSessionRestore();
  useShortcuts({
    onRun: () => runSimulation(),
    onCancel: () => cancelSimulation(),
    onOpen: () => fileInput.current?.click(),
    onHelp: () => setShortcutsOpen(true),
  });

  return (
    <div className="mx-auto max-w-[1600px] px-4 py-6">
      <div className="mb-5 flex flex-wrap items-center gap-2">
        <h1 className="text-2xl font-semibold tracking-tight">{t.simulator.title}</h1>
        <p className="text-sm text-muted">{t.simulator.subtitle}</p>
        <div className="ms-auto flex flex-wrap items-center gap-2">
          <SessionMenu />
          <Button size="sm" variant="ghost" onPress={() => setShortcutsOpen(true)}>
            <IconKeyboard /> {t.simulator.shortcuts}
          </Button>
        </div>
      </div>
      <div className="grid gap-6 lg:grid-cols-[minmax(320px,420px)_minmax(0,1fr)]">
        <div className="flex min-w-0 flex-col gap-4">
          <FileSlot slotId="circuit" />
          <FileSlot slotId="waveform" onGenerate={openWaveformGenerator} />
          <FileSlot slotId="patterns" onGenerate={openPatternsGenerator} />
        </div>
        <div className="flex min-w-0 flex-col gap-4">
          <CircuitOverview />
          <RunToolbar onOpenSettings={openSettings} />
          <ResultsPanel />
        </div>
      </div>

      <SourceEditorModal />
      <Generator />
      <Settings />
      <Shortcuts />
      <input
        ref={fileInput}
        type="file"
        accept=".isc,.txt,.vec,.json"
        multiple
        hidden
        onChange={(e) => {
          const files = [...(e.target.files ?? [])];
          e.target.value = '';
          if (files.length) importFiles(files, 'circuit');
        }}
      />
    </div>
  );
}
