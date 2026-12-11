import { lazy, Suspense, useState } from 'react';
import { Button, Card, Chip, FieldError, Input, Label, TextField } from '@heroui/react';
import { useShallow } from 'zustand/shallow';
import { useSim } from '../../state/store.js';
import { setPoOverride } from '../../state/actions.js';
import { IconClose, IconSchematic } from '../common/icons.jsx';
import { t } from '../../i18n/en.js';

const CircuitSchematicModal = lazy(() => import('../schematic/CircuitSchematicModal.jsx'));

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
  const [schematicOpen, setSchematicOpen] = useState(false);
  const ok = slot.status === 'valid' || slot.status === 'warnings';
  if (!ok || !slot.summary) return null;
  const s = slot.summary.stats;
  const derivedPOs = slot.summary.pos;

  const add = () => {
    const n = findNet(netTable, query);
    if (n < 0) {
      setError(t.overview.noNet(query, slot.summary.name));
      return;
    }
    const name = netTable.names[n];
    if (derivedPOs.includes(name) || overrides.includes(name)) {
      setError(t.overview.alreadyPo(name));
      return;
    }
    setPoOverride(name, true);
    setQuery('');
    setError(null);
  };

  return (
    <Card data-tour="circuit-card">
      <Card.Header className="flex-row flex-wrap items-start gap-2">
        <div className="min-w-0 flex-1">
          <Card.Title>{t.overview.title(slot.summary.name)}</Card.Title>
          <Card.Description>
            {slot.summary.dialect === 'iscas85' ? t.overview.iscas : t.overview.course}
            {slot.origin && `${t.common.separator}${t.origin.long[slot.origin] ?? slot.origin}`}
          </Card.Description>
        </div>
        <Button size="sm" variant="secondary" onPress={() => setSchematicOpen(true)}>
          <IconSchematic /> {t.overview.schematic}
        </Button>
        {schematicOpen && (
          <Suspense fallback={null}>
            <CircuitSchematicModal isOpen={schematicOpen} onOpenChange={setSchematicOpen} />
          </Suspense>
        )}
      </Card.Header>
      <Card.Content className="gap-4">
        <dl className="grid grid-cols-3 gap-3 sm:grid-cols-6">
          <Stat label={t.overview.inputs} value={s.pis} />
          <Stat label={t.overview.outputs} value={s.pos} />
          <Stat label={t.overview.gates} value={s.gates} />
          <Stat label={t.overview.stemsBranches} value={`${s.stems} / ${s.branches}`} />
          <Stat label={t.overview.depth} value={s.depth} />
          <Stat label={t.overview.criticalDelay} value={stats?.criticalDelay ?? s.criticalDelay} />
        </dl>
        <div className="flex flex-wrap gap-1.5" aria-label={t.overview.gateTypes}>
          {Object.entries(s.gateTypes).map(([type, n]) => (
            <Chip key={type} size="sm" variant="soft">
              {t.overview.typeLabel(type)} {n}
            </Chip>
          ))}
          <Chip size="sm">{t.overview.maxFanin(s.maxFanin)}</Chip>
          <Chip size="sm">{t.overview.maxFanout(s.maxFanout)}</Chip>
        </div>
        <div>
          <p className="mb-1 text-sm font-medium">{t.overview.primaryOutputs}</p>
          <div className="flex flex-wrap items-center gap-1.5">
            {derivedPOs.map((n) => (
              <Chip key={n} size="sm" color="accent" variant="soft">
                <span className="font-mono">{n}</span>
              </Chip>
            ))}
            {overrides.map((n) => (
              <Chip key={n} size="sm" color="warning" variant="soft">
                <span className="font-mono">{n}</span> {t.overview.marked}
                <button
                  type="button"
                  aria-label={t.overview.unmark(n)}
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
              <Label className="sr-only">{t.overview.markLabel}</Label>
              <Input placeholder={t.overview.markPlaceholder} />
              <FieldError>{error}</FieldError>
            </TextField>
            <Button type="submit" size="sm" variant="secondary" isDisabled={!query.trim()}>
              {t.overview.mark}
            </Button>
          </form>
        </div>
      </Card.Content>
    </Card>
  );
}
