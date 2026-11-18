// Order-independent deep comparison helper for fixture table dumps.
export function canonical<T extends Record<string, readonly unknown[]>>(tables: T): Record<string, unknown[]> {
  return Object.fromEntries(
    Object.entries(tables).map(([name, rows]) => [name, [...rows].sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)))]),
  );
}
