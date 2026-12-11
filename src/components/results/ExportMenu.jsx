import { Button, Description, Dropdown, Header, Label, Separator } from '@heroui/react';
import { useSim } from '../../state/store.js';
import { downloadReportPack, downloadSession, exportResult } from '../../state/actions.js';
import { downloadFile } from '../../services/files.js';
import { IconChevronDown, IconDownload } from '../common/icons.jsx';

const TV = [
  ['tv-txt', 'True-value report', '.txt — every net for every vector'],
  ['tv-csv', 'True-value matrix', '.csv — nets × vectors, PI and PO marked'],
  ['tv-json', 'True-value results', '.json — machine-readable'],
];
const GD = [
  ['delay-txt', 'Gate-delay report', '.txt — trace, final state, settle report'],
  ['delay-csv', 'Time trace', '.csv — time, net, old, new'],
  ['delay-json', 'Gate-delay results', '.json — trace and settings'],
  ['delay-vcd', 'Value Change Dump', '.vcd — open in GTKWave or Surfer'],
  ['delay-svg', 'Waveform image', '.svg — PIs and POs over the whole run'],
];

/** Export menu for the results (spec §10); every file is generated in the worker. */
export default function ExportMenu({ result }) {
  const { summary } = result;
  const onAction = (key) => {
    const k = String(key);
    if (k === 'session') downloadSession();
    else if (k === 'pack') downloadReportPack();
    else if (k === 'stimulus') {
      const s = useSim.getState();
      const slot = s.slots[s.stimulusSource];
      if (slot.text) downloadFile(slot.text, slot.name || 'stimulus.vec', 'text/plain');
    } else exportResult(k);
  };
  const disabled = !result.available;
  return (
    <Dropdown>
      <Button size="sm" variant="secondary" isDisabled={disabled}>
        <IconDownload /> Export <IconChevronDown />
      </Button>
      <Dropdown.Popover placement="bottom end" className="min-w-72">
        <Dropdown.Menu aria-label="Export" onAction={onAction}>
          {summary.tv && (
            <Dropdown.Section>
              <Header>True value</Header>
              {TV.map(([id, label, desc]) => (
                <Dropdown.Item key={id} id={id} textValue={label}>
                  <Label>{label}</Label>
                  <Description>{desc}</Description>
                </Dropdown.Item>
              ))}
            </Dropdown.Section>
          )}
          {summary.delay && (
            <Dropdown.Section>
              <Header>Gate delay</Header>
              {GD.map(([id, label, desc]) => (
                <Dropdown.Item key={id} id={id} textValue={label}>
                  <Label>{label}</Label>
                  <Description>{desc}</Description>
                </Dropdown.Item>
              ))}
            </Dropdown.Section>
          )}
          <Separator />
          <Dropdown.Section>
            <Header>Inputs and everything</Header>
            <Dropdown.Item id="stimulus" textValue="Stimulus">
              <Label>Stimulus</Label>
              <Description>.vec — the stimulus used, including generated ones</Description>
            </Dropdown.Item>
            <Dropdown.Item id="session" textValue="Session">
              <Label>Session file</Label>
              <Description>.gatewave.json — inputs and settings</Description>
            </Dropdown.Item>
            <Dropdown.Item id="pack" textValue="Report pack">
              <Label>Report pack</Label>
              <Description>.zip — all exports for every loaded stimulus, plus a README</Description>
            </Dropdown.Item>
          </Dropdown.Section>
        </Dropdown.Menu>
      </Dropdown.Popover>
    </Dropdown>
  );
}
