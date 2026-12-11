import { useDeferredValue, useState } from 'react';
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
import { DEFAULT_DELAYS, GATE_DELAY_KEYS, ROWS_PER_PAGE_OPTIONS } from '../../config/defaults.js';
import { clearAllLocalData } from '../../config/storage.js';
import ThemeSwitch from '../layout/ThemeSwitch.jsx';
import { t } from '../../i18n/en.js';

// One object for every field: NumberField rebuilds its formatter when the options change identity.
const NO_GROUPING = { useGrouping: false };

function IntField({ label, value, onChange, min = 1, max, description, isDisabled }) {
  return (
    <NumberField
      value={value}
      onChange={(v) => Number.isInteger(v) && v >= min && onChange(v)}
      minValue={min}
      maxValue={max}
      isDisabled={isDisabled}
      formatOptions={NO_GROUPING}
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

// Each part subscribes to its own settings, so a change re-renders that part only.
function DelayField({ gate }) {
  const value = useSettings((x) => x.delays[gate]);
  return (
    <IntField
      label={t.settings.delayLabel(gate)}
      value={value}
      max={1_000_000}
      onChange={(v) => useSettings.getState().setDelay(gate, v)}
    />
  );
}

function ResetDelays() {
  const nonDefault = useSettings((x) =>
    GATE_DELAY_KEYS.some((k) => x.delays[k] !== DEFAULT_DELAYS[k]),
  );
  return (
    <Button
      size="sm"
      variant="ghost"
      isDisabled={!nonDefault}
      onPress={() => useSettings.getState().resetDelays()}
    >
      {t.settings.resetDelays}
    </Button>
  );
}

function Spacing() {
  const autoSpacing = useSettings((x) => x.autoSpacing);
  const critical = useSim((x) => x.circuitStats?.criticalDelay ?? null);
  const { update } = useSettings.getState();
  return (
    <>
      <Toggle
        label={t.settings.autoSpacing}
        description={t.settings.autoSpacingHint(critical)}
        isSelected={autoSpacing == null}
        onChange={(on) => update({ autoSpacing: on ? null : (critical ?? 7) + 1 })}
      />
      {autoSpacing != null && (
        <IntField
          label={t.settings.spacing}
          value={autoSpacing}
          max={1_000_000_000}
          onChange={(v) => update({ autoSpacing: v })}
        />
      )}
    </>
  );
}

function SettingsBody({ onClear }) {
  const s = useSettings(
    useShallow((x) => ({
      initialState: x.initialState,
      includeBranchesInTrace: x.includeBranchesInTrace,
      maxEvents: x.maxEvents,
      maxTraceRows: x.maxTraceRows,
      rowsPerPage: x.rowsPerPage,
    })),
  );
  const { update, resetAll } = useSettings.getState();
  return (
    <>
      <section className="flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-foreground">{t.settings.delays}</h3>
          <ResetDelays />
        </div>
        <div className="grid grid-cols-2 gap-3">
          {GATE_DELAY_KEYS.map((k) => (
            <DelayField key={k} gate={k} />
          ))}
        </div>
        <p className="text-xs text-muted">{t.settings.delaysNote}</p>
      </section>
      <Separator />
      <section className="flex flex-col gap-3">
        <h3 className="text-sm font-semibold text-foreground">{t.settings.run}</h3>
        <Spacing />
        <Select value={s.initialState} onChange={(v) => v && update({ initialState: String(v) })}>
          <Label>{t.settings.initialState}</Label>
          <Select.Trigger>
            <Select.Value />
            <Select.Indicator />
          </Select.Trigger>
          <Select.Popover>
            <ListBox>
              <ListBox.Item id="U" textValue={t.settings.initialUText}>
                {t.settings.initialU}
                <ListBox.ItemIndicator />
              </ListBox.Item>
              <ListBox.Item id="steady" textValue={t.settings.initialSteady}>
                {t.settings.initialSteady}
                <ListBox.ItemIndicator />
              </ListBox.Item>
            </ListBox>
          </Select.Popover>
        </Select>
        <Toggle
          label={t.settings.branches}
          description={t.settings.branchesHint}
          isSelected={s.includeBranchesInTrace}
          onChange={(v) => update({ includeBranchesInTrace: v })}
        />
        <IntField
          label={t.settings.maxEvents}
          value={s.maxEvents}
          min={1000}
          max={1_000_000_000}
          onChange={(v) => update({ maxEvents: v })}
          description={t.settings.maxEventsHint}
        />
        <IntField
          label={t.settings.maxTraceRows}
          value={s.maxTraceRows}
          min={1000}
          max={200_000_000}
          onChange={(v) => update({ maxTraceRows: v })}
        />
      </section>
      <Separator />
      <section className="flex flex-col gap-3">
        <h3 className="text-sm font-semibold text-foreground">{t.settings.display}</h3>
        <Select value={s.rowsPerPage} onChange={(v) => v && update({ rowsPerPage: Number(v) })}>
          <Label>{t.settings.rowsPerPage}</Label>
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
          <p className="mb-2 text-sm">{t.settings.theme}</p>
          <ThemeSwitch size="md" />
        </div>
      </section>
      <Separator />
      <section className="flex flex-col gap-2">
        <h3 className="text-sm font-semibold text-foreground">{t.settings.data}</h3>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="secondary" onPress={() => resetAll()}>
            {t.settings.resetAll}
          </Button>
          <Button size="sm" variant="danger-soft" onPress={onClear}>
            {t.settings.clearData}
          </Button>
        </div>
      </section>
    </>
  );
}

export default function SettingsDrawer({ isOpen, onOpenChange }) {
  const [confirmClear, setConfirmClear] = useState(false);
  const { resetAll } = useSettings.getState();
  // The fields render one step after the panel: the slide-in starts at once, and React renders
  // the fields in the background (time-sliced) instead of in one long task. While closing they stay.
  const deferredOpen = useDeferredValue(isOpen);
  const showBody = deferredOpen || !isOpen;

  return (
    <>
      <Drawer.Backdrop isOpen={isOpen} onOpenChange={onOpenChange}>
        <Drawer.Content placement="left">
          <Drawer.Dialog aria-label={t.settings.aria} className="sm:w-[26rem]">
            <Drawer.CloseTrigger />
            <Drawer.Header>
              <Drawer.Heading>{t.settings.title}</Drawer.Heading>
            </Drawer.Header>
            <Drawer.Body className="flex flex-col gap-6">
              {showBody && <SettingsBody onClear={() => setConfirmClear(true)} />}
            </Drawer.Body>
          </Drawer.Dialog>
        </Drawer.Content>
      </Drawer.Backdrop>

      <AlertDialog.Backdrop isOpen={confirmClear} onOpenChange={setConfirmClear}>
        <AlertDialog.Container>
          <AlertDialog.Dialog>
            <AlertDialog.Header>
              <AlertDialog.Icon status="danger" />
              <AlertDialog.Heading>{t.settings.clearTitle}</AlertDialog.Heading>
            </AlertDialog.Header>
            <AlertDialog.Body>{t.settings.clearBody}</AlertDialog.Body>
            <AlertDialog.Footer>
              <Button slot="close" variant="secondary">
                {t.common.cancel}
              </Button>
              <Button
                variant="danger"
                onPress={async () => {
                  await clearAllLocalData();
                  resetAll();
                  setConfirmClear(false);
                  toast.success(t.settings.cleared);
                }}
              >
                {t.settings.clearConfirm}
              </Button>
            </AlertDialog.Footer>
          </AlertDialog.Dialog>
        </AlertDialog.Container>
      </AlertDialog.Backdrop>
    </>
  );
}
