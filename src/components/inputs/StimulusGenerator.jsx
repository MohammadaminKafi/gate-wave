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

const PRESETS = [
  { id: 'pdf', label: 'PDF example (circuit t)', pdf: true },
  { id: 'pdf-spaced', label: 'PDF example, spaced (t, times 0 and 10)', pdf: true },
  { id: 'random', label: 'Seeded random' },
  { id: 'exhaustive', label: 'Exhaustive (up to 12 inputs)' },
  { id: 'walking-one', label: 'Walking one' },
  { id: 'all-0', label: 'All 0' },
  { id: 'all-1', label: 'All 1' },
];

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
        <Modal.Heading>
          Generate {slotId === 'patterns' ? 'test patterns' : 'an input waveform'}
        </Modal.Heading>
      </Modal.Header>
      <Modal.Body className="gap-4">
        <Select value={preset} onChange={(v) => v && setPreset(String(v))}>
          <Label>Preset</Label>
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
              <Label>Vectors</Label>
              <NumberField.Group>
                <NumberField.DecrementButton />
                <NumberField.Input />
                <NumberField.IncrementButton />
              </NumberField.Group>
            </NumberField>
            <TextField value={seed} onChange={setSeed}>
              <Label>Seed</Label>
              <Input />
              <Description>Same seed, same vectors.</Description>
            </TextField>
          </div>
        )}
        {tooWide && (
          <p className="text-sm text-danger">
            This circuit has {summary.stats.pis} inputs; exhaustive is limited to 12.
          </p>
        )}
        {!fixedTimes && (
          <div className="grid gap-3 sm:grid-cols-2 sm:items-end">
            <Switch isSelected={timed} onChange={setTimed}>
              <Switch.Content>
                <Switch.Control>
                  <Switch.Thumb />
                </Switch.Control>
                <Label>Add a time column</Label>
              </Switch.Content>
              <Description>Off: rows are spaced automatically at run time.</Description>
            </Switch>
            <NumberField
              value={spacing}
              onChange={(v) => setSpacing(v ?? 1)}
              minValue={1}
              isDisabled={!timed}
            >
              <Label>Spacing Δ</Label>
              <NumberField.Group>
                <NumberField.DecrementButton />
                <NumberField.Input />
                <NumberField.IncrementButton />
              </NumberField.Group>
              <Description>
                {autoSpacing
                  ? `Critical delay + 1 = ${autoSpacing} lets every vector settle.`
                  : ' '}
              </Description>
            </NumberField>
          </div>
        )}
      </Modal.Body>
      <Modal.Footer>
        <Button slot="close" variant="secondary">
          Cancel
        </Button>
        <Button onPress={generate} isPending={busy} isDisabled={tooWide}>
          Generate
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
