import { IconError, IconInfo, IconWarning } from './icons.jsx';

const ICON = { error: IconError, warning: IconWarning, info: IconInfo };
const COLOR = { error: 'text-danger', warning: 'text-warning', info: 'text-accent' };

/**
 * Diagnostics with code, line, message and hint. With `onSelect`, entries that have a line are
 * buttons (they open the source editor at that line).
 */
export function DiagnosticList({ diagnostics, onSelect, source }) {
  if (!diagnostics?.length) return null;
  return (
    <ul className="divide-y divide-separator text-sm">
      {diagnostics.map((d, i) => {
        const Icon = ICON[d.severity] ?? IconInfo;
        const body = (
          <>
            <Icon
              className={`mt-0.5 size-4 shrink-0 ${COLOR[d.severity]}`}
              aria-label={d.severity}
              role="img"
            />
            <span className="min-w-0 flex-1">
              <span className="flex flex-wrap items-baseline gap-x-2">
                <code className="font-mono text-xs font-semibold">{d.code}</code>
                {source && <span className="text-xs text-muted">{source}</span>}
                {d.line != null && <span className="text-xs text-muted">line {d.line}</span>}
              </span>
              <span className="block">{d.message}</span>
              {d.hint && <span className="block text-xs text-muted">{d.hint}</span>}
            </span>
          </>
        );
        return (
          <li key={`${d.code}-${d.line}-${i}`}>
            {onSelect && d.line != null ? (
              <button
                type="button"
                onClick={() => onSelect(d)}
                className="flex w-full gap-2 px-2 py-2 text-start outline-none hover:bg-default focus-visible:ring-2 focus-visible:ring-focus"
              >
                {body}
              </button>
            ) : (
              <div className="flex gap-2 px-2 py-2">{body}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
