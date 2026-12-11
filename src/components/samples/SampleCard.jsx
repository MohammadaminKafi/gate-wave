import { Link as RouterLink } from 'react-router';
import { Button, Card, Chip, Link, Skeleton, Tooltip } from '@heroui/react';
import { downloadFile, formatBytes } from '../../services/files.js';
import { IconDownload, IconExternal, IconFile } from '../common/icons.jsx';
import { t } from '../../i18n/en.js';

const C = t.samples.card;
const ORIGIN_COLOR = { live: 'success', cached: 'accent', snapshot: 'warning', bundled: 'default' };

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
  const origin = file.origin;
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
              ? `${file.description}${t.common.separator}${formatBytes(file.size)}`
              : formatBytes(file.size)}
          </Card.Description>
        </div>
        {origin && (
          <Tooltip delay={300}>
            <Chip size="sm" variant="soft" color={ORIGIN_COLOR[origin]}>
              {t.origin.short[origin]}
            </Chip>
            <Tooltip.Content>{t.origin.hint[origin]}</Tooltip.Content>
          </Tooltip>
        )}
      </Card.Header>
      <Card.Content className="gap-3">
        {file.error && <p className="text-sm text-danger">{file.error}</p>}
        {!info && !file.error && <Skeleton className="h-16 rounded-lg" />}
        {info && !info.ok && <p className="text-sm text-danger">{C.errorsHint(info.errors)}</p>}
        {s && (
          <>
            <dl className="grid grid-cols-5 gap-2 text-sm">
              <Stat label={C.pi} value={s.pis} />
              <Stat label={C.po} value={s.pos} />
              <Stat label={C.gates} value={s.gates} />
              <Stat label={C.depth} value={s.depth} />
              <Stat label={C.critical} value={s.criticalDelay} />
            </dl>
            <div className="flex flex-wrap gap-1">
              {Object.entries(s.gateTypes).map(([type, n]) => (
                <Chip key={type} size="sm" variant="soft">
                  {C.typeLabel(type)} {n}
                </Chip>
              ))}
              <Chip size="sm">{C.stemsBranches(s.stems, s.branches)}</Chip>
              {info.warnings > 0 && (
                <Chip size="sm" color="warning" variant="soft">
                  {C.warnings(info.warnings)}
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
          aria-label={C.openAria(file.name)}
        >
          {C.open}
        </RouterLink>
        <Button size="sm" variant="secondary" onPress={onPreview} isDisabled={!file.text}>
          {C.preview}
        </Button>
        <Button
          size="sm"
          variant="ghost"
          isIconOnly
          aria-label={C.download(file.name)}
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
            {C.github} <IconExternal className="size-3.5" />
          </Link>
        )}
      </Card.Footer>
    </Card>
  );
}
