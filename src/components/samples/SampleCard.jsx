import { Link as RouterLink } from 'react-router';
import { Button, Card, Chip, Link, Skeleton, Tooltip } from '@heroui/react';
import { formatBytes, downloadFile } from '../../services/files.js';
import { IconDownload, IconExternal, IconFile } from '../common/icons.jsx';

const ORIGIN = {
  live: { label: 'Live', color: 'success', hint: 'Fetched from GitHub just now.' },
  cached: {
    label: 'Cached',
    color: 'accent',
    hint: 'From this browser’s cache (refreshed every 6 hours).',
  },
  snapshot: {
    label: 'Snapshot',
    color: 'warning',
    hint: 'GitHub was unreachable; this is the copy bundled with the app.',
  },
  bundled: {
    label: 'Bundled',
    color: 'default',
    hint: 'A GitHub-independent test circuit shipped with GateWave.',
  },
};

function Stat({ label, value }) {
  return (
    <div>
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="font-semibold tabular">{value}</dd>
    </div>
  );
}

/**
 * @param {{ file: { name: string, size: number, text?: string, origin?: string, info?: any,
 *           error?: string, title?: string, description?: string }, openHref: string,
 *           githubUrl?: string, onPreview: () => void }} props
 */
export default function SampleCard({ file, openHref, githubUrl, onPreview }) {
  const info = file.info;
  const s = info?.stats;
  const origin = ORIGIN[file.origin];
  return (
    <Card className="h-full" data-testid={`sample-${file.name}`}>
      <Card.Header className="flex-row items-start justify-between gap-2">
        <div className="min-w-0">
          <Card.Title className="flex items-center gap-2">
            <IconFile className="size-4 text-muted" />
            <span className="truncate font-mono">{file.title ?? file.name}</span>
          </Card.Title>
          <Card.Description>
            {file.description
              ? `${file.description} · ${formatBytes(file.size)}`
              : formatBytes(file.size)}
          </Card.Description>
        </div>
        {origin && (
          <Tooltip delay={300}>
            <Chip size="sm" variant="soft" color={origin.color}>
              {origin.label}
            </Chip>
            <Tooltip.Content>{origin.hint}</Tooltip.Content>
          </Tooltip>
        )}
      </Card.Header>
      <Card.Content className="gap-3">
        {file.error && <p className="text-sm text-danger">{file.error}</p>}
        {!info && !file.error && <Skeleton className="h-16 rounded-lg" />}
        {info && !info.ok && (
          <p className="text-sm text-danger">
            {info.errors} error{info.errors === 1 ? '' : 's'}: open it in the simulator to see the
            diagnostics.
          </p>
        )}
        {s && (
          <>
            <dl className="grid grid-cols-5 gap-2 text-sm">
              <Stat label="PI" value={s.pis} />
              <Stat label="PO" value={s.pos} />
              <Stat label="Gates" value={s.gates} />
              <Stat label="Depth" value={s.depth} />
              <Stat label="Crit." value={s.criticalDelay} />
            </dl>
            <div className="flex flex-wrap gap-1">
              {Object.entries(s.gateTypes).map(([t, n]) => (
                <Chip key={t} size="sm" variant="soft">
                  {t === 'NOT' ? 'INV' : t} {n}
                </Chip>
              ))}
              <Chip size="sm">
                {s.stems} stems / {s.branches} branches
              </Chip>
              {info.warnings > 0 && (
                <Chip size="sm" color="warning" variant="soft">
                  {info.warnings} warning{info.warnings === 1 ? '' : 's'}
                </Chip>
              )}
            </div>
          </>
        )}
      </Card.Content>
      <Card.Footer className="mt-auto flex flex-wrap gap-2">
        <RouterLink
          to={openHref}
          className="button button--primary button--sm"
          aria-label={`Open ${file.name} in the simulator`}
        >
          Open in simulator
        </RouterLink>
        <Button size="sm" variant="secondary" onPress={onPreview} isDisabled={!file.text}>
          Preview
        </Button>
        <Button
          size="sm"
          variant="ghost"
          isIconOnly
          aria-label={`Download ${file.name}`}
          isDisabled={!file.text}
          onPress={() => downloadFile(file.text, file.name, 'text/plain')}
        >
          <IconDownload />
        </Button>
        {githubUrl && (
          <Link
            href={githubUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="ms-auto text-sm"
          >
            GitHub <IconExternal className="size-3.5" />
          </Link>
        )}
      </Card.Footer>
    </Card>
  );
}
