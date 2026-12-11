import { useState } from 'react';
import { Button, Popover, Separator, Tooltip } from '@heroui/react';
import { useSim } from '../../state/store.js';
import { downloadReportPack, downloadSession, exportResult } from '../../state/actions.js';
import { downloadFile } from '../../services/files.js';
import { IconChevronDown, IconDownload } from '../common/icons.jsx';
import { t } from '../../i18n/en.js';

const E = t.exports;
const TV = ['tv-txt', 'tv-csv', 'tv-json'];
const GD = ['delay-txt', 'delay-csv', 'delay-json', 'delay-vcd', 'delay-svg'];

function download(id) {
  if (id === 'session') downloadSession();
  else if (id === 'pack') downloadReportPack();
  else if (id === 'stimulus') {
    const s = useSim.getState();
    const slot = s.slots[s.stimulusSource];
    if (slot.text) downloadFile(slot.text, slot.name || 'stimulus.vec', 'text/plain');
  } else exportResult(id);
}

/** One file: a short label and its type; the tooltip says what is inside. */
function FileButton({ id, onPick, variant = 'tertiary' }) {
  const [label, type, hint] = E.formats[id];
  return (
    <Tooltip delay={400} closeDelay={0}>
      <Button size="sm" variant={variant} onPress={() => onPick(id)}>
        {id === 'pack' && <IconDownload />}
        {label}
        <span className="font-mono text-[0.6875rem] tracking-wide opacity-70">{type}</span>
      </Button>
      <Tooltip.Content>{hint}</Tooltip.Content>
    </Tooltip>
  );
}

function Group({ title, ids, onPick }) {
  return (
    <div role="group" aria-label={title} className="flex flex-col gap-1.5">
      <p className="text-xs font-medium text-muted">{title}</p>
      <div className="flex flex-wrap gap-1.5">
        {ids.map((id) => (
          <FileButton key={id} id={id} onPick={onPick} />
        ))}
      </div>
    </div>
  );
}

/** Export panel for the results (spec §10); every file is generated in the worker. */
export default function ExportMenu({ result }) {
  const { summary } = result;
  const [open, setOpen] = useState(false);
  const pick = (id) => {
    setOpen(false);
    download(id);
  };
  return (
    <Popover isOpen={open} onOpenChange={setOpen}>
      <Button size="sm" variant="secondary" isDisabled={!result.available}>
        <IconDownload /> {E.button} <IconChevronDown />
      </Button>
      <Popover.Content placement="bottom end" className="w-[21rem] max-w-[calc(100vw-1rem)]">
        <Popover.Dialog
          aria-label={E.aria}
          data-tour="export-panel"
          className="flex flex-col gap-3 p-3"
        >
          {summary.tv && <Group title={E.tvHeader} ids={TV} onPick={pick} />}
          {summary.delay && <Group title={E.delayHeader} ids={GD} onPick={pick} />}
          <Group title={E.inputsHeader} ids={['stimulus', 'session']} onPick={pick} />
          <Separator />
          <div className="flex items-center gap-2">
            <FileButton id="pack" variant="primary" onPick={pick} />
            <p className="text-xs text-muted">{E.packHint}</p>
          </div>
        </Popover.Dialog>
      </Popover.Content>
    </Popover>
  );
}
