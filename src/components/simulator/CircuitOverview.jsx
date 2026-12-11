import { useState } from 'react';
import { Button, Card, Chip, FieldError, Input, Label, TextField } from '@heroui/react';
import { useShallow } from 'zustand/shallow';
import { useSim } from '../../state/store.js';
import { setPoOverride } from '../../state/actions.js';
import { IconClose } from '../common/icons.jsx';

const ORIGIN = {
  live: 'Live from GitHub',
  cached: 'Cached copy',
  snapshot: 'Bundled snapshot',
  bundled: 'Bundled test circuit',
};

function Stat({ label, value }) {
  return (
    <div>
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="text-lg font-semibold tabular">{value}</dd>
    </div>
  );
}

/** Finds a net by display name, address or alias (case-insensitive). */
function findNet(table, query) {
  const q = query.trim().toLowerCase();
  if (!q) return -1;
  const i = table.names.findIndex((n) => n.toLowerCase() === q);
  if (i >= 0) return i;
  return table.aliases.findIndex((a) => a.some((x) => x.toLowerCase() === q));
}

export default function CircuitOverview() {
  const { slot, netTable, stats, overrides } = useSim(
    useShallow((s) => ({
      slot: s.slots.circuit,
      netTable: s.netTable,
      stats: s.circuitStats,
      overrides: s.poOverrides,
    })),
  );
  const [query, setQuery] = useState('');
  const [error, setError] = useState(null);
  const ok = slot.status === 'valid' || slot.status === 'warnings';
  if (!ok || !slot.summary) return null;
  const s = slot.summary.stats;
  const derivedPOs = slot.summary.pos;

  const add = () => {
    const n = findNet(netTable, query);
    if (n < 0) {
      setError(`No net "${query}" in ${slot.summary.name}.`);
      return;
    }
    const name = netTable.names[n];
    if (derivedPOs.includes(name) || overrides.includes(name)) {
      setError(`${name} is already a primary output.`);
      return;
    }
    setPoOverride(name, true);
    setQuery('');
    setError(null);
  };

  return (
    <Card>
      <Card.Header>
        <Card.Title>Circuit {slot.summary.name}</Card.Title>
        <Card.Description>
          {slot.summary.dialect === 'iscas85' ? 'ISCAS-85 format' : 'Course format'}
          {slot.origin && ` · ${ORIGIN[slot.origin] ?? slot.origin}`}
        </Card.Description>
      </Card.Header>
      <Card.Content className="gap-4">
        <dl className="grid grid-cols-3 gap-3 sm:grid-cols-6">
          <Stat label="Inputs" value={s.pis} />
          <Stat label="Outputs" value={s.pos} />
          <Stat label="Gates" value={s.gates} />
          <Stat label="Stems / branches" value={`${s.stems} / ${s.branches}`} />
          <Stat label="Depth" value={s.depth} />
          <Stat label="Critical delay" value={stats?.criticalDelay ?? s.criticalDelay} />
        </dl>
        <div className="flex flex-wrap gap-1.5" aria-label="Gate types">
          {Object.entries(s.gateTypes).map(([type, n]) => (
            <Chip key={type} size="sm" variant="soft">
              {type === 'NOT' ? 'INV/NOT' : type} {n}
            </Chip>
          ))}
          <Chip size="sm">max fanin {s.maxFanin}</Chip>
          <Chip size="sm">max fanout {s.maxFanout}</Chip>
        </div>
        <div>
          <p className="mb-1 text-sm font-medium">Primary outputs</p>
          <div className="flex flex-wrap items-center gap-1.5">
            {derivedPOs.map((n) => (
              <Chip key={n} size="sm" color="accent" variant="soft">
                <span className="font-mono">{n}</span>
              </Chip>
            ))}
            {overrides.map((n) => (
              <Chip key={n} size="sm" color="warning" variant="soft">
                <span className="font-mono">{n}</span> (marked)
                <button
                  type="button"
                  aria-label={`Unmark ${n} as primary output`}
                  className="ms-1 rounded outline-none focus-visible:ring-2 focus-visible:ring-focus"
                  onClick={() => setPoOverride(n, false)}
                >
                  <IconClose className="size-3" />
                </button>
              </Chip>
            ))}
          </div>
          <form
            className="mt-2 flex items-start gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              add();
            }}
          >
            <TextField
              value={query}
              onChange={(v) => (setQuery(v), setError(null))}
              isInvalid={!!error}
              className="max-w-56"
            >
              <Label className="sr-only">Net to mark as a primary output</Label>
              <Input placeholder="Mark a net as PO, e.g. 9" />
              <FieldError>{error}</FieldError>
            </TextField>
            <Button type="submit" size="sm" variant="secondary" isDisabled={!query.trim()}>
              Mark as PO
            </Button>
          </form>
        </div>
      </Card.Content>
    </Card>
  );
}
