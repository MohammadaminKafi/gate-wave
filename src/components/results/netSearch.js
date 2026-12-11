/** Nets whose display name or alias contains the query (case-insensitive); null for an empty query. */
export function searchNets(table, query) {
  const q = query.trim().toLowerCase();
  if (!q || !table) return null;
  const out = [];
  for (let n = 0; n < table.names.length; n++) {
    if (
      table.names[n].toLowerCase().includes(q) ||
      table.aliases[n].some((a) => a.toLowerCase().includes(q))
    )
      out.push(n);
  }
  return out;
}
