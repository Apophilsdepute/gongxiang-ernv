// BC-2 (M05 OD-M5-ALL): proves an operation did NOT mutate the database. The snapshot is taken
// through a SEPARATE read-only connection (never the writer's own connection, and never
// `PRAGMA data_version`): a SHA-256 over every schema object and every row of every table
// (fixture tables, negotiation tables, meta, maintenance_lock, audit_events), plus the audit
// event count and highest sequence number.
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { DB_FILE_NAME } from '../../src/store/db.ts';
import { databaseFingerprint } from '../../src/store/upgrade.ts';

export type DbSnapshot = { fingerprint: string; auditCount: number; auditMaxSeq: number };

export function snapshotOf(dataDir: string): DbSnapshot {
  const db = new DatabaseSync(join(dataDir, DB_FILE_NAME), { readOnly: true });
  try {
    const a = db.prepare('SELECT count(*) AS n, coalesce(max(seq), 0) AS m FROM audit_events').get() as { n: number; m: number };
    return { fingerprint: databaseFingerprint(db), auditCount: a.n, auditMaxSeq: a.m };
  } finally {
    db.close();
  }
}
