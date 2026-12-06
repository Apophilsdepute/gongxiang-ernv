// RW-B1 (new test support): fixture-v11 ⇄ fixture-v10 helpers for scratch databases.
// stripV11Additions(db)  — inside the caller's transaction: drop the eight rewards tables (children first; every
//                          rewards index and trigger lives on them). Idempotent.
// stripToFixtureV10(file) — turn a FRESH fixture-v11 database file into a genuine fixture-v10 one.
import type { DatabaseSync } from 'node:sqlite';
import { DatabaseSync as Db } from 'node:sqlite';
import { FIXTURE_V10_VERSION, V11_TABLES } from '../../src/domain/fixture.ts';
import { v7SchemaProblems, v8SchemaProblems, v9SchemaProblems, v10SchemaProblems } from '../../src/store/upgrade.ts';

export function stripV11Additions(db: DatabaseSync): void {
  for (const t of [...V11_TABLES].reverse()) db.exec(`DROP TABLE IF EXISTS "${t}"`);
}

export function stripToFixtureV10(file: string): void {
  const db = new Db(file, { enableForeignKeyConstraints: true });
  try {
    db.exec('BEGIN');
    stripV11Additions(db);
    db.prepare("UPDATE meta SET value = ? WHERE key = 'fixture_version'").run(FIXTURE_V10_VERSION);
    const problems = [...v7SchemaProblems(db), ...v8SchemaProblems(db), ...v9SchemaProblems(db), ...v10SchemaProblems(db)];
    if (problems.length > 0) throw new Error(`stripToFixtureV10: not a genuine fixture-v10 schema (${problems.join('; ')})`);
    db.exec('COMMIT');
  } catch (e) {
    if (db.isTransaction) db.exec('ROLLBACK');
    throw e;
  } finally {
    db.close();
  }
}
