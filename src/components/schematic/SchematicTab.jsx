import { useEffect, useMemo, useState } from 'react';
import { Alert, Button, Label, Skeleton, ToggleButton, ToggleButtonGroup } from '@heroui/react';
import { getSimSession } from '../../workers/simClient.js';
import { useAsync } from '../../hooks/useAsync.js';
import { useSim } from '../../state/store.js';
import { schematicToSvg } from '../../engine/schematic/svg.js';
import { LIGHT_PALETTE } from '../../engine/waveform/scene.js';
import { downloadName } from '../../engine/formatters/common.js';
import { downloadFile } from '../../services/files.js';
import SchematicDiagram from './SchematicDiagram.jsx';
import GateTable from './GateTable.jsx';
import { Details, FocusPicker, Legend, TimeBar, VectorBar } from './parts.jsx';
import { initialFocus, readersOf } from './model.js';
import { IconDownload } from '../common/icons.jsx';
import { t } from '../../i18n/en.js';

const S = t.schematic;
/** Pause between two steps while playing. */
const PLAY_MS = 900;

function Toggle({ label, value, onChange, items }) {
  return (
    <div className="flex flex-col gap-1">
      <Label className="text-xs text-muted">{label}</Label>
      <ToggleButtonGroup
        aria-label={label}
        selectionMode="single"
        disallowEmptySelection
        size="sm"
        selectedKeys={new Set([value])}
        onSelectionChange={(k) => {
          const v = [...k][0];
          if (v) onChange(String(v));
        }}
      >
        {items.map(([id, text], i) => (
          <ToggleButton key={id} id={id}>
            {i > 0 && <ToggleButtonGroup.Separator />}
            {text}
          </ToggleButton>
        ))}
      </ToggleButtonGroup>
    </div>
  );
}

/**
 * Results tab: the circuit drawn as a schematic, with the value of every gate input and output
 * at a chosen time (gate delay) or for a chosen vector (true value).
 */
