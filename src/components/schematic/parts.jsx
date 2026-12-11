import { useState } from 'react';
import {
  Button,
  FieldError,
  Input,
  Label,
  ListBox,
  NumberField,
  Select,
  Slider,
  TextField,
  Tooltip,
} from '@heroui/react';
import { ValueBadge, ValueChange } from '../common/ValueBadge.jsx';
import {
  IconChevronLeft,
  IconChevronRight,
  IconPause,
  IconPlay,
  IconSkipBack,
  IconSkipForward,
} from '../common/icons.jsx';
import { findNet, gateInputs } from './model.js';
import { t } from '../../i18n/en.js';

const S = t.schematic;
/** Most outputs listed in the "Show" menu; others can be typed. */
const MAX_LISTED_OUTPUTS = 200;

/** "Show": the whole circuit, the fan-in cone of an output, or of any net typed in. */
export function FocusPicker({ netTable, poNets, focus, onFocus, wholeTooLarge }) {
  const [query, setQuery] = useState('');
  const [error, setError] = useState(null);
  const listed = poNets.slice(0, MAX_LISTED_OUTPUTS);
  const options = [
    ['whole', wholeTooLarge ? S.wholeTooLarge : S.whole],
    ...listed.map((n) => [String(n), S.coneOf(netTable.names[n])]),
  ];
  if (focus >= 0 && !listed.includes(focus))
    options.push([String(focus), S.coneOf(netTable.names[focus])]);
  const go = () => {
    const n = findNet(netTable, query);
    if (n < 0) return setError(S.noNet(query));
    setError(null);
    setQuery('');
    onFocus(n);
  };
  return (
    <div className="flex flex-wrap items-end gap-2">
      <Select
        className="w-56"
        value={focus < 0 ? 'whole' : String(focus)}
        onChange={(v) => v != null && onFocus(v === 'whole' ? -1 : Number(v))}
        disabledKeys={wholeTooLarge ? ['whole'] : []}
      >
        <Label className="text-xs text-muted">{S.show}</Label>
        <Select.Trigger>
          <Select.Value />
          <Select.Indicator />
        </Select.Trigger>
        <Select.Popover>
          <ListBox>
            {options.map(([id, text]) => (
              <ListBox.Item key={id} id={id} textValue={text}>
                {text}
              </ListBox.Item>
            ))}
          </ListBox>
        </Select.Popover>
      </Select>
      <form
        className="flex items-start gap-1"
        onSubmit={(e) => {
          e.preventDefault();
          go();
        }}
      >
        <TextField
          value={query}
          onChange={(v) => (setQuery(v), setError(null))}
          isInvalid={!!error}
          className="w-36"
        >
          <Label className="sr-only">{S.coneNetLabel}</Label>
          <Input placeholder={S.coneNetPlaceholder} className="h-8" />
          <FieldError>{error}</FieldError>
        </TextField>
        <Button type="submit" size="sm" variant="secondary" isDisabled={!query.trim()}>
          {S.coneGo}
        </Button>
      </form>
    </div>
  );
}

function IconButton({ label, tip, onPress, isDisabled, children }) {
  return (
    <Tooltip delay={400}>
      <Button
        size="sm"
        variant="secondary"
        isIconOnly
        aria-label={label}
        onPress={onPress}
        isDisabled={isDisabled}
      >
        {children}
      </Button>
      <Tooltip.Content>{tip}</Tooltip.Content>
    </Tooltip>
  );
}

