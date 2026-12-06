// M08 Batch 1 T2 (AUTH-M08-B1, new test support): turn a FRESH fixture-v8 database file (which may hold
// live M06/M07 rows created through the accepted write paths) into a genuine fixture-v7 database: drop the
// six M08 tables (children first; every M08 index and trigger lives on them) and relabel. The unchanged
// v7 closed-world check must then pass. Scratch databases only.
import { DatabaseSync } from 'node:sqlite';
import { stripV10Additions } from './m10-fixture-v9.ts';
import { stripV11Additions } from './m11-fixture-v10.ts';
import { FIXTURE_V7_VERSION, V8_TABLES, V9_TABLES } from '../../src/domain/fixture.ts';
import { v7SchemaProblems } from '../../src/store/upgrade.ts';

export function stripToFixtureV7(file: string): void {
  const db = new DatabaseSync(file, { enableForeignKeyConstraints: true });
  try {
    db.exec('BEGIN');
    stripV11Additions(db);
    stripV10Additions(db);
    for (const t of [...V8_TABLES, ...V9_TABLES].reverse()) db.exec(`DROP TABLE IF EXISTS "${t}"`);
    db.prepare("UPDATE meta SET value = ? WHERE key = 'fixture_version'").run(FIXTURE_V7_VERSION);
    const problems = v7SchemaProblems(db);
    if (problems.length > 0) throw new Error(`stripToFixtureV7: not a genuine fixture-v7 schema (${problems.join('; ')})`);
    db.exec('COMMIT');
  } catch (e) {
    if (db.isTransaction) db.exec('ROLLBACK');
    throw e;
  } finally {
    db.close();
  }
}