export default function SchematicTab({ result, netTable }) {
  const { runKey, summary } = result;
  const hasDelay = !!summary.delay;
  const hasTv = !!summary.tv;
  const end = summary.delay?.endTime ?? 0;
  const rows = summary.rowCount;

  // "Show in schematic" from another tab hands over a time (or vector) through the store.
  const inspect = useSim((s) => s.inspect);
  const link = inspect && inspect.runKey === runKey ? inspect : null;
  const [wanted, setSource] = useState(link?.source ?? (hasDelay ? 'delay' : 'tv'));
  // Only a source this run has: gate delay needs a delay run, true value a true-value run.
  const source = (wanted === 'tv' && hasTv) || !hasDelay ? 'tv' : 'delay';
  const clampTime = (x) => Math.max(0, Math.min(end, Math.round(Number(x) || 0)));
  const clampRow = (x) => Math.max(0, Math.min(rows - 1, Math.round(Number(x) || 0)));
  const [time, setTimeRaw] = useState(() => clampTime(link?.time ?? end));
  const [row, setRowRaw] = useState(() => clampRow(link?.row ?? 0));
  const setTime = (x) => setTimeRaw(clampTime(x));
  const setRow = (x) => setRowRaw(clampRow(x));
  const [applied, setApplied] = useState(link?.nonce ?? null);
  if (link && link.nonce !== applied) {
    setApplied(link.nonce);
    if (link.source) setSource(link.source);
    if (link.time != null) setTime(link.time);
    if (link.row != null) setRow(link.row);
  }
  // Remember the moment shown, so it is still there after a visit to another tab.
  useEffect(() => {
    useSim.setState({ inspect: { runKey, source: wanted, time, row, nonce: applied } });
  }, [runKey, wanted, time, row, applied]);

  const [focus, setFocus] = useState(() => initialFocus(netTable, summary.poNets));
  const [view, setView] = useState('diagram');
  const [selected, setSelected] = useState(null);
  const [playing, setPlaying] = useState(false);
  const poSet = useMemo(() => new Set(summary.poNets), [summary.poNets]);
  const readers = useMemo(() => readersOf(netTable), [netTable]);

  const { data: layout, error: layoutError } = useAsync(`${runKey}:${focus}`, () =>
    getSimSession().request('getSchematic', { runKey, focus }),
  );
  const valuesKey = source === 'delay' ? `${runKey}:d:${time}` : `${runKey}:v:${row}`;
  const { data: info, error: valuesError } = useAsync(valuesKey, () =>
    getSimSession().request('netValues', { runKey, source, time, row }),
  );
  const values = info?.values ?? null;
  const changed = useMemo(() => (info?.source === 'delay' ? new Set(info.changed) : null), [info]);
  const changedOld = useMemo(
    () =>
      info?.source === 'delay'
        ? new Map(Array.from(info.changed, (n, i) => [n, info.changedOld[i]]))
        : null,
    [info],
  );

  // Playing steps through the change times (gate delay) or the vectors (true value).
  useEffect(() => {
    if (!playing || !info) return undefined;
    const id = setTimeout(() => {
      if (source === 'delay') {
        if (info.source !== 'delay' || info.time !== time) return;
        if (info.next == null) setPlaying(false);
        else setTimeRaw(info.next);
      } else if (row + 1 >= rows) setPlaying(false);
      else setRowRaw(row + 1);
    }, PLAY_MS);
    return () => clearTimeout(id);
  }, [playing, info, source, time, row, rows]);

  const chooseFocus = (n) => {
    setFocus(n);
    setView('diagram');
  };
  const exportSvg = () => {
    if (!layout || layout.tooLarge) return;
    // Describe the values drawn (a newer time may still be loading).
    const caption = !info
      ? null
      : info.source === 'delay'
        ? S.captionTime(info.time)
        : S.captionVector(info.row + 1, info.vector);
    const svg = schematicToSvg(layout, {
      names: netTable.names,
      stemOf: netTable.stemOf,
      values,
      changed,
      palette: LIGHT_PALETTE,
      title: S.exportTitle(summary.circuitName, focus >= 0 ? netTable.names[focus] : null),
      caption,
    });
    downloadFile(
      svg,
      downloadName({
        circuit: summary.circuitName,
        stimulus: summary.stimulusName,
        mode: 'schematic',
        ext: 'svg',
        date: new Date(),
      }),
      'image/svg+xml',
    );
  };

  const tooLarge = layout?.tooLarge === true;
  const wholeTooLarge = tooLarge && focus < 0;
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-end gap-3">
        {hasDelay && hasTv && (
          <Toggle
            label={S.source}
            value={source}
            onChange={(v) => {
              // Gate delay → true value: show the vector in effect at the current time.
              if (v === 'tv' && info?.source === 'delay' && info.row >= 0) setRow(info.row);
              setSource(v);
              setPlaying(false);
            }}
            items={[
              ['delay', S.sourceDelay],
              ['tv', S.sourceTv],
            ]}
          />
        )}
        <Toggle
          label={S.viewAs}
          value={view}
          onChange={setView}
          items={[
            ['diagram', S.viewDiagram],
            ['gates', S.viewGates],
          ]}
        />
        {view === 'diagram' && (
          <FocusPicker
            netTable={netTable}
            poNets={summary.poNets}
            focus={focus}
            onFocus={chooseFocus}
            wholeTooLarge={wholeTooLarge}
          />
        )}
        {view === 'diagram' && (
          <Button
            size="sm"
            variant="secondary"
            className="ms-auto"
            onPress={exportSvg}
            isDisabled={!layout || tooLarge}
          >
            <IconDownload /> {S.exportSvg}
          </Button>
        )}
      </div>

      {source === 'delay' ? (
        <TimeBar
          info={info?.source === 'delay' ? info : null}
          time={time}
          end={end}
          onTime={setTime}
          playing={playing}
          onPlaying={setPlaying}
        />
      ) : (
        <VectorBar
          info={info?.source === 'tv' ? info : null}
          row={row}
          rows={rows}
          onRow={setRow}
          playing={playing}
          onPlaying={setPlaying}
        />
      )}
      {info?.source === 'delay' && info.status !== 'complete' && info.stoppedAt != null && (
        <p className="text-sm text-warning">{S.capped(info.stoppedAt)}</p>
      )}
      {valuesError && <p className="text-sm text-danger">{valuesError.message}</p>}

      {view === 'gates' ? (
        <GateTable
          netTable={netTable}
          values={values}
          changedOld={changedOld}
          poSet={poSet}
          selected={selected}
          onSelect={setSelected}
        />
      ) : layoutError ? (
        <Alert status="danger">
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Title>{S.layoutFailed}</Alert.Title>
            <Alert.Description>{layoutError.message}</Alert.Description>
          </Alert.Content>
        </Alert>
      ) : !layout ? (
        <Skeleton className="h-80 rounded-xl" />
      ) : tooLarge ? (
        <Alert status="accent">
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Title>{S.tooLargeTitle(layout.gateCount)}</Alert.Title>
            <Alert.Description>{S.tooLargeBody(layout.maxGates)}</Alert.Description>
          </Alert.Content>
          <Button size="sm" variant="secondary" onPress={() => setView('gates')}>
            {S.viewGates}
          </Button>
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
            values={values}
            changed={changed}
            selected={selected}
            onSelect={setSelected}
            label={S.diagramAria(
              summary.circuitName,
              layout.gates.length,
              focus >= 0 ? netTable.names[focus] : null,
            )}
          />
          <Legend withValues />
        </>
      )}

      <section aria-label={S.detailsRegion} className="rounded-xl border border-separator p-3">
        <Details
          selected={selected}
          netTable={netTable}
          poSet={poSet}
          readers={readers}
          values={values}
          changedOld={changedOld}
          onSelect={setSelected}
          onFocus={chooseFocus}
        />
      </section>
    </div>
  );
}