/** Time controls for gate-delay values: jump between change times, play, or pick any time. */
export function TimeBar({ info, time, end, onTime, playing, onPlaying }) {
  const prev = info?.prev ?? null;
  const next = info?.next ?? null;
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-1" role="group" aria-label={S.timeControls}>
          <IconButton
            label={S.toStart}
            tip={S.toStartTip}
            onPress={() => onTime(0)}
            isDisabled={time === 0}
          >
            <IconSkipBack />
          </IconButton>
          <IconButton
            label={S.prevChange}
            tip={S.prevChangeTip}
            onPress={() => prev != null && onTime(prev)}
            isDisabled={prev == null}
          >
            <IconChevronLeft />
          </IconButton>
          <IconButton
            label={playing ? S.pause : S.play}
            tip={playing ? S.pauseTip : S.playTip}
            onPress={() => {
              if (!playing && next == null) onTime(0);
              onPlaying(!playing);
            }}
          >
            {playing ? <IconPause /> : <IconPlay />}
          </IconButton>
          <IconButton
            label={S.nextChange}
            tip={S.nextChangeTip}
            onPress={() => next != null && onTime(next)}
            isDisabled={next == null}
          >
            <IconChevronRight />
          </IconButton>
          <IconButton
            label={S.toEnd}
            tip={S.toEndTip}
            onPress={() => onTime(end)}
            isDisabled={time === end}
          >
            <IconSkipForward />
          </IconButton>
        </div>
        <NumberField
          value={time}
          onChange={(v) => Number.isFinite(v) && onTime(Math.max(0, Math.min(end, Math.round(v))))}
          minValue={0}
          maxValue={end}
          formatOptions={{ useGrouping: false }}
          className="w-36"
        >
          <Label className="sr-only">{S.timeLabel}</Label>
          <NumberField.Group>
            <NumberField.DecrementButton />
            <NumberField.Input />
            <NumberField.IncrementButton />
          </NumberField.Group>
        </NumberField>
        <span className="text-xs text-muted tabular">{S.ofEnd(end)}</span>
      </div>
      <Slider
        aria-label={S.timeLabel}
        value={time}
        minValue={0}
        maxValue={Math.max(1, end)}
        step={1}
        onChange={(v) => onTime(Array.isArray(v) ? v[0] : v)}
        className="w-full"
      >
        <Slider.Track>
          <Slider.Fill />
          <Slider.Thumb />
        </Slider.Track>
      </Slider>
      {info && info.time === time && (
        <p className="text-sm" aria-live="polite">
          {S.atTime(time, info.changedCount)}{' '}
          {info.row >= 0 ? (
            <span className="text-muted">
              {S.vectorInEffect(info.row + 1, info.rows, info.rowTime)}{' '}
              <span className="font-mono">{info.vector}</span>
            </span>
          ) : (
            <span className="text-muted">{S.beforeFirstVector}</span>
          )}
        </p>
      )}
    </div>
  );
}

/** Vector controls for true-value results. */
export function VectorBar({ info, row, rows, onRow, playing, onPlaying }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="flex items-center gap-1" role="group" aria-label={S.vectorControls}>
        <IconButton
          label={S.prevVector}
          tip={S.prevVectorTip}
          onPress={() => onRow(row - 1)}
          isDisabled={row <= 0}
        >
          <IconChevronLeft />
        </IconButton>
        <IconButton
          label={playing ? S.pause : S.play}
          tip={playing ? S.pauseTip : S.playVectorsTip}
          onPress={() => {
            if (!playing && row >= rows - 1) onRow(0);
            onPlaying(!playing);
          }}
        >
          {playing ? <IconPause /> : <IconPlay />}
        </IconButton>
        <IconButton
          label={S.nextVector}
          tip={S.nextVectorTip}
          onPress={() => onRow(row + 1)}
          isDisabled={row >= rows - 1}
        >
          <IconChevronRight />
        </IconButton>
      </div>
      <NumberField
        value={row + 1}
        onChange={(v) => Number.isFinite(v) && onRow(Math.round(v) - 1)}
        minValue={1}
        maxValue={rows}
        formatOptions={{ useGrouping: false }}
        className="w-32"
      >
        <Label className="sr-only">{S.vectorLabel}</Label>
        <NumberField.Group>
          <NumberField.DecrementButton />
          <NumberField.Input />
          <NumberField.IncrementButton />
        </NumberField.Group>
      </NumberField>
      <span className="text-xs text-muted tabular">{S.ofVectors(rows)}</span>
      {info && info.row === row && (
        <span className="text-sm" aria-live="polite">
          {S.inputsAre} <span className="font-mono">{info.vector}</span>
          {info.time != null && <span className="text-muted"> {S.vectorTime(info.time)}</span>}
        </span>
      )}
    </div>
  );
}

/** How wires show values. */
export function Legend({ withValues }) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
      {withValues &&
        [0, 1, 2, 3].map((v) => (
          <span key={v} className="inline-flex items-center gap-1.5">
            <svg className="gw-sch" width="28" height="8" aria-hidden="true">
              <g className="gw-sch-net" data-v={v}>
                <path className="gw-sch-wire" d="M1 4H27" />
              </g>
            </svg>
            {S.legend[v]}
          </span>
        ))}
      {withValues && (
        <span className="inline-flex items-center gap-1.5">
          <svg className="gw-sch" width="28" height="10" aria-hidden="true">
            <path className="gw-sch-halo" d="M4 5H24" />
            <path className="gw-sch-wire" d="M1 5H27" />
          </svg>
          {S.legendChanged}
        </span>
      )}
      <span className="inline-flex items-center gap-1.5">
        <svg className="gw-sch" width="12" height="10" aria-hidden="true">
          <circle className="gw-sch-dot" cx="6" cy="5" r="3" />
        </svg>
        {S.legendJunction}
      </span>
      <span>{S.legendCut}</span>
    </div>
  );
}

function NetLink({ net, netTable, onSelect }) {
  return (
    <button
      type="button"
      className="font-mono text-accent underline-offset-2 hover:underline"
      onClick={() => onSelect({ kind: 'net', net: netTable.stemOf[net] })}
    >
      {netTable.names[net]}
    </button>
  );
}

