import { useState } from 'react';
import {
  Button,
  Description,
  Input,
  Label,
  ListBox,
  Modal,
  NumberField,
  Select,
  Switch,
  TextField,
} from '@heroui/react';
import { useSim } from '../../state/store.js';
import { generateIntoSlot } from '../../state/actions.js';
import { t } from '../../i18n/en.js';

const PRESETS = ['pdf', 'pdf-spaced', 'random', 'exhaustive', 'walking-one', 'all-0', 'all-1'].map(
  (id) => ({ id, label: t.generator.presets[id], pdf: id.startsWith('pdf') }),
);

function GeneratorBody({ slotId, onClose }) {
  const summary = useSim((s) => s.slots.circuit.summary);
  const autoSpacing = useSim((s) => s.circuitStats?.autoSpacing ?? null);
  const isT = summary && [...summary.pis].sort().join(',') === '1,2,3,4,5';
  const presets = PRESETS.filter((p) => !p.pdf || isT);
  const [preset, setPreset] = useState(isT ? 'pdf' : 'random');
  const [count, setCount] = useState(16);
  const [seed, setSeed] = useState(summary?.name ?? '');
  const [timed, setTimed] = useState(false);
  const [spacing, setSpacing] = useState(autoSpacing ?? 10);
  const [busy, setBusy] = useState(false);
  const fixedTimes = preset === 'pdf' || preset === 'pdf-spaced';
  const tooWide = preset === 'exhaustive' && summary && summary.stats.pis > 12;

  const generate = async () => {
    setBusy(true);
    const ok = await generateIntoSlot(slotId, {
      preset,
      count,
      seed: seed || undefined,
      spacing: !fixedTimes && timed ? spacing : null,
    });
    setBusy(false);
    if (ok) onClose();
  };

  return (
    <Modal.Dialog>
      <Modal.CloseTrigger />
      <Modal.Header>
        <Modal.Heading>{t.generator.title(slotId)}</Modal.Heading>
      </Modal.Header>
      <Modal.Body className="gap-4">
        <Select value={preset} onChange={(v) => v && setPreset(String(v))}>
          <Label>{t.generator.preset}</Label>
          <Select.Trigger>
            <Select.Value />
            <Select.Indicator />
          </Select.Trigger>
          <Select.Popover>
            <ListBox>
              {presets.map((p) => (
                <ListBox.Item key={p.id} id={p.id} textValue={p.label}>
                  {p.label}
                  <ListBox.ItemIndicator />
                </ListBox.Item>
              ))}
            </ListBox>
          </Select.Popover>
        </Select>
        {preset === 'random' && (
          <div className="grid gap-3 sm:grid-cols-2">
            <NumberField
              value={count}
              onChange={(v) => setCount(v ?? 1)}
              minValue={1}
              maxValue={1000000}
            >
              <Label>{t.generator.vectors}</Label>
              <NumberField.Group>
                <NumberField.DecrementButton />
                <NumberField.Input />
                <NumberField.IncrementButton />
              </NumberField.Group>
            </NumberField>
            <TextField value={seed} onChange={setSeed}>
              <Label>{t.generator.seed}</Label>
              <Input />
              <Description>{t.generator.seedHint}</Description>
            </TextField>
          </div>
        )}
        {tooWide && <p className="text-sm text-danger">{t.generator.tooWide(summary.stats.pis)}</p>}
        {!fixedTimes && (
          <div className="grid gap-3 sm:grid-cols-2 sm:items-end">
            <Switch isSelected={timed} onChange={setTimed}>
              <Switch.Content>
                <Switch.Control>
                  <Switch.Thumb />
                </Switch.Control>
                <Label>{t.generator.timeColumn}</Label>
              </Switch.Content>
              <Description>{t.generator.timeColumnHint}</Description>
            </Switch>
            <NumberField
              value={spacing}
              onChange={(v) => setSpacing(v ?? 1)}
              minValue={1}
              isDisabled={!timed}
            >
              <Label>{t.generator.spacing}</Label>
              <NumberField.Group>
                <NumberField.DecrementButton />
                <NumberField.Input />
                <NumberField.IncrementButton />
              </NumberField.Group>
              <Description>{autoSpacing ? t.generator.spacingHint(autoSpacing) : ' '}</Description>
            </NumberField>
          </div>
        )}
      </Modal.Body>
      <Modal.Footer>
        <Button slot="close" variant="secondary">
          {t.common.cancel}
        </Button>
        <Button onPress={generate} isPending={busy} isDisabled={tooWide}>
          {t.generator.generate}
        </Button>
      </Modal.Footer>
    </Modal.Dialog>
  );
}

export default function StimulusGenerator({ slotId, isOpen, onOpenChange }) {
  return (
    <Modal.Backdrop isOpen={isOpen} onOpenChange={onOpenChange}>
      <Modal.Container size="md">
        {isOpen && slotId && <GeneratorBody slotId={slotId} onClose={() => onOpenChange(false)} />}
      </Modal.Container>
    </Modal.Backdrop>
  );
}
