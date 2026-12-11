import { useState } from 'react';
import { DropZone, FileTrigger } from 'react-aria-components';
import {
  Button,
  Card,
  Chip,
  Disclosure,
  Dropdown,
  Header,
  Label,
  Spinner,
  toast,
} from '@heroui/react';
import { useShallow } from 'zustand/shallow';
import { useSim } from '../../state/store.js';
import { clearSlot, loadIntoSlot } from '../../state/actions.js';
import { importFiles } from '../../state/importFiles.js';
import { downloadFile, formatBytes } from '../../services/files.js';
import { listSamples, loadSample } from '../../services/samples.js';
import { SAMPLE_SOURCE } from '../../config/samples.js';
import { EXTRA_CIRCUITS } from '../../config/extraCircuits.js';
import { useAsync } from '../../hooks/useAsync.js';
import { DiagnosticList } from '../common/DiagnosticList.jsx';
import { countBySeverity } from '../common/diagnostics.js';
import {
  IconDownload,
  IconEdit,
  IconLayers,
  IconLink,
  IconSparkle,
  IconTrash,
  IconUpload,
} from '../common/icons.jsx';
import UrlDialog from './UrlDialog.jsx';

const ACCEPT = {
  circuit: ['.isc', '.txt', '.json'],
  waveform: ['.vec', '.txt', '.stim', '.json'],
  patterns: ['.vec', '.txt', '.stim', '.pat', '.json'],
};

export function SlotStatusChip({ slot }) {
  const c = countBySeverity(slot.diagnostics);
  switch (slot.status) {
    case 'empty':
      return <Chip size="sm">No file</Chip>;
    case 'loading':
    case 'parsing':
      return (
        <Chip size="sm">
          <Spinner size="sm" className="me-1 size-3" /> Checking…
        </Chip>
      );
    case 'waiting':
      return (
        <Chip size="sm" color="warning" variant="soft">
          Waiting for a valid circuit
        </Chip>
      );
    case 'invalid':
      return (
        <Chip size="sm" color="danger" variant="soft">
          {c.error ? `${c.error} error${c.error > 1 ? 's' : ''}` : 'Error'}
        </Chip>
      );
    case 'warnings':
      return (
        <Chip size="sm" color="warning" variant="soft">
          Valid · {c.warning} warning{c.warning > 1 ? 's' : ''}
        </Chip>
      );
    default:
      return (
        <Chip size="sm" color="success" variant="soft">
          Valid
        </Chip>
      );
  }
}

const ORIGIN_LABEL = { live: 'Live', cached: 'Cached', snapshot: 'Snapshot', bundled: 'Bundled' };

function SlotSummary({ slotId, slot }) {
  const s = slot.summary;
  if (!s) return null;
  if (slotId === 'circuit') {
    const st = s.stats;
    return (
      <p className="text-xs text-muted">
        {st.pis} PI · {st.pos} PO · {st.gates} gates · {st.stems} stems / {st.branches} branches
      </p>
    );
  }
  return (
    <p className="text-xs text-muted">
      {s.rows} vector{s.rows === 1 ? '' : 's'} ·{' '}
      {s.timed ? `times ${s.firstTime}…${s.lastTime}` : 'no time column'} · PI order{' '}
      <span className="font-mono">{s.ids.join(' ')}</span>
      {s.missing.length > 0 && ` · missing ${s.missing.join(' ')} (held at U)`}
    </p>
  );
}

function SampleMenu() {
  const samples = useAsync('sample-list', () => listSamples());
  const files = samples.data?.files ?? [];
  async function onAction(key) {
    const id = String(key);
    if (id.startsWith('extra:')) {
      const x = EXTRA_CIRCUITS.find((e) => `extra:${e.id}` === id);
      if (x)
        await loadIntoSlot('circuit', {
          text: x.text,
          name: x.name,
          source: `extra:${x.id}`,
          origin: 'bundled',
        });
      return;
    }
    const file = files.find((f) => `course:${f.name}` === id);
    if (!file) return;
    try {
      const res = await loadSample(file);
      await loadIntoSlot('circuit', {
        text: res.text,
        name: res.name,
        source: `github:${SAMPLE_SOURCE.path}/${res.name}`,
        origin: res.origin,
      });
      if (res.errors.length && res.origin === 'snapshot') {
        toast.warning('GitHub is unreachable', {
          description: `Loaded ${res.name} from the bundled snapshot.`,
        });
      }
    } catch (e) {
      toast.danger(`Could not load ${file.name}`, { description: e.message });
    }
  }
  return (
    <Dropdown>
      <Button size="sm" variant="secondary">
        <IconLayers /> Load sample
      </Button>
      <Dropdown.Popover placement="bottom start">
        <Dropdown.Menu aria-label="Samples" onAction={onAction}>
          <Dropdown.Section>
            <Header>
              Course repository{samples.data ? ` (${ORIGIN_LABEL[samples.data.origin]})` : ''}
            </Header>
            {files.length === 0 && (
              <Dropdown.Item id="loading" textValue="Loading" isDisabled>
                <Label>{samples.error ? 'Unavailable' : 'Loading…'}</Label>
              </Dropdown.Item>
            )}
            {files.map((f) => (
              <Dropdown.Item key={f.name} id={`course:${f.name}`} textValue={f.name}>
                <Label>{f.name}</Label>
              </Dropdown.Item>
            ))}
          </Dropdown.Section>
          <Dropdown.Section>
            <Header>Extra test circuits (not from the course)</Header>
            {EXTRA_CIRCUITS.map((x) => (
              <Dropdown.Item key={x.id} id={`extra:${x.id}`} textValue={x.title}>
                <Label>{x.title}</Label>
              </Dropdown.Item>
            ))}
          </Dropdown.Section>
        </Dropdown.Menu>
      </Dropdown.Popover>
    </Dropdown>
  );
}

