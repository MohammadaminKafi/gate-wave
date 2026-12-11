import { Button, Kbd, Label, ProgressBar, ToggleButton, ToggleButtonGroup } from '@heroui/react';
import { useShallow } from 'zustand/shallow';
import { runBlocker, useSim } from '../../state/store.js';
import { cancelSimulation, runSimulation } from '../../state/actions.js';
import { IconPlay, IconSliders, IconStop } from '../common/icons.jsx';
import { modKey } from '../../hooks/useShortcuts.js';
import { t } from '../../i18n/en.js';

function Progress({ run }) {
  const p = run.progress;
  const determinate = p?.rowCount > 0 && (p.rowsApplied != null || p.rowsDone != null);
  const value = determinate ? ((p.rowsApplied ?? p.rowsDone) / p.rowCount) * 100 : 0;
  return (
    <div className="flex flex-col gap-1" aria-live="polite">
      <ProgressBar
        aria-label={t.run.progressAria}
        isIndeterminate={!determinate}
        value={value}
        size="sm"
      >
        <ProgressBar.Track>
          <ProgressBar.Fill />
        </ProgressBar.Track>
      </ProgressBar>
      <p className="text-xs text-muted tabular">
        {!p && t.run.starting}
        {p?.phase === 'true-value' && t.run.progressTv(p.rowsDone, p.rowCount)}
        {p?.phase === 'gate-delay' && t.run.progressDelay(p)}
      </p>
    </div>
  );
}

export default function RunToolbar({ onOpenSettings }) {
  const { source, mode, run, blocker } = useSim(
    useShallow((s) => ({
      source: s.stimulusSource,
      mode: s.mode,
      run: s.run,
      blocker: runBlocker(s),
    })),
  );
  const running = run.status === 'running';

  return (
    <section
      aria-label={t.run.region}
      data-tour="run-toolbar"
      className="flex flex-col gap-3 rounded-2xl border border-separator bg-surface p-3"
    >
      <div className="flex flex-wrap items-end gap-3">
        <div className="flex flex-col gap-1">
          <Label className="text-xs text-muted">{t.run.stimulus}</Label>
          <ToggleButtonGroup
            aria-label={t.run.stimulusAria}
            selectionMode="single"
            disallowEmptySelection
            size="sm"
            selectedKeys={new Set([source])}
            onSelectionChange={(k) => {
              const v = [...k][0];
              if (v)
                useSim.setState({
                  stimulusSource: String(v),
                  mode: v === 'patterns' ? 'tv' : 'both',
                });
            }}
          >
            <ToggleButton id="waveform">{t.run.waveform}</ToggleButton>
            <ToggleButton id="patterns">
              <ToggleButtonGroup.Separator />
              {t.run.patterns}
            </ToggleButton>
          </ToggleButtonGroup>
        </div>
        <div className="flex flex-col gap-1">
          <Label className="text-xs text-muted">{t.run.mode}</Label>
          <ToggleButtonGroup
            aria-label={t.run.modeAria}
            selectionMode="single"
            disallowEmptySelection
            size="sm"
            selectedKeys={new Set([mode])}
            onSelectionChange={(k) => {
              const v = [...k][0];
              if (v) useSim.setState({ mode: String(v) });
            }}
          >
            <ToggleButton id="tv">{t.run.tv}</ToggleButton>
            <ToggleButton id="delay">
              <ToggleButtonGroup.Separator />
              {t.run.delay}
            </ToggleButton>
            <ToggleButton id="both">
              <ToggleButtonGroup.Separator />
              {t.run.both}
            </ToggleButton>
          </ToggleButtonGroup>
        </div>
        <div className="ms-auto flex items-center gap-2">
          <Button
            variant="ghost"
            size="sm"
            onPress={onOpenSettings}
            aria-label={t.run.settingsAria}
            data-tour="settings-button"
          >
            <IconSliders /> {t.run.settings}
          </Button>
          {running ? (
            <Button variant="danger" onPress={() => cancelSimulation()}>
              <IconStop /> {t.run.cancel} <Kbd className="ms-1">{t.run.cancelKey}</Kbd>
            </Button>
          ) : (
            <Button
              onPress={() => runSimulation()}
              aria-disabled={!!blocker || undefined}
              className={blocker ? 'opacity-60' : ''}
              aria-describedby={blocker ? 'run-blocker' : undefined}
            >
              <IconPlay /> {t.run.run}{' '}
              <Kbd className="ms-1 hidden sm:inline-flex">{modKey()}+Enter</Kbd>
            </Button>
          )}
        </div>
      </div>
      {blocker && !running && (
        <p id="run-blocker" className="text-sm text-muted">
          {blocker}
        </p>
      )}
      {running && <Progress run={run} />}
      {run.status === 'error' && <p className="text-sm text-danger">{run.error}</p>}
    </section>
  );
}
