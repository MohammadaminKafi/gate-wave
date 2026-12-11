import { Button, Description, Dropdown, Header, Label, Separator } from '@heroui/react';
import { useSim } from '../../state/store.js';
import { downloadReportPack, downloadSession, exportResult } from '../../state/actions.js';
import { downloadFile } from '../../services/files.js';
import { IconChevronDown, IconDownload } from '../common/icons.jsx';
import { t } from '../../i18n/en.js';

const E = t.exports;
const entry = (id) => [id, ...E.formats[id]];
const TV = ['tv-txt', 'tv-csv', 'tv-json'].map(entry);
const GD = ['delay-txt', 'delay-csv', 'delay-json', 'delay-vcd', 'delay-svg'].map(entry);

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
        <IconDownload /> {E.button} <IconChevronDown />
      </Button>
      <Dropdown.Popover placement="bottom end" className="min-w-72">
        <Dropdown.Menu aria-label={E.aria} onAction={onAction}>
          {summary.tv && (
            <Dropdown.Section>
              <Header>{E.tvHeader}</Header>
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
              <Header>{E.delayHeader}</Header>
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
            <Header>{E.inputsHeader}</Header>
            <Dropdown.Item id="stimulus" textValue={E.stimulus[0]}>
              <Label>{E.stimulus[0]}</Label>
              <Description>{E.stimulus[1]}</Description>
            </Dropdown.Item>
            <Dropdown.Item id="session" textValue={E.session[0]}>
              <Label>{E.session[0]}</Label>
              <Description>{E.session[1]}</Description>
            </Dropdown.Item>
            <Dropdown.Item id="pack" textValue={E.pack[0]}>
              <Label>{E.pack[0]}</Label>
              <Description>{E.pack[1]}</Description>
            </Dropdown.Item>
          </Dropdown.Section>
        </Dropdown.Menu>
      </Dropdown.Popover>
    </Dropdown>
  );
}