/**
 * One input slot (spec §8.3): circuit, input waveform or test patterns.
 * @param {{ slotId: 'circuit'|'waveform'|'patterns', title: string, description: string,
 *           onGenerate?: () => void }} props
 */
export default function FileSlot({ slotId, title, description, onGenerate }) {
  const slot = useSim(useShallow((s) => s.slots[slotId]));
  const circuitOk = useSim(
    (s) => s.slots.circuit.status === 'valid' || s.slots.circuit.status === 'warnings',
  );
  const [urlOpen, setUrlOpen] = useState(false);
  const counts = countBySeverity(slot.diagnostics);
  const openEditor = (line = null) => useSim.setState({ editor: { slot: slotId, line } });

  const handleFiles = async (files) => {
    if (files.length) await importFiles(files, slotId);
  };

  return (
    <Card className="gap-3" aria-labelledby={`slot-${slotId}-title`} data-testid={`slot-${slotId}`}>
      <Card.Header className="flex-row items-start justify-between gap-2">
        <div className="min-w-0">
          <Card.Title id={`slot-${slotId}-title`}>{title}</Card.Title>
          <Card.Description>{description}</Card.Description>
        </div>
        <SlotStatusChip slot={slot} />
      </Card.Header>
      <Card.Content className="gap-3">
        <DropZone
          aria-label={`${title}: drop a file`}
          onDrop={async (e) => {
            const files = await Promise.all(
              e.items.filter((i) => i.kind === 'file').map((i) => i.getFile()),
            );
            await handleFiles(files);
          }}
          className={({ isDropTarget, isFocusVisible }) =>
            `flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border-2 border-dashed px-3 py-3 text-sm transition-colors ${
              isDropTarget ? 'border-accent bg-accent-soft' : 'border-border'
            } ${isFocusVisible ? 'ring-2 ring-focus' : ''}`
          }
        >
          <IconUpload className="size-5 text-muted" />
          {slot.name ? (
            <span className="min-w-0 flex-1">
              <span className="block truncate font-medium" title={slot.name}>
                {slot.name}
              </span>
              <span className="text-xs text-muted">
                {formatBytes(slot.size)}
                {slot.origin && ` · ${ORIGIN_LABEL[slot.origin] ?? slot.origin}`}
                {slot.source && !slot.origin && ` · ${slot.source.split(':')[0]}`}
              </span>
            </span>
          ) : (
            <span className="flex-1 text-muted">Drop a file here, or</span>
          )}
          <FileTrigger
            acceptedFileTypes={ACCEPT[slotId]}
            allowsMultiple
            onSelect={(list) => handleFiles(list ? [...list] : [])}
          >
            <Button size="sm" variant="secondary">
              Browse…
            </Button>
          </FileTrigger>
        </DropZone>

        <SlotSummary slotId={slotId} slot={slot} />

        <div className="flex flex-wrap gap-2">
          {slotId === 'circuit' ? (
            <SampleMenu />
          ) : (
            <Button size="sm" variant="secondary" onPress={onGenerate} isDisabled={!circuitOk}>
              <IconSparkle /> Generate…
            </Button>
          )}
          <Button size="sm" variant="ghost" onPress={() => openEditor()}>
            <IconEdit /> {slot.text ? 'Edit' : 'Paste'}
          </Button>
          <Button size="sm" variant="ghost" onPress={() => setUrlOpen(true)}>
            <IconLink /> URL
          </Button>
          {slot.text && (
            <>
              <Button
                size="sm"
                variant="ghost"
                aria-label={`Download ${slot.name}`}
                onPress={() => downloadFile(slot.text, slot.name || `${slotId}.txt`, 'text/plain')}
              >
                <IconDownload />
              </Button>
              <Button
                size="sm"
                variant="ghost"
                aria-label={`Clear ${title}`}
                onPress={() => clearSlot(slotId)}
              >
                <IconTrash />
              </Button>
            </>
          )}
        </div>

        {slot.error && <p className="text-sm text-danger">{slot.error}</p>}
        {slot.diagnostics.length > 0 && (
          <Disclosure defaultExpanded={counts.error > 0}>
            <Disclosure.Heading>
              <Disclosure.Trigger className="text-sm">
                {counts.error > 0 && `${counts.error} error${counts.error > 1 ? 's' : ''}`}
                {counts.error > 0 && counts.warning > 0 && ', '}
                {counts.warning > 0 && `${counts.warning} warning${counts.warning > 1 ? 's' : ''}`}
                {counts.error === 0 &&
                  counts.warning === 0 &&
                  `${counts.info} note${counts.info > 1 ? 's' : ''}`}
                <Disclosure.Indicator />
              </Disclosure.Trigger>
            </Disclosure.Heading>
            <Disclosure.Content>
              <Disclosure.Body className="max-h-64 overflow-auto rounded-lg border border-separator">
                <DiagnosticList
                  diagnostics={slot.diagnostics}
                  onSelect={(d) => openEditor(d.line)}
                />
              </Disclosure.Body>
            </Disclosure.Content>
          </Disclosure>
        )}
      </Card.Content>
      <UrlDialog
        isOpen={urlOpen}
        onOpenChange={setUrlOpen}
        title={`Load the ${title.toLowerCase()} from a URL`}
        onLoaded={async ({ name, text, url }) => {
          await loadIntoSlot(slotId, { text, name, source: `url:${url}` });
        }}
      />
    </Card>
  );
}
