const KEYS = ['v0', 'v1', 'vu', 'vz'];
const TITLES = ['logic 0', 'logic 1', 'unknown (U)', 'high impedance (Z)'];

/** A logic value shown with both its symbol and its colour (spec §8.1: never colour alone). */
export function ValueBadge({ value, className = '' }) {
  const k = KEYS[value] ?? 'vu';
  return (
    <span
      title={TITLES[value]}
      className={`inline-grid h-5 min-w-5 place-items-center rounded px-1 font-mono text-xs font-semibold ${className}`}
      style={{ color: `var(--gw-${k})`, backgroundColor: `var(--gw-${k}-soft)` }}
    >
      {'01UZ'[value] ?? '?'}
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
      <span className="sr-only">to</span>
      <ValueBadge value={to} />
    </span>
  );
}
