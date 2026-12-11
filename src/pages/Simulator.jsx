import { useEffect, useRef, useState } from 'react';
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
import {
  cancelSimulation,
  refreshCircuitStats,
  runSimulation,
  watchWorkerCrashes,
} from '../state/actions.js';
import { importFiles } from '../state/importFiles.js';
import { useSessionRestore } from '../hooks/useSessionRestore.js';

export default function Simulator() {
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [generatorSlot, setGeneratorSlot] = useState(null);
  const fileInput = useRef(null);
  const delays = useSettings((s) => s.delays);
  const poOverrides = useSim((s) => s.poOverrides);

  useEffect(() => watchWorkerCrashes(), []);
  useEffect(() => {
    refreshCircuitStats();
  }, [delays, poOverrides]);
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
        <h1 className="text-2xl font-semibold tracking-tight">Simulator</h1>
        <p className="text-sm text-muted">
          True-value and gate-delay simulation of a .isc circuit.
        </p>
        <div className="ms-auto flex flex-wrap items-center gap-2">
          <SessionMenu />
          <Button size="sm" variant="ghost" onPress={() => setShortcutsOpen(true)}>
            <IconKeyboard /> Shortcuts
          </Button>
        </div>
      </div>
      <div className="grid gap-6 lg:grid-cols-[minmax(320px,420px)_minmax(0,1fr)]">
        <div className="flex min-w-0 flex-col gap-4">
          <FileSlot
            slotId="circuit"
            title="Circuit"
            description=".isc file: course format or ISCAS-85."
          />
          <FileSlot
            slotId="waveform"
            title="Input waveform"
            description="Vectors with change times, e.g. Input: 3 1 5 2 4 time."
            onGenerate={() => setGeneratorSlot('waveform')}
          />
          <FileSlot
            slotId="patterns"
            title="Test patterns"
            description="Same format; true value by default."
            onGenerate={() => setGeneratorSlot('patterns')}
          />
        </div>
        <div className="flex min-w-0 flex-col gap-4">
          <CircuitOverview />
          <RunToolbar onOpenSettings={() => setSettingsOpen(true)} />
          <ResultsPanel />
        </div>
      </div>

      <SourceEditorModal />
      <StimulusGenerator
        slotId={generatorSlot}
        isOpen={!!generatorSlot}
        onOpenChange={(open) => !open && setGeneratorSlot(null)}
      />
      <SettingsDrawer isOpen={settingsOpen} onOpenChange={setSettingsOpen} />
      <ShortcutSheet isOpen={shortcutsOpen} onOpenChange={setShortcutsOpen} />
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