function GateLink({ gate, netTable, onSelect }) {
  return (
    <button
      type="button"
      className="font-mono text-accent underline-offset-2 hover:underline"
      onClick={() => onSelect({ kind: 'gate', net: gate })}
    >
      {netTable.names[gate]}
    </button>
  );
}

/** A value, or old → new when it changed at the shown time. */
function Value({ net, values, changedOld, stemOf }) {
  if (!values) return null;
  const old = changedOld?.get(stemOf[net]);
  return old != null ? (
    <ValueChange from={old} to={values[net]} />
  ) : (
    <ValueBadge value={values[net]} />
  );
}

/** Details of the selected gate or net. */
export function Details({
  selected,
  netTable,
  poSet,
  readers,
  values,
  changedOld,
  onSelect,
  onFocus,
}) {
  if (!selected) {
    return <p className="text-sm text-muted">{S.selectHint}</p>;
  }
  const { names, stemOf, kind, types, level } = netTable;
  const n = selected.net;
  const valueProps = { values, changedOld, stemOf };
  const coneButton = (
    <Button size="sm" variant="secondary" onPress={() => onFocus(n)}>
      {S.showCone}
    </Button>
  );
  const readList = (readers[n] ?? []).map(([g, p]) => (
    <li key={`${g}:${p}`}>
      <GateLink gate={g} netTable={netTable} onSelect={onSelect} />{' '}
      <span className="text-muted">{S.pinNumber(p + 1)}</span>
    </li>
  ));
  if (selected.kind === 'gate' && kind[n] === 1) {
    const inputs = gateInputs(netTable, n);
    return (
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="font-semibold">{S.gateHeading(names[n], types[n], level[n])}</h3>
          {poSet.has(n) && <span className="text-xs text-muted">{S.isOutput}</span>}
          <span className="ms-auto">{coneButton}</span>
        </div>
        <table className="w-full max-w-md text-sm">
          <thead className="text-start text-xs text-muted">
            <tr>
              <th className="py-1 text-start font-medium">{S.colPin}</th>
              <th className="py-1 text-start font-medium">{S.colNet}</th>
              <th className="py-1 text-start font-medium">{values ? S.colValue : ''}</th>
            </tr>
          </thead>
          <tbody>
            {inputs.map((net, i) => (
              <tr key={i} className="border-t border-separator">
                <td className="py-1">{S.inputPin(i + 1)}</td>
                <td className="py-1">
                  <NetLink net={net} netTable={netTable} onSelect={onSelect} />
                </td>
                <td className="py-1">
                  <Value net={net} {...valueProps} />
                </td>
              </tr>
            ))}
            <tr className="border-t border-separator font-medium">
              <td className="py-1">{S.outputPin}</td>
              <td className="py-1 font-mono">{names[n]}</td>
              <td className="py-1">
                <Value net={n} {...valueProps} />
              </td>
            </tr>
          </tbody>
        </table>
        <div className="text-sm">
          <span className="text-muted">{S.readBy} </span>
          {readList.length ? (
            <ul className="mt-1 flex flex-wrap gap-x-4 gap-y-1">{readList}</ul>
          ) : (
            <span>{poSet.has(n) ? S.onlyOutput : S.nothing}</span>
          )}
        </div>
      </div>
    );
  }
  const driver = kind[n] === 1 ? n : -1;
  const branches = [];
  for (let b = 0; b < names.length; b++) if (b !== n && stemOf[b] === n) branches.push(b);
  return (
    <div className="flex flex-col gap-2 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="font-semibold">{S.netHeading(names[n])}</h3>
        <Value net={n} {...valueProps} />
        {kind[n] === 0 && <span className="text-xs text-muted">{S.isInput}</span>}
        {poSet.has(n) && <span className="text-xs text-muted">{S.isOutput}</span>}
        {driver >= 0 && <span className="ms-auto">{coneButton}</span>}
      </div>
      <p>
        <span className="text-muted">{S.drivenBy} </span>
        {driver >= 0 ? (
          <>
            <GateLink gate={driver} netTable={netTable} onSelect={onSelect} /> ({types[driver]})
          </>
        ) : (
          S.primaryInput
        )}
      </p>
      {branches.length > 0 && (
        <p>
          <span className="text-muted">{S.branches} </span>
          <span className="font-mono">{branches.map((b) => names[b]).join(', ')}</span>
        </p>
      )}
      <div>
        <span className="text-muted">{S.readBy} </span>
        {readList.length ? (
          <ul className="mt-1 flex flex-wrap gap-x-4 gap-y-1">{readList}</ul>
        ) : (
          <span>{poSet.has(n) ? S.onlyOutput : S.nothing}</span>
        )}
      </div>
    </div>
  );
}
