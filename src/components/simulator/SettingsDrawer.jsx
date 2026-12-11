import { useState } from 'react';
import {
  AlertDialog,
  Button,
  Description,
  Drawer,
  Label,
  ListBox,
  NumberField,
  Select,
  Separator,
  Switch,
  toast,
} from '@heroui/react';
import { useShallow } from 'zustand/shallow';
import { useSettings } from '../../state/settings.js';
import { useSim } from '../../state/store.js';
import { refreshCircuitStats } from '../../state/actions.js';
import { DEFAULT_DELAYS, GATE_DELAY_KEYS, ROWS_PER_PAGE_OPTIONS } from '../../config/defaults.js';
import { clearAllLocalData } from '../../config/storage.js';
import ThemeSwitch from '../layout/ThemeSwitch.jsx';

function IntField({ label, value, onChange, min = 1, max, description, isDisabled }) {
  return (
    <NumberField
      value={value}
      onChange={(v) => Number.isInteger(v) && v >= min && onChange(v)}
      minValue={min}
      maxValue={max}
      isDisabled={isDisabled}
      formatOptions={{ useGrouping: false }}
    >
      <Label>{label}</Label>
      <NumberField.Group>
        <NumberField.DecrementButton />
        <NumberField.Input />
        <NumberField.IncrementButton />
      </NumberField.Group>
      {description && <Description>{description}</Description>}
    </NumberField>
  );
}

function Toggle({ label, description, isSelected, onChange }) {
  return (
    <Switch isSelected={isSelected} onChange={onChange}>
      <Switch.Content>
        <Switch.Control>
          <Switch.Thumb />
        </Switch.Control>
        <Label>{label}</Label>
      </Switch.Content>
      {description && <Description>{description}</Description>}
    </Switch>
  );
}

