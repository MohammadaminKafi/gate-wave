import { t } from '../../i18n/en.js';

const KEYS = ['v0', 'v1', 'vu', 'vz'];
const SYMBOLS = '01UZ';

/** A logic value shown with both its symbol and its colour (spec §8.1: never colour alone). */
export function ValueBadge({ value, className = '' }) {
  const k = KEYS[value] ?? 'vu';
  return (
    <span
      title={t.values.titles[value]}
      className={`inline-grid h-5 min-w-5 place-items-center rounded px-1 font-mono text-xs font-semibold ${className}`}
      style={{ color: `var(--gw-${k})`, backgroundColor: `var(--gw-${k}-soft)` }}
    >
      {SYMBOLS[value] ?? '?'}
    </span>
  );
}

/** "old → new" pair of value badges. */
export function ValueChange({ from, to }) {
  return (
    <span className="inline-flex items-center gap-1">
      <ValueBadge value={from} />
      <span aria-hidden="true" className="text-muted">
        →
      </span>
      <span className="sr-only">{t.values.to}</span>
      <ValueBadge value={to} />
    </span>
  );
}
