import { createHash } from 'node:crypto';

type Row = Record<string, unknown>;

function canonicalRow(row: Row): string {
  return JSON.stringify(Object.keys(row).sort().map((k) => [k, row[k]]));
}

/**
 * Order-independent SHA-256 of table data: tables sorted by name, rows sorted
 * by their canonical form, keys sorted within each row.
 */
export function checksum(tables: Record<string, readonly Row[]>): string {
  const canonical = Object.keys(tables)
    .sort()
    .map((name) => [name, tables[name]!.map(canonicalRow).sort()]);
  return createHash('sha256').update(JSON.stringify(canonical)).digest('hex');
}
