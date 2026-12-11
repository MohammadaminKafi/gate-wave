import { useMemo, useState } from 'react';
import { Alert, Button, Modal, Skeleton } from '@heroui/react';
import { useShallow } from 'zustand/shallow';
import { useSim } from '../../state/store.js';
import { circuitInput } from '../../state/actions.js';
import { getSimSession } from '../../workers/simClient.js';
import { useAsync } from '../../hooks/useAsync.js';
import { schematicToSvg } from '../../engine/schematic/svg.js';
import { LIGHT_PALETTE } from '../../engine/waveform/scene.js';
import { downloadName } from '../../engine/formatters/common.js';
import { downloadFile } from '../../services/files.js';
import SchematicDiagram from './SchematicDiagram.jsx';
import { Details, FocusPicker, Legend } from './parts.jsx';
import { initialFocus, readersOf } from './model.js';
import { IconDownload } from '../common/icons.jsx';
import { t } from '../../i18n/en.js';

const S = t.schematic;

/** The loaded circuit's structure, without values (no run needed). */
function Structure({ slot, netTable, overrides }) {
  const poNets = useMemo(() => {
    const out = [];
    for (let n = 0; n < netTable.names.length; n++) if (netTable.isPO[n]) out.push(n);
    for (const name of overrides) {
      const n = netTable.names.indexOf(name);
      if (n >= 0 && !out.includes(n)) out.push(n);
    }
    return out;
  }, [netTable, overrides]);
  const poSet = useMemo(() => new Set(poNets), [poNets]);
  const readers = useMemo(() => readersOf(netTable), [netTable]);
  const [focus, setFocus] = useState(() => initialFocus(netTable, poNets));
  const [selected, setSelected] = useState(null);
  const input = circuitInput(slot);
  const { data: layout, error } = useAsync(`${input.key}:${focus}:${overrides.join(',')}`, () =>
    getSimSession().schematic(input, { focus, poOverrides: overrides }),
  );
  const tooLarge = layout?.tooLarge === true;

  const exportSvg = () => {
    if (!layout || tooLarge) return;
    const svg = schematicToSvg(layout, {
      names: netTable.names,
      stemOf: netTable.stemOf,
      palette: LIGHT_PALETTE,
      title: S.exportTitle(slot.summary.name, focus >= 0 ? netTable.names[focus] : null),
    });
    downloadFile(
      svg,
      downloadName({ circuit: slot.summary.name, mode: 'schematic', ext: 'svg', date: new Date() }),
      'image/svg+xml',
    );
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-end gap-3">
        <FocusPicker
          netTable={netTable}
          poNets={poNets}
          focus={focus}
          onFocus={setFocus}
          wholeTooLarge={tooLarge && focus < 0}
        />
        <Button
          size="sm"
          variant="secondary"
          className="ms-auto"
          onPress={exportSvg}
          isDisabled={!layout || tooLarge}
        >
          <IconDownload /> {S.exportSvg}
        </Button>
      </div>
      {error ? (
        <Alert status="danger">
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Title>{S.layoutFailed}</Alert.Title>
            <Alert.Description>{error.message}</Alert.Description>
          </Alert.Content>
        </Alert>
      ) : !layout ? (
        <Skeleton className="h-[60vh] rounded-xl" />
      ) : tooLarge ? (
        <Alert status="accent">
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Title>{S.tooLargeTitle(layout.gateCount)}</Alert.Title>
            <Alert.Description>{S.tooLargeBodyStructure(layout.maxGates)}</Alert.Description>
          </Alert.Content>
        </Alert>
      ) : (
        <>
          {layout.truncated && (
            <p className="text-sm text-muted">
              {S.truncated(layout.gates.length, layout.coneGates)}
            </p>
          )}
          <SchematicDiagram
            layout={layout}
            names={netTable.names}
            stemOf={netTable.stemOf}
            selected={selected}
            onSelect={setSelected}
            height="60vh"
            label={S.diagramAria(
              slot.summary.name,
              layout.gates.length,
              focus >= 0 ? netTable.names[focus] : null,
            )}
          />
          <Legend withValues={false} />
        </>
      )}
      <section aria-label={S.detailsRegion} className="rounded-xl border border-separator p-3">
        <Details
          selected={selected}
          netTable={netTable}
          poSet={poSet}
          readers={readers}
          values={null}
          changedOld={null}
          onSelect={setSelected}
          onFocus={setFocus}
        />
      </section>
    </div>
  );
}

/** Dialog opened from the circuit card: the schematic of the loaded circuit. */
export default function CircuitSchematicModal({ isOpen, onOpenChange }) {
  const { slot, netTable, overrides } = useSim(
    useShallow((s) => ({
      slot: s.slots.circuit,
      netTable: s.netTable,
      overrides: s.poOverrides,
    })),
  );
  const ready = !!(slot.summary && netTable);
  return (
    <Modal.Backdrop isOpen={isOpen} onOpenChange={onOpenChange}>
      <Modal.Container size="cover" scroll="inside">
        <Modal.Dialog>
          <Modal.CloseTrigger />
          <Modal.Header>
            <Modal.Heading>{S.modalTitle(slot.summary?.name ?? '')}</Modal.Heading>
            <p className="text-sm text-muted">{S.modalHint}</p>
          </Modal.Header>
          <Modal.Body>
            {ready && (
              <Structure key={slot.rev} slot={slot} netTable={netTable} overrides={overrides} />
            )}
          </Modal.Body>
        </Modal.Dialog>
      </Modal.Container>
    </Modal.Backdrop>
  );
}