export default function SettingsDrawer({ isOpen, onOpenChange }) {
  const s = useSettings(
    useShallow((x) => ({
      delays: x.delays,
      autoSpacing: x.autoSpacing,
      initialState: x.initialState,
      includeBranchesInTrace: x.includeBranchesInTrace,
      maxEvents: x.maxEvents,
      maxTraceRows: x.maxTraceRows,
      rowsPerPage: x.rowsPerPage,
    })),
  );
  const { update, setDelay, resetDelays, resetAll } = useSettings.getState();
  const critical = useSim((x) => x.circuitStats?.criticalDelay ?? null);
  const [confirmClear, setConfirmClear] = useState(false);
  const nonDefault = GATE_DELAY_KEYS.some((k) => s.delays[k] !== DEFAULT_DELAYS[k]);
  const changeDelay = (k, v) => {
    setDelay(k, v);
    refreshCircuitStats();
  };

  return (
    <>
      <Drawer.Backdrop isOpen={isOpen} onOpenChange={onOpenChange}>
        <Drawer.Content placement="right" className="sm:max-w-md">
          <Drawer.Dialog aria-label="Simulation settings">
            <Drawer.CloseTrigger />
            <Drawer.Header>
              <Drawer.Heading>Settings</Drawer.Heading>
            </Drawer.Header>
            <Drawer.Body className="gap-6">
              <section className="flex flex-col gap-3">
                <div className="flex items-center justify-between">
                  <h3 className="font-medium">Gate delays</h3>
                  <Button
                    size="sm"
                    variant="ghost"
                    isDisabled={!nonDefault}
                    onPress={() => (resetDelays(), refreshCircuitStats())}
                  >
                    Reset to course defaults
                  </Button>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  {GATE_DELAY_KEYS.map((k) => (
                    <IntField
                      key={k}
                      label={k === 'NOT' ? 'NOT / INV' : k === 'BUF' ? 'BUF / BUFF' : k}
                      value={s.delays[k]}
                      max={1_000_000}
                      onChange={(v) => changeDelay(k, v)}
                    />
                  ))}
                </div>
                <p className="text-xs text-muted">
                  Whole numbers of at least 1. PIs and branches (wires) have delay 0. Non-default
                  values are shown on the results and recorded in every export.
                </p>
              </section>
              <Separator />
              <section className="flex flex-col gap-3">
                <h3 className="font-medium">Gate-delay run</h3>
                <Toggle
                  label="Automatic row spacing"
                  description={`Rows without a time are applied every critical delay + 1${critical != null ? ` = ${critical + 1}` : ''} units.`}
                  isSelected={s.autoSpacing == null}
                  onChange={(on) => update({ autoSpacing: on ? null : (critical ?? 7) + 1 })}
                />
                {s.autoSpacing != null && (
                  <IntField
                    label="Spacing Δ"
                    value={s.autoSpacing}
                    max={1_000_000_000}
                    onChange={(v) => update({ autoSpacing: v })}
                  />
                )}
                <Select
                  value={s.initialState}
                  onChange={(v) => v && update({ initialState: String(v) })}
                >
                  <Label>Initial state</Label>
                  <Select.Trigger>
                    <Select.Value />
                    <Select.Indicator />
                  </Select.Trigger>
                  <Select.Popover>
                    <ListBox>
                      <ListBox.Item id="U" textValue="Every net at U">
                        Every net at U (default)
                        <ListBox.ItemIndicator />
                      </ListBox.Item>
                      <ListBox.Item id="steady" textValue="Steady state of the first vector">
                        Steady state of the first vector
                        <ListBox.ItemIndicator />
                      </ListBox.Item>
                    </ListBox>
                  </Select.Popover>
                </Select>
                <Toggle
                  label="Include branches in the trace"
                  description="A branch always equals its stem; hiding them shortens long traces."
                  isSelected={s.includeBranchesInTrace}
                  onChange={(v) => update({ includeBranchesInTrace: v })}
                />
                <IntField
                  label="Event limit"
                  value={s.maxEvents}
                  min={1000}
                  max={1_000_000_000}
                  onChange={(v) => update({ maxEvents: v })}
                  description="The run stops with partial results when it is reached."
                />
                <IntField
                  label="Trace row limit"
                  value={s.maxTraceRows}
                  min={1000}
                  max={200_000_000}
                  onChange={(v) => update({ maxTraceRows: v })}
                />
              </section>
              <Separator />
              <section className="flex flex-col gap-3">
                <h3 className="font-medium">Display</h3>
                <Select
                  value={s.rowsPerPage}
                  onChange={(v) => v && update({ rowsPerPage: Number(v) })}
                >
                  <Label>Rows per page</Label>
                  <Select.Trigger>
                    <Select.Value />
                    <Select.Indicator />
                  </Select.Trigger>
                  <Select.Popover>
                    <ListBox>
                      {ROWS_PER_PAGE_OPTIONS.map((n) => (
                        <ListBox.Item key={n} id={n} textValue={String(n)}>
                          {n}
                          <ListBox.ItemIndicator />
                        </ListBox.Item>
                      ))}
                    </ListBox>
                  </Select.Popover>
                </Select>
                <div>
                  <p className="mb-2 text-sm">Theme</p>
                  <ThemeSwitch size="md" />
                </div>
              </section>
              <Separator />
              <section className="flex flex-col gap-2">
                <h3 className="font-medium">Data</h3>
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" variant="secondary" onPress={() => resetAll()}>
                    Reset all settings
                  </Button>
                  <Button size="sm" variant="danger-soft" onPress={() => setConfirmClear(true)}>
                    Clear all local data…
                  </Button>
                </div>
              </section>
            </Drawer.Body>
          </Drawer.Dialog>
        </Drawer.Content>
      </Drawer.Backdrop>

      <AlertDialog.Backdrop isOpen={confirmClear} onOpenChange={setConfirmClear}>
        <AlertDialog.Container>
          <AlertDialog.Dialog>
            <AlertDialog.Header>
              <AlertDialog.Icon status="danger" />
              <AlertDialog.Heading>Clear all local data?</AlertDialog.Heading>
            </AlertDialog.Header>
            <AlertDialog.Body>
              This removes saved settings, the last session, recent files and the sample cache from
              this browser. Files you downloaded are not affected.
            </AlertDialog.Body>
            <AlertDialog.Footer>
              <Button slot="close" variant="secondary">
                Cancel
              </Button>
              <Button
                variant="danger"
                onPress={async () => {
                  await clearAllLocalData();
                  resetAll();
                  setConfirmClear(false);
                  toast.success('Local data cleared');
                }}
              >
                Clear data
              </Button>
            </AlertDialog.Footer>
          </AlertDialog.Dialog>
        </AlertDialog.Container>
      </AlertDialog.Backdrop>
    </>
  );
}
