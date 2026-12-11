import { useState } from 'react';
import { FileTrigger } from 'react-aria-components';
import { Button, Description, Dropdown, Header, Label } from '@heroui/react';
import { importFiles } from '../../state/importFiles.js';
import { downloadSession, loadIntoSlot } from '../../state/actions.js';
import { listRecentFiles } from '../../services/storage.js';
import { formatBytes } from '../../services/files.js';
import { useSim } from '../../state/store.js';
import { IconChevronDown, IconClock, IconDownload, IconUpload } from '../common/icons.jsx';

/** Open files or a session, save the session, reopen recent files (spec §10, §11). */
export default function SessionMenu() {
  const [recent, setRecent] = useState([]);
  const hasInputs = useSim((s) => !!s.slots.circuit.text);
  return (
    <div className="flex flex-wrap items-center gap-2">
      <FileTrigger
        acceptedFileTypes={['.json', '.isc', '.vec', '.txt', '.stim']}
        allowsMultiple
        onSelect={(list) => list && importFiles([...list], 'circuit')}
      >
        <Button size="sm" variant="secondary">
          <IconUpload /> Open…
        </Button>
      </FileTrigger>
      <Button size="sm" variant="secondary" onPress={downloadSession} isDisabled={!hasInputs}>
        <IconDownload /> Save session
      </Button>
      <Dropdown onOpenChange={(open) => open && listRecentFiles().then(setRecent)}>
        <Button size="sm" variant="ghost">
          <IconClock /> Recent <IconChevronDown />
        </Button>
        <Dropdown.Popover placement="bottom end" className="min-w-64">
          <Dropdown.Menu
            aria-label="Recent files"
            onAction={(key) => {
              const f = recent[Number(key)];
              if (!f) return;
              const slot = f.kind === 'circuit' ? 'circuit' : useSim.getState().stimulusSource;
              loadIntoSlot(slot, {
                text: f.text,
                name: f.name,
                source: f.source ?? `recent:${f.name}`,
              });
            }}
          >
            <Dropdown.Section>
              <Header>Recently loaded (this browser)</Header>
              {recent.length === 0 && (
                <Dropdown.Item id="none" textValue="None" isDisabled>
                  <Label>No recent files yet</Label>
                </Dropdown.Item>
              )}
              {recent.map((f, i) => (
                <Dropdown.Item
                  key={`${f.kind}:${f.name}:${f.savedAt}`}
                  id={String(i)}
                  textValue={f.name}
                >
                  <Label>{f.name}</Label>
                  <Description>
                    {f.kind} · {formatBytes(f.text.length)} · {new Date(f.savedAt).toLocaleString()}
                  </Description>
                </Dropdown.Item>
              ))}
            </Dropdown.Section>
          </Dropdown.Menu>
        </Dropdown.Popover>
      </Dropdown>
    </div>
  );
}
