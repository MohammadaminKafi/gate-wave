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
import { t } from '../../i18n/en.js';

const ACCEPT = {
  circuit: ['.isc', '.txt', '.json'],
  waveform: ['.vec', '.txt', '.stim', '.json'],
  patterns: ['.vec', '.txt', '.stim', '.pat', '.json'],
};
const SEP = t.common.separator;

export function SlotStatusChip({ slot }) {
  const c = countBySeverity(slot.diagnostics);
  switch (slot.status) {
    case 'empty':
      return <Chip size="sm">{t.slot.noFile}</Chip>;
    case 'loading':
    case 'parsing':
      return (
        <Chip size="sm">
          <Spinner size="sm" className="me-1 size-3" /> {t.slot.checking}
        </Chip>
      );
    case 'waiting':
      return (
        <Chip size="sm" color="warning" variant="soft">
          {t.slot.waiting}
        </Chip>
      );
    case 'invalid':
      return (
        <Chip size="sm" color="danger" variant="soft">
          {c.error ? t.slot.errors(c.error) : t.slot.error}
        </Chip>
      );
    case 'warnings':
      return (
        <Chip size="sm" color="warning" variant="soft">
          {t.slot.validWarnings(c.warning)}
        </Chip>
      );
    default:
      return (
        <Chip size="sm" color="success" variant="soft">
          {t.slot.valid}
        </Chip>
      );
  }
}

function SlotSummary({ slotId, slot }) {
  const s = slot.summary;
  if (!s) return null;
  if (slotId === 'circuit')
    return <p className="text-xs text-muted">{t.slot.circuitSummary(s.stats)}</p>;
  return (
    <p className="text-xs text-muted">
      {t.slot.vectors(s.rows)}
      {SEP}
      {s.timed ? t.slot.times(s.firstTime, s.lastTime) : t.slot.noTimeColumn}
      {SEP}
      {t.slot.piOrder} <span className="font-mono">{s.ids.join(' ')}</span>
      {s.missing.length > 0 && `${SEP}${t.slot.missing(s.missing.join(' '))}`}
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
      if (x) {
        await loadIntoSlot('circuit', {
          text: x.text,
          name: x.name,
          source: `extra:${x.id}`,
          origin: 'bundled',
        });
      }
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
        toast.warning(t.slot.githubUnreachable, {
          description: t.slot.loadedFromSnapshot(res.name),
        });
      }
    } catch (e) {
      toast.danger(t.slot.couldNotLoad(file.name), { description: e.message });
    }
  }
  return (
    <Dropdown>
      <Button size="sm" variant="secondary">
        <IconLayers /> {t.slot.loadSample}
      </Button>
      <Dropdown.Popover placement="bottom start">
        <Dropdown.Menu aria-label={t.slot.samplesMenu} onAction={onAction}>
          <Dropdown.Section>
            <Header>
              {samples.data
                ? t.slot.courseRepoWithOrigin(t.origin.short[samples.data.origin])
                : t.slot.courseRepo}
            </Header>
            {files.length === 0 && (
              <Dropdown.Item id="loading" textValue={t.common.loading} isDisabled>
                <Label>{samples.error ? t.slot.unavailable : t.common.loading}</Label>
              </Dropdown.Item>
            )}
            {files.map((f) => (
              <Dropdown.Item key={f.name} id={`course:${f.name}`} textValue={f.name}>
                <Label>{f.name}</Label>
              </Dropdown.Item>
            ))}
          </Dropdown.Section>
          <Dropdown.Section>
            <Header>{t.slot.extrasHeader}</Header>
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

function DiagnosticCounts({ counts }) {
  const parts = [];
  if (counts.error > 0) parts.push(t.slot.errors(counts.error));
  if (counts.warning > 0) parts.push(t.slot.warnings(counts.warning));
  if (parts.length === 0) parts.push(t.slot.notes(counts.info));
  return parts.join(', ');
}

/**
 * One input slot (spec §8.3): circuit, input waveform or test patterns.
 * @param {{ slotId: 'circuit'|'waveform'|'patterns', onGenerate?: () => void }} props
 */
export default function FileSlot({ slotId, onGenerate }) {
  const { title, description } = t.simulator.slots[slotId];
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
          aria-label={t.slot.dropAria(title)}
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
                {slot.origin && `${SEP}${t.origin.short[slot.origin] ?? slot.origin}`}
                {slot.source && !slot.origin && `${SEP}${slot.source.split(':')[0]}`}
              </span>
            </span>
          ) : (
            <span className="flex-1 text-muted">{t.slot.dropHere}</span>
          )}
          <FileTrigger
            acceptedFileTypes={ACCEPT[slotId]}
            allowsMultiple
            onSelect={(list) => handleFiles(list ? [...list] : [])}
          >
            <Button size="sm" variant="secondary">
              {t.slot.browse}
            </Button>
          </FileTrigger>
        </DropZone>

        <SlotSummary slotId={slotId} slot={slot} />

        <div className="flex flex-wrap gap-2">
          {slotId === 'circuit' ? (
            <SampleMenu />
          ) : (
            <Button size="sm" variant="secondary" onPress={onGenerate} isDisabled={!circuitOk}>
              <IconSparkle /> {t.slot.generate}
            </Button>
          )}
          <Button size="sm" variant="ghost" onPress={() => openEditor()}>
            <IconEdit /> {slot.text ? t.slot.edit : t.slot.paste}
          </Button>
          <Button size="sm" variant="ghost" onPress={() => setUrlOpen(true)}>
            <IconLink /> {t.slot.url}
          </Button>
          {slot.text && (
            <>
              <Button
                size="sm"
                variant="ghost"
                aria-label={t.slot.download(slot.name)}
                onPress={() => downloadFile(slot.text, slot.name || `${slotId}.txt`, 'text/plain')}
              >
                <IconDownload />
              </Button>
              <Button
                size="sm"
                variant="ghost"
                aria-label={t.slot.clear(title)}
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
                <DiagnosticCounts counts={counts} />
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
        title={t.slot.urlTitle(title)}
        onLoaded={async ({ name, text, url }) => {
          await loadIntoSlot(slotId, { text, name, source: `url:${url}` });
        }}
      />
    </Card>
  );
}
