/** Number of diagnostics per severity. */
export function countBySeverity(diagnostics = []) {
  const c = { error: 0, warning: 0, info: 0 };
  for (const d of diagnostics) c[d.severity] = (c[d.severity] ?? 0) + 1;
  return c;
}
